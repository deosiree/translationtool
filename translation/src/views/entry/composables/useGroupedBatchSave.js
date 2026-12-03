import { message, notification } from "ant-design-vue";
import commonParam from "@/constants/commonParam.js";
import {
  isBlankTranslation,
  setCellError,
  setRefRules,
} from "@/utils/validationUtils.js";
import { copyFlatEntry } from "./batchEditGroups.js";
import {
  commitBatchEntries,
  getChangedSaveFields,
  validateTranslationFields,
} from "./useSaveFlow.js";

/**
 * 比较保存字段，沿用 null、undefined 和空串等值的规则。
 * @param {*} left 左侧字段值。
 * @param {*} right 右侧字段值。
 * @returns {boolean} 两侧是否保存等值。
 */
function isSameSaveValue(left, right) {
  return (left ?? "") === (right ?? "");
}

/**
 * 分开解析代表行自身补丁与子行收敛目标，并应用已保存的重试目标。
 * @param {Object} before 代表行持久化快照。
 * @param {Object} effective 代表行工作值与草稿合并后的结果。
 * @param {Object|undefined} retryTargets 上一轮尚未完成的目标字段值；存在空对象也表示处于重试。
 * @param {string[]} fields 当前允许保存的字段。
 * @returns {{representativePatch:Object,childTargets:Object}} 两种不同用途的字段目标。
 */
function resolveGroupIntent(before, effective, retryTargets, fields) {
  const changedFields = getChangedSaveFields(before, effective, fields);
  const representativePatch = Object.fromEntries(
    changedFields.map((field) => [field, effective[field]])
  );
  const translationFields = new Set(commonParam.langValList);
  const childTargets = { ...(retryTargets || {}) };

  if (!retryTargets) {
    for (const field of fields) {
      if (translationFields.has(field)) {
        if (!isBlankTranslation(effective[field])) childTargets[field] = effective[field];
      } else if (changedFields.includes(field)) {
        childTargets[field] = effective[field];
      }
    }
    return { representativePatch, childTargets };
  }

  for (const field of fields) {
    const value = effective[field];
    if (Object.prototype.hasOwnProperty.call(retryTargets, field)) {
      if (isSameSaveValue(value, retryTargets[field])) continue;
      if (
        isSameSaveValue(value, before?.[field]) ||
        (translationFields.has(field) && isBlankTranslation(value))
      ) {
        delete childTargets[field];
      } else {
        childTargets[field] = value;
      }
      continue;
    }

    if (
      changedFields.includes(field) &&
      !(translationFields.has(field) && isBlankTranslation(value))
    ) {
      childTargets[field] = value;
    }
  }

  return { representativePatch, childTargets };
}

/**
 * 从成员自己的持久化词条展开实际变化候选，避免共享非目标字段。
 * @param {Object} before 成员自己的持久化词条。
 * @param {Object} patch 本成员适用的字段目标。
 * @param {string} role 成员角色。
 * @returns {Object|null} 候选提交计划；无字段变化时返回 null。
 */
function createCandidate(before, patch, role) {
  const record = copyFlatEntry(before);
  const effective = { ...record, ...patch };
  const changedFields = getChangedSaveFields(record, effective, Object.keys(patch));
  if (!changedFields.length) return null;

  const actualPatch = Object.fromEntries(
    changedFields.map((field) => [field, effective[field]])
  );
  const translationFields = changedFields.includes("entry")
    ? commonParam.langValList
    : commonParam.langValList.filter((field) => changedFields.includes(field));

  return { id: record.id, record, effective, patch: actualPatch, changedFields, translationFields, role };
}

/**
 * 展开一组代表行与子行的逐 ID 保存候选。
 * @param {Object} row 当前代表行。
 * @param {Object[]} children 当前组的子行。
 * @param {Map} beforeById 全部成员的持久化快照索引。
 * @param {{representativePatch:Object,childTargets:Object}} intent 组级意图。
 * @returns {Object} 组计划及其成员候选。
 */
function expandGroup(row, children, beforeById, intent) {
  const representativeBefore = beforeById.get(row.id);
  const effectiveRepresentativePatch = {
    ...intent.childTargets,
    ...intent.representativePatch,
  };
  const representativeCandidate = createCandidate(
    representativeBefore,
    effectiveRepresentativePatch,
    "representative"
  );
  const childCandidates = children
    .map((child) => createCandidate(
      beforeById.get(child.id),
      intent.childTargets,
      "child"
    ))
    .filter(Boolean);
  const candidates = [representativeCandidate, ...childCandidates].filter(Boolean);

  return {
    row,
    children,
    intent,
    representativeCandidate,
    childCandidates,
    candidates,
    candidatesById: new Map(candidates.map((candidate) => [candidate.id, candidate])),
  };
}

