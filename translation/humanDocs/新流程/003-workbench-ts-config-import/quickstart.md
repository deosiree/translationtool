# 验证指南：工作台 TS 配置导入

## 前置条件

- Node.js/npm 环境可用，前端依赖已安装。
- 项目仓库根目录为 `F:\Documents\Repertory\Sieyuan\translationtool`。
- 自动验证使用工作台导入弹窗现有 Vitest 环境；手工界面验收需要登录开发环境并打开一个可导入任务。
- 手工验证只观察选择行为时，不点击“导入”。如要实际写入本地工作台数据，先按 `translation/docs/ops/DEV_DB_CHECKPOINT.md` 建立检查点。

## 自动验证

从仓库根目录运行：

```powershell
npm -C translation run review
npm -C translation run test -- --silent=true tests/unit/views/workbench/utils/tsConfigImport.test.js tests/unit/views/workbench/components/TsConfigImportButton.test.js tests/unit/views/workbench/importModal.test.js tests/unit/views/workbench/index.test.js
```

预期结果：

- `review` 的 import 检查通过。
- 工具测试覆盖数组/对象输入、TS 字段过滤、仅允许 `/translate/getLanguage` 返回的 code、拒绝未返回但格式相似的后缀、`.ts` 结尾、相似模块名排除、缺失项和无效结构。
- 控件测试覆盖所有模块均缺失时列出全部前缀、确认发出空选择，并保留工作台已有必填校验约束。
- 导入弹窗测试覆盖 TS 入口可见性、候选列表匹配、取消不改选择、确认只应用现有文件、不自动提交导入，以及“新建”筛选保持原行为。
- 工作台父页测试确认 `/translate/getLanguage` 响应中的 `code` 原样传入导入弹窗。

## 手工界面验收

1. 启动前端开发环境并登录，打开工作台中一个可导入任务。
2. 切换到 TS 数据类型，等待可选文件加载完成；确认“读取配置”按钮位于“导入”左侧且同处一行。
3. 确认 `/translate/getLanguage` 已返回语种列表，记录其中的 `code`。点击“读取配置”后，在模态框内选择一份如下结构的本地 JSON。`graphic_g_file` 取自指定版本配置样例；若候选项包含 `graphic_g_file_<code>.ts` 且 `<code>` 精确出现在响应中，它应匹配该完整模块名。

```json
[
  { "title": "graphic_g_file", "link": "ts" },
  { "title": "不存在的模块前缀", "link": "ts" },
  { "title": "忽略的模块", "link": "database" }
]
```

4. 记录读取前选择；读取配置后，确认同一模态框中的缺失模块表格只列出“不存在的模块前缀”，数据库项未参与匹配。若候选文件为 `graphic_g_file_zh_CN.ts`，且 `zh_CN` 出现在 `/translate/getLanguage` 的 code 列表中，确认它被匹配；否则它应被视为缺失。
5. 点击“取消”，确认模态框关闭且读取前选择未改变。
6. 再读取同一文件并点击“确定”，确认 TS 选择替换为匹配到的文件，显示遗漏提示，且没有自动发起词条导入。
7. 使用只有现存模块的配置，确认模态框先展示匹配数量，点击“确定”后才更新选择。
8. 切换到非 TS 数据类型，确认“读取配置”入口消失，原导入控件仍可用。
9. 回到 TS 导入，确认存在状态仍默认“新建”，可沿用原有筛选与提交入口。

10. 验证模块边界：配置 `title=qt` 时，`qt.ts` 应匹配；`qt_en_US.ts` 仅当 `en_US` 是接口返回 code 时匹配。`qta_en_US.ts`、`qtbase_zh_CN.ts` 不匹配 `qt`；未由接口返回的其他后缀即使看起来像语言码也不匹配。

## 失败判定

- 读取错误或无效配置改变了原选择。
- `link` 不为 `ts` 的配置项进入选择。
- 仅共享 `title` 字符前缀的其他模块进入选择，未由接口返回的 code 进入选择，或已返回的 code 未能匹配。
- 缺失项未完整列出，取消后状态变化，或确定后仍选中不存在文件。
- 全量缺失时未列出全部前缀，或确认后仍保留旧文件选择。
- 确定配置时自动调用实际导入。
- 非 TS 模式出现新入口，或“新建”存在状态筛选回归。
