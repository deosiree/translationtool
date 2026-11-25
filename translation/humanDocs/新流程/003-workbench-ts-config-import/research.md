# 研究：工作台 TS 配置导入

## 现状证据

- 分支新建中的 [configAnalysisButton.vue](../../../src/components/Button/codeBranch/configAnalysisButton.vue) 通过本地文件选择和 `FileReader` 读取 JSON；顶层数组原样使用，顶层对象转为 `Object.values`，最终向父组件发送配置项列表。
- [配置生成表](../../../src/components/Button/codeBranch/generateConfigButton.vue) 将 `link` 展示为“lang目录”，将 `title` 展示为配置项名称；[现有配置样例](../../../src/utils/codeBranchConfig/common/develop.json) 中 `link: "ts"` 表示 TS 模块。
- 用户指定的[版本配置样例](../../来源汇总/mon-cn-1.12.0_现有.json)包含 319 项（216 个 TS、103 个 dic）。TS 项的 `title` 为不含语言后缀和 `.ts` 的完整模块名，例如 `graphic_g_file`；该样例中 69 组 TS 标题存在字符前缀关系，不能因此将相邻模块视为同一模块。
- 工作台 [importModal.vue](../../../src/views/workbench/importModal.vue) 的 TS 选项由 `getFileListByLang` 加载，选项的 `label` 和 `value` 都是文件名；当前 TS 多选值存放于 `tsFile.tsFileValue`。
- 工作台 [index.vue](../../../src/views/workbench/index.vue) 已通过 `fetchLanguages()` 共享缓存调用 `/translate/getLanguage`，响应 `data.list` 项由 `TLanguage` 提供 `code` 字段；本需求沿用此列表，不新增请求。
- 工作台弹窗默认 `isExist = "0"`，筛选选项将此状态展示为“新建”；现有测试覆盖新建默认状态、切换状态和关闭后重置。
- `CustomModal` 使用 `modalVisible` 属性；分支配置读取组件传入 `visible`，不能直接假定其弹窗显示属性与工作台可复用。分支组件的非法文件分支还引用未导入的 `Upload` 标识。
- [importModal.test.js](../../../tests/unit/views/workbench/importModal.test.js) 已提供导入弹窗测试挂载工具，可承载入口显示和既有筛选行为回归。

## 决策

### 1. 复用配置格式与解析语义，工作台建立独立入口

**决定**：工作台读取沿用 `title`/`link` 配置项格式、数组或对象值的顶层兼容方式；只处理 `link === "ts"`。`title` 原值是完整模块名，候选文件名只允许为 `${title}.ts` 或 `${title}_${code}.ts`，且 `code` 精确来自 `/translate/getLanguage` 响应；其他仅共享字符前缀或未被接口返回的后缀不匹配。新增工作台 TS 专用控件，不直接复用分支新建读取按钮组件。

**理由**：两个入口的用户流程不同，分支按钮的弹窗属性和上传错误处理也不能直接满足工作台。独立控件可以保留工作台内的确认和选择边界，避免扩大分支新建流程改动。

**考虑过的替代方案**：直接把分支的 `AnalysisButton` 插入工作台。该组件当前将解析结果列表直接发给父级，并依赖自己的弹窗行为；工作台需要先根据可选文件集计算交集、展示缺失表格并等待确认，因此直接复用会把两个流程和状态耦合。

### 2. 用完整 title 和语言后缀匹配可选 TS 文件

**决定**：每个去重后的 TS `title` 只匹配 `${title}.ts`，或 `${title}_${code}.ts`，其中 `code` 必须精确来自 `/translate/getLanguage` 的 `data.list[].code`。不按语言码外形推断、转换或放宽 code。`title=qt` 不匹配 `qta_en_US.ts` 或 `qtbase_zh_CN.ts`；其他后缀仅在接口返回完整后缀 code 时才可匹配。

**理由**：文件名将完整模块名与后端定义的语言 `code` 以下划线分隔。用 API 返回值作白名单既避免把未知格式猜成合法语言，也保留后端新增 code 时的兼容性；完整文件名组合避免共享字符前缀的模块误选。

**考虑过的替代方案**：仅检查 `startsWith(title)` 与 `.ts` 结尾，或截除 `title` 的最后一个下划线片段。前者会命中相邻模块，后者会改写模块名；两者都不符合完整模块名语义。

### 3. 用纯函数负责配置归一化和集合匹配

**决定**：在工作台 `utils/tsConfigImport.js` 集中处理配置结构校验、TS 项提取、唯一模块名、匹配项和缺失项。

**理由**：这些规则可脱离 DOM 和导入弹窗单测，且减少 `importModal.vue` 的业务分支；一个小模块覆盖一组紧密相关的转换，不新增全局抽象。

**考虑过的替代方案**：在 `importModal.vue` 内完成 JSON 转换和匹配。该文件已有多种来源、状态筛选和导入分支；把解析、匹配、提示和确认全部混入其中会增加耦合，并使边界难以独立验证。

### 4. 延迟更新 TS 选择直到确认

**决定**：匹配结果始终作为暂存值展示；无论有无缺失项，用户点击“确定”后才应用当前存在的文件，有缺失时同时显示遗漏提示。取消关闭弹窗且不发出更新。

**理由**：取消必须保持原选择；单一提交点可避免解析结果先污染选择，随后再尝试回滚。

**考虑过的替代方案**：读取完成即替换为匹配项，再由取消恢复旧集合。此方案会引入多处状态写入和恢复路径，没有业务收益。

### 5. 不新增服务端接口或持久化

**决定**：文件名选项直接使用当前工作台加载出的 `tsOptions`；结果仅改变当次弹窗的多选值。

**理由**：配置文件由用户本地提供，服务器已有完整候选列表；当前规格没有共享或长期保存选择的需求。

**考虑过的替代方案**：将配置上传后由服务端匹配或保存。该方案增加 API、权限、存储和清理责任，超出本次 MVP。

## 待实施阶段确认

- 若文件列表正在加载或加载失败，读取入口应保持禁用；不能把尚未加载的列表误判为所有配置项缺失。
- Electron 与浏览器均通过当前运行时的用户文件读取能力处理单个 JSON 文件；实施时验证目标支持的 File API。
- 手工点击实际导入会改变开发数据；若执行这一步，使用本地开发库并先建立项目要求的数据库检查点。
