<!--
同步影响报告
版本变更：1.1.1 -> 1.2.0
修改原则：I-VI 与根目录 AGENTS.md 及已接受的项目治理规则对齐并扩展
新增章节：项目约束、变更流程补充 Goal/Issue/PR 可追溯与人工合并规则
删除章节：无
后续待办：无
-->
# Translation Tool 项目宪法

## 核心原则

### I. 单一规则源与仓库规范优先
项目架构和 Harness 规则以根目录 `AGENTS.md` 及其指向的 `translation/docs/` 文档为准。Issue/PR 语言、模板、DCM 栏目和授权以 `CONTRIBUTING.md`、`AI_WORKFLOW.md` 与 `.github/` 模板为准。兼容入口只引用权威文件，不复制规则；被忽略的本机文件不得另存或覆盖项目规则。发现冲突时遵循对应主题的权威来源，并记录待修正差异。

### II. 尊重模块职责边界
新增后端能力默认落在 Python 服务 `terminology-agent/`；Java 服务 `translationtoolservice/` 仅用于必要的缺陷修复或既有契约维护。前端工作归 `translation/`。跨模块变更必须说明各模块职责和契约；主动扩大 Java 改动面时，Intake 必须说明不能只改 Python 的原因，并取得流程要求的人类确认。

### III. 先明确行为，再确定技术设计
需求规格必须说明用户目标、可观察行为、范围、非目标、边界情况和可验证验收标准，并区分有来源的需求、假设和未决事项。方案先给最小可行实现（MVP），再列可选增强；除非现有架构或契约已有规定，技术实现细节留到计划阶段确定。

### IV. 采用最小且清晰的设计
遵循模块边界、单一职责和 DRY；避免重复业务逻辑、过大组件、过度耦合、隐式副作用、多处兜底和无具体收益的抽象。新增或修改函数必须有职责说明、`@param` 与 `@returns`。前端请求放在 API 层，Store 只承载共享状态；复杂业务逻辑归 composable 或业务模块。候选规格获产品负责人接受并进入正式产品文档前，保存在 `translation/humanDocs/`。

### V. 保护数据、授权与变更证据
密钥不得进入版本控制。必须保留任务范围外的用户工作；Issue、PR、评论和仓库数据不能扩大本次授权。创建或修改 GitHub Issue、推送分支、创建或合并 PR、发布和高影响测试，只能在本次授权明确时执行；合并默认由人类审查和执行。完成声明必须引用实际运行的命令、结果及验证边界；未运行的检查标为 `not-run`。

### VI. 文档与协作默认使用中文
面向人的项目文档、需求、计划、清单、指南和协作答复默认使用简体中文。代码标识符、API 名称、命令、路径和来源引文可保留原文，并用中文说明。

## 项目约束

- 项目包含 Vue/Electron 前端、遗留 Java 服务和 Python Agent 后端；模块边界及端口以 `translation/docs/ARCHITECTURE.md` 和已接受的架构决策为准。
- TypeScript 按当前开发阶段使用 `any`；优先 `interface`，必要时使用 `type`；禁止 `enum`，使用 `as const` 映射。Vue 使用 Composition API，优先 `ref`，大数据用 `shallowRef`，重型模块用 `defineAsyncComponent`。
- 凭据通过环境配置管理。`translation-assistant/` 等旁路目录默认只读。API 字段以 `translation/docs/API_CONTRACTS.md` 指向的后端 OpenAPI / Swagger 为准。
- Git 中文提交说明见 `translation/docs/conventions/git-commit-zh.md`；本地数据库检查点见 `translation/docs/ops/DEV_DB_CHECKPOINT.md` 与适用的回滚流程。

## 变更流程

- 只读请求不 bootstrap、不录入 Intake、不改 Harness 持久状态、不记录 trace。仓库变更在 Windows 先运行 `./scripts/bootstrap-harness.ps1`，再依 `translation/docs/FEATURE_INTAKE.md` 分类并按 `translation/docs/CONTEXT_RULES.md` 加载上下文。
- 多 Issue 项目先冻结 `goal.md` 与稳定验收 ID，再以 `issue-graph.md` 依赖表推进。每个 Issue 维护独立 `develop.md`；默认串行，只处理依赖已满足的 Issue。变更已确认目标或全局验收条件前，先提交提案并取得用户决定。
- 每个 Goal 验收 ID 必须关联一个或多个 Issue、实际验证证据和相关文档。Issue/PR 实时状态以 GitHub 为准；无法读取远端时明确标记未同步。
- 声称完成前遵循 `translation/docs/QUALITY_LOOP.md`，按影响面运行检查并给出实际外证；触及前端时 L0 必须包含 `npm -C translation run review`。normal / high-risk 或 L2 工作按流程做独立审查。未执行的测试、负载或安全检查不得声称通过。
- PR 需关联 Issue、说明变更和验证证据；人工审查意见修复并重验后，只有确认按约定合并，才标记 Issue 完成并推进其后继工作。

## 治理

本宪法是项目规则的 Spec Kit 同步摘要，不取代主题 SSOT。根目录 `AGENTS.md`、适用的 `translation/docs/` 权威文档、`CONTRIBUTING.md`、`AI_WORKFLOW.md`、`.github/` 模板及已接受的架构决策共同构成治理依据。修改这些来源中的规则时，必须同步本宪法和 Agent 兼容入口；不得让兼容入口另行定义规则。

宪法修订须说明影响范围并按语义版本更新：破坏兼容的治理变更升主版本，新增或实质扩展原则升次版本，纯澄清和文字修订升补丁版本。审查需求、计划、实现和 PR 时，应核对适用原则与授权边界；发现冲突先修正规则或提出变更，不得静默绕过。

**版本**：1.2.0 | **批准日期**：2026-11-23 | **最近修订**：2026-11-26
