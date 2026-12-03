/**
 * 词条已选 / 预翻译处理：底部保存流水线与行内确认。
 * 校验全部本地（checkLen / checkPlace），0 special API。
 */
import { message, notification } from "ant-design-vue";
import { updateEntryInfoList } from "@/http/api/entryManage";
import { checkTranslateSide } from "@/utils/formRules.js";
import { partitionBatchUpdateResults } from "@/utils/batchUpdateResults.js";
import {
  clearCellError,
  clearCellErrorsForRecords,
  getMaxLength,
  getMethods,
  isBlankTranslation,
  openSetEdit,
  setCellError,
} from "@/utils/validationUtils.js";
import commonParam from "@/constants/commonParam.js";
import { EDIT_NOTES } from "@/constants/editNotes.js";

/**
 * 只提交不校验：editableData → record 并退出编辑。
 * @param {Object} vm
 * @param {Object} row
 */
export function commitRow(vm, row) {
  const editRow = vm.editableData?.[row.id];
  if (!editRow) return;
  for (const col of Object.keys(editRow)) {
    if (col === "id" || col === "children") continue;
    row[col] = editRow[col];
  }
  delete vm.editableData[row.id];
  clearCellErrorsForRecords(vm, [row.id]);
}

/**
 * 对本行各语种按勾选规则本地校验；通过则 commitRow。
 * @param {Object} vm
 * @param {Object} row
 * @param {string[]} [translationFields] 本轮需要校验的译文列，默认校验全部语种。
 * @returns {boolean}
 */
export function confirmRow(vm, row, translationFields = commonParam.langValList) {
  const editRow = vm.editableData?.[row.id];
  if (!editRow) return true;
  const errors = validateTranslationFields(row, editRow, translationFields, vm);
  for (const col of translationFields) {
    if (errors[col]) setCellError(vm, row.id, col, errors[col]);
    else clearCellError(vm, row.id, col);
  }
  if (Object.keys(errors).length) return false;
  commitRow(vm, row);
  return true;
}

/**
 * 按词条自身规则校验指定译文列，不修改编辑状态或单元格错误。
 * @param {Object} record 成员自己的持久化词条。
 * @param {Object} values 本轮候选字段值。
 * @param {string[]} translationFields 需要校验的译文列。
 * @param {Object} vm 当前校验规则与分类长度配置。
 * @returns {Object<string,string>} 字段到错误文案的映射；空对象表示通过。
 */
export function validateTranslationFields(record, values, translationFields, vm) {
  const methods = getMethods(vm);
  const entryText = values.entry ?? record.entry;
  const maxLength = getMaxLength(record, vm, "foreignMaxByte");
  const errors = {};

  for (const col of translationFields) {
    const value = values[col];
    if (isBlankTranslation(value)) continue;
    const error = checkTranslateSide({
      entry: entryText,
      translate: value,
      maxLength,
      methods,
    });
    if (error) errors[col] = error;
  }
  return errors;
}

/**
 * 对所有仍在 editableData 的行执行与 √ 相同的本地确认。
 * @param {Object} vm 当前保存的工作表状态。
 * @returns {boolean} 是否全部通过校验。
 */
export function confirmAll(vm) {
  const ids = Object.keys(vm.editableData || {});
  const rowsById = new Map((vm.dataSource || []).map((row) => [String(row.id), row]));
  let allOk = true;
  for (const id of ids) {
    const row = rowsById.get(id);
    if (!row) continue;
    if (!confirmRow(vm, row)) allOk = false;
  }
  return allOk;
}

/** 把 editableData 叠到 record 上生成提交副本（不改原 record） */
function mergeEditableOntoRecord(record, editRow) {
  if (!editRow) return { ...record };
  const merged = { ...record };
  for (const col of Object.keys(editRow)) {
    if (col === "id" || col === "children") continue;
    merged[col] = editRow[col];
  }
  return merged;
}

/**
 * 对比可保存字段，沿用保存流程将 null、undefined 和空串视为等值的规则。
 * @param {Object|undefined} before 原词条快照。
 * @param {Object} effective 草稿和工作行合并后的值。
 * @param {string[]} fields 可保存的字段。
 * @returns {string[]} 实际变化的字段。
 */
