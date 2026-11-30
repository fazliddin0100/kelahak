# Mezon agentini yig'ish (dasturchi kompyuterida, .NET 8 SDK kerak).
# Natija: agent\dist\  (MezonAgent.exe, appsettings.json, install.ps1, uninstall.ps1)
#   powershell -ExecutionPolicy Bypass -File agent\build.ps1
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$project = Join-Path $root 'MezonAgent\MezonAgent.csproj'
$dist = Join-Path $root 'dist'

if (-not (Get-Command dotnet -ErrorAction SilentlyContinue)) {
  throw '.NET 8 SDK topilmadi. https://dotnet.microsoft.com/download/dotnet/8.0 dan o''rnating.'
}

if (Test-Path $dist) { Remove-Item -Recurse -Force $dist }
& dotnet publish $project -c Release -o $dist
if ($LASTEXITCODE -ne 0) { throw "dotnet publish xato bilan tugadi ($LASTEXITCODE)" }

Copy-Item (Join-Path $root 'install.ps1') $dist
Copy-Item (Join-Path $root 'uninstall.ps1') $dist
Get-ChildItem $dist -Filter '*.pdb' | Remove-Item -Force

# Ruxsat etilgan saytlar: .env.production.local dagi MEZON_DOMAIN va MEZON_SERVER_IPS dan
$envFile = Join-Path (Split-Path -Parent $root) '.env.production.local'
if (Test-Path $envFile) {
  $vals = @{}
  foreach ($line in Get-Content $envFile) {
    if ($line -match '^\s*(MEZON_DOMAIN|MEZON_SERVER_IPS)\s*=(.*)$') {
      $vals[$Matches[1]] = ($Matches[2] -replace '\s+#.*$', '' -replace '^#.*$', '').Trim().Trim('"', "'")
    }
  }
  $origins = @()
  $domain = ("" + $vals['MEZON_DOMAIN']).ToLowerInvariant() -replace '^https?://', '' -replace '/+$', ''
  if ($domain) { $origins += "https://$domain" }
  foreach ($ip in ("" + $vals['MEZON_SERVER_IPS']).Split(',')) {
    if ($ip.Trim()) { $origins += "https://$($ip.Trim())" }
  }
  if ($origins.Count -gt 0) {
    $cfgFile = Join-Path $dist 'appsettings.json'
    $cfg = Get-Content $cfgFile -Raw | ConvertFrom-Json
    $cfg.Agent.AllowedOrigins = @($origins)
    $cfg | ConvertTo-Json -Depth 10 | Set-Content $cfgFile -Encoding UTF8
    Write-Host ("Ruxsat etilgan saytlar: " + ($origins -join ', '))
  }
}

Write-Host ''
Write-Host "Tayyor: $dist"
Get-ChildItem $dist | Select-Object Name, Length | Format-Table -AutoSize