/**
 * 校验组内候选；代表行失败时阻断本组的子行候选。
 * @param {Object} plan 已展开的组计划。
 * @param {Object} validationVm 校验配置，不含成员编辑草稿。
 * @returns {Object} 可提交候选、校验错误及代表行阻断状态。
 */
function validateGroup(plan, validationVm) {
  const validationErrorsById = new Map();
  const validCandidates = [];
  const failedCandidates = [];
  const validate = (candidate) => {
    const errors = validateTranslationFields(
      candidate.record,
      candidate.effective,
      candidate.translationFields,
      validationVm
    );
    if (Object.keys(errors).length) {
      validationErrorsById.set(candidate.id, errors);
      failedCandidates.push(candidate);
    } else {
      validCandidates.push(candidate);
    }
    return Object.keys(errors).length === 0;
  };

  const representativePassed = !plan.representativeCandidate ||
    validate(plan.representativeCandidate);
  if (!representativePassed) {
    return {
      ...plan,
      validationErrorsById,
      validCandidates: [],
      failedCandidates,
      blockedByRepresentative: true,
    };
  }

  for (const candidate of plan.childCandidates) validate(candidate);
  return {
    ...plan,
    validationErrorsById,
    validCandidates,
    failedCandidates,
    blockedByRepresentative: false,
  };
}

/**
 * 计算失败组中仍未完成的目标字段。
 * @param {Object} childTargets 当前组的收敛目标。
 * @param {Object[]} pendingRows 尚未确认成功的成员。
 * @param {Map} beforeById 持久化快照索引。
 * @returns {Object} 至少仍有一个成员未达到的目标字段值。
 */
function retainIncompleteTargets(childTargets, pendingRows, beforeById) {
  return Object.fromEntries(
    Object.entries(childTargets).filter(([field, target]) =>
      pendingRows.some(({ id }) =>
        !isSameSaveValue(beforeById.get(id)?.[field], target)
      )
    )
  );
}

/**
 * 根据校验和接口回执重建失败组、草稿、错误与稳定重试目标。
 * @param {Object[]} plans 已校验的组计划。
 * @param {Object[]} savedRecords 接口明确确认成功的成员。
 * @param {Map} beforeById 持久化快照索引。
 * @param {Map} retryTargetsById 上一轮重试目标状态。
 * @returns {Object} 下一轮工作表与需提交给会话状态的草稿/错误效果。
 */
function reconcileGroupsAfterSave(plans, savedRecords, beforeById, retryTargetsById) {
  const savedIds = new Set(savedRecords.map(({ id }) => id));
  const remaining = [];
  const childrenById = new Map();
  const nextRetryTargetsById = new Map();
  const clearedMemberIds = new Set();
  const cellErrorsById = new Map();
  const draftsById = new Map();

  for (const plan of plans) {
    const { row, children } = plan;
    if (!plan.candidates.length) {
      remaining.push(row);
      childrenById.set(row.id, children);
      if (retryTargetsById.has(row.id)) {
        nextRetryTargetsById.set(row.id, {});
        for (const member of [row, ...children]) clearedMemberIds.add(member.id);
      }
      continue;
    }

    if (plan.blockedByRepresentative) {
      remaining.push(row);
      childrenById.set(row.id, children);
      const targets = retainIncompleteTargets(
        plan.intent.childTargets,
        [row, ...children],
        beforeById
      );
      nextRetryTargetsById.set(row.id, targets);
      clearedMemberIds.add(row.id);
      const errors = plan.validationErrorsById.get(row.id);
      if (errors) cellErrorsById.set(row.id, errors);
      const candidate = plan.candidatesById.get(row.id);
      draftsById.set(row.id, {
        row,
        changes: { ...targets, ...(candidate?.patch || {}) },
      });
      continue;
    }

    for (const member of [row, ...children]) clearedMemberIds.add(member.id);
    const pendingIds = new Set(
      plan.candidates
        .filter(({ id }) => !savedIds.has(id))
        .map(({ id }) => id)
    );
    for (const [id, errors] of plan.validationErrorsById) {
      cellErrorsById.set(id, errors);
    }
    if (!pendingIds.size) continue;

    const pendingRows = [row, ...children]
      .filter(({ id }) => pendingIds.has(id))
      .map(({ id }) => copyFlatEntry(beforeById.get(id)));
    const [representative, ...failedChildren] = pendingRows;
    const targets = retainIncompleteTargets(
      plan.intent.childTargets,
      pendingRows,
      beforeById
    );
    const representativeCandidate = plan.candidatesById.get(representative.id);

    remaining.push(representative);
    childrenById.set(representative.id, failedChildren);
    nextRetryTargetsById.set(representative.id, targets);
    draftsById.set(representative.id, {
      row: representative,
      changes: { ...targets, ...(representativeCandidate?.patch || {}) },
    });
  }

  return {
    remaining,
    childrenById,
    retryTargetsById: nextRetryTargetsById,
    clearedMemberIds: [...clearedMemberIds],
    cellErrorsById,
    draftsById,
  };
}

