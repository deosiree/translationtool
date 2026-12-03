/**
 * 批量编辑 / 预翻译处理表编排（挂在 BatchEditModal 工作表上）。
 * special 改本地 checkPlace；保存走 useSaveFlow。
 */
import { message, notification } from "ant-design-vue";
import { cloneDeep } from "lodash-es";
import { preTranslateEntry } from "@/http/api/entryManage";
import commonParam from "@/constants/commonParam.js";
import { checkTranslateSide } from "@/utils/formRules.js";
import { runSaveFlow } from "@/views/entry/composables/useSaveFlow.js";
import { copyFlatEntry } from "./batchEditGroups.js";
import { runGroupedBatchSave } from "./useGroupedBatchSave.js";
import {
  clearCellError,
  getMaxLength,
  isBlankTranslation,
  openSetEdit,
  cancelEdit,
  setCellError,
} from "@/utils/validationUtils.js";

/** 语种中文名 → 语种列字段；未知返回 null */
function langNameToCol(langName) {
  const lang = commonParam.languageList.find((it) => it.name === langName);
  return lang ? lang.value : null;
}

/**
 * 发送单语种请求；聚合时清空副本的旧父行标记及目标列，以本次代表行重新查译文。
 * @param {string} language 预翻译语种的中文名。
 * @param {string} priority 译文来源优先级。
 * @param {Object[]} entries 工作表顶层词条。
 * @param {boolean} grouped 是否启用聚合处理。
 * @returns {Promise<Object>} 单语种预翻译响应。
 */
function buildRequest(language, priority, entries, grouped) {
  const column = grouped ? langNameToCol(language) : null;
  const payload = column
    ? entries.map((row) => ({ ...copyFlatEntry(row), parentID: "", [column]: "" }))
    : entries;
  return preTranslateEntry({ translateType: language, priority }, payload);
}

/**
 * 合并单语种响应到 pendingMap
 * @param {Map} pendingMap
 * @param {*} _language
 * @param {Object} res
 * @param {string} langCol
 */
function mergeLanguageResponse(pendingMap, _language, res, langCol) {
  const list = res?.data?.list || [];
  for (const row of list) {
    if (row?.id == null) continue;
    if (!pendingMap.has(row.id)) pendingMap.set(row.id, {});
    pendingMap.get(row.id)[langCol] = row[langCol] ?? "";
  }
}

/**
 * 将未通过校验的译文写入目标列草稿，并在聚合编辑中保留整行语种的校验能力。
 * @param {Object} vm 批量编辑会话。
 * @param {Object} record 当前工作行。
 * @param {string} column 预翻译的目标列。
 * @param {string} translation 接口返回的译文。
 * @param {string} error 校验错误提示。
 * @param {boolean} grouped 是否启用聚合处理。
 * @returns {Promise<void>} 草稿和错误提示已写入。
 */
async function writeInvalidTranslation(vm, record, column, translation, error, grouped) {
  const editColumns = grouped ? commonParam.langValList : [column];
  await openSetEdit(record, editColumns, vm);
  vm.editableData[record.id][column] = translation;
  setCellError(vm, record.id, column, error);
}

