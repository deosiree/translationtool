# 同步管理详情抽屉新增「Git 翻译状态」页签规划

## 1. 文档元信息

- **日期**：2026-11-27
- **依据仓库**：`deosiree/translationtool`
- **诊断分支**：`develop`
- **基线 commit SHA**：`24ed961171aa8f071679a2e4616871f03d678b5c`
- **预期实现 / PR 目标分支**：`develop`
- **关联 GitHub Issue**：[#4 - [改进] 同步管理详情抽屉新增「Git 翻译状态」页签（按语种与词条来源展示远端翻译完整度）](https://github.com/deosiree/translationtool/issues/4)
- **本地候选 ID**：`R-01`
- **模块与后端分拣**：`module=frontend-prototype + docs`，`backend=none`，`lane=normal`
- **流程状态**：`plan-pending-hitl`（等待用户完成 HITL 示意图与方案确认后，通过 `/goal` 推进实施）

---

## 2. 需求背景与第一性原理分析

### 2.1 本质问题：编辑态真相 vs 发版态真相

- **「数据库翻译状态」反映 B 端编辑过程态**：包含翻译、审核状态（审核通过 / 待审核 / 审核不通过）以及词条译文来源（公共库 / 术语库 / 首次审核通过并进入术语库 / 指定分支 / 人工或机翻等管理元数据）。
- **「Git 翻译状态」反映 Git 发版交付态**：发版打包直接依赖 Git 分支上的词条文件（TS / 辞典），而 Git 文件本身**不存储** B 端的审核状态与术语库来源。
- **状态分支语义**：
  - 当绑定状态为**已同步（`synced`）**时，Git 远端分支与数据库当前译文应当严格一致，两侧的总词条数与各语种翻译百分比完全相等。
  - 当绑定处于**非同步状态**（`upload` 待上传、`download` 待拉取、`pending` 本地待提交、`conflict` 有冲突）时，例如 B 端已经开始了下一轮词条编辑但尚未全部译完，而紧急发版只要求**当前 Git 远端分支上待带出的模块不存在漏抽与未翻译词条**，产品经理需要独立查看 Git 远端分支自身的翻译完整度与词条来源覆盖情况。

### 2.2 发版评审的两个正交问题

产品经理在非同步状态下打开「Git 翻译状态」时，核心需要回答两个正交问题：

1. **语种完整度**：Git 远端分支（上次刷新采集的远端 HEAD 快照）中，整体及英文、俄文、西文、法文、中文各自是否已 100% 翻译完成？还差多少条？
2. **模块 / 词条来源覆盖度**：Git 远端分支实际包含哪些词条来源（TS 模块 / 辞典模块）？是否存在某来源 `0 词条`（空文件或异常）或某个应带出的模块漏抽？每个来源的整体及分语种翻译百分比是多少？

### 2.3 已确认的 4 项产品与设计决策

1. **交付范围**：本期限定为 **同步管理 V2 交互原型（`translation/prototype/syncManagement/sync-management-v2.html`）+ 独立原型自动化测试 + 规格/需求/数据模型/API 契约草案/故事文档同步**，即 `backend=none`，不新建正式 Vue 页面或 Python/Java 后端接口。
2. **“漏抽词条”排查方式（选项 A）**：一期词条来源列表**仅展示 Git 远端当前实际存在的词条来源列表**（含模块名 `title`、类型 `TS`/`辞典`、词条数、整体与分语种翻译百分比），提供搜索、类型筛选、“仅看未完成/异常”筛选及异常优先排序，由产品经理对照核验遗漏；一期不做 Git 与数据库/分支配置的自动差集对比。
3. **词条来源语种展示粒度（选项 A）**：每行直接展示**整体翻译百分比 + 各语种紧凑百分比列（英 / 俄 / 西 / 法 / 中）**，未满 100% 与 0 词条来源高亮标色，同时支持点击上方语种行联动筛选与高亮下方对应语种列。
4. **PR 目标分支与 Issue**：先创建真实 GitHub Issue（已完成：`#4`），预期实现 / PR 目标分支为 `develop`。

---

## 3. UI 交互与布局示意图

### 图 1：非同步发版拦截场景（以 `bind-web-shared` / `mon-cn-1.13.0 · develop · 待上传` 为例，选中“俄文”联动）

```text
+---------------------------------------------------------------------------------------------------+
| 思源宏瑞 / 通用平台部 / mon-cn-1.13.0                                                         [×] |
| develop   待上传                                                                                  |
+---------------------------------------------------------------------------------------------------+
|  数据库翻译状态  |  [ Git 翻译状态 ]  |  绑定关系  |  权限管理                                    |
|                     ===============                                                               |
+---------------------------------------------------------------------------------------------------+
| [!] 快照基准：远端 HEAD b21f7d0 (2026-10-26 08:12) · 当前处于「待上传」，以下统计仅反映远端 Git    |
|     分支本身，与数据库当前译文存在差异（如需对比提交差异，请查看「绑定关系」页签）。                |
+---------------------------------------------------------------------------------------------------+
| 语种翻译完整度（仅统计 Git 远端存储属性 · 点击语种可联动筛选下方词条来源）                         |
| ------------------------------------------------------------------------------------------------- |
| 整体            [=============================>------]  362 / 390  92.8%   [!] 缺 28 条          |
| 英文            [====================================]   78 / 78  100.0%   [✓] 全部完成          |
| [>] 俄文 (已联动) [========================>---------]   65 / 78   83.3%   [!] 缺 13 条          |
| 西文            [==============================>-----]   71 / 78   91.0%   [!] 缺 7 条           |
| 法文            [================================>---]   73 / 78   93.6%   [!] 缺 5 条           |
| 中文            [==================================>-]   75 / 78   96.2%   [!] 缺 3 条           |
+---------------------------------------------------------------------------------------------------+
| Git 词条来源列表（共 7 个来源 · 异常/未完成 3 个）                                                 |
| [ 搜索模块名或路径...       ]  类型:[ 全部 v ]  [x] 仅看未完成/异常   [当前联动: 俄文 ×]          |
| ------------------------------------------------------------------------------------------------- |
| 词条来源                       | 类型 | 词条数 |  整体  |   英   | *俄文* |   西   |   法   |   中  |
|--------------------------------|------|--------|--------|--------|--------|--------|--------|-------|
| sys_status_dic                 | 辞典 |   0 !  | 异常0条|   —    |   —    |   —    |   —    |   —   |
| gui_integrate_alarmconfig      | TS   |   18   |  81.1% | 100.0% | 55.6%! | 77.8%! | 83.3%! | 88.9%!|
| curve_base_api                 | TS   |   15   |  84.0% | 100.0% | 66.7%! | 80.0%! | 86.7%! | 86.7%!|
| graphic_g_file                 | TS   |   16   |  95.0% | 100.0% | 100.0% | 100.0% | 87.5%! | 87.5%!|
| common_alarm_dic               | 辞典 |   10   | 100.0% | 100.0% | 100.0% | 100.0% | 100.0% | 100.0%|
| report_plugin                  | TS   |   11   | 100.0% | 100.0% | 100.0% | 100.0% | 100.0% | 100.0%|
| gui_integrate_sec_selfcheck    | TS   |    8   | 100.0% | 100.0% | 100.0% | 100.0% | 100.0% | 100.0%|
+---------------------------------------------------------------------------------------------------+
```

> 交互说明：
> - 上区默认不展开子项，一行一语种紧凑呈现进度条、`已译 / 总词条`、`百分比` 与 `全部完成 / 缺 N 条` 徽标；不渲染“审核通过”“术语库/公共库”等数据库字段。
> - 点击“俄文”后，俄文行高亮为联动激活态，下方工具栏出现 `[当前联动: 俄文 ×]` 清除芯片，表格“俄文”列高亮，并配合“仅看未完成/异常”优先显示俄文未翻完或 `0 词条` 的来源。

### 图 2：非同步但可放心发版场景（以 `bind-checkout` / `mon-cn-1.15.0 · 本地待提交` 为例）

```text
+---------------------------------------------------------------------------------------------------+
| [!] 快照基准：远端 HEAD 7f4c821 (2026-10-21 17:22) · 当前处于「本地待提交」，工作区有未提交修改；   |
|     以下统计仅反映远端 Git 分支本身。                                                             |
+---------------------------------------------------------------------------------------------------+
| 整体            [====================================]  480 / 480 100.0%   [✓] 全部完成          |
| 英文            [====================================]   96 / 96  100.0%   [✓] 全部完成          |
| 俄文 / 西文 / 法文 / 中文  全部均为 96 / 96 · 100.0% [✓] 全部完成                                |
+---------------------------------------------------------------------------------------------------+
| Git 词条来源列表（共 6 个来源 · 异常/未完成 0 个） · 全部来源均已 100.0% 完成，可直接作为发版核验依据 |
+---------------------------------------------------------------------------------------------------+
```

> 业务价值验证：此时「数据库翻译状态」存在未翻译词条（因本地有新增待编辑/待提交内容），但「Git 翻译状态」清晰证明远端分支当前携带的所有模块均已 100.0% 完成，产品经理可立即放行发版。

### 图 3：已同步一致场景（以 `bind-portal` / `mon-cn-1.14.0 · 已同步` 为例）

```text
+---------------------------------------------------------------------------------------------------+
| [✓] 快照基准：远端 HEAD 92f0e2b (2026-10-23 11:06) · 当前处于「已同步」，Git 翻译状态与数据库       |
|     翻译状态保持一致。                                                                            |
+---------------------------------------------------------------------------------------------------+
| 整体 / 英文 / 俄文 / 西文 / 法文 / 中文：总词条数、已翻译数、未翻译数、百分比与「数据库翻译状态」完全相等 |
| Git 词条来源列表：各来源按语种拆解的已译/未译数量之和，严格等于上方各语种总数                       |
+---------------------------------------------------------------------------------------------------+
```

### 图 4：窄屏（≤ 800px / ≤ 510px）响应布局

```text
+---------------------------------------------+
| 数据库翻译状态 | [Git 翻译状态] | 绑定关系 >|  (detail-tabs 横向可滚动)
+---------------------------------------------+
| [!] 快照基准：远端 HEAD ...                 |
+---------------------------------------------+
| 整体           100.0%  [✓] 全部完成         |  (语种行切换为紧凑双行/纵排，进度条铺满)
| [=========================================] |
+---------------------------------------------+
| [ 搜索模块名或路径...                     ] |  (工具栏自动换行，控件全宽/等宽)
| [ 类型: 全部 v ]  [x] 仅看未完成/异常       |
+---------------------------------------------+
| <--- 局部横向滚动 (.git-source-table-scroll) ---> |
| 词条来源 | 类型 | 词条数 | 整体 | 英 | 俄 ...|  (不撑破抽屉与外层页面)
+---------------------------------------------+
```

---

## 4. 详细技术方案（文件与函数级）

### 4.1 交互原型修改：[sync-management-v2.html](file:///f:/Documents/Repertory/k3code/translationtool/translation/prototype/syncManagement/sync-management-v2.html)

#### 4.1.1 HTML 结构

1. **抽屉页签栏（`#detailTabs` / `.detail-tabs`）**：
   - 顺序调整为 4 个页签：
     1. `#detailStatusTab`（`data-tab="status"`）：`数据库翻译状态`
     2. `#detailGitStatusTab`（`data-tab="git-status"`，新增）：`Git 翻译状态`
     3. `#detailBindingTab`（`data-tab="binding"`）：`绑定关系`
     4. `#detailPermissionTab`（`data-tab="permissions"`）：`权限管理`
   - `#detailGitStatusTab` 具备完整 ARIA 属性：`role="tab"`、`aria-selected="false"`、`aria-controls="detailGitStatusPanel"`、`tabindex="-1"`、`data-action="select-detail-tab"`。
2. **页签面板（`.detail-content`）**：
   - 在 `#detailStatusPanel` 后插入 `#detailGitStatusPanel`（`role="tabpanel"`、`aria-labelledby="detailGitStatusTab"`、`hidden`），内部结构：
     - `#gitStatusBanner`：快照基准栏；
     - `#gitLanguageStats`：整体与 5 语种完整度汇总区；
     - `#gitSourceToolbar`：来源摘要、搜索框、类型过滤（`all`/`ts`/`dic`）、“仅看未完成/异常”复选框与语种联动清除按钮；
     - `#gitSourceTableWrap`：紧凑表格容器（`.git-source-table-scroll`）。

#### 4.1.2 CSS 样式

新增轻量、克制且复用原型现有色调体系（`--line`、`--soft-line`、`--green`、`--blue`、`--amber`、`--red`）的样式类：

- `.git-status-banner`：支持 `.is-synced`（绿底边框）与 `.is-diverged`（浅琥珀底边框）；
- `.git-language-list` / `.git-language-row` / `.git-language-button`：支持 hover 与 `.is-active` 选中联动态、内嵌迷你进度条 `.git-mini-bar`、`.git-badge.complete` / `.git-badge.incomplete` / `.git-badge.empty`；
- `.git-source-section` / `.git-source-toolbar` / `.git-source-chip`；
- `.git-source-table-scroll` / `.git-source-table`：支持 `0 词条` 异常行 `.is-empty-source`、未完成行 `.is-incomplete-source`、单元格未满 100% 标色 `.git-cell-warn` / `.git-cell-zero`、联动语种列高亮 `.is-active-col`；
- 在 `@media (max-width:800px)` 与 `@media (max-width:510px)` 中补充 `.git-language-button` 换行与 `.git-source-toolbar` 自适应规则。

#### 4.1.3 数据模型与核心函数（新增/修改函数均需完整 JSDoc）

1. **`gitSourceCatalog`（常量模块目录）**：
   - 基于项目真实命名规范定义（参考 `translation/humanDocs/来源汇总/mon-cn-1.12.0_现有.json`），包含 `TS`（如 `graphic_g_file`、`curve_base_api`、`gui_integrate_alarmconfig`、`gui_integrate_sec_selfcheck`、`report_plugin`、`qtbase`、`hisdb_info_widget`）与 `辞典`（如 `common_alarm_dic`、`sys_status_dic`、`device_proto_dic`）两类。
2. **`gitStatusFilterState`（抽屉内状态对象）**：
   - `{ query: '', linkType: 'all', incompleteOnly: false, languageCode: 'all' }`；每次打开新绑定行抽屉时重置为默认值。
3. **`buildGitBindingStatistics(profile, dbStatistics)`**：
   - **已同步绑定（`profile.state === 'synced'`）**：直接以 `dbStatistics.languages` 的 `totalEntries`、`translated`、`untranslated` 为真源，通过 `distributeCounts` 按权重把每个语种的 `translated` 和 `untranslated` 分别守恒拆分到各个非空来源（来源 `entryCount` 之和严格等于 `profile.totalEntries`；每个来源的 `translated + untranslated === entryCount`；所有来源该语种 `translated` 之和严格等于 `lang.translated`）。
   - **非同步发版拦截场景（如 `bind-web-shared` 待上传）**：固定构造贴近真实排障的来源列表，包含 1 个 `0 词条` 异常辞典来源（如 `sys_status_dic`）、若干未翻完的 TS 模块（存在不同语种缺译）及已 100% 完成的模块。
   - **非同步发版安全场景（如 `bind-checkout` 本地待提交）**：远端 Git 当前所有来源与语种均为 `100.0%`（`untranslated === 0`），与数据库侧存在未完成翻译形成清晰对比。
   - **其他非同步绑定（`bind-web`、`bind-mobile`、`bind-admin`、`bind-push-fail`、`bind-docs`、`bind-conflict-partial` 及新建绑定）**：基于 `bindingId` 与 `remoteHead.id` 生成稳定种子，独立构造与数据库有区分的远端统计，并同样满足全部守恒不变式。
   - **返回结构**：`{ snapshotCommit, snapshotTime, isSynced, syncStateCode, syncStateLabel, totalEntries, overall, languages, sources }`。
4. **`filterAndSortGitSources(sources, filterState)`**：
   - 纯函数，便于单元测试直接导入验证：
     - 关键字过滤：匹配 `source.title`（不区分大小写）与类型别名；
     - 类型过滤：`all` / `ts` / `dic`；
     - 语种过滤上下文：当 `languageCode !== 'all'` 时，按该语种的完成率与未翻译数参与排序和“仅看未完成/异常”判定；否则按整体完成率与未翻译数判定；
     - `incompleteOnly`：保留 `entryCount === 0` 或目标范围存在 `untranslated > 0` 的来源；
     - 默认排序：`entryCount === 0` 异常优先 → 翻译百分比升序 → 未翻译数降序 → `title` 字典序升序。
5. **`renderGitTranslationStatus(profile, gitStatistics)`**：
   - 渲染 `#gitStatusBanner`、#gitLanguageStats、#gitSourceToolbar 与 #gitSourceTableWrap（由独立纯拼装辅助函数如 `renderGitSourceTableRows` 拆解，保持函数短小单一职责）。
6. **`openDetailDrawer(row)`、`selectDetailTab(tabName)` 与状态同步刷新**：
   - `openDetailDrawer(row)`：重置 `gitStatusFilterState`，缓存当前 `activeGitStatistics = buildGitBindingStatistics(profile, statistics)`，调用 `renderGitTranslationStatus(profile, activeGitStatistics)`。
   - `selectDetailTab(tabName)`：在 `tabs`/`panels` 映射中加入 `'git-status'`，并支持键盘方向键（`ArrowLeft`/`ArrowRight`）在 4 个 Tab 间无障碍切换（或保持现有 Tab 切换与焦点逻辑一致）。
   - `completeTask` / `refreshBinding`：当抽屉打开且 `activeDetailRow === row` 时，同步重算 `dbStatistics` 与 `gitStatistics` 并重绘详情抽屉，确保推送/拉取完成后变为 `已同步` 时两侧视图立即对齐。

### 4.2 自动化测试设计

- **新增测试文件**：[sync-management-git-status-check.mjs](file:///f:/Documents/Repertory/k3code/translationtool/translation/tests/prototype/sync-management-git-status-check.mjs)
  - 遵循现有 `sync-management-*.mjs` 模式（`node:assert/strict` + `jsdom` 提取原型函数与完整 DOM 验证）。
  - 覆盖用例：
    1. 抽屉页签顺序严格为 `数据库翻译状态` → `Git 翻译状态` → `绑定关系` → `权限管理`，默认选中第 1 个，点击与 ARIA `aria-selected`/`hidden` 状态正确。
    2. 切换到 `Git 翻译状态` 后，展示远端 HEAD Commit ID、时间与同步提示；面板内不含“审核通过”“术语库/公共库”文案。
    3. 全部 10 条绑定的数据守恒校验：每个非空来源各语种 `translated + untranslated === entryCount`；所有来源词条数之和 === `totalEntries`；所有来源在某语种的 `translated` 之和 === 该语种 `translated`。
    4. 已同步一致性校验：`bind-portal`、`bind-synced-long` 的 Git 总词条数、各语种 `translated`/`untranslated`/百分比与 `buildBindingStatistics` 结果完全一致。
    5. 非同步差异校验：`bind-checkout` Git 全语种 100.0% 完成，而数据库未满 100%；`bind-web-shared` 含 `0 词条` 异常来源及未翻译 TS 模块，与数据库数值区分开。
    6. 筛选、排序与语种联动校验：默认排序异常/未完成置顶；关键字搜索准确；类型切换（`TS`/`辞典`）准确；勾选“仅看未完成/异常”只保留缺译或 `0 词条` 行；点击“俄文”后仅看该语种未完成及清除联动后恢复正常。
    7. 动态同步校验：对非同步绑定完成推送变为 `synced` 且抽屉打开时，重绘后的 Git 翻译状态立即与数据库翻译状态对齐，基准栏切换为已同步提示。
- **回归既有测试**：检查并运行全部 6 个既有 `translation/tests/prototype/sync-management-*.mjs` 文件。

### 4.3 规格与项目文档同步清单

1. [spec.md](file:///f:/Documents/Repertory/k3code/translationtool/translation/humanDocs/新流程/002-sync-management/spec.md)：
   - 更新 **FR-006**：详情抽屉由三个视图更新为四个视图（`数据库翻译状态`、`Git 翻译状态`、`绑定关系`、`权限管理`），明确 Git 翻译状态仅展示远端存储属性（远端 HEAD 快照基准、整体及分语种翻译数/百分比、词条来源列表及搜索/未完成筛选/语种联动）。
   - 更新 **关键实体**（补充「Git 翻译状态快照与词条来源统计」）及 **用户故事 2 / 验收标准**。
2. [data-model.md](file:///f:/Documents/Repertory/k3code/translationtool/translation/humanDocs/新流程/002-sync-management/data-model.md)：
   - 新增「Git 翻译状态快照」与「Git 词条来源统计」概念实体及守恒/一致性约束（已同步时与 B 端译文统计一致，非同步时以远端 HEAD 为快照基准）。
3. [sync-management-api.md](file:///f:/Documents/Repertory/k3code/translationtool/translation/humanDocs/新流程/002-sync-management/contracts/sync-management-api.md)：
   - 在候选资源与操作表中补充只读资源「Git 翻译状态查询」（按绑定与远端 HEAD 返回语种完整度与词条来源翻译百分比，不触发 Pull/写库）。
4. [同步管理V2需求说明.md](file:///f:/Documents/Repertory/k3code/translationtool/translation/humanDocs/新流程/同步管理V2需求说明.md)：
   - 更新第 2、3 节“三个详情页签”为四个详情页签，在页签表格中插入第 2 行「Git 翻译状态」说明并补充截图占位。
5. [US-SYNC-BINDING-RELATIONSHIP-DEMO.md](file:///f:/Documents/Repertory/k3code/translationtool/translation/docs/stories/epics/E04-sync-management/US-SYNC-BINDING-RELATIONSHIP-DEMO.md)：
   - 补充「Git 翻译状态」验收标准、Mock 设计说明与本轮验证证据；保持已有 Harness Delta 记录与状态真实准确。

---

## 5. 分阶段实现与测试计划

> 实施阶段在 Windows 上先按 `AGENTS.md` 与 `translation/docs/FEATURE_INTAKE.md` 运行 `./scripts/bootstrap-harness.ps1` 完成 intake 登记（`backend=none`，`lane=normal`）。

| 阶段 | 实现内容 | 对应测试方案与验证命令 |
| --- | --- | --- |
| **阶段 1：数据模型与守恒算法** | 在 `sync-management-v2.html` 定义 `gitSourceCatalog`、实现 `buildGitBindingStatistics` 与 `filterAndSortGitSources`，补全 JSDoc | 编写并运行 `node translation/tests/prototype/sync-management-git-status-check.mjs`（数据守恒、已同步一致性、非同步差异、搜索/类型/未完成/语种联动排序） |
| **阶段 2：详情抽屉 UI 与联动交互** | 新增 `#detailGitStatusTab`（第 2 位）、`#detailGitStatusPanel`、基准栏、语种完整度条、来源紧凑表格、响应式 CSS、事件委托与 `completeTask`/`refreshBinding` 联动刷新 | 运行 `sync-management-git-status-check.mjs` DOM 与交互断言，并全量回归 `node translation/tests/prototype/sync-management-*.mjs` |
| **阶段 3：规格文档同步与整体验证** | 更新 `spec.md`、`data-model.md`、`sync-management-api.md`、`同步管理V2需求说明.md`、`US-SYNC-BINDING-RELATIONSHIP-DEMO.md` | 运行 `npm -C translation run review`、全部 7 个 `sync-management-*.mjs`、`git diff --check`、目标文件行尾空白检查；桌面与窄屏浏览器手测（若未跑浏览器手测则明确记为 `not-run`） |

---

## 6. 风险、约束与回滚策略

- **工作区保护约束**：当前工作区已存在 8 个未提交的规则/协作文件修改（`.codexrules`、`.cursor/.cursorrules`、`.cursorrules`、`.specify/memory/constitution.md`、`AGENTS.md`、`AI_WORKFLOW.md`、`CLAUDE.md`、`CONTRIBUTING.md`），实施过程中**严禁修改、暂存或回滚这 8 个文件**。
- **单文件脚本约束**：`sync-management-v2.html` 既有测试通过正则抽取顶层函数，新增函数必须遵循 4 空格缩进、独立函数命名与完整 JSDoc（职责说明、`@param`、`@returns`），避免嵌套破坏现有提取。
- **质量与诚实汇报门禁**：
  - 前端原型变动必须运行 `npm -C translation run review` 与全部 `sync-management-*.mjs`；
  - 验证报告只记录实际执行命令、环境、commit 与结果，未执行项标记为 `not-run`；
  - 遵循人工审查与合并门禁：未经明确授权不得直接合并 PR 或填写未来合并信息。
- **回滚方案**：若验证发现问题，可针对 `translation/prototype/syncManagement/sync-management-v2.html` 与新增测试文件执行精准还原，不影响正式 Vue 页面或后端服务。

---

## 7. 可直接复制执行的 `/goal` 提示词

> 待你在 HITL 审阅完上述 UI 示意图与本规划并确认无误后，**直接复制下方整段提示词发送给 `/goal`** 即可自动连续推进实现与验证：

```text
/goal 请严格按照根目录 `AGENTS.md`、`AI_WORKFLOW.md`、`CONTRIBUTING.md` 以及规划文件 `f:\Documents\Repertory\k3code\translationtool\.gemini\plan\sync-management-git-status-tab.md` 中的确认方案，推进 GitHub Issue #4（https://github.com/deosiree/translationtool/issues/4）的开发与验证，直至全部本地验证通过并产出可审阅的变更与 PR 准备摘要。

强制约束与要求：
1. 开工流程：在 Windows 先按 `AGENTS.md` 和 `translation/docs/FEATURE_INTAKE.md` 运行 `./scripts/bootstrap-harness.ps1` 完成 intake 登记（`module=frontend-prototype + docs`，`backend=none`，`lane=normal`）；保留工作区原有的 8 个未提交规则文件，绝对不要改动或回滚它们。
2. 范围锁定（已确认 MVP）：
   - 仅修改同步管理 V2 原型 `translation/prototype/syncManagement/sync-management-v2.html`、新增独立测试 `translation/tests/prototype/sync-management-git-status-check.mjs` 并更新规格与需求文档（`translation/humanDocs/新流程/002-sync-management/spec.md`、`data-model.md`、`contracts/sync-management-api.md`、`translation/humanDocs/新流程/同步管理V2需求说明.md`、`translation/docs/stories/epics/E04-sync-management/US-SYNC-BINDING-RELATIONSHIP-DEMO.md`）。
   - 不接入真实 Git/数据库/Python/Java 后端；一期来源列表仅展示 Git 远端实际来源（不做数据库来源差集对比）；来源行直接展示整体与分语种紧凑百分比列并支持点击上方语种联动。
3. 实现与代码质量：
   - 抽屉页签顺序固定为：数据库翻译状态 | Git 翻译状态 | 绑定关系 | 权限管理。
   - 「Git 翻译状态」严格只展示 Git 远端属性（远端 HEAD 快照基准栏、整体及 5 语种已翻译数/总数/百分比/完成徽标、词条来源列表及搜索/类型/仅看未完成筛选/语种联动），不出现审核状态、术语库/公共库等数据库专属指标。
   - 「已同步」绑定两侧总词条与分语种百分比严格一致；非同步绑定同时覆盖“数据库未完但 Git 已 100%”与“Git 存在未完/0 词条来源”两类场景；所有数量满足守恒不变式；推送/拉取完成变为已同步且抽屉打开时同步重绘。
   - 所有新增/修改的 JS 函数必须补充完整 JSDoc（职责说明、`@param`、`@returns`），保持函数单一职责、无重复逻辑。
4. 分阶段自测与回归门禁：
   - 新增 `sync-management-git-status-check.mjs` 并确保通过。
   - 运行全量 `translation/tests/prototype/sync-management-*.mjs`。
   - 运行 `npm -C translation run review`、`git diff --check` 以及目标修改文件的行尾空白检查。
   - 使用 Playwright/无头浏览器对桌面端和窄屏（<=800px / <=510px）实际验证交互与无横向溢出（如无法启动浏览器请明确标为 `not-run` 并说明原因，严禁伪造）。
5. 汇报与外部写入门禁：
   - 严格按“方案、实现、自检”三段汇报实际结果、命令输出、未运行项及涉及文件与函数清单。
   - 按 `CONTRIBUTING.md` 与 `.github/pull_request_template.md` 准备好面向 `develop` 分支的 PR 标题与正文草稿（含 DCM 章节，合并版本写“待合并后记录”）。
   - 停在提交/推送/创建 PR 前的人工确认点，不要擅自合并或填写未来合并信息。
```


---

## 8. 需求补充变更记录（2026-11-27）

在规划落地后的补充反馈中，用户明确提出两项调整，已同步纳入本次实现与测试：

1. **移除上方语种与下方来源列表的联动**：
   - 上方「语种翻译完整度」仅作为只读汇总展示（保留整体与 5 语种的进度条、`已译 / 总数`、百分比及 `✓ 全部完成` / `缺 N 条` 徽标），移除 `.git-language-button` 点击联动态、`.git-language-chip` 清除芯片与表格 `.is-active-col` 列高亮。
2. **缺失语言文件显示 `-`**：
   - 当某词条来源在 Git 中缺失某个语种对应的语言文件时（如 `bind-web-shared` 中 `gui_integrate_sec_selfcheck` 缺失西文与法文），该来源对应语种单元格及弹窗内对应语种列均显示 `-`，且不计入该语种汇总的分母。
   - 「已同步」绑定所有来源保留全部 5 个语言文件，保证总词条数与分语种百分比继续与「数据库翻译状态」严格一致。
3. **新增来源操作列「详情」与 `60% × 60%` 词条状态弹窗**：
   - 来源列表最右侧新增「操作」列与「详情」按钮；点击打开 `<dialog id="gitSourceDetailDialog" class="git-source-detail-dialog">`（桌面端固定 `60vw × 60vh`，窄屏 `<= 800px` 自适应 `calc(100vw - 24px) × 75vh`）。
   - 弹窗内展示该词条来源文件中的所有词条状态（序号、词条、翻译状态、各语种译文/未翻译/`-`），提供关键字查询与「仅看未翻译」筛选；对 `0 词条` 异常来源展示空态诊断提示，且全程不包含审核或术语库等数据库专属指标。
