# 设计

## 领域规则

源是 GitHub `origin/develop`，生产基线是 GitLab `upstream/develop`。发布树以 GitLab 基线为 parent，因此不会携带 GitHub 私有提交历史。仅将显式 allowlist 内的源树差异应用到该基线。

## Git 命令与目标

- 合并 GitLab 基线到 GitHub：`git merge --no-ff upstream/develop`，随后普通 `git push origin HEAD:refs/heads/develop`。
- 发布分支从 `upstream/develop` 新建。
- 发布到目标：`git push upstream refs/heads/ups-dev:refs/heads/develop`。
- 禁止 `--force`、`--force-with-lease`、reset 覆盖远端和裸写目标 ref。

## 路径筛选

纳入：`translation/src/`、`translation/tests/` 下非 Markdown 测试源码、`translation/prototype/`、`translation/ci/`、`translation/README.md`、`translation/Dockerfile`、前端 package/lock/workspace/patch 文件、已核准的产品使用手册和 `.github/workflows/`。

其他路径默认排除，包括需求/方案资料、协作规则、Issue/PR 模板、运行记录、词条数据和后端目录。候选变更路径必须全部命中 allowlist。

## 安全检查

读取 GitHub/GitLab 远端使用 SSH。脚本不读取凭据。构建前确认工作区干净；推送前检查已跟踪文件与暂存区，未跟踪文件不会进入提交树。构建和推送前确认远端身份和 refs 正确、GitLab 基线是发布分支祖先、后端差异为空、路径全部通过 allowlist。候选提交树中的 Markdown、HTML、TXT、RST 文档扫描 `github.com`、Issue 编号和 PR 链接；命中即停止，不自动改写产品资料。

## 状态与日志

持久流程规则只维护在本目录 README 与脚本中；单次事实写入 `runs/YYYY-MM-DD.md` 与对应路径清单。日志记录 SHA、命令、退出码和结论，禁止记录认证材料。

## 备选方案

从 GitHub `develop` 直接建 `ups-dev` 后删文档会保留 GitHub 私有历史，故不采用。GitLab MR 需要额外推送源分支，和用户要求的直接 `ups-dev:develop` 不符，故不采用。
