# 同步管理 V2 研究记录

**研究日期**：2026-11-24
**来源规格**：[spec.md](spec.md)

**状态**：已核实仓库可见证据；产品集成仍有实现前检查点。

## 决策 1：同步管理新业务落在 Python

**决定**：绑定、差异状态、同步任务、冲突协调与面向工作台的新 API 以 Python 新后端为默认落点。前端只调用稳定 API，不直连 Git 或数据库。

**依据**：[`docs/ARCHITECTURE.md`](../../../docs/ARCHITECTURE.md) 与 ADR 0009/0010 明确新需求和工作台新 API 默认走 Python，Java 仅维护旧服务。

**替代方案**：在 Java 中建设整个同步管理功能。

**取舍**：拒绝作为默认方案，会扩大他人主责的遗留维护面；如后续证明必须扩展 Java API，先经过维护面检查点。

## 决策 2：现有 Git 接口不能视作完整同步提供方

**决定**：把 GitHub 仓库访问、只读状态检查、Pull 预览、提交/Push、冲突和基线能力作为需要设计的新提供方契约；不能仅把旧接口拼接后宣称已满足规格。

**证据**：`translationtoolservice/src/main/java/com/shr/translationtoolservice/controller/GitController.java` 的可见路由包括 `/workbench/getBranches`、`/workbench/gitCommit`、`/workbench/gitPush`。控制器中没有 Pull、HEAD/工作区差异、同步基线或任务锁 API；现有提交/Push 作用于后端已有仓库目录和当前分支。

**替代方案**：扩展遗留 Git Controller 承载完整流程。

**取舍**：不作为默认落点；仓库访问凭据与工作目录隔离也未由该控制器形成可复用的绑定级契约。

**实施前检查**：确定 Git 工作区按绑定长期持有还是按任务隔离；核实 HEAD、未提交变更、任务崩溃恢复和清理策略。旧接口证据不能回答这些生命周期问题。

## 决策 3：刷新只读，远端写操作受显式任务与确认控制

**决定**：刷新和定时检查只读取远端、本地与基线；Pull/Push 必须另建任务；Pull 写入 B 端要用户确认，Push 需要用户明确确认。

**依据**：`spec.md` 的 FR-001、FR-005、FR-009、FR-025、FR-026，以及 [`同步管理 V2 需求说明`](../同步管理V2需求说明.md)。PPTX 仅作补充；若与 GitHub 真相源规则冲突，以规格所引用的需求说明为准。

**替代方案**：刷新时自动 Pull，或 CSV 更新后自动 Push。

**取舍**：拒绝，违反用户明确要求并会造成未经确认的数据写入。

## 决策 4：CSV 译文更新沿用真实“更新翻译”入口的用户操作语义

**决定**：只接受 UTF-8 CSV；一个 CSV 是待更新文件；选择一个或多个译文语种。更新前校验开启时，既有表单还要求另选一份原始 CSV 作为比对输入；此文件用于校验，不是第二个更新文件。成功更新的译文标记为“已审核”；更新结果按语种呈现，可能部分成功。

**证据**：

