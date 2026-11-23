# 任务配置必填校验验收记录

## 范围
配置管理－任务：名称、产品、版本、翻译语种必填标识与校验；人员配对；单行/批量保存、复制、下发请求拦截。仅修改前端，对接既有 Java 接口，不改后端、数据库或权限。

按用户要求，仅记录 L0/L2；不安排 L1 专项测试、不使用浏览器测试、不启动开发服务、不产生验收业务写入。

## L0 机械检查
工作目录：`F:/Documents/Repertory/Sieyuan/translationtool/translation`。

| 阶段 | 日期 | 命令 | 退出码 | 结果 |
| --- | --- | --- | --- | --- |
| 修改前 | 2026-09-24 | `npm run review` | 0 | `check-resolved-imports: ok (234 files scanned)` |
| 修改后 | 2026-09-24 | `npm run review` | 0 | `check-resolved-imports: ok (234 files scanned)` |
| 修改后 | 2026-09-24 | `node -e` 调 `@vue/compiler-sfc` 解析并编译 index.vue 的 script/template | 0 | `Task Vue script/template compile: ok` |
| 修改后 | 2026-09-24 | `git diff --check` | 0 | 无空白错误 |
| 星号布局调整后 | 2026-09-24 | `npm run review` | 0 | `check-resolved-imports: ok (234 files scanned)` |
| 星号布局调整后 | 2026-09-24 | `node -e` 调 `@vue/compiler-sfc` 解析并编译 index.vue 的 script/template | 0 | `Task Vue script/template compile: ok` |
| 版本改为可选后 | 2026-09-24 | `npm run review` | 0 | `check-resolved-imports: ok (234 files scanned)` |
| 版本改为可选后 | 2026-09-24 | `node -e` 调 `@vue/compiler-sfc` 解析并编译 index.vue 的 script/template | 0 | `Task Vue script/template compile: ok` |

`review` 仅检查 imports，`compiler-sfc` 仅做静态编译；两者都不代表业务逻辑或 UI 行为已经验证。

## 必填范围（2026-09-24 修正）
- **产品版本 `versionId` 改为非必填**：表结构 `db/backups/schema_repaired_usable.sql:478-500` 中 `t_task_info.version_id` 为 `DEFAULT NULL`；`src/views/entry/createBranchModal.vue:663-664` 正式建任务时就写入 `versionId: null`；原任务页 `versionName` 必填规则所在的 FormItem 整段被注释，历史上从未生效，无版本的任务可以保存与下发。
- 仍然必填：任务名称 `name`、产品 `productId`、翻译语种 `translateType`。
- 保留行为：产品变更时清空版本（不强制重选）；后端侧无版本任务的既有影响（如导出按版本查表）不由本次改动引入。

## 实现摘要
单文件改动 `translation/src/views/task/index.vue`，无后端、路由、权限或全局请求拦截改动：
- 表单模型改为 `editableData`，FormItem 统一按 `[record.id, field]` 定位，编辑校验读取当前输入而不是旧数据。
- 名称、产品、翻译语种挂真实 FormItem 规则（版本已放开为非必填），名称拒绝纯空格；语种使用全局 `translateTypes`（label/value 均为 `name`）。
- 人员四列保留“成对且至少一组”规则，按行显示条件 `*`，组内缺项与全部为空都有明确提示。
- 单行/批量保存均先校验（批量在确认后重新校验），全部通过才发送写请求；批量新增改为 `addTaskInfos([item])` 的数组载荷。
- 下发前拒绝临时 `new`/`copy` 任务和未保存编辑，只提交合法持久化 ID。
- 星号布局（2026-09-24 调整）：删除列头星号，改为行内统一布局。名称、产品、语种三个必填 FormItem 加 `task-required-cell` 类，用 CSS `::before` 在控件前渲染 `*`，并把 Ant 自带 `ant-form-item-control-input-content` 设为 flex + `gap: 4px`；人员列保留原有 `div.task-role-editor` 包装，`gap` 同样为 4px；版本列已放开必填，不加类也不显示星号。控件本身（结构、props、内联宽度、`⊕` 位置）未改动，校验与请求逻辑未改动。

