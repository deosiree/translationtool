# 工作台 TS 配置导入实施计划

**功能分支**：`003-workbench-ts-config-import`（计划建议名；未创建，当前 Git 分支为 `develop`）

**日期**：2026-11-24

**规格**：[spec.md](spec.md)

**规划状态**：规格已由用户接受，故事 `US-workbench-ts-config-import` 已创建；实现与自动验证完成，手工界面验收待完成。

**输入**：工作台 TS 导入读取 JSON 配置，仅处理 `link === "ts"` 的配置项；`title` 是不含语言后缀和 `.ts` 的完整模块名。候选文件须为 `${title}.ts` 或 `${title}_${code}.ts`，且 `code` 必须精确来自 `/translate/getLanguage` 响应；不得仅因文件名以 `title` 开头或后缀外形相似就匹配；缺失模块在同一模态框中预览并确认。

## 摘要

在工作台 TS 文件选择旁增加“读取配置”入口。复用工作台已加载的 `/translate/getLanguage` 响应 `data.list[].code` 作为唯一语种后缀来源。用户选择本地 JSON 后，系统将 `link === "ts"` 配置项中的 `title` 作为完整模块名，仅匹配 `${title}.ts` 或 `${title}_${code}.ts`；不推断语言码格式，不做大小写或分隔符转换。读取结果在同一模态框预览，点击“确定”后只应用匹配文件并提示遗漏项；取消时保留原选择。该流程不触发词条导入，不改变“新建”存在状态筛选。

沿用 `configAnalysisButton.vue` 的 JSON 数组/对象值解析和配置字段语义；为工作台新增 TS 专用控件，并把配置归一化、筛选、匹配和去重放到可单测的纯函数模块。无需后端、API、数据库或持久化变更。

## 技术上下文

**语言/版本**：JavaScript（ES2021）与 Vue 3 单文件组件；版本由 `translation/package.json` 和锁文件管理。

**主要依赖**：项目现有 Vue CLI、Ant Design Vue、Vitest 与 `@vue/test-utils`；本功能不增加依赖。

**存储**：无新增存储。所选配置、可选项、匹配项、缺失项和暂存选择均为当前弹窗会话内状态。

**测试**：Vitest 纯函数单元测试及现有 `importModal.test.js` 组件测试；前端机械检查使用 `npm -C translation run review`。计划中的浏览器验收按 `translation/docs/TEST_MATRIX.md` 执行。

**目标平台**：浏览器和 Electron 工作台；在当前前端运行环境内读取用户选择的本地 JSON 文件。

**项目类型**：现有 B 端前端应用内的工作台导入流程。

**性能目标**：配置读取和名称匹配应在一次用户交互中完成；本功能不引入网络往返。

**约束**：仅 TS 数据类型显示入口；TS 文件列表和语种 code 列表加载完成前禁用入口；候选文件名必须是完整 `title` 加 `.ts` 或完整 API `code` 及 `.ts`，不得匹配仅字符前缀相同或仅格式相似的其他后缀；大小写敏感，不转换路径、`title` 或 `code`；用户确认前不得修改选择；无匹配项时仍允许确认空结果，但现有 TS 必填校验继续阻止导入；不新增接口或扩大到其他数据类型。

**范围**：一个导入按钮/确认控件、一个配置解析匹配工具、相邻单元测试及导入弹窗集成测试。

## 宪法检查

| 门禁 | 结论 | 依据与措施 |
| --- | --- | --- |
| 中文产品文档 | 通过 | 规格与规划产物均使用中文，保留 `TS`、`JSON` 等必要技术标识。 |
| 尊重模块职责 | 通过 | 仅修改 `translation/` 前端；不改 Python 新后端、Java 维护面或旁路目录。 |
| 行为先于技术 | 通过 | 依规格实现只读本地配置、显式缺失确认和既有导入行为；具体组件拆分留在本计划。 |
| 最小清晰设计 | 通过 | 将纯解析匹配与控件交互分开；不引入服务层、状态仓或通用配置平台。 |
| 数据保护 | 通过 | 读取配置不写服务端、不提交词条；手工实导入前按本地数据库检查点规程处理。 |
| 验证要求 | 通过 | 计划包含纯函数边界测试、组件回归、前端 review 和 UI 主路径验收。 |
| Java / API / 数据契约 | 不适用 | 无 API、数据库、后端调用或跨模块契约变化。 |