export function getChangedSaveFields(before, effective, fields) {
  return fields.filter((col) => (effective[col] ?? "") !== (before?.[col] ?? ""));
}

/**
 * 提交逐 ID 更新并只把接口明确确认成功的成员归为已保存。
 * @param {Object[]} records 已按成员 ID 构造的完整候选词条。
 * @param {Object} [options] 请求选项。
 * @param {string} [options.notes] 更新原因。
 * @returns {Promise<{savedRecords:Object[],failedRecords:Object[],failureReasons:Map,error:Error|null}>} 提交回执。
 */
export async function commitBatchEntries(records, { notes = EDIT_NOTES } = {}) {
  if (!records.length) {
    return {
      savedRecords: [],
      failedRecords: [],
      failureReasons: new Map(),
      error: null,
    };
  }

  try {
    const response = await updateEntryInfoList(records, { notes });
    const { successIds, failed } = partitionBatchUpdateResults(response);
    const successIdSet = new Set(successIds);
    const savedRecords = records.filter((record) => successIdSet.has(record.id));
    const savedIdSet = new Set(savedRecords.map(({ id }) => id));
    const failureReasons = new Map(failed.map(({ id, message }) => [id, message]));
    const failedRecords = records.filter((record) => !savedIdSet.has(record.id));

    for (const record of failedRecords) {
      if (!failureReasons.has(record.id)) {
        failureReasons.set(record.id, "响应未确认保存成功");
      }
    }

    return { savedRecords, failedRecords, failureReasons, error: null };
  } catch (error) {
    return {
      savedRecords: [],
      failedRecords: records,
      failureReasons: new Map(),
      error,
    };
  }
}

/**
 * 将失败行的草稿保留在 editableData，并把 record 回退到快照。
 * @param {Object} vm 当前保存的工作表状态。
 * @param {Object} record 待恢复浏览态的工作行。
 * @param {Object|undefined} before 原词条快照。
 * @param {Object} effective 本次提交的有效值。
 * @returns {Promise<void>} 草稿及浏览态恢复完成。
 */
async function rehydrateFailedRow(vm, record, before, effective) {
  const cols = getChangedSaveFields(before, effective, vm.fieldsNeedSave || []);
  const editCols =
    cols.length > 0
      ? cols
      : Object.keys(effective).filter((c) => c !== "id" && c !== "children");
  if (!vm.editableData?.[record.id]) {
    await openSetEdit(record, editCols, vm);
  }
  for (const col of editCols) {
    vm.editableData[record.id][col] = effective[col] ?? "";
  }
  if (before) {
    for (const col of vm.fieldsNeedSave || editCols) {
      record[col] = before[col] ?? "";
    }
  }
}

/**
 * 底部保存流水线：confirmAll → update → 成功三层同步回调 / 失败留下+notify。
 * @param {Object} vm
 * @param {Object} options
 * @param {string} [options.notes] - updateEntryInfoList notes
 * @param {Object[]} [options.snapshot] - 对比改动用快照
 * @param {boolean} [options.removeOnSuccess=false] - 成功行是否从 remaining 剔除（预翻译处理表）
 * @param {boolean} [options.allowPartialValidation=false] - 校验失败时是否仍提交通过校验的变更行
 * @param {(ctx: {savedRecords:Object[],successIdSet:Set,remaining:Object[]}) => void} [options.onSync]
 * @returns {Promise<{allPassed:boolean,savedRecords:Object[],failedCount:number,validationFailedCount:number,remaining:Object[],remainingCount:number}>}
 */
