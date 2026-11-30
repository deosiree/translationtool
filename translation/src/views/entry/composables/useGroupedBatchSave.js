import commonParam from "@/constants/commonParam.js";
import { setRefRules } from "@/utils/validationUtils.js";
import { confirmRow, getChangedSaveFields, runSaveFlow } from "./useSaveFlow.js";

/**
 * 复制词条业务数据，去掉展开关系和表格展示字段。
 * @param {Object} row 原词条或当前工作行。
 * @returns {Object} 可直接提交给词条接口的扁平记录。
 */
export function copyFlatEntry(row) {
  const { children: _children, index: _index, groupCount: _groupCount, ...record } = row;
  return record;
}

/**
 * 从该成员的持久化词条构造完整记录，叠加独立修改和代表行同步字段。
 * @param {Object} row 成员当前工作行。
 * @param {Object} vm 批量编辑会话。
 * @param {Map} beforeById 按原 ID 索引的持久化快照。
 * @param {string[]} fields 工作表允许保存的字段。
 * @param {Object} [groupChanges] 代表行明确修改的字段。
 * @returns {{record: Object, changes: Object}} 干净的原行副本与实际修改。
 */
function buildMember(row, vm, beforeById, fields, groupChanges = {}) {
  const before = beforeById.get(row.id);
  if (!before) throw new Error(`缺少原词条快照（id=${row.id}）`);

  const record = copyFlatEntry(before);
  const draft = vm.editableData[row.id];
  const effective = { ...record };
  for (const field of fields) {
    if (field in groupChanges) effective[field] = groupChanges[field];
    else if (draft && field in draft) effective[field] = draft[field];
    else if (field in row) effective[field] = row[field];
  }
  const changes = {};
  for (const field of getChangedSaveFields(record, effective, fields)) {
    changes[field] = effective[field];
  }
  return { record, changes };
}

/**
 * 仅把有实际变更的原词条放入本次保存工作副本，供共用行校验处理。
 * @param {Object} stage 保存用工作副本。
 * @param {{record: Object, changes: Object}} member 成员原行副本及修改字段。
 * @returns {boolean} 该成员是否加入保存工作副本。
 */
function stageMember(stage, { record, changes }) {
  if (Object.keys(changes).length === 0) return false;
  stage.dataSource.push(record);
  stage.editableData[record.id] = { ...record, ...changes };
  return true;
}

/**
 * 按原 ID 展开去重组并走共用保存流程，整理保存后工作表的剩余成员和草稿。
 * @param {Object} vm 批量编辑会话，dataSource 只含顶层工作行。
 * @param {Map} childrenById 代表行 ID 到原始子工作行的映射。
 * @param {Object} options 共用保存选项，snapshot 是最新已持久化的原词条列表。
 * @returns {Promise<Object>} 逐 ID 保存结果、剩余顶层行与剩余分组。
 */
export async function runGroupedBatchSave(vm, childrenById, options) {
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
  const attemptedGroups = new Set();

  for (const row of vm.dataSource) {
    const children = childrenById.get(row.id) || [];
    const representative = buildMember(row, vm, beforeById, fields);
    let attempted = stageMember(stage, representative);
    // 代表行草稿校验失败时保留整组，成员不会收到未通过校验的同步值。
    if (attempted && children.length && !confirmRow(stage, representative.record)) {
      validationFailedIds.add(row.id);
      continue;
    }

    for (const child of children) {
      const member = buildMember(child, vm, beforeById, fields, representative.changes);
      if (stageMember(stage, member)) attempted = true;
    }
    if (attempted) attemptedGroups.add(row.id);
  }

  const result = await runSaveFlow(stage, { ...options, validationFailedIds });
  const pendingById = new Map(result.remaining.map((row) => [row.id, row]));
  const remaining = [];
  const remainingChildrenById = new Map();
  const remainingIds = [];

  for (const row of vm.dataSource) {
    const children = childrenById.get(row.id);
    if (!attemptedGroups.has(row.id)) {
      remaining.push(pendingById.get(row.id) || row);
      remainingIds.push(row.id, ...(children || []).map((child) => child.id));
      if (children) remainingChildrenById.set(row.id, children);
      continue;
    }

    // 已尝试的组只留下未完成的成员，以原 ID 提升为可编辑顶层行。
    for (const { id } of [row, ...(children || [])]) {
      const pending = pendingById.get(id);
      if (pending) {
        remaining.push(pending);
        remainingIds.push(id);
      } else {
        delete vm.editableData[id];
        delete vm.cellErrors[id];
        delete vm.rules[id];
      }
    }
  }

  for (const row of result.remaining) {
    const { id } = row;
    vm.editableData[id] = stage.editableData[id];
    if (stage.cellErrors[id]) vm.cellErrors[id] = stage.cellErrors[id];
    else delete vm.cellErrors[id];
    // 规则闭包绑定真实工作表，后续行内编辑和切换规则使用当前会话状态。
    setRefRules(vm, row, commonParam.langValList);
  }

  return {
    ...result,
    remaining,
    remainingCount: remaining.length,
    remainingIds,
    childrenById: remainingChildrenById,
  };
}
