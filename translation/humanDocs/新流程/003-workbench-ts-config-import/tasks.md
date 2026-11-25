# 任务：工作台 TS 配置导入

**输入**：本目录的 `spec.md`、`plan.md`、`research.md`、`data-model.md`、`contracts/workbench-ts-config-import-ui.md` 与 `quickstart.md`

**规格接受与授权**：2026-11-25，用户要求开始执行计划；候选规格按已接受处理。正式实现故事为 `US-workbench-ts-config-import`。

**组织方式**：任务按规格中的 P1 用户故事排列。该功能仅有一个用户故事；不存在需要共享的新服务、API、数据库或项目基础设施。

## Phase 1：准备

**目的**：确认沿用现有前端项目和测试环境，不引入依赖或新项目配置。

- 本阶段无代码准备任务。现有 `translation/`、Vitest 和工作台测试目录已满足实施需要。

## Phase 2：基础能力

**目的**：为所有用户故事准备共享阻塞能力。

- 本阶段无独立基础设施任务。解析、控件和工作台接入均属于 US1，可在该故事内完成。

---

## Phase 3：用户故事 1 - 按 JSON 配置批量选择 TS 模块并导入新建词条（优先级：P1，MVP）

**目标**：工作台 TS 导入读取 JSON 配置，以 `link === "ts"` 项目的 `title` 作为完整模块名，只匹配 `${title}.ts` 或 `${title}_${code}.ts`，其中 `code` 精确来自 `/translate/getLanguage`；所有读取结果先在模态框预览，缺失项以表格展示；用户点击“确定”后只应用现存文件并提示遗漏，不自动提交导入。

**独立验收**：用有效 JSON 验证 TS 模块筛选和匹配预览、点击“确定”后批量选择；用含缺失项 JSON 验证表格、取消保留原选择、确定只选现有项并提示遗漏；确认非 TS 模式无入口，“新建”状态筛选保持原有行为。

### US1 测试

- [x] T001 [P] [US1] 在 `translation/tests/unit/views/workbench/utils/tsConfigImport.test.js` 增加配置归一化与匹配测试，覆盖数组/对象、仅 `link === "ts"`、非空 `title`、重复项、仅接受接口返回 code、`.ts` 结尾、`qt` 排除 `qta_en_US.ts` 等相似模块名、缺失项及无效输入；约束来源见 `data-model.md` 的 `配置模块项.languageDirectory`、`配置模块项.modulePrefix`、`languageCodes`、`modulePrefixes`、`matchedFiles` 和 `missingNames`。
- [x] T002 [P] [US1] 在 `translation/tests/unit/views/workbench/components/TsConfigImportButton.test.js` 增加控件交互测试，覆盖打开同一模态框、JSON 读取失败不提交选择、有缺失时取消不发更新、确定应用匹配项并提示遗漏、无缺失时仍须确认、窗口关闭后清空暂存结果；全部模块缺失时确认会发出空选择，并由工作台现有 TS 必填校验阻止空选择导入。
- [x] T003 [P] [US1] 在 `translation/tests/unit/views/workbench/importModal.test.js` 增加工作台集成测试，覆盖仅 TS 且选项加载完成时显示入口、非 TS 时不显示、确认后更新 `tsFile.tsFileValue`、不自动调用导入，以及“新建”筛选原行为保持。

### US1 实现

- [x] T004 [US1] 在 `translation/src/views/workbench/utils/tsConfigImport.js` 实现纯函数：归一化顶层数组或对象值；校验每项为对象；筛选 `link === "ts"`；校验 `title` 为非空字符串；按原顺序去重并计算完整模块名匹配的文件集合及缺失项。只匹配 `${title}.ts` 或 `${title}_${code}.ts`，其中 code 由调用方传入并来自 API，排除仅字符前缀相同的其他模块。字段约束以 `data-model.md` 为准。
- [x] T005 [US1] 在 `translation/src/views/workbench/components/TsConfigImportButton.vue` 实现 TS 专用 JSON 读取模态框；用户在模态框中选择 JSON 后预览匹配结果和缺失模块表格，只有点击“确定”才发出匹配项并提示遗漏，点击“取消”不更新选择；读取错误、结构错误、空 TS 配置和窗口关闭均不得遗留待确认状态。暂态字段约束见 `data-model.md`，交互按 `contracts/workbench-ts-config-import-ui.md`。
- [x] T006 [US1] 在 `translation/src/views/workbench/importModal.vue` 接入 `TsConfigImportButton`：仅 TS 模式显示，传递当前 `tsOptions`、工作台 `/translate/getLanguage` 响应 code 与 `tsFile.tsFileValue`；TS 文件和语种 code 均加载完成后启用；只在子控件确认后替换选择，不调用 `importEntryData`，不改变存在状态筛选。
- [x] T007 [US1] 按 `translation/humanDocs/新流程/003-workbench-ts-config-import/quickstart.md` 运行解析工具、控件和工作台集成聚焦测试，修复本故事引入的失败；三组测试共 48 项通过。
- [x] T008 [US1] 在仓库根目录按 `translation/package.json` 执行 `npm -C translation run review`，确认前端 import 检查通过。
- [x] T009 [US1] 按 `translation/humanDocs/新流程/003-workbench-ts-config-import/quickstart.md` 手工验收 TS 入口、配置匹配、缺失表格取消/确定、遗漏提示、无自动导入、非 TS 隐藏及“新建”筛选；该验收不点击实际“导入”。