- `translation/src/views/entry/productEntry.vue:390-404`：真实产品入口挂载 `BackFillModal_v3`，默认 `.csv`，并由分类权限显示。
- `translation/src/components/Button/fileManage/backFill/modal_v3.vue:20-42,55-101,124-155,660-682`：固定 CSV/UTF-8 元数据、多选更新语种、最多一个更新文件；默认启用校验，校验模式需要原始文件。
- 同文件 `:1000-1018,1021-1119,1121-1179`：提交前检查编码；校验可继续时显式点击继续；关闭校验则直接开始更新；按所选语种提交异步更新任务。
- `translation/src/utils/encodingDetectUtils.js:4-5,33-60,64-85,96-172`：前端以文件前 256 KiB 做 UTF-8/GBK/ASCII 启发式识别，纯 ASCII 和空文件/无样本不作为不匹配拦截。它不是全文件严格 UTF-8 保证。
- `translation/src/http/api/entryManage.js:297-308,326-340,343-365` 与 `translation/src/utils/excelUtils.js:254-320`：现有异步更新、校验和任务结果查询的调用顺序；按每种语言提交/轮询。
- `translationtoolservice/.../EntryInfoController.java:394-423,1385-1416`：Java 更新接口接受 `file`、`transType`、可选映射文件和编码；预校验接受原始文件与更新文件。当前更新接口未见绑定 ID/分类 ID 入参。
- `translationtoolservice/.../ExcelUtils.java:322-339,341-363,368-452`：CSV 首个非空行是表头，必须映射词条列；数据行解析为词条实体。
- `translationtoolservice/.../TranslationStorageServiceImpl.java:207-250`：存量更新通过 CSV 中词条 `id` 选择数据库记录；选中语种为空时跳过，不会清空原译文。
- `translationtoolservice/.../EntryInfoController.java:401-402` 与 `EntryInfoServiceImpl.java:1868-1881`：旧接口默认 `isTransMarkedReview=true`，更新译文会标记为已审核。
- 澄清决定：绑定范围外的词条 ID 逐行作为失败明细返回，不修改该行；范围内有效行继续处理，即使启用了“失败中止”。其他更新失败在启用“失败中止”时停止后续处理。

**替代方案**：按原型的 JSON/XML Mock 导入；将原始校验 CSV 当成第二份待更新内容；前端编码提示当作完整安全校验。

**取舍**：均拒绝。原型不是产品契约；校验文件用途与更新文件不同；服务端须实施绑定范围与编码的可信校验。

## 决策 5：服务端必须实施绑定范围和权限

**决定**：所有读写操作根据当前有效绑定权限在服务端校验；CSV 按词条 ID 逐行检查目标分类。越界行不得写入，并作为失败明细返回；越界失败本身不触发“失败中止”，不能阻止范围内有效行处理。前端隐藏按钮只改善体验，不构成授权。

**证据**：规格 FR-008、FR-015、FR-028、FR-033。当前 Java `/asyncEntryImportExcle` 使用身份令牌、译文语种和上传文件提交任务；没有可见绑定 ID/分类 ID 参数。现有服务按 CSV 词条 ID 更新数据，但未由该接口证明其限制为绑定目标分类。

**替代方案**：只在 UI 过滤或提示，仍把未经范围验证的原始文件直接交给现有更新接口。
**取舍**：拒绝，无法防止构造文件跨绑定更新词条；验证与过滤必须发生在可信服务端写入边界。

## 决策 6：队列/绑定使用现有产品 MySQL 持久层

**决定**：以项目现有 MySQL 8 作为绑定、基线、任务、冲突决定和审计数据的持久层；新同步域表由 Python 服务拥有并维护。数据模型和 API 语义保持数据库实现细节之外；同仓库同分支互斥必须跨进程唯一、持久、可恢复。实施前确认 Python 服务到 MySQL 的可达性、账号授权、表/迁移归属及原子锁/租约方案。

**证据**：根 `docker-compose.yml` 配置现有 `translationtool` MySQL 8 产品库；ADR 0010 允许新增 Python API / Agent 自有持久数据。`docs/decisions/0004-sqlite-durable-layer.md` 描述的是 Harness 运维持久层，不是 Translation Tool 产品库决策。

**替代方案**：进程内队列/锁、Harness SQLite，或另起数据库服务。
**取舍**：拒绝前两者：进程内状态无法重启恢复或多进程互斥；Harness SQLite 属于另一持久层。暂不新增数据库服务，避免扩大部署面；若 MySQL 权限或隔离条件不满足，实施前重新评估并记录决策。

## 决策 7：规划不虚构未见的应用路由与认证实现

**决定**：业务 API 的字段级契约以 Python 实际 OpenAPI 为准；本地 Python 源码被 `.git/info/exclude` 排除，当前仅能形成资源和行为级设计，不能确定真实模块路径、Python 版本或可信身份解析方式。

