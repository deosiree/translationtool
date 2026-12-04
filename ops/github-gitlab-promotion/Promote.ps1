[CmdletBinding()]
param(
    [ValidateSet('Preview', 'Build', 'Verify', 'Push')]
    [string]$Action = 'Preview',
    [switch]$Execute,
    [string]$GitHubRemote = 'origin',
    [string]$GitLabRemote = 'upstream',
    [string]$GitHubBranch = 'develop',
    [string]$GitLabBranch = 'develop',
    [string]$PromotionBranch = 'ups-dev'
)

$ErrorActionPreference = 'Stop'
$repoRoot = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path

function Invoke-Git {
    param([Parameter(Mandatory)][string[]]$GitArgs)

    $output = & git @GitArgs 2>&1
    if ($LASTEXITCODE -ne 0) {
        throw "git $($GitArgs -join ' ') failed: $($output -join [Environment]::NewLine)"
    }
    return $output
}

function Test-AllowedPath {
    param([Parameter(Mandatory)][string]$Path)

    $normalized = $Path.Replace('\', '/')
    if ($normalized.EndsWith('.md', [StringComparison]::OrdinalIgnoreCase)) {
        return $normalized -in @(
            'translation/README.md',
            'translation/humanDocs/翻译词条的应用场景及典型案例_v3.md'
        )
    }

    $prefixes = @(
        'translation/src/',
        'translation/tests/',
        'translation/prototype/',
        'translation/ci/',
        'translation/patches/',
        '.github/workflows/'
    )
    foreach ($prefix in $prefixes) {
        if ($normalized.StartsWith($prefix, [StringComparison]::Ordinal)) {
            return $true
        }
    }

    $exactPaths = @(
        'translation/Dockerfile',
        'translation/package.json',
        'translation/package-lock.json',
        'translation/pnpm-lock.yaml',
        'translation/pnpm-workspace.yaml'
    )
    return $normalized -in $exactPaths
}

function Get-AllowedChanges {
    $allPaths = @(Invoke-Git @('-c', 'core.quotePath=false', 'diff', '--name-only', "$GitLabRemote/$GitLabBranch", "$GitHubRemote/$GitHubBranch"))
    $allowed = @($allPaths | Where-Object { Test-AllowedPath $_ })
    $excluded = @($allPaths | Where-Object { -not (Test-AllowedPath $_) })
    return [pscustomobject]@{ All = $allPaths; Allowed = $allowed; Excluded = $excluded }
}

function Assert-SourceDocumentsSanitized {
    param([Parameter(Mandatory)][string[]]$DocumentPaths)

    $pattern = '(?i)(github\.com|\bissue\s*#\s*\d+|\bpr\s*#\s*\d+|\bissues/\d+|\bpull/\d+)'
    foreach ($path in $DocumentPaths) {
        $content = @(Invoke-Git @('show', "$GitHubRemote/${GitHubBranch}:$path")) -join [Environment]::NewLine
        if ($content -match $pattern) {
            throw "文档含 GitHub 仓库、Issue 或 PR 信息，停止发布：$path"
        }
    }
}

function Assert-AllTrackedDocumentsSanitized {
    param([string]$Revision)

    $pattern = '(github\.com|issue[[:space:]]*#[[:space:]]*[0-9]+|pr[[:space:]]*#[[:space:]]*[0-9]+|issues/[0-9]+|pull/[0-9]+)'
    $gitArgs = @('grep', '-i', '-n', '-I', '-E', $pattern)
    if (-not [string]::IsNullOrWhiteSpace($Revision)) {
        $gitArgs += $Revision
    }
    $gitArgs += @('--', '*.md', '*.html', '*.txt', '*.rst')
    $matches = & git @gitArgs 2>&1
    if ($LASTEXITCODE -eq 0) {
        $paths = @($matches | ForEach-Object {
            $line = $_.ToString()
            $first = $line.IndexOf(':')
            $second = $line.IndexOf(':', $first + 1)
            if ($first -ge 0 -and $second -gt $first) {
                $line.Substring($first + 1, $second - $first - 1)
            }
        } | Select-Object -Unique)
        throw "候选文档含 GitHub 仓库、Issue 或 PR 信息：$($paths -join ', ')"
    }
    if ($LASTEXITCODE -ne 1) {
        throw "Git 文档扫描失败：$($matches -join [Environment]::NewLine)"
    }
}

function Assert-BackendMatchesBase {
    param([Parameter(Mandatory)][string]$Revision)

    & git diff --quiet "$GitLabRemote/$GitLabBranch" $Revision -- translationtoolservice terminology-agent
    if ($LASTEXITCODE -ne 0) {
        throw "候选后端树与 $GitLabRemote/$GitLabBranch 不一致。"
    }
}

Push-Location $repoRoot
try {
    $originUrl = (Invoke-Git @('remote', 'get-url', $GitHubRemote) | Select-Object -First 1).Trim()
    $upstreamUrl = (Invoke-Git @('remote', 'get-url', $GitLabRemote) | Select-Object -First 1).Trim()
    if ($originUrl -notmatch 'github\.com[:/]deosiree/translationtool(?:\.git)?$') {
        throw "GitHub remote 身份不符：$GitHubRemote"
    }
    if ($upstreamUrl -notmatch '10\.17\.196\.23[:/]translation/translationtool(?:\.git)?$' -or $upstreamUrl -notmatch '^git@') {
        throw "GitLab remote 必须使用已核实的 SSH 地址：$GitLabRemote"
    }

    if ($Execute -and $Action -in @('Build', 'Push')) {
        $statusArgs = if ($Action -eq 'Build') { @('status', '--porcelain') } else { @('status', '--porcelain', '--untracked-files=no') }
        $dirty = @(Invoke-Git $statusArgs)
        if ($dirty.Count -gt 0) {
            throw '已跟踪文件和暂存区必须干净；先提交或安全保存现有改动。'
        }
    }

    Invoke-Git @('fetch', $GitHubRemote, "+refs/heads/${GitHubBranch}:refs/remotes/${GitHubRemote}/${GitHubBranch}") | Out-Null
    Invoke-Git @('fetch', $GitLabRemote, "+refs/heads/${GitLabBranch}:refs/remotes/${GitLabRemote}/${GitLabBranch}") | Out-Null

    $githubSha = (Invoke-Git @('rev-parse', "$GitHubRemote/$GitHubBranch") | Select-Object -First 1).Trim()
    $gitlabSha = (Invoke-Git @('rev-parse', "$GitLabRemote/$GitLabBranch") | Select-Object -First 1).Trim()
    & git merge-base --is-ancestor "$GitLabRemote/$GitLabBranch" "$GitHubRemote/$GitHubBranch"
    if ($LASTEXITCODE -ne 0) {
        throw "GitHub $GitHubBranch 尚未包含最新 GitLab 基线 $gitlabSha；先同步基线再构建。"
    }

    $changes = Get-AllowedChanges
    Write-Host "GitHub $GitHubBranch : $githubSha"
    Write-Host "GitLab $GitLabBranch : $gitlabSha"
    Write-Host "候选差异总数: $($changes.All.Count)；允许: $($changes.Allowed.Count)；排除: $($changes.Excluded.Count)"
    Write-Host '允许路径:'
    $changes.Allowed | ForEach-Object { Write-Host "  + $_" }
    Write-Host '默认排除路径:'
    $changes.Excluded | ForEach-Object { Write-Host "  - $_" }

    $documents = @($changes.Allowed | Where-Object { $_.EndsWith('.md', [StringComparison]::OrdinalIgnoreCase) })
    if ($Action -in @('Preview', 'Build')) {
        Assert-SourceDocumentsSanitized $documents
    }

    & git diff --quiet "$GitLabRemote/$GitLabBranch" "$GitHubRemote/$GitHubBranch" -- translationtoolservice terminology-agent
    if ($LASTEXITCODE -ne 0) {
        throw 'GitHub 后端差异与 GitLab 基线不一致；先修复同步，不得发布。'
    }

    if ($Action -eq 'Preview') {
        Write-Host '预演完成，未创建分支、提交或推送。'
        return
    }
    if ($Action -eq 'Build') {
        if (-not $Execute) {
            Write-Host '构建条件通过；添加 -Execute 才会创建本地分支和提交。'
            return
        }
        & git show-ref --verify --quiet "refs/heads/$PromotionBranch"
        if ($LASTEXITCODE -eq 0) {
            throw "本地分支已存在：$PromotionBranch；检查现有候选后再决定如何处理。"
        }
        if ($changes.Allowed.Count -eq 0) {
            throw '没有可发布的 allowlist 差异；不创建空发布提交。'
        }

        Invoke-Git @('switch', '--create', $PromotionBranch, "$GitLabRemote/$GitLabBranch") | Out-Null
        $patchPath = Join-Path ([IO.Path]::GetTempPath()) ("translationtool-ups-dev-" + [guid]::NewGuid().ToString('N') + '.patch')
        try {
            Invoke-Git (@('diff', '--binary', '--output', $patchPath, "$GitLabRemote/$GitLabBranch", "$GitHubRemote/$GitHubBranch", '--') + $changes.Allowed) | Out-Null
            if ((Get-Item -LiteralPath $patchPath).Length -eq 0) {
                throw '生成的发布补丁为空。'
            }
            Invoke-Git @('apply', '--index', $patchPath) | Out-Null

            $candidatePaths = @(Invoke-Git @('-c', 'core.quotePath=false', 'diff', '--cached', '--name-only', "$GitLabRemote/$GitLabBranch"))
            $unexpected = @($candidatePaths | Where-Object { -not (Test-AllowedPath $_) })
            if ($unexpected.Count -gt 0) {
                throw "候选包含未允许路径：$($unexpected -join ', ')"
            }
            Assert-AllTrackedDocumentsSanitized ''
            & git diff --cached --quiet "$GitLabRemote/$GitLabBranch" -- translationtoolservice terminology-agent
            if ($LASTEXITCODE -ne 0) {
                throw '候选提交修改后端路径。'
            }

            Invoke-Git @('commit', '-m', 'feat: 发布脱敏后的前端领先改动') | Out-Null
            Assert-BackendMatchesBase 'HEAD'
            Write-Host "本地候选已构建：$PromotionBranch @ $((Invoke-Git @('rev-parse', 'HEAD') | Select-Object -First 1).Trim())"
            Write-Host '检查完整提交差异和运行日志后，再单独执行 Action=Push。'
        }
        finally {
            if (Test-Path -LiteralPath $patchPath) {
                Remove-Item -LiteralPath $patchPath -Force
            }
        }
        return
    }

    if ($Action -in @('Verify', 'Push')) {
        $candidateRef = "refs/heads/$PromotionBranch"
        & git show-ref --verify --quiet $candidateRef
        if ($LASTEXITCODE -ne 0) {
            throw "本地发布分支不存在：$PromotionBranch"
        }
        & git merge-base --is-ancestor "$GitLabRemote/$GitLabBranch" $candidateRef
        if ($LASTEXITCODE -ne 0) {
            throw '发布分支不包含当前 GitLab develop；目标已前进，请重新构建。'
        }
        Assert-BackendMatchesBase $candidateRef

        $candidatePaths = @(Invoke-Git @('-c', 'core.quotePath=false', 'diff', '--name-only', "$GitLabRemote/$GitLabBranch", $candidateRef))
        $unexpected = @($candidatePaths | Where-Object { -not (Test-AllowedPath $_) })
        if ($unexpected.Count -gt 0) {
            throw "候选包含未允许路径：$($unexpected -join ', ')"
        }
        Assert-AllTrackedDocumentsSanitized $candidateRef

        if ($Action -eq 'Verify' -or -not $Execute) {
            Write-Host "发布验证通过，未推送。候选 SHA: $((Invoke-Git @('rev-parse', $candidateRef) | Select-Object -First 1).Trim())"
            Write-Host '添加 -Execute 才会直接推送至 GitLab develop。'
            return
        }

        Invoke-Git @('push', $GitLabRemote, "refs/heads/${PromotionBranch}:refs/heads/${GitLabBranch}") | Out-Null
        $publishedSha = ((Invoke-Git @('ls-remote', $GitLabRemote, "refs/heads/$GitLabBranch") | Select-Object -First 1).ToString() -split '\s+')[0]
        $candidateSha = (Invoke-Git @('rev-parse', $candidateRef) | Select-Object -First 1).Trim()
        if ($publishedSha -ne $candidateSha) {
            throw "推送后远端 SHA 不匹配：candidate=$candidateSha remote=$publishedSha"
        }
        Write-Host "GitLab $GitLabBranch 已读回：$publishedSha"
    }
}
finally {
    Pop-Location
}
