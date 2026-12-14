# US-entry-tree-delete-confirm：词条左树删除确认

## Status

implemented

## Lane

normal

## Product Contract（产品契约）

词条管理左树管理员右键删除时，应先显示独立确认框；只有确认后才允许删除当前固定节点。取消不发请求；成功提示并刷新一次；失败提示一次且不刷新。`department` 与 `common` 节点不可删除，非管理员不可见管理菜单。

## Relevant Product Docs（相关产品文档）

- [词条管理入口](../../src/views/entry/index.vue)
- [词条分类接口封装](../../src/http/api/entryManage.js)

## Acceptance Criteria（验收标准）

- 删除菜单整行文字与留白均打开 Ant Design Vue 确认框。
- 确认只提交触发时固定的 ID；重复确认最多调用一次。
- 取消或成功关闭后，可以在同一页面再次打开删除确认框。
- 接口信封按 `data` 区分成功与业务失败；205 不重复提示或刷新；HTTP/网络失败可见且不刷新。
- 右键异步切换只允许最新节点拥有菜单；显式关闭或外部关闭后，旧请求不能重新打开菜单。
- 分类的分支状态查询不阻塞删除菜单；离开页面时关闭尚未确认的删除框。
- 树节点、树内空白与真实菜单浮层阻止原生右键；点击其他浮层按外部点击关闭菜单。
- 保留管理员、节点类型门控、右键选中/详情联动、自动写库菜单项和 Mock 确认路径。

## Design Notes（设计说明）

- Commands（命令）：确认后提交 `POST /entryInfo/deleteEntryClassfy`，JSON 请求体为 `[节点 ID]`；Mock 模式确认后只改本地树。
- Queries（查询）：删除成功后刷新分类树；分类节点的分支状态在后台更新。
- API：按现有 Java `EntryInfoController.deleteEntryClassfy` 和 `BaseController.ok` 的实现识别 `data` 中的成功与失败文案；未连接运行中的 Java 服务。
- Tables（表）：无。
- Domain rules（领域规则）：管理员可管理；`department`、`common` 不可删除。
- UI surfaces（界面）：仅 `translation/src/views/entry/index.vue` 左侧树。

## Validation（验证）

| 层 | 结果 |
| --- | --- |
| Unit | 通过：删除响应、错误反馈、Mock 与异步菜单竞态回归 |
| Integration | 通过：真实 Ant Design Vue 3.2.20 Tree、Dropdown、Menu、Checkbox 和 Modal 交互，使用模拟删除 API |
| E2E | 通过：Orca 内嵌浏览器、Vue CLI 开发服务与本机模拟 HTTP 服务 |
| Platform | `not-run`：未运行 Electron 壳层验收 |
| Release | `not-run`：未运行发布构建 |

## Harness Delta（Harness 增量）

- 本机 Harness Intake `#183`（`normal`，`module=frontend`，`backend=none`）；使用原工作树中已有的 Harness 安装记录该故事。

## Evidence（证据）

- 环境：Windows、Node.js 22.21.1、npm 10.9.4、Vue 3.3.4、Ant Design Vue 3.2.20。
- L0：`npm -C translation run review` 扫描 257 个文件，通过；`git diff --check` 通过。在 `translation/` 运行 `node_modules/.bin/eslint.cmd src/views/entry/index.vue tests/unit/views/entry/treeDeleteConfirm.test.js`，0 个错误、4 个既有警告。
- L1：`npm -C translation test -- tests/unit/views/entry/treeDeleteConfirm.test.js` 18 项通过；`npm -C translation test` 101 个文件、1140 项通过。回归包括迟到的分支状态、205 信封与网络失败。jsdom 中有 Ant Design Vue 插槽警告，断言均通过。
- L2：在 Orca 浏览器打开 `/#/translate/entry`，使用可信右键验证树内空白、节点及菜单浮层拦截原生菜单。隐藏的标题栏浮层不影响删除，点击同时展开的其他浮层会关闭左树菜单。分支查询挂起时删除仍可用，权限门控、自动写库复选框、内置 Mock 和离开页面时销毁未确认框均已核对。
- L2 请求证据：模拟服务 `GET /__evidence` 显示，取消无请求；从删除行留白重新打开后连续确认，实际只提交一次 `POST /entryInfo/deleteEntryClassfy`，请求体为 `["fixture-ok"]`，成功只刷新一次。成功后可继续打开确认；HTTP 200 业务失败与 HTTP 500 均提示一次，节点保留且不刷新。内置 Mock 与未确认离开不产生额外删除请求。真实 Java 后端及数据库删除为 `not-run`。
- 独立审查：核对确认框关闭与卸载时的句柄隔离、固定 ID 与单框去重、异步菜单归属；当前分支状态触发的失败补偿处理与基线一致。
