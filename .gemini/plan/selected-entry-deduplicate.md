# 已选词条批量编辑去重：Issue 与 HITL-1 计划

> 状态：HITL-2 `awaiting_review`，等待人工审查  
> 日期：2026-11-30  
> 本文件记录需求、实施与验证计划。[Issue #8](https://github.com/deosiree/translationtool/issues/8) 已创建；实现分支 `feat/issue-8-batch-edit-deduplicate` 基于 `origin/develop@421685049e89c11bf57e4db2cbd4032b86cf9e8e`。

## 1. MVP 方案与目标

在“词条管理 → 已选词条 → 编辑”的批量编辑表中新增可选去重模式。默认仍显示全部原始词条；用户主动选择重复字段并开启去重后，以树形父子行显示重复组，只编辑代表行，并在保存时将代表行实际修改的字段按各自 ID 同步到组内所有成员。去重与取消去重互斥显示，位于“预翻译”左侧。

**推荐实现方向：**复用文件管理现有去重字段选择弹窗和已有分组 API，保留组员 ID 关系；仅在前端增加树形展示、代表行编辑与按 ID 保存映射。不新增 API、数据库字段或 Java/Python 后端实现。

**可选增强（不纳入 MVP）：**记忆上次所选去重列、记忆去重模式、跨会话保留未完成分组编辑。默认不持久化这些设置，以符合“默认不去重”并避免意外带入旧状态。

## 2. 用户已确认的需求

1. 批量编辑打开时默认不去重，显示全部已选词条。
2. 点击“去重”后打开词条管理现有的去重字段选择模态框；按所选字段组合分组。
3. 去重和取消去重按钮互斥，位于“预翻译”左侧；普通模式仅显示“去重”，去重模式仅显示“取消去重”。
4. 仅去重开启时，表格序号列出现展开/收起小箭头；不新增行勾选框。展开后子行代表重复词条，子行灰显、只读；代表行保持可编辑，双击子行不能进入编辑。
5. 手工编辑代表行后，保存时将实际修改的字段值同步到该组所有原词条，按每个成员自己的 ID 保存。
6. 去重开启后，“预翻译”只提交代表行，避免重复调用；翻译结果作为该组本次编辑内容，保存时同步到组内所有原词条。
7. 去重开启时点击“不编辑此词条”会将代表行及其全部子行从本次编辑工作表移除；不删除原始已选词条。
8. 取消去重时先提示用户。确认后还原全部原始行并丢弃去重模式下所有尚未保存的改动；取消提示则保持去重模式和当前内容。

## 3. 证据、现状与边界

### 代码与产品证据

- 已选词条外层与编辑弹窗分别位于 [`createVersionModal/index.vue`](file:///F:/Documents/Repertory/k3code/translationtool/translation/src/views/entry/createVersionModal/index.vue) 和 [`BatchEditModal.vue`](file:///F:/Documents/Repertory/k3code/translationtool/translation/src/views/entry/createVersionModal/BatchEditModal.vue)。当前编辑表为扁平数据源，支持关键字过滤、分页、逐行编辑、预翻译、失败项保留和逐行更新。
- 编辑预翻译由 [`usePreTranslateEdit.js`](file:///F:/Documents/Repertory/k3code/translationtool/translation/src/views/entry/composables/usePreTranslateEdit.js) 编排；保存主流程在 [`useSaveFlow.js`](file:///F:/Documents/Repertory/k3code/translationtool/translation/src/views/entry/composables/useSaveFlow.js)，按 ID 归类成功/失败。
- 文件管理去重字段弹窗是 [`selectCols.vue`](file:///F:/Documents/Repertory/k3code/translationtool/translation/src/views/fileManage/selectCols.vue)，现由 [`filterExcel.vue`](file:///F:/Documents/Repertory/k3code/translationtool/translation/src/views/fileManage/filterExcel.vue) 调用并继续导出去重结果。
- 已有前端 API [`entryManage.js`](file:///F:/Documents/Repertory/k3code/translationtool/translation/src/http/api/entryManage.js) 的 `exportDeduplicatedData` 调用 `/entryInfo/makeGroupForEntryInfos`。遗留 Java 实现已返回代表行及其 `children` 和 ID 关系；本需求只复用既有服务，不计划改 Java。
- 已选词条批量编辑契约见 [`selected-entry-batch-edit.md`](file:///F:/Documents/Repertory/k3code/translationtool/translation/docs/product/selected-entry-batch-edit.md)。对应测试集中在 [`createVersionModal.preTranslate.test.js`](file:///F:/Documents/Repertory/k3code/translationtool/translation/tests/unit/views/entry/createVersionModal.preTranslate.test.js)。
- [`TEST_MATRIX.md`](file:///F:/Documents/Repertory/k3code/translationtool/translation/docs/TEST_MATRIX.md) 与 [`QUALITY_LOOP.md`](file:///F:/Documents/Repertory/k3code/translationtool/translation/docs/QUALITY_LOOP.md) 要求：触及前端必须跑 `npm -C translation run review`；有行为逻辑须有针对性测试；跨多步 UI 操作需做 UI 主路径验证。

### 仓库与 Issue 检查

- 诊断分支：`feat/issue-6-pnpm-ci`；基线 commit：`0f9828ff8073b68235bf6a20ee49e74356898f4f`；工作树检查时无未提交改动。
- 仓库默认分支：`develop`（远端读回）。
- 现有开放 Issue #2 是“已选词条编辑模态框支持本地批量检查译文”，与本需求相邻但目标不同，不建议复用。查询没有发现标题高度匹配的已有 Issue。

### 分类与风险

- 类型：用户可见前端能力改进；`module=frontend`、`backend=none`（复用既有 API，不改后端）。
- 车道：`normal`。改变已实现 UI 行为，并涉及 UI/分组数据与批量保存的弱证明面；计划用单测与 UI 主路径测试加强。
- 范围：`translation/`。不新增/修改 API 契约、数据库、Java 或 Python 代码；不改文件管理导出去重语义。

## 4. 公理设计分析

### 证据区分

- **用户已确认：**第 2 节列出的行为，尤其是默认不开、子行只读灰显、序号列箭头、只翻译代表行、逐 ID 同步保存，以及取消去重丢弃未保存改动。
- **源码已证明：**现有去重 API 返回父子 ID 关系；批量编辑当前以扁平行作为编辑/预翻译/保存单位；已有保存逻辑支持按 ID 处理部分成功。
- **实施推断：**需要保留原始扁平行快照与分组展示数据之间的映射，不能把后端返回的嵌套 `children` 直接当作一条普通待保存记录，否则组员更新和部分失败恢复无法可靠追踪。

### FR / DP

| 编号 | 功能需求（FR） | 设计参数（DP） |
| --- | --- | --- |
| FR1 | 打开编辑时全部原始行可见，默认不去重。 | DP1：批量编辑会话维护显式去重开关与未分组原始数据快照。 |
| FR2 | 可选择字段组合并将重复记录以树形组展示；序号列箭头只在去重模式显示，子行灰显只读。 | DP2：复用字段选择弹窗与现有分组 API，保持成员 ID 关系；DP3：在批量编辑表中实现按模式启用的树形渲染与子行状态。 |
| FR3 | 只允许编辑代表行；预翻译只请求代表行。 | DP4：将代表行作为唯一编辑/预翻译入口，子行不绑定编辑或预翻译动作。 |
| FR4 | 保存代表行修改时，将修改字段值按成员各自 ID 同步到整组原始记录。 | DP5：分离展示分组与保存记录，生成逐 ID 更新 payload，并沿用现有部分成功/失败跟踪。 |
| FR5 | 去重模式移除行时整组退出本次编辑；取消去重确认后还原所有原始行并丢弃未保存去重改动。 | DP6：整组移除；取消确认后从原始快照重新初始化编辑数据与校验状态。 |

### 设计矩阵

行是 DP，列是 FR；`X` 表示有关联，`?` 表示实现前需由代码测试确认，空白表示当前未发现直接影响。

| DP \ FR | FR1 | FR2 | FR3 | FR4 | FR5 |
| --- | --- | --- | --- | --- | --- |
| DP1 会话开关与原始快照 | X |  |  |  | X |
| DP2 字段选择与现有分组 API |  | X |  |  |  |
| DP3 树形展示与子行只读 |  | X | X |  |  |
| DP4 代表行编辑/预翻译入口 |  |  | X | X |  |
| DP5 按 ID 扩展保存与失败追踪 |  |  |  | X |  |
| DP6 整组移除与取消重置 |  |  |  |  | X |

### 结构与信息量判断

- 此矩阵为 **6 个 DP × 5 个 FR 的非方阵**，因此不宣称完整无耦合或三角解耦；DP3/DP4/DP5 围绕同一组映射协作，树形展示、编辑入口和 ID 级保存属于同一纵切面，应作为一个集成阶段实施和验证。
- 候选方案比较：复用已有分组 API 能延续文件管理定义并取得真实成员 ID；在前端另写分组算法虽可避免调用服务，但会形成第二套重复判断规则，可能与现有 API 不一致。因此推荐复用既有 API。若该 API 对词条管理当前数据形状/容量不适用，应暂停并回到 HITL，而不是静默加 Java 改动。
- 信息公理：没有各 FR 的成功概率、设计范围或系统范围数据，**无法量化信息量**；不估造概率或收益数字。

## 5. Issue 草稿（待 HITL-1 批准后创建/更新）

**标题：**`[改进] 已选词条批量编辑支持去重并同步编辑重复组`

### 背景与当前问题

词条管理中经常一次勾选出重复词条；需要对重复词条做相同翻译改动。当前“已选词条 → 编辑”按每条原始记录分别显示、编辑和预翻译，导致重复操作与重复预翻译。

### 目标结果

在批量编辑中提供可选去重模式，以字段组合确定重复组。用户只编辑/预翻译每组代表行；保存时把代表行发生变化的字段按各成员 ID 同步到整组原词条，减少重复操作且不丢成员记录。

### 范围

- 包含：默认非去重、复用字段选择弹窗/现有分组 API、序号列展开箭头、灰显只读子行、代表行编辑与预翻译、组员逐 ID 保存、整组移出编辑、取消去重确认和未保存改动丢弃。
- 不包含：新增后端接口或字段、Java/Python 修改、数据库变更、文件管理导出去重行为变化、记忆上次选择或跨会话保存编辑状态。

### 代码依据与分支

- 依据仓库：`deosiree/translationtool`
- 诊断分支：`feat/issue-6-pnpm-ci`
- 基线 commit SHA：`0f9828ff8073b68235bf6a20ee49e74356898f4f`
- 预期实现/PR 目标分支：`develop`

### 验收条件

- [ ] 每次进入批量编辑均默认显示全部原始行，只出现“去重”按钮；点击后打开已有字段选择模态框。
- [ ] 字段选择成功后仅显示去重代表行；序号列出现展开箭头；展开子行灰显且不可编辑；代表行可编辑。
- [ ] 取消字段选择或分组失败时，仍保留原始完整列表，不进入半完成去重态。
- [ ] 去重模式下双击/编辑/预翻译只作用于代表行；预翻译请求中每组只包含一条代表记录。
- [ ] 保存时只传播代表行本次实际变化的字段，其他字段保留每个成员原值；为组内所有成员生成各自 ID 的更新记录。
- [ ] 更新部分成功时，失败成员及其待保存内容可定位、可重试；不因组员失败而错误丢失该成员。
- [ ] 去重模式点击“不编辑此词条”会从编辑工作表中移除整组，但不修改/删除外层已选原始词条。
- [ ] 取消去重提示显示后，选择“否”不改变当前分组或草稿；选择“是”还原全部原始行且丢弃去重后所有未保存改动。
- [ ] 文件管理现有去重导出仍能选择列、调用原流程并导出，不受弹窗复用影响。

### 依赖与风险

- 依赖现有 `/entryInfo/makeGroupForEntryInfos` 的响应结构和批量更新接口的逐 ID 结果。
- 重点风险：树形父子结构与现有扁平保存状态的边界、同组部分保存失败后的重试、取消去重时清除预翻译草稿/校验错误、文件管理复用回归。
- 不允许为满足本需求而默认改 Java；发现现有 API 不适配时回 HITL-1。

## 6. 实施计划与每阶段测试

### 阶段 1：复用字段选择与分组结果

- 预计改动：`selectCols.vue`（在不改变文件管理默认行为的前提下支持词条编辑场景）；`BatchEditModal.vue`（去重开关、字段选择、原始/分组快照）；必要时复用 `entryManage.js` 现有 API，不新增请求契约。
- 测试：组件单测覆盖默认扁平态、选列后建立组、取消弹窗/接口失败保留完整原数据、按钮互斥；文件管理去重导出相关单测回归。

### 阶段 2：代表行与只读子行 UI

- 预计改动：`BatchEditModal.vue` 表格列/插槽和样式；仅去重状态在序号列显示展开箭头；控制子行编辑、双击和行内操作。
- 测试：组件单测验证箭头只在去重时出现且位于序号列、子行展开与灰显、子行没有编辑入口、代表行能编辑、折叠/关键字/分页不会破坏父子关系。

### 阶段 3：代表行预翻译与按 ID 传播保存

- 预计改动：`usePreTranslateEdit.js`、`useSaveFlow.js` 与 `BatchEditModal.vue` 的最小必要边界；外层 [`index.vue`](file:///F:/Documents/Repertory/k3code/translationtool/translation/src/views/entry/createVersionModal/index.vue) 合并成功的所有成员回已选数据。
- 测试：用多个重复组验证每组仅请求代表行；成功保存时为所有成员按原 ID 生成 payload、只传播已修改字段；混合成功/失败时失败成员可重试且成功成员状态正确；预翻译结果也按用户确认的组策略同步。

### 阶段 4：取消、整组移除与回归验收

- 预计改动：`BatchEditModal.vue` 的取消确认、快照恢复和组级移除；更新批量编辑产品契约/故事材料，记录测试结果。
- 测试：分别验证取消二次确认的“否/是”、丢弃去重草稿、还原全部原始行、组级移除不影响外层选择；跑针对性 Vitest、`npm -C translation run review`，环境可用时手工走真实 UI 主路径并验证文件管理去重导出回归。

> 每阶段先写/补相应失败测试，再实现该阶段行为。触及 `translation/` 的最终 L0 必须执行 `npm -C translation run review`；验证命令以实际环境和项目脚本为准，不提前声称通过。

## 7. HITL-1 动作授权清单

用户已授权推进 Issue、分支、实现、验证、推送和创建 PR，由表格/选列、保存/预翻译两路并行，主线程集成后交独立审查。PR 目标为 `develop`，合并需在 HITL-2 另行授权。

## 8. 当前停止点

- 已创建 [PR #9](https://github.com/deosiree/translationtool/pull/9)。远端读回：目标 `develop`，提交 `a5820e0657a2242bbb53374eaaab8eae9d90d73e`；[Issue #8](https://github.com/deosiree/translationtool/issues/8) 仍开放，已识别 `Closes #8` 关联。
- 独立审查指出切换去重会静默丢弃子行草稿；修复后通过复核，未发现新阻断。验证命令、结果与未运行项见 [故事验证记录](../../translation/docs/stories/US-selected-entry-batch-edit-deduplicate.md)。
- 当前停在 HITL-2，等待人工审查。远端读回时前端构建和 Docker 镜像 CI 尚未结束。

## 9. Issue #14：聚合批量保存收敛与稳定重试

### 产品契约增补（HITL-1 已确认）

- 代表行自身只保存相对本会话持久化基线实际变化的字段。
- 子行按代表行当前非空译文收敛，即使代表行没有修改该译文；已等值成员跳过。
- `null`、`undefined`、空字符串和纯空白均按 `isBlankTranslation` 视为空值，不传播到子行。代表行主动清空时可保存代表行自身的清空，子行保留各自译文。
- 代表行未修改的 `entry` 不传播；明确修改 `entry` 时沿用既有可保存字段范围。
- 各成员以自己的持久化词条构造逐 ID payload，并按自己的原文、长度和启用规则校验。仅明确成功 ID 移出；失败、异常和响应遗漏成员保留重试。
- 部分失败后保留仍未完成的目标值。换代表后未编辑直接重试，不把新代表其他已有非空译文扩成目标；代表行明确修改的字段可更新或增加目标。

### 实现范围

- 依据仓库：`deosiree/translationtool`，诊断基线 `develop@8ffc50a299c2af3dd0675f5a42aa8a0abc5ad290`。
- Issue：[Issue #14：聚合批量保存按非空代表译文收敛子行](https://github.com/deosiree/translationtool/issues/14)；实现分支 `feat/issue-14-grouped-save-converge`，PR 目标 `develop`。
- 仅改前端聚合保存、相邻批量保存提交原语、回归测试和本计划记录；不改 API、数据库或后端，不覆盖后端并发语义，不重写整个模态框状态系统。

### 验收与停止点

- [x] 覆盖代表行未改仍同步非空译文、空值保留、代表主动清空、未改原文不传播及成员底板字段保留。
- [x] 覆盖成员自身校验、逐 ID 部分成功、响应遗漏、异常保留、等值跳过和无有效候选零请求。
- [x] 覆盖换代表后不编辑重试保持目标集合，以及新代表显式修改译文后只向剩余成员扩展该目标。
- [x] 聚焦与全量 Vitest、`npm -C translation run review`、`pnpm -C translation build` 及独立 diff 审查均有真实结果。
- [x] 已推送并创建关联 #14 的 PR，停在 HITL-2；本地真实 UI 验收留给用户审查阶段。

### 验证结果与当前状态

- 聚焦 Vitest：`useGroupedBatchSave.test.js`、`usePreTranslateEdit.test.js`、`createVersionModal.preTranslate.test.js`、`BatchEditTable.test.js` 共 70 项通过。
- 全量 Vitest：100 个文件、1122 项通过。`npm -C translation run review`：扫描 257 个文件，通过。`pnpm -C translation build`：通过，带 Browserslist、Node 弃用和资源体积提示。
- 受影响 JS 文件 ESLint：无错误、无警告。全仓 `translation lint` 运行但失败（35 errors、932 warnings）；批量编辑模态框的 `_pendingOk` 保留键错误在基线已存在。
- 最终独立只读 diff 审查未发现 Critical/Major；建议的零候选陈旧错误已修复并复核。
- 提交：`125cd926a778d98edbc73f23b21d2b8bf3d86e41`。PR：[ #15：聚合批量保存按非空代表译文收敛子行](https://github.com/deosiree/translationtool/pull/15)，目标 `develop`，`Closes #14`。PR 已开放；创建后读回时 CI 检查仍在运行。
- 用户本地 UI / 浏览器实测：`not-run`，等待 HITL-2 人工审查。
