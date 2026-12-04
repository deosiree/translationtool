# GitHub 到 GitLab 的脱敏发布流程

本目录记录从私有 GitHub `develop` 选择前端改动，并直接快进发布到私有 GitLab `develop` 的操作。脚本默认只预演；发布分支从 GitLab `develop` 起建，不携带 GitHub 提交历史。

## 仓库角色

| 名称 | 仓库 | 用途 |
| --- | --- | --- |
| `origin` | GitHub `deosiree/translationtool` | 多机开发、需求/方案文档、GitHub Issue 与 PR |
| `upstream` | GitLab `translation/translationtool` | 生产 `develop` |
| `ups-dev` | 本地临时发布分支 | GitLab `develop` 的子分支；只作为推送源，不推送同名远端分支 |

GitLab 目标由 `git push upstream refs/heads/ups-dev:refs/heads/develop` 指定。裸写 `git push upstream develop` 会把本地 `develop` 推到 GitLab，不能用来推本地 `ups-dev`。

## 首次准备

在任一克隆中配置 GitHub 为 `origin`，并通过已验证的 SSH 地址配置 GitLab 为 `upstream`：

```powershell
git remote get-url origin
git remote add upstream git@10.17.196.23:translation/translationtool.git
git remote set-url upstream git@10.17.196.23:translation/translationtool.git
ssh -T -o BatchMode=yes -o StrictHostKeyChecking=yes git@10.17.196.23
```

SSH 主机指纹必须已由可信渠道核实并写入 `known_hosts`。不要为方便而把 HTTP Git 凭据写入命令、脚本或日志。

## 每次发布

先确认工作区干净，再同步两端分支。把最新 GitLab 历史合入 GitHub `develop`，保留 merge commit；后端树必须与 GitLab 相同：

```powershell
git status --short --branch
git fetch origin +refs/heads/develop:refs/remotes/origin/develop
git fetch upstream +refs/heads/develop:refs/remotes/upstream/develop
git switch develop
git pull --ff-only origin develop
git merge --no-ff upstream/develop -m "merge: 同步 GitLab develop 基线"
git merge-base --is-ancestor upstream/develop HEAD
git diff --exit-code upstream/develop HEAD -- translationtoolservice terminology-agent
git push origin HEAD:refs/heads/develop
git ls-remote origin refs/heads/develop
```

如果本地 `develop` 有独立提交或合并出现冲突，停止并保留现场处理，不用 reset 或 force push。GitHub 目标分支若有保护规则，按平台门禁处理。

然后从最新 GitLab 基线预演筛选结果：

```powershell
powershell -NoProfile -File ops/github-gitlab-promotion/Promote.ps1 -Action Preview
```

逐项检查预演中纳入与排除的路径、GitHub `develop` 和 GitLab `develop` 的 SHA、后端差异、产品文档和 CI。确认清单后构建本地 `ups-dev`：

```powershell
powershell -NoProfile -File ops/github-gitlab-promotion/Promote.ps1 -Action Build -Execute
```

检查候选提交的完整差异和日志，再执行直推：

```powershell
powershell -NoProfile -File ops/github-gitlab-promotion/Promote.ps1 -Action Verify
powershell -NoProfile -File ops/github-gitlab-promotion/Promote.ps1 -Action Push
powershell -NoProfile -File ops/github-gitlab-promotion/Promote.ps1 -Action Push -Execute
git ls-remote upstream refs/heads/develop
```

`Build` 会切到本地 `ups-dev` 并创建单个发布提交。之后可切回 Issue 分支，再运行 `Verify` 和 `Push`；脚本按本地 `ups-dev` 的提交树推送，不要求当前 checkout 在该分支。`Push` 不带 `-Execute` 时只验证，不会推送。真正推送时脚本检查已跟踪文件与暂存区干净，未跟踪本地文件不会进入推送对象。切换分支时若 Git 提示未跟踪文件冲突，应保留文件并先处理工作树，不要删除本地资料。

脚本不强推。若 GitLab `develop` 在构建后前进，脚本会拒绝发布；先把新基线合入 GitHub `develop`，再从新 GitLab 基线重新构建。不要用旧候选覆盖新目标。

## 发布筛选规则

- 纳入前端源码、前端测试与原型、前端依赖/构建文件、翻译前端 README、CI workflow，以及唯一已识别的产品使用手册 `translation/humanDocs/翻译词条的应用场景及典型案例_v3.md`。
- 对产品手册和 README 检查 GitHub 仓库地址、Issue/PR 编号与链接；发现时停止并人工删去这些元数据后重建候选。
- 排除 `.gemini/plan/`、`.specify/`、`.agents/`、GitHub Issue/PR 模板、AI 协作规则、开发计划/需求/研究/任务文档、操作日志和本流程目录。
- `translation/humanDocs/` 下的需求资料、方案材料、原型资产、词条 CSV/XLSM/JSON 和临时 Office 文件均不自动带入。
- 仅 `.github/workflows/` 作为 CI 配置例外保留；GitHub Issue/PR 模板不保留。
- `translationtoolservice/` 和 `terminology-agent/` 必须与 GitLab 基线逐字节相同。脚本只允许 `translation/` 前端路径与 `.github/workflows/`，并对最终差异执行白名单检查。

如出现本清单未分类的新路径，脚本默认排除；先审阅分类并更新本手册、筛选实现和本次运行记录。

## 日志

每次运行在 `runs/` 新增一份记录，至少保存日期、机器/工具版本、GitHub 与 GitLab 起止 SHA、完整候选路径清单、排除原因、命令及退出码、差异检查、验证结果、未运行项和阻塞项。不要记录 token、密码或可用于认证的 URL。

本次初始执行记录见 [runs/2026-12-04.md](runs/2026-12-04.md)，GitHub 相对共同基点的 154 条路径快照见 [runs/2026-12-04-origin-paths.txt](runs/2026-12-04-origin-paths.txt)。

脚本预演原始输出见 [runs/2026-12-04-preview.txt](runs/2026-12-04-preview.txt)。

推送前未写入的最终校验输出见 [runs/2026-12-04-push-preview.txt](runs/2026-12-04-push-preview.txt)。

直推和推后远端读回见 [runs/2026-12-04-push-result.txt](runs/2026-12-04-push-result.txt)。
