import commonParam from "@/constants/commonParam.js";
import { setRefRules } from "@/utils/validationUtils.js";
import { copyFlatEntry } from "./batchEditGroups.js";
import { confirmRow, getChangedSaveFields, runSaveFlow } from "./useSaveFlow.js";

/**
 * 在该成员的持久化词条上应用共享修改，校验实际变更的译文。
 * @param {Object} stage 保存使用的临时工作表。
 * @param {Object} before 该成员最新的持久化词条。
 * @param {Object} changes 代表行待同步的字段值。
 * @param {Set} validationFailedIds 本次未通过校验的成员 ID。
 * @returns {boolean} 该成员是否通过校验或无需更新。
 */
function stageMember(stage, before, changes, validationFailedIds) {
  const record = copyFlatEntry(before);
  const effective = { ...record, ...changes };
  const changedFields = getChangedSaveFields(record, effective, Object.keys(changes));
  if (!changedFields.length) return true;

  const updates = Object.fromEntries(changedFields.map((field) => [field, changes[field]]));
  stage.dataSource.push(record);
  stage.editableData[record.id] = { ...record, ...updates };
  const translationFields = changedFields.includes("entry")
    ? commonParam.langValList
    : commonParam.langValList.filter((field) => changedFields.includes(field));
  if (confirmRow(stage, record, translationFields)) return true;
  validationFailedIds.add(record.id);
  return false;
}

/**
 * 将失败组的待保存字段留在唯一可编辑的代表行。
 * @param {Object} vm 批量编辑会话。
 * @param {Object} row 当前代表行。
 * @param {Object} changes 组内仍待保存的字段值。
 * @returns {void}
 */
function restoreGroupDraft(vm, row, changes) {
  vm.editableData[row.id] = { ...row, ...changes };
  setRefRules(vm, row, commonParam.langValList);
}

/**
 * 将代表行改动应用到各原始 ID，保存后以组为单位保留待重试成员和共享草稿。
 * @param {Object} vm 批量编辑会话，dataSource 只含顶层工作行。
 * @param {Map} childrenById 代表行 ID 到原始子工作行的映射。
 * @param {Map} retryFieldsById 当前代表行原值已等于待同步值、但子行仍需保存的字段。
 * @param {Object} options 共用保存选项，snapshot 是最新已持久化的原词条列表。
 * @returns {Promise<Object>} 逐 ID 保存结果、剩余分组及重试字段。
 */
export async function runGroupedBatchSave(vm, childrenById, retryFieldsById, options) {
  const fields = vm.fieldsNeedSave || commonParam.langValList;
  const beforeById = new Map(options.snapshot.map((row) => [row.id, row]));
  const stage = {
    dataSource: [],
    editableData: {},
    rules: {},
    cellErrors: {},
    fieldsNeedSave: fields,
    rulesOptions: vm.rulesOptions,
    classifyLimit: vm.classifyLimit,
  };
  const validationFailedIds = new Set();
  const attemptedChangesById = new Map();

  for (const row of vm.dataSource) {
    const before = beforeById.get(row.id);
    const effective = { ...row, ...vm.editableData[row.id] };
    const changedFields = new Set(getChangedSaveFields(before, effective, fields));
    for (const field of retryFieldsById.get(row.id) || []) changedFields.add(field);
    if (!changedFields.size) continue;

    const changes = Object.fromEntries([...changedFields].map((field) => [field, effective[field]]));
    const stagedCount = stage.dataSource.length;
    if (!stageMember(stage, before, changes, validationFailedIds)) continue;
    for (const child of childrenById.get(row.id) || []) {
      stageMember(stage, beforeById.get(child.id), changes, validationFailedIds);
    }
    if (stage.dataSource.length > stagedCount) attemptedChangesById.set(row.id, changes);
  }

  const result = await runSaveFlow(stage, { ...options, validationFailedIds });
  const pendingIds = new Set(result.remaining.map((row) => row.id));
  const remaining = [];
  const remainingChildrenById = new Map();
  const remainingRetryFieldsById = new Map();

  for (const row of vm.dataSource) {
    const children = childrenById.get(row.id) || [];
    const changes = attemptedChangesById.get(row.id);
    if (!changes) {
      remaining.push(row);
      remainingChildrenById.set(row.id, children);
      if (retryFieldsById.has(row.id)) remainingRetryFieldsById.set(row.id, retryFieldsById.get(row.id));
      if (validationFailedIds.has(row.id)) {
        vm.cellErrors[row.id] = stage.cellErrors[row.id];
        restoreGroupDraft(vm, row, stage.editableData[row.id]);
      }
      continue;
    }

    const pending = [];
    for (const { id } of [row, ...children]) {
      delete vm.editableData[id];
      delete vm.rules[id];
      if (stage.cellErrors[id]) vm.cellErrors[id] = stage.cellErrors[id];
      else delete vm.cellErrors[id];
      if (pendingIds.has(id)) pending.push(copyFlatEntry(beforeById.get(id)));
    }
    if (!pending.length) continue;

    const [representative, ...failedChildren] = pending;
    remaining.push(representative);
    remainingChildrenById.set(representative.id, failedChildren);
    restoreGroupDraft(vm, representative, changes);

    // 换代表后，已经等值的列仍可能需要同步到其余失败成员。
    if (failedChildren.length) {
      const fieldsToKeep = Object.keys(changes).filter(
        (field) => (representative[field] ?? "") === (changes[field] ?? "") &&
          failedChildren.some((child) => (child[field] ?? "") !== (changes[field] ?? ""))
      );
      if (fieldsToKeep.length) remainingRetryFieldsById.set(representative.id, fieldsToKeep);
    }
  }

  return {
    ...result,
    remaining,
    remainingCount: remaining.length,
    remainingIds: remaining.flatMap(({ id }) => [
      id, ...remainingChildrenById.get(id).map((child) => child.id),
    ]),
    childrenById: remainingChildrenById,
    retryFieldsById: remainingRetryFieldsById,
  };
}
