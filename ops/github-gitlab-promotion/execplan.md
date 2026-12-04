# 执行计划

## 目标

建立跨设备可复刻的 GitHub `develop` 到 GitLab `develop` 发布流程，并留存当前执行的完整证据。

## 范围

范围内：GitLab 基线合入 GitHub、构建本地脱敏 `ups-dev`、路径筛选、候选树审查、前端机械检查和构建、GitLab `develop` 快进推送、远端读回、Issue/脚本/文档/记录。

范围外：需求文档内容改写、后端功能改动、强推、权限变更、GitHub/GitLab HTTP 令牌传输、GitLab 中间分支或 MR。

## 风险分类

风险旗标：认证、授权、外部仓库写入、目标分支内容变化、潜在需求/元数据泄露。

硬门禁：SSH 主机身份可信；目标 SHA 未变化；候选包含目标基线；后端差异为空；所有候选路径均匹配 allowlist；文档扫描无 GitHub 仓库/Issue/PR 数据；push 使用普通快进。

## 工作阶段

1. 读取远端并核对共同祖先、分支保护和差异范围。
2. 将 GitLab `develop` 合入 GitHub `develop`，核对后端树并推送 GitHub。
3. 从 GitLab 最新 `develop` 建立本地 `ups-dev`，应用 allowlist 差异并提交。
4. 审查最终树、文档扫描、前端 review 与构建。
5. 重新 fetch GitLab，确认候选包含当前目标后执行 `git push upstream refs/heads/ups-dev:refs/heads/develop`。
6. 读回两端 refs，记录结果与剩余风险。

## 停止条件

- SSH 主机身份校验失败或只有明文 Git 认证通道。
- 任一远端分支在构建/推送期间前进，导致候选不是目标分支后代。
- 后端树不同、出现未批准路径、文档含 GitHub 元数据、或发现不明数据文件。
- 冲突、工作区未提交内容、平台保护拒绝或验证失败。