/**
 * 将失败组共享草稿恢复到当前代表行。
 * @param {Object} vm 批量编辑会话。
 * @param {Object} row 当前代表行。
 * @param {Object} changes 仍需显示的代表目标字段。
 * @returns {void} 草稿和代表行规则已恢复。
 */
function restoreGroupDraft(vm, row, changes) {
  vm.editableData[row.id] = { ...row, ...changes };
  setRefRules(vm, row, commonParam.langValList);
}

/**
 * 将代表行意图展开为独立成员候选，逐成员校验、提交并重建失败组。
 * @param {Object} vm 批量编辑会话，dataSource 只含顶层工作行。
 * @param {Map} childrenById 代表行 ID 到子工作行的映射。
 * @param {Map} retryTargetsById 代表行 ID 到上一轮未完成目标字段值的映射。
 * @param {Object} options 共用保存选项，snapshot 是最新已持久化的原词条列表。
 * @returns {Promise<Object>} 逐 ID 保存结果、剩余分组及重试目标。
 */
export async function runGroupedBatchSave(
  vm,
  childrenById,
  retryTargetsById = new Map(),
  options = {}
) {
  const fields = vm.fieldsNeedSave || commonParam.langValList;
  const beforeById = new Map((options.snapshot || []).map((row) => [row.id, row]));
  const plans = vm.dataSource.map((row) => {
    const effective = { ...row, ...vm.editableData[row.id] };
    const previousTargets = retryTargetsById.has(row.id)
      ? retryTargetsById.get(row.id)
      : undefined;
    const intent = resolveGroupIntent(
      beforeById.get(row.id),
      effective,
      previousTargets,
      fields
    );
    return expandGroup(
      row,
      childrenById.get(row.id) || [],
      beforeById,
      intent
    );
  });
  const validationVm = { ...vm, editableData: {} };
  const validatedPlans = plans.map((plan) => validateGroup(plan, validationVm));
  const validCandidates = validatedPlans.flatMap(({ validCandidates: rows }) => rows);
  const validationFailedCount = validatedPlans.reduce(
    (count, plan) => count + plan.failedCandidates.length,
    0
  );

  if (validationFailedCount) {
    notification.error({
      message: "存在未通过校验的译文",
      description: "未通过项已保留编辑态并标红；有效变更按成员保存。",
      duration: 0,
    });
  }

  const commitResult = await commitBatchEntries(
    validCandidates.map(({ effective }) => effective),
    { notes: options.notes }
  );
  const savedRecords = commitResult.savedRecords;
  const failedCount = commitResult.failedRecords.length;
  if (commitResult.error) {
    notification.error({
      message: "保存失败",
      description: commitResult.error?.message || String(commitResult.error),
      duration: 0,
    });
  } else {
    for (const record of commitResult.failedRecords) {
      notification.error({
        message: `词条保存失败（id=${record.id}）`,
        description: commitResult.failureReasons.get(record.id) || "落库失败",
        duration: 0,
      });
    }
  }

  if (failedCount) message.error(`有 ${failedCount} 条词条保存失败，已保留在列表中。`);
  if (savedRecords.length) message.success(`已保存 ${savedRecords.length} 条词条。`);
  if (!validCandidates.length) {
    message.info(
      validationFailedCount ? "没有可保存的有效改动。" : "没有需要保存的改动。"
    );
  }

  const nextState = reconcileGroupsAfterSave(
    validatedPlans,
    savedRecords,
    beforeById,
    retryTargetsById
  );
  for (const id of nextState.clearedMemberIds) {
    delete vm.editableData[id];
    delete vm.rules[id];
    delete vm.cellErrors[id];
  }
  for (const [id, errors] of nextState.cellErrorsById) {
    for (const [field, text] of Object.entries(errors)) {
      setCellError(vm, id, field, text);
    }
  }
  for (const draft of nextState.draftsById.values()) {
    restoreGroupDraft(vm, draft.row, draft.changes);
  }

  const remainingIds = nextState.remaining.flatMap(({ id }) => [
    id,
    ...(nextState.childrenById.get(id) || []).map((child) => child.id),
  ]);
  return {
    allPassed: validationFailedCount === 0,
    savedRecords,
    failedCount,
    validationFailedCount,
    remaining: nextState.remaining,
    remainingCount: nextState.remaining.length,
    remainingIds,
    childrenById: nextState.childrenById,
    retryTargetsById: nextState.retryTargetsById,
  };
}
