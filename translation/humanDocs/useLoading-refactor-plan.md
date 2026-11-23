# useLoading 重构交接文档：全局单一计数 loading

> 用途：把"工作台 loading 统一为全局单一引用计数 hook"的当前进度与完整实施计划交接给实现 agent。
> 仓库：`translation/`（Vue 3 + Options API），工作台四阶段弹窗 + archiveModal + index。
> 日期：2026-08-18 规划完成，待实现。

---

## 1. 背景与目标

现有 `src/composables/useLoading.js`（v1）是"布尔单例防重入 + table/button 双通道 + vm 同步（`vm.loading`/`vm.saveLoading`）"，经评审存在两个问题：

1. **布尔单例把合法嵌套任务短路**：已有任务在跑时 `beginLoading` 返回 false 拒绝新任务（如"保存中触发规则变更复检"会被跳过，之前不得不用"把复检挪到 endLoading 之后"规避）。
2. **不够纯粹**：hook 内硬编码 `table`/`button` 两个 UI 通道、并用 `vm`（`this`）同步组件字段，把"状态管理"和"UI 绑定"耦合。

**目标**：
- hook = **全局唯一引用计数**（无 key、无 vm、无 UI 硬编码）；
- 业务层**零 loading 变量**（删除各组件 `data` 里的 `loading` / `saveLoading` / `importBtnLoading` / `templateLoading` / `preTranslateOkLoading`）；
- **保留原有表格/按钮局部遮罩**（不挂全局 Loading 组件、不引入全屏遮罩、不改 App.vue），所有遮罩绑定 hook 的同一个 `loading` 值；
- 模板**直接绑 hook 的值**（组件加 `setup()` 返回），不定义新变量、不用 computed。

---

## 2. 当前进度（已完成）

- [x] 现状盘点：工作台 6 个组件的 loading 变量与使用点（约 66 处赋值）：
  | 组件 | 赋值点 | loading 变量 |
  | --- | --- | --- |
  | `translateModal.vue` | 14 | `loading`、`saveLoading`、`preTranslateOkLoading` |
  | `importModal.vue` | 31 | `loading`、`saveLoading`、`importBtnLoading`、`templateLoading` |
  | `examineModal.vue` | 3 | `loading`、`saveLoading` |
  | `examineTranslateModal.vue` | 3 | `loading`、`saveLoading` |
  | `archiveModal.vue` | 9 | `loading`、`saveLoading` |
  | `workbench/index.vue` | 6 | `loading` |
- [x] 设计评估结论（已与用户确认）：
  1. **计数法（引用计数）合理**：业界标准（axios 全局 loading 拦截器 `requestCount++/--`），解决嵌套任务被布尔单例短路的问题；
  2. **纯粹性合理**：移除 vm 与 table/button 硬编码；
  3. 用户确认：**保留局部遮罩**、**不挂全局 Loading 组件**（项目已有 `src/components/Loading/index.vue` 全屏遮罩组件，但**不使用**）、**全局单一状态**、**无 key**、**不用 computed/不定义新变量**（反对 `tableBusy` 这类命名）。
- [x] 现状代码基线：`src/composables/useLoading.js`（v1，将被 v2 整体替换）；`validationUtils.js` 中 `saveEdit` / `revalidateLoaded` / `verifyArray_workbench_page` 已用 v1 的 `begin/endLoading` / `withLoading`（v2 需同步迁移）；四个弹窗 handleOK/saveEntrys 已用 v1 的 `begin/endLoading`（v2 需同步迁移）。

---

## 3. 最终方案（v2 设计）

### 3.1 hook：`src/composables/useLoading.js`（整体重写）

```js
import { ref, computed } from "vue";

// 全局唯一引用计数（本项目模态框互斥，一次只操作一个弹窗，单例即可）
const pending = ref(0);

/** 全局是否正在 loading（只读响应式，供模板/组件绑定） */
export const loading = computed(() => pending.value > 0);

/** 开始一个 loading 任务：计数 +1 */
export function startLoading() {
  pending.value++;
}

/** 结束一个 loading 任务：计数 -1（不低于 0），归 0 才表示无任务 */
export function endLoading() {
  if (pending.value > 0) pending.value--;
}

/** 同步读取是否正在 loading（响应式，可在 computed/setup 绑定中使用） */
export function isLoading() {
  return pending.value > 0;
}

/** 兜底复位（防止计数泄漏导致遮罩卡死，通常仅调试/异常恢复用） */
export function resetLoading() {
  pending.value = 0;
}

/** 包裹异步任务：start → task → finally end（保证计数不泄漏） */
export async function withLoading(task) {
  startLoading();
  try {
    return await task();
  } finally {
    endLoading();
  }
}
```

- 无 key、无 vm、无 UI 硬编码；
- JSDoc 说明：本项目 loading 即局部遮罩（表格/按钮），模态框互斥 → 全局单例计数、归 0 才恢复。

### 3.2 模板绑定（组件侧）

每个组件加 `setup()` 返回 hook 的 `loading`，模板直接用（不定义新变量、不用 computed）：

```js
import { loading } from "@/composables/useLoading";
export default {
  setup() {
    return { loading };
  },
  // 其余 data/methods/computed 保持 Options API 写法
};
```

模板：`:loading="loading"`、`:okLoading="loading"`、导入/模板下载/预翻译按钮 `:loading="loading"`。
（注意：组件 `data` 中原有的 `loading` 字段必须删除，避免与 setup 返回同名冲突。）

