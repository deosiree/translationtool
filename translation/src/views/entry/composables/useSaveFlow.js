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
  const methods = getMethods(vm);
  const entryText = editRow.entry ?? row.entry;
  let ok = true;

  for (const col of translationFields) {
    if (!(col in editRow) && row[col] == null) continue;
    const value = col in editRow ? editRow[col] : row[col];
    if (isBlankTranslation(value)) {
      clearCellError(vm, row.id, col);
      continue;
    }
    const err = checkTranslateSide({
      entry: entryText,
      translate: value,
      maxLength: getMaxLength(row, vm, "foreignMaxByte"),
      methods,
    });
    if (err) {
      setCellError(vm, row.id, col, err);
      ok = false;
      continue;
    }
    clearCellError(vm, row.id, col);
  }

  if (!ok) return false;
  commitRow(vm, row);
  return true;
}

/**
 * 对所有仍在 editableData 的行执行与 √ 相同的本地确认。
 * @param {Object} vm 当前保存的工作表状态。
 * @param {Set} [validationFailedIds] 已校验失败且保留在工作表的行 ID。
 * @returns {boolean} 是否全部通过校验。
 */
export function confirmAll(vm, validationFailedIds) {
  const ids = Object.keys(vm.editableData || {});
  const rowsById = new Map((vm.dataSource || []).map((row) => [String(row.id), row]));
  let allOk = true;
  for (const id of ids) {
    const row = rowsById.get(id);
    if (!row) continue;
    if (validationFailedIds?.has(row.id) || !confirmRow(vm, row)) allOk = false;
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
 * @param {Set} [options.validationFailedIds] - 已校验失败、无需再确认的行 ID
 * @param {(ctx: {savedRecords:Object[],successIdSet:Set,remaining:Object[]}) => void} [options.onSync]
 * @returns {Promise<{allPassed:boolean,savedRecords:Object[],failedCount:number,validationFailedCount:number,remaining:Object[],remainingCount:number}>}
 */
export async function runSaveFlow(vm, options = {}) {
  const {
    notes = EDIT_NOTES,
    snapshot = null,
    removeOnSuccess = false,
    allowPartialValidation = false,
    validationFailedIds,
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

  const allPassed = confirmAll(vm, validationFailedIds);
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

  let res;
  try {
    res = await updateEntryInfoList(
      pendingPayloads.map((item) => item.effective),
      { notes }
    );
  } catch (err) {
    notification.error({
      message: "保存失败",
      description: err?.message || String(err),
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
      failedCount: pendingPayloads.length,
      validationFailedCount,
      remaining: vm.dataSource || [],
      remainingCount: (vm.dataSource || []).length,
    };
  }

  const { successIds, failed } = partitionBatchUpdateResults(res);
  const confirmedIds = new Set(successIds);
  const savedRecords = pendingPayloads
    .filter((item) => confirmedIds.has(item.record.id))
    .map((item) => item.effective);
  const successIdSet = new Set(savedRecords.map(({ id }) => id));
  const failedCount = pendingPayloads.length - savedRecords.length;
  const failureReasons = new Map(failed.map(({ id, message }) => [id, message]));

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
