# 验证计划

## 证明策略

发布前验证两端分支、祖先关系、路径白名单、文档敏感信息、后端树相等和生产构建；推送后从远端读回目标 SHA。

## 检查层

| 层 | 用例 |
| --- | --- |
| 单元 | 不新增业务逻辑单测；脚本预演覆盖远端读取、allowlist 分类和停止门禁。 |
| 集成 | 从 GitLab 基线生成候选，检查后端树与 GitLab 完全相同。 |
| E2E | 无产品 UI 行为变化；`pnpm -C translation build` 验证发行构建。 |
| 平台 | 通过 SSH 发布后 `git ls-remote upstream refs/heads/develop` 与本次候选 SHA 一致。 |
| 日志 | 保存各命令真实退出码、前后 SHA、纳入/排除路径及未执行项。 |

## 命令

```powershell
powershell -NoProfile -File ops/github-gitlab-promotion/Promote.ps1 -Action Preview
npm -C translation run review
corepack pnpm@10.33.2 -C translation build
powershell -NoProfile -File ops/github-gitlab-promotion/Promote.ps1 -Action Build -Execute
powershell -NoProfile -File ops/github-gitlab-promotion/Promote.ps1 -Action Verify
powershell -NoProfile -File ops/github-gitlab-promotion/Promote.ps1 -Action Push
powershell -NoProfile -File ops/github-gitlab-promotion/Promote.ps1 -Action Push -Execute
git ls-remote upstream refs/heads/develop
```

## 验收证据

实际运行后填写 `runs/` 记录；未运行项注明原因，不以计划命令代替结果。推送验证读取本地 `ups-dev` commit tree，不读取工作区未跟踪文件。
