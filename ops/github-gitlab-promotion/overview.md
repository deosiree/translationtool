# 概览

## 当前行为

GitHub `develop` 保存多机开发所需的需求、方案、Issue/PR 元数据和前端改动；GitLab `develop` 保存生产代码及其后端历史。没有可重复使用的筛选脚本和运行日志。

## 目标行为

先把 GitLab 最新 `develop` 合入 GitHub `develop`，并验证后端树相同。随后从 GitLab `develop` 建本地 `ups-dev`，只应用审阅通过的前端、CI 与允许的产品文档差异；不带 GitHub 提交历史、需求计划和 GitHub Issue/PR 元数据。经路径、安全和构建检查后，使用精确 refspec 将 `ups-dev` 快进推到 GitLab `develop`。

## 受影响对象

- 开发者：继续在 GitHub 多机协作并按步骤发布。
- GitLab 生产仓库使用者：只接收获准的前端与 CI 变更，后端保持同步基线。

## 相关产品文档

- 无产品行为契约变更。
- 运行流程、筛选边界和每次外证保存在本目录。

## 非目标

- 不删除 GitHub `develop` 上的需求、计划或协作资料。
- 不通过 GitLab 中间发布分支或 MR；只推 `ups-dev:develop`。
- 不修改 Java/Python 后端、访问权限、CI 门禁或认证配置。