export async function runSaveFlow(vm, options = {}) {
  const {
    notes = EDIT_NOTES,
    snapshot = null,
    removeOnSuccess = false,
    allowPartialValidation = false,
    onSync = null,
  } = options;

  // 先收集「确认前」有效值，避免 confirmAll 提交后丢失草稿对照
  const snap = snapshot || [];
  const beforeById = new Map(snap.map((r) => [r.id, r]));
  const fields = vm.fieldsNeedSave || commonParam.langValList || [];
  let pendingPayloads = [];
  for (const record of vm.dataSource || []) {
    const effective = mergeEditableOntoRecord(
      record,
      vm.editableData?.[record.id]
    );
    const before = beforeById.get(record.id);
    if (!before || getChangedSaveFields(before, effective, fields).length > 0) {
      pendingPayloads.push({ record, effective });
    }
  }

  const allPassed = confirmAll(vm);
  const validationFailedCount = allPassed
    ? 0
    : Object.keys(vm.editableData || {}).length;
  if (!allPassed) {
    notification.error({
      message: "存在未通过校验的译文",
      description: allowPartialValidation
        ? "未通过项已保留编辑态并标红；有效变更按行保存。"
        : "已标红，请修正后再保存。",
      duration: 0,
    });
    if (!allowPartialValidation) {
      return {
        allPassed: false,
        savedRecords: [],
        failedCount: 0,
        validationFailedCount,
        remaining: vm.dataSource || [],
        remainingCount: (vm.dataSource || []).length,
      };
    }
    pendingPayloads = pendingPayloads.filter(
      ({ record }) => !vm.editableData?.[record.id]
    );
  }

  if (pendingPayloads.length === 0) {
    message.info(
      allPassed ? "没有需要保存的改动。" : "没有可保存的有效改动。"
    );
    return {
      allPassed,
      savedRecords: [],
      failedCount: 0,
      validationFailedCount,
      remaining: vm.dataSource || [],
      remainingCount: (vm.dataSource || []).length,
    };
  }

  const commitResult = await commitBatchEntries(
    pendingPayloads.map(({ effective }) => effective),
    { notes }
  );
  if (commitResult.error) {
    notification.error({
      message: "保存失败",
      description: commitResult.error?.message || String(commitResult.error),
      duration: 0,
    });
    for (const { record, effective } of pendingPayloads) {
      await rehydrateFailedRow(
        vm,
        record,
        beforeById.get(record.id),
        effective
      );
    }
    return {
      allPassed,
      savedRecords: [],
      failedCount: commitResult.failedRecords.length,
      validationFailedCount,
      remaining: vm.dataSource || [],
      remainingCount: (vm.dataSource || []).length,
    };
  }

  const { savedRecords, failedRecords, failureReasons } = commitResult;
  const successIdSet = new Set(savedRecords.map(({ id }) => id));
  const failedCount = failedRecords.length;

  for (const { record, effective } of pendingPayloads) {
    if (successIdSet.has(record.id)) {
      // confirmAll 已 commit；浏览态成功行把 effective 写回兜底
      for (const col of Object.keys(effective)) {
        if (col === "id" || col === "children") continue;
        record[col] = effective[col];
      }
      if (vm.editableData?.[record.id]) {
        commitRow(vm, record);
      }
    } else {
      await rehydrateFailedRow(
        vm,
        record,
        beforeById.get(record.id),
        effective
      );
      notification.error({
        message: `词条保存失败（id=${record.id}）`,
        description: failureReasons.get(record.id) || "落库失败",
        duration: 0,
      });
    }
  }

  if (failedCount > 0) {
    message.error(`有 ${failedCount} 条词条保存失败，已保留在列表中。`);
  }
  if (savedRecords.length > 0) {
    message.success(`已保存 ${savedRecords.length} 条词条。`);
  }

  const remaining = removeOnSuccess
    ? (vm.dataSource || []).filter((record) => !successIdSet.has(record.id))
    : [...(vm.dataSource || [])];

  if (typeof onSync === "function") {
    onSync({ savedRecords, successIdSet, remaining });
  }

  return {
    allPassed,
    savedRecords,
    failedCount,
    validationFailedCount,
    remaining,
    remainingCount: remaining.length,
  };
}

/**
 * 工厂：供 Options API 壳解构。
 * @returns {{confirmAll:Function,confirmRow:Function,commitRow:Function,runSaveFlow:Function}}
 */
export function useSaveFlow() {
  return { confirmAll, confirmRow, commitRow, runSaveFlow };
}