**依据**：`git check-ignore -v terminology-agent/app/main.py` 指向仓库本地 `.git/info/exclude` 的 `/terminology-agent/` 规则；`docs/API_CONTRACTS.md` 指定运行中 Python OpenAPI 或 `terminology-agent/app/api/` 源码为字段 SSOT。存量 Java 接口可见 token、部门和用户名读取，但这并不能证明 Python 侧已建立等价的可信身份契约。

**替代方案**：从 egg-info、前端调用或 Java 行为猜测 Python API/认证字段。
**取舍**：拒绝，避免将依赖元数据误当运行代码或把客户端声明当授权依据。实现前需取得可审阅的 Python 源码与运行配置。

## 已确认限制与待决检查点

| 项目 | 当前证据 | 实现前需要确定 |
| --- | --- | --- |
| Python 源码结构 | `terminology-agent/` 被本地 `.git/info/exclude` 排除；可见 egg-info 仅能说明部分依赖元数据，不代表当前运行配置。 | 实现前取得可审阅源码，确认 Python 版本、包结构、依赖锁定、运行配置和 OpenAPI。 |
| GitHub 身份与凭据 | 规格要求使用 GitHub 仓库；未找到产品级 GitHub 凭据、组织授权和分支保护契约。 | 凭据托管、仓库授权、应用身份、访问撤销、审计及部署环境。 |
| 绑定分类授权 | 旧 Java CSV 更新接口没有绑定身份参数；用户已确认范围外行逐行失败且不中止。 | 明确可信服务端校验与过滤所在边界，并证明越界行零写入、有效范围内行继续处理；不得退化为整批拒绝或 UI-only 校验。若需扩展 Java，先经人工维护面确认。 |
| 产品持久层 | 项目已有 MySQL 8 `translationtool` 产品库；同步域属新业务数据。 | 按本计划由 Python 拥有新域表；实施前确认连接授权、隔离、迁移责任、并发锁事务与数据保留/备份。 |
| 登录/权限数据 | Java 从请求 token 读取用户和部门；Python 侧可信身份映射未核实。 | 确认 Python 验证会话/令牌及获取部门、成员的服务端来源和撤权后的任务策略。 |
| CSV 审核状态与越界处理 | 澄清已确认成功译文标为已审核；越界行记失败、继续范围内有效行且不触发“失败中止”。 | 按确认规则实现并验证；这两项不再是待产品确认问题。 |
| CSV 列与编码 | Java 解析要求词条列，并以 ID 更新；旧接口默认 GBK、前端调用传 UTF-8，前端编码探测仅读取文件前缀。 | 核对 CSV 必需列、重复 ID 行策略、完整文件 UTF-8/BOM/ASCII 处理及最大文件边界；服务端须在写入前校验完整输入。 |
| Git 文件映射 | 规格涉及 TS 文件映射和行号诊断，未在本次存量 Git 接口中发现实现。 | 支持的仓库文件/语言、解析错误策略和映射版本兼容规则。 |
| Git 工作区生命周期 | 旧 Controller 把操作转发到外部 i18n 服务的已有仓库目录；其绑定隔离、HEAD/未提交变更处理和生命周期不可见。 | 明确绑定或任务级工作区所有权、并发隔离、崩溃恢复及清理，并定义 dirty worktree 如何参与 FR-009/010 状态判断。 |
| CSV 与 Git 同步并发 | FR-016 限定同仓库同分支的活动 Git 同步任务数；规格没有说明绑定 CSV 写入是否进入该互斥队列。 | 定义 CSV 更新与 Pull/Push 的写入协调和基线保护，避免并发 B 端改写；不得未经决定就扩大或绕过 FR-016 的锁语义。 |

## 证据边界

本记录基于可读取的项目文档、Java/前端源码和部署配置进行静态调查，没有运行服务、打开 Swagger/OpenAPI、执行程序或验证真实 GitHub 访问。`terminology-agent/` 源码被本地排除而不可审阅；依赖元数据及代码位置只说明局部证据，不代表 Python 运行实现已满足新功能安全门禁。未读取 `.env` 或其他密钥文件。
