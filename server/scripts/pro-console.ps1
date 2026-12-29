#requires -Version 5.1
$ErrorActionPreference = 'Stop'
$node = (Get-Command node.exe -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1).Source
if (!$node -and (Test-Path "$env:ProgramFiles\nodejs\node.exe")) { $node = "$env:ProgramFiles\nodejs\node.exe" }
if (!$node -or [int](& $node -p 'parseInt(process.versions.node)') -lt 18) {
    throw '请安装 Node.js 18 或更高版本后重新打开工具。'
}
$prevUrl=$env:LLM_REDIS_URL
$prevToken=$env:LLM_REDIS_TOKEN
try {
    if (!$prevUrl) { $env:LLM_REDIS_URL=(Read-Host 'Upstash REST URL').Trim() }
    if (!$prevToken) {
        $secret = Read-Host 'Upstash REST Token' -AsSecureString
        try { $env:LLM_REDIS_TOKEN = ([System.Net.NetworkCredential]::new('', $secret)).Password.Trim() }
        finally { $secret.Dispose() }
    }
    Write-Host 'Glossy Pro · 仅管理员使用。激活码只显示一次，请勿分享整个终端截图。'
    Write-Host 'status 查看预算、库存、发码分配及剩余可售份数（只读）'
    Write-Host 'init-stock 首次建立库存 | stock 查库存 | issue PRO 1 发一个激活码'
    Write-Host 'issue T10 1 / issue T50 1 / issue D5 1 发一张充值码'
    Write-Host 'show / freeze / resume / reset-devices 后接授权编号 | refund 退款 / settle 确认已交付，后接授权编号和任务号'
    Write-Host 'replace 按提示输入旧码，或 replace 授权编号。仅更换未激活且未售出的 PRO 码。'
    Write-Host 'exit 退出'
    while ($true) {
        $line=(Read-Host 'Glossy').Trim()
        if ($line -eq 'exit') { break }
        if (!$line) { continue }
        $parts=$line -split '\s+'
        if ($parts[0] -eq 'replace') {
            if ($parts.Count -eq 1) {
                $old = Read-Host '输入未售出的旧 PRO 激活码（隐藏输入）' -AsSecureString
                $sha = [System.Security.Cryptography.SHA256]::Create()
                try {
                    $value = ([System.Net.NetworkCredential]::new('', $old)).Password.Trim()
                    if ($value -cnotmatch '^PRO-[a-f0-9]{32}$') { Write-Warning '旧码格式不正确'; continue }
                    $id = [BitConverter]::ToString($sha.ComputeHash([Text.Encoding]::UTF8.GetBytes($value))).Replace('-', '').ToLowerInvariant()
                    $parts = @('replace', $id)
                    Write-Host "旧授权编号 $id"
                } finally {
                    $value = $null
                    $sha.Dispose()
                    $old.Dispose()
                }
            }
            if ($parts.Count -ne 2 -or $parts[1] -cnotmatch '^[a-f0-9]{64}$') { Write-Warning '请输入 replace 和第二列授权编号'; continue }
            if ((Read-Host '请先撤下旧码，确认未售出。旧码立即失效，确认更换请输入 YES') -cne 'YES') { continue }
        } elseif ($parts[0] -in @('issue','init-stock','freeze','resume','reset-devices','settle','refund')) {
            if ((Read-Host "即将写入 Redis，确认 $line 请键入 YES") -cne 'YES') { continue }
        } elseif ($parts[0] -notin @('stock','show','status')) { Write-Warning '未知操作'; continue }
        & $node (Join-Path $PSScriptRoot 'pro-admin.mjs') @parts
        if ($LASTEXITCODE -and $parts[0] -eq 'status') { Write-Warning '查询失败，没有更改额度。' } elseif ($LASTEXITCODE) { Write-Warning '操作未确认，请检查库存后再决定是否重试。' }
    }
} finally {
    $env:LLM_REDIS_URL=$prevUrl
    $env:LLM_REDIS_TOKEN=$prevToken
}