## L2 人工验收清单
状态：**未执行／待人工验收**。下面仅记录操作与预期，没有浏览器运行证据。

| 操作 | 预期结果 | 实际结果 |
| --- | --- | --- |
| 新增、编辑、复制任务，检查星号位置 | 名称、产品、语种的 `*` 都在行内控件左侧，列头没有 `*`；版本列无 `*`；查询条件和描述不误标必填 | 未执行 |
| 对比三个必填字段的星号间距 | 星号到控件间距一致（4px），无挤压或参差 | 未执行 |
| 查看产品、版本单元格 | 「下拉 + ⊕」与星号同一行，无换行、无错位；⊕ 仍在原位；版本无星号 | 未执行 |
| 查看人员列 | 条件星号随选择变化，间距与基础字段一致 | 未执行 |
| 查看已下发（只读）行 | 只读文本单元格不出现星号 | 未执行 |
| 逐项清空名称/产品/语种并保存；名称只输入空格 | 显示明确字段错误，保留输入，不发送保存请求 | 未执行 |
| 不选产品版本直接保存与下发 | 版本为空允许保存与下发，不出现“请选择产品版本”错误 | 未执行 |
| 编辑有效任务，将当前值清空，再修正后保存；新增使行顺序改变 | 校验当前输入而非旧值，错误仍定位正确，修正后可保存 | 未执行 |
| 打开语种选择；更换产品后直接保存 | 语种有选项且请求传名称；版本被清空后可不重选直接保存 | 未执行 |
| 每组只选一人、全部为空、任一完整组、两组完整 | 缺配对/全部为空被阻止；完整一组或两组可通过，条件星号正确 | 未执行 |
| 同时编辑两行，一行无效，另一行单行保存 | 有效行不被其他草稿阻塞 | 未执行 |
| 批量保存中有无效行、离页草稿或确认时变无效的数据 | 全部待提交行通过校验前不发送任何写请求 | 未执行 |
| 合法新增、编辑、复制、批量保存 | 新增请求体为数组，编辑为对象；复制不绕过校验 | 未执行 |
| 下发临时任务、未保存编辑、已保存但缺字段的任务 | 阻止下发；有效持久化任务仅提交 ID 数组 | 未执行 |
| 取消编辑、描述留空、默认部门/管理员、编辑已下发任务名称 | 可选项与权限不变，锁定的历史字段不新增无法修复的保存门槛 | 未执行 |
| 人工检查 Network 和 Console | 无效操作无对应写请求；合法请求格式正确，无新异常 | 未执行 |

## 独立代码审查
未执行独立审查者流程：用户拒绝了 subagent 派发。已做人工自查，以下为自查确认项与未确认项；不能替代独立审查。

自查确认（静态阅读 + 上述机械命令）：
- 模板中已无遗留的旧规则键（`rules.productName`/`rules.versionName`）、无遗留 `validate()` 全表调用、无 `label=" "` 残留（仅查询表单保留 labelCol）。
- 校验规则单一来源：`getTaskFieldError` 负责业务判定，`getTaskRules` 只做 Ant FormItem 适配，单行与批量共用 `checkTask`。
- 已下发（`isSubmit`）行只保留名称可编辑项加原有人员配对检查，未给锁定字段新增新的保存门槛。
- 批量确认回调内重新校验，任一不通过即不发送任何写请求；批量新增载荷为数组。

未确认项（需人工或后续实测）：
- 真实 Ant Design Vue 3.2.20 表单在浏览器中的错误展示、条件星号联动与弹窗确认时序。
- 后端字段级 required 仍无注解，本次仅依据既有前端规则；如后续需要契约级保证，应查服务 Swagger 并另行评估。