### 3.3 业务层（组件方法）

所有 `this.loading = true/false`、`this.saveLoading = ...` 等赋值替换为：

```js
import { startLoading, endLoading, withLoading } from "@/composables/useLoading";
// this.loading = true      →  startLoading()
// this.loading = false     →  endLoading()
// 批量/流程操作            →  withLoading(async () => { ... })
```

---

## 4. 实施计划（供实现 agent 按序执行）

### Phase 1：重写 useLoading.js + 单测
- [ ] 按 3.1 重写 `src/composables/useLoading.js`；
- [ ] 重写 `tests/unit/composables/useLoading.test.js`：
  - `loading` 响应式（start 后 true、end 归 0 后 false）；
  - 计数增减与叠加（两次 start → 一次 end 仍 true）；
  - `endLoading` 不低于 0；
  - `resetLoading` 兜底；
  - `withLoading` 正常返回/异常 finally 复位。

### Phase 2：validationUtils.js 迁移
- [ ] `saveEdit`：校验+commit 段用 `withLoading(async () => { ... })` 包裹（保留返回 true/false 语义；防重入靠遮罩，不再有短路 return）；
- [ ] `revalidateLoaded`：整体用 `withLoading(async () => { ... })` 包裹；
- [ ] `verifyArray_workbench_page`：用 `withLoading(() => verifyArray_workbench(...))` 包裹；
- [ ] import 改为 `import { withLoading } from "@/composables/useLoading";`（删除 `beginLoading`/`endLoading` import）。

### Phase 3：工作台六组件迁移
每个组件按 3.2/3.3 处理：
- [ ] `translateModal.vue`（14 处：查询/刷新、handleOK、行内 saveEdit 已走公共函数、预翻译按钮）
- [ ] `importModal.vue`（31 处：查询/刷新、saveEntrys、导入按钮 `importBtnLoading`、模板下载按钮 `templateLoading`、`closeLoading` 回调）
- [ ] `examineModal.vue`（3 处：getTaskEntry、handleOK）
- [ ] `examineTranslateModal.vue`（3 处：getTaskEntry、handleOK）
- [ ] `archiveModal.vue`（9 处）
- [ ] `workbench/index.vue`（6 处）

共性要求：
- 加 `setup() { return { loading } }`；
- 模板 `:loading` / `:okLoading` / 按钮 `:loading` 全部绑 `loading`；
- 删除 `data` 中 5 个 loading 字段；
- 所有赋值点替换为 `startLoading()` / `endLoading()`，**成功/失败/`finally` 全路径保证成对**；
- `importModal` 的保存后复检保持"计数归 0 后独立开启"的现有时序（先 `endLoading()` 再 `revalidateLoaded` 的 `withLoading`）。

### Phase 4：测试更新
- [ ] `validationUtils.test.js`：loading 断言改为 `isLoading()` / hook `loading` 前后状态（删除对 `vm.loading` 旧字段的依赖）；
- [ ] 弹窗测试（`translateModal`/`importModal`/`examineModal`/`examineTranslateModal`/`archiveModal`）：查询/保存期间 `isLoading()` 断言、模板遮罩渲染断言；
- [ ] 补 setup 返回 `loading` 后的模板绑定用例。

### Phase 5：全量验证
- [ ] `npx vitest run` 全量通过（当前基线 68 文件 / 592 用例全绿）；
- [ ] 审查所有 `startLoading`/`endLoading` 成对（无计数残留）；
- [ ] 手工核对：查询、行内 ✓、批量保存、规则变更复检、翻页、导入、模板下载、预翻译——对应表格/按钮遮罩按预期显示/隐藏。

---

## 5. 关键注意与风险

1. **成对性**：约 66 处赋值点，`start/end` 必须成对（尤其异步 `then/catch/finally` 与提前 return 路径），遗漏会导致遮罩卡死；`resetLoading()` 作兜底。
2. **UI 效果变化**：任何 loading 操作都会让**当前弹窗/页面的表格与相关按钮遮罩同时显示**（全局单一状态）。模态框互斥前提下同一时刻只有一个操作，视觉一致；实现前请确认该效果可接受。
3. **不引入全局 Loading 组件**：`src/components/Loading/index.vue`（全屏遮罩 + loadingCount）保持现状，不挂载、不改。
4. **`importModal` 特殊点**：`handleOK` 中曾有一段"`this.saveEntrys(); this.saveLoading = false;`"残渣（已删除）；`insertOrUpdateEntrys` 内的重复 `this.loading = true`（已删除）；保存后复检在 `finally`（endLoading 后）执行——迁移时保持这些既有修正。
5. **非工作台模块**（词条管理/术语库/文件管理）本次不迁移；后续接入方式相同（无 key/无绑定，成本低）。
6. 新文件 `useLoading.js` 与 `useLoading.test.js` 当前为未跟踪状态，提交时需 `git add`；工作区含大量既有 Workbench 重构暂存改动，勿混入提交。

---

## 6. 验证基线

- 全量测试：`cd translation && npx vitest run`（68 文件 / 592 用例全绿）；
- 相关测试文件：`tests/unit/composables/useLoading.test.js`、`tests/unit/utils/validationUtils.test.js`、`tests/unit/views/workbench/*.test.js`。