**检查点**：T001-T006 完成后该用户故事可独立使用；T007-T009 完成后具备聚焦逻辑、机械和 UI 验收证据。

---

## Phase 4：收尾

**目的**：检查实现和验收材料与已接受规格一致。

- [x] T010 [P] 更新 `translation/humanDocs/新流程/003-workbench-ts-config-import/quickstart.md`，确保最终文件路径、聚焦测试命令和手工步骤与实现一致。
- [x] T011 核对 `translation/humanDocs/新流程/003-workbench-ts-config-import/spec.md`、`translation/humanDocs/新流程/003-workbench-ts-config-import/plan.md`、`translation/humanDocs/新流程/003-workbench-ts-config-import/data-model.md` 与 `translation/humanDocs/新流程/003-workbench-ts-config-import/contracts/workbench-ts-config-import-ui.md`，确认实现保留取消不改选择、不自动导入和非 TS 隔离约束。

---

## 依赖与执行顺序

### 阶段依赖

- **准备（Phase 1）**：不需执行；沿用现有前端项目。
- **基础能力（Phase 2）**：不需执行；没有共享基础设施或后端前置项。
- **US1（Phase 3）**：P1，是本功能全部 MVP 范围。
- **收尾（Phase 4）**：依赖 US1 实现和验收完成。

### 用户故事依赖

- **US1（P1）**：唯一用户故事，不依赖其他故事。

### US1 内部依赖

- T001 完成后实现 T004，先运行新增测试并确认预期失败，再完成实现。
- T002 完成后实现 T005，先运行控件测试并确认预期失败，再完成实现。
- T003 完成后实现 T006，先运行集成测试并确认预期失败，再完成接入。
- T001、T002 和 T003 可并行编写，各自修改不同测试文件。
- T005 依赖 T004 的解析与匹配工具；T006 依赖 T005 的控件事件契约。
- T007、T008、T009 在 T004-T006 完成后执行；涉及实际数据库写入时，本清单不授权跳过项目数据库检查点。
- T010 与 T011 在实现完成后进行；T010 可与 T011 并行。

### 并行机会

- 可并行：T001、T002、T003，分别修改三个独立测试文件。
- 可并行：实现完成后，T007 聚焦测试与 T008 前端 review 可分别运行；T009 手工 UI 验收不提交数据。
- 可并行：T010 验证指南更新与 T011 规格一致性检查。

---

## 实施策略

### MVP 优先

1. 完成 T001 与 T004，验证配置结构和文件名集合规则。
2. 完成 T002、T005，独立验证读取、缺失确认和取消语义。
3. 完成 T003、T006，接入工作台并验证存在状态行为不变。
4. 完成 T007-T009，分别取得聚焦测试、机械检查和不提交词条的 UI 验收证据。
5. 完成 T010-T011 后，按仓库 Normal 车道要求由实现工作创建/更新正式故事并记录证明状态。

### 逐步交付

该 MVP 对应唯一 P1 用户故事；不拆分为缺失确认或其他导入类型的独立交付。其他导入类型、路径转换、大小写不敏感匹配和实际导入自动触发均不在本批任务范围。

## 说明

- 任务描述中的 `[P]` 仅表示可在不同文件上并行，不代表必须使用子代理。
- `[US1]` 对应 `spec.md` 唯一用户故事。
- 本文件是待产品接受的实施任务清单；创建清单本身不等同于接受规格或授权开始实现。
- 不新增后端、API、数据库结构或依赖。
- T009 手工界面验收完成（2026-11-25）：登录态本地工作台任务为“源代码-qt(ts)”；TS 下“读取配置”位于“导入”左侧且同行，非 TS 下入口隐藏。使用含 `title=qt` 和缺失模块的 JSON 预览到 1 个 TS 匹配，缺失表格仅列测试前缀；点击取消后原 216 项选择保留。前一轮确认后只选中 `qt_en_US.ts` 并显示遗漏提示，没有自动导入；当前“存在状态”为“新建”。当前候选列表无 `qta...` 文件，无法直接做 UI 对照，`qta_en_US.ts` 排除由纯函数单测覆盖。T3 未能生成截图帧，本次记录以 DOM 状态与交互证据为准；未点击实际“导入”。

## Phase 5：语言后缀以 API code 为唯一来源

**目的**：移除语言码格式猜测，严格使用工作台现有 `/translate/getLanguage` 响应中的 `code`。

- [x] T012 [P] [US1] 更新 `translation/tests/unit/views/workbench/utils/tsConfigImport.test.js`、`translation/tests/unit/views/workbench/components/TsConfigImportButton.test.js`、`translation/tests/unit/views/workbench/importModal.test.js` 和 `translation/tests/unit/views/workbench/index.test.js`，覆盖 API code 白名单、未返回但格式相似的 code 不匹配、`title.ts` 保持可匹配、语种 code 未加载时禁用，以及工作台响应 code 向下传递。
- [x] T013 [US1] 更新 `translation/src/views/workbench/index.vue`、`translation/src/views/workbench/importModal.vue`、`translation/src/views/workbench/components/TsConfigImportButton.vue` 和 `translation/src/views/workbench/utils/tsConfigImport.js`，复用已缓存的 `/translate/getLanguage` 响应 code，按精确文件名匹配，不新增请求或自行推断 code 格式。
- [x] T014 [US1] 同步本规格、计划、数据模型、研究、UI 契约、验证指南和 Story 的匹配约定，并运行前端 review、聚焦测试与 Harness Story proof。