**门禁结论**：通过。Phase 1 复核：仍只增加前端暂态 UI 行为，没有引入持久化、API 或 Java 触碰。

## 项目结构

### 本功能规划文档

```text
translation/humanDocs/新流程/003-workbench-ts-config-import/
├── spec.md
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   └── workbench-ts-config-import-ui.md
├── checklists/
│   └── requirements.md
└── tasks.md                         # speckit-tasks 阶段生成的候选任务清单
```

### 源码与测试

```text
translation/src/views/workbench/
├── importModal.vue                  # TS 控件接入点；保留导入和存在状态逻辑
├── components/
│   └── TsConfigImportButton.vue     # JSON 文件读取与缺失项确认 UI
└── utils/
    └── tsConfigImport.js            # 配置结构校验、TS 项提取、匹配和去重

translation/tests/unit/views/workbench/
├── importModal.test.js              # TS 条件入口及选择集成回归
├── components/
│   └── TsConfigImportButton.test.js # 读取、缺失确认和取消交互
└── utils/
    └── tsConfigImport.test.js       # 配置归一化和匹配边界
```

**结构决定**：沿用工作台自身组件与测试目录。配置读取控件负责本地文件及用户确认；纯工具只负责输入归一化和名称集合计算；`importModal.vue` 只接收最终确认的文件名并更新既有 TS 选择值。

## 实施顺序

1. 先为纯工具定义并测试输入归一化、`link === "ts"` 过滤、非空 `title` 校验、完整模块名及 API code 精确匹配、未返回 code 排除、文件去重和缺失项计算。
2. 新建 TS 专用读取控件，限制一个 JSON 文件；读取或结构验证失败只提示，不发出选择更新。
3. 无论是否存在缺失项，读取后都只在模态框预览并暂存匹配集合；存在缺失项时同时展示缺失表格。用户点击“确定”后才发出最终匹配集合，存在遗漏时提示遗漏项；取消不发事件。
4. 在 `importModal.vue` 的 TS 数据类型选择区接入控件，将现有 `tsOptions` 和 `tsFile.tsFileValue` 传入；入口在 TS 模式且文件选项加载完成后可用。
5. 为导入弹窗增加 TS/非 TS 显示、取消状态保留、确定后选择、现有“新建”筛选不变和不自动提交导入的组件回归。
6. 完成机械检查、聚焦单测与 UI 主路径验收。手工验收如实际提交词条，须使用安全的本地验数数据并先遵循 `translation/docs/ops/DEV_DB_CHECKPOINT.md`；只检查配置选择时不提交导入。

## 设计检查点

- 沿用项目现有 Options API、Ant Design Vue 和弹窗约定；新增或修改的函数须按仓库规则补职责、参数和返回值 JSDoc。
- 工作台专用控件不直接嵌入分支新建弹窗；只复用其配置文件格式和 JSON 数组/对象值解析语义。
- 应用选择采用单一提交点：读取阶段只生成暂存结果；无论是否有缺失项，都须用户确认后才更新父级选择。
- `link` 非 `ts` 的项忽略；`link` 为 `ts` 但缺少非空 `title` 时拒绝整份配置，保留旧选择。去重后的每个 `title` 只匹配 `${title}.ts` 或 `${title}_${code}.ts`，其中 `code` 只来自 `/translate/getLanguage`；`title=qt` 不匹配 `qta_en_US.ts` 或 `qtbase_zh_CN.ts`，未返回的后缀不因外形相似而匹配。
- JSON 顶层数组直接读取；顶层对象按其值读取；非对象配置记录、其他顶层类型、解析失败、读取失败或无有效 TS 模块时均提示且不修改选择。
- 缺失列表在一次确认中显示全部缺失模块名。确认不触发 `importEntryData`；空匹配结果仍由当前文件选择必填校验约束。

## 复杂度跟踪

无宪法偏离，无额外复杂度例外。