export function usePreTranslateEdit() {
  /**
   * 预翻译工作表顶层词条，将结果写入目标语种；聚合时保留会话原快照。
   * @param {Object} vm 批量编辑会话。
   * @param {Object} config 预翻译语种、优先级及校验配置。
   * @param {boolean} [config.grouped=false] 是否启用聚合处理。
   * @returns {Promise<{successLanguages:string[],failedLanguages:string[]}>} 各语种执行结果。
   */
  async function execute(vm, config) {
    const { language, priority, verifyMethods = [], grouped = false } = config;
    if (!grouped) vm.preTranslateSnapshot = cloneDeep(vm.dataSource);
    vm.reviewActive = true;

    const successLanguages = [];
    const failedLanguages = [];
    const pendingMap = new Map();

    const promises = language.map((lang) =>
      buildRequest(lang, priority, vm.dataSource, grouped).then((res) => {
        successLanguages.push(lang);
        return { lang, res };
      })
    );
    const results = await Promise.allSettled(promises);
    for (const item of results) {
      if (item.status !== "fulfilled") continue;
      const { lang, res } = item.value;
      const langCol = langNameToCol(lang);
      if (langCol) mergeLanguageResponse(pendingMap, lang, res, langCol);
      else failedLanguages.push(lang);
    }
    const requestedButFailed = language.filter(
      (lang) =>
        !successLanguages.includes(lang) && !failedLanguages.includes(lang)
    );
    failedLanguages.push(...requestedButFailed);

    for (const lang of successLanguages) {
      const langCol = langNameToCol(lang);
      if (!langCol) continue;
      await applyLanguageToRows(vm, langCol, pendingMap, verifyMethods, grouped);
    }
    await classifySpecial(vm, verifyMethods, grouped);

    if (successLanguages.length > 0) {
      notification.success({
        message: `以下语种预翻译成功：${successLanguages.join(", ")}。`,
        description:
          "校验通过的译文已写入对应列；未通过的保持编辑态，请处理后保存。",
        duration: 0,
      });
    }
    if (failedLanguages.length > 0) {
      message.error(`以下语种预翻译失败：${failedLanguages.join(", ")}。`);
    }
    return { successLanguages, failedLanguages };
  }

  /**
   * 校验单语种响应，将失败值留在草稿、通过值交给占位符检查。
   * @param {Object} vm 批量编辑会话。
   * @param {string} langCol 本次响应对应的译文列。
   * @param {Map} pendingMap 按词条 ID 整理的预翻译响应。
   * @param {string[]} verifyMethods 启用的规则。
   * @param {boolean} grouped 是否启用聚合处理。
   * @returns {Promise<void>} 单语种响应处理完成。
   */
  async function applyLanguageToRows(vm, langCol, pendingMap, verifyMethods, grouped) {
    for (const record of vm.dataSource) {
      const pending = pendingMap.get(record.id);
      if (pending == null || !(langCol in pending)) continue;
      const translation = pending[langCol];
      if (isBlankTranslation(translation)) continue;

      let failMessage = null;
      if (
        verifyMethods.includes("toLong") ||
        verifyMethods.includes("noBadDisplay") ||
        verifyMethods.includes("noMultiSpace")
      ) {
        failMessage = checkTranslateSide({
          entry: record.entry,
          translate: translation,
          maxLength: getMaxLength(record, vm, "foreignMaxByte"),
          methods: verifyMethods.filter((k) => k !== "special"),
        });
      }

      if (failMessage) {
        await writeInvalidTranslation(vm, record, langCol, translation, failMessage, grouped);
      } else {
        if (!vm._pendingOk) vm._pendingOk = new Map();
        if (!vm._pendingOk.has(record.id)) vm._pendingOk.set(record.id, {});
        vm._pendingOk.get(record.id)[langCol] = translation;
      }
    }
  }

  /**
   * 校验占位符并写入目标列；聚合时优先更新该行现有草稿。
   * @param {Object} vm 批量编辑会话。
   * @param {string[]} verifyMethods 启用的规则。
   * @param {boolean} grouped 是否启用聚合处理。
   * @returns {Promise<void>} 本次预翻译结果全部写入后完成。
   */
  async function classifySpecial(vm, verifyMethods, grouped) {
    const needSpecial = verifyMethods.includes("special");
    if (!vm._pendingOk || vm._pendingOk.size === 0) {
      flushPendingOk(vm);
      return;
    }
    for (const record of vm.dataSource) {
      const cols = vm._pendingOk.get(record.id);
      if (!cols) continue;
      for (const [col, translation] of Object.entries(cols)) {
        const err = needSpecial
          ? checkTranslateSide({
              entry: record.entry,
              translate: translation,
              methods: ["special"],
            })
          : null;
        if (err) {
          await writeInvalidTranslation(vm, record, col, translation, err, grouped);
        } else {
          const draft = grouped ? vm.editableData?.[record.id] : null;
          const target = draft || record;
          target[col] = translation;
          if (grouped) clearCellError(vm, record.id, col);
        }
      }
    }
    vm._pendingOk = null;
  }

  /** @param {Object} vm */
  function flushPendingOk(vm) {
    if (!vm._pendingOk) return;
    for (const record of vm.dataSource) {
      const cols = vm._pendingOk.get(record.id);
      if (!cols) continue;
      for (const [col, translation] of Object.entries(cols)) {
        record[col] = translation;
      }
    }
    vm._pendingOk = null;
  }

  /**
   * 取消：恢复快照并清状态
   * @param {Object} vm
   * @returns {Object[]}
   */
  function cancelAll(vm) {
    const restored = vm.preTranslateSnapshot || [];
    vm._pendingOk = null;
    vm.editableData = {};
    vm.cellErrors = {};
    vm.rules = {};
    vm.reviewActive = false;
    vm.preTranslateSnapshot = null;
    return restored;
  }

  /**
   * 保存通过校验的变更行，并将失败行保留在处理表。
   * @param {Object} vm 批量编辑会话。
   * @param {Object} [grouping] 聚合保存的工作表数据。
   * @param {Map|null} [grouping.childrenById] 代表行 ID 与子工作行；空 Map 仍启用聚合保存。
   * @param {Map} [grouping.retryTargetsById] 失败组仍需完成的字段目标值。
   * @param {Object[]} [grouping.originalRows] 聚合会话最新已持久化的完整词条列表。
   * @returns {Promise<Object>} 保存结果和工作表剩余行，聚合时包含剩余分组。
   */
  async function save(vm, {
    childrenById,
    retryTargetsById = new Map(),
    originalRows = [],
  } = {}) {
    const grouped = childrenById != null;
    const snapshot = grouped ? originalRows : vm.preTranslateSnapshot || [];
    const options = {
      notes: "批量编辑",
      snapshot,
      removeOnSuccess: true,
      allowPartialValidation: true,
    };
    const result = grouped
      ? await runGroupedBatchSave(vm, childrenById, retryTargetsById, options)
      : await runSaveFlow(vm, options);

    if (
      !result.allPassed &&
      result.savedRecords.length === 0 &&
      result.validationFailedCount === 0
    ) {
      return result;
    }

    // 成功行移出处理表
    vm.dataSource = result.remaining;

    const hasFailures = result.failedCount > 0 || result.validationFailedCount > 0;
    vm.reviewActive = hasFailures;
    if (hasFailures || (grouped && result.remainingCount > 0)) {
      const remainingIds = new Set(result.remainingIds ?? result.remaining.map((r) => r.id));
      vm.preTranslateSnapshot = snapshot.filter((r) => remainingIds.has(r.id));
    } else {
      vm.preTranslateSnapshot = null;
    }
    return result;
  }

  /**
   * 行内 ×：丢弃该行预翻译译文
   * @param {Object} vm
   * @param {Object} record
   */
  function discardRow(vm, record) {
    const snapshot = vm.preTranslateSnapshot || [];
    const before = snapshot.find((r) => r.id === record.id);
    if (before) {
      for (const col of Object.keys(vm.editableData?.[record.id] || {})) {
        if (col === "id" || col === "children") continue;
        const record_ = vm.dataSource.find((r) => r.id === record.id);
        if (record_) record_[col] = before[col] ?? "";
      }
    }
    cancelEdit(vm, record.id);
  }

  return {
    execute,
    cancelAll,
    save,
    discardRow,
    langNameToCol,
  };
}
