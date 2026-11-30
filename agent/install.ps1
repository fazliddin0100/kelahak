# Mezon agentini user kompyuteriga Windows xizmati sifatida o'rnatish.
# Administrator sifatida ishga tushiring (dist papkasi ichida):
#   powershell -ExecutionPolicy Bypass -File install.ps1
#   powershell -ExecutionPolicy Bypass -File install.ps1 -Origin https://192.168.100.12
#   ... -Details   (oxirida MAC, disk seriyasi va qurilma kalitini ham ko'rsatadi)
#   ... -Yes       (rozilik oldindan berilgan: savol so'ralmaydi)
param(
  [string]$Origin = '',
  [switch]$Details,
  [switch]$Yes,
  [string]$InstallDir = (Join-Path $env:ProgramFiles 'MezonAgent')
)
$ErrorActionPreference = 'Stop'
$serviceName = 'MezonAgent'
$src = Split-Path -Parent $MyInvocation.MyCommand.Path

$principal = New-Object Security.Principal.WindowsPrincipal([Security.Principal.WindowsIdentity]::GetCurrent())
if (-not $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
  throw 'Administrator sifatida ishga tushiring.'
}
if (-not (Test-Path (Join-Path $src 'MezonAgent.exe'))) {
  throw 'MezonAgent.exe topilmadi. Avval agent\build.ps1 bilan yig''ing va dist papkasidan ishga tushiring.'
}

# Rozilik: agent nima qilishi va qaysi ma'lumotlarni o'qishi oldindan ko'rsatiladi
Write-Host ''
Write-Host 'Mezon E-IMZO agenti shu kompyuterga Windows xizmati sifatida o''rnatiladi.'
Write-Host 'Agent quyidagilarni o''qiydi va faqat Mezon saytiga (imzo qo''yilganda) beradi:'
Write-Host '  - kompyuter nomi va jismoniy tarmoq kartalarining MAC manzillari;'
Write-Host '  - Windows o''rnatilgan diskning (C:) seriya raqami va modeli;'
Write-Host '  - ulangan fleshkadagi E-IMZO kalit fayli (.mzk) va sertifikat (.crt), fleshka seriya raqami.'
Write-Host 'Boshqa disklarga (D:, E:, ...) murojaat qilmaydi, boshqa fayllarni o''qimaydi va hech'
Write-Host 'qanday ma''lumotni tarmoqqa o''zi yubormaydi: faqat shu kompyuterdagi brauzerga (127.0.0.1) javob beradi.'
Write-Host 'Kompyuter uchun eksport qilinmaydigan qurilma kaliti yaratiladi (TPM yoki Windows kalit ombori).'
Write-Host 'O''chirish: uninstall.ps1'
Write-Host ''
if (-not $Yes) {
  $answer = Read-Host 'O''rnatishga rozimisiz? (ha / yo''q)'
  if ($answer.Trim().ToLowerInvariant() -notin @('ha', 'h', 'yes', 'y', 'da', 'd')) {
    Write-Host 'O''rnatish bekor qilindi. Hech narsa o''zgartirilmadi.'
    return
  }
}

Write-Host 'Mezon agenti o''rnatilmoqda...'

# Eski xizmat bo'lsa to'xtatiladi (qurilma kaliti Windows omborida qoladi - o'zgarmaydi)
$existing = Get-Service -Name $serviceName -ErrorAction SilentlyContinue
if ($existing) {
  if ($existing.Status -ne 'Stopped') { Stop-Service $serviceName -Force; Start-Sleep -Seconds 2 }
}

Write-Host "  1/3 Fayllar nusxalanmoqda: $InstallDir"
New-Item -ItemType Directory -Force $InstallDir | Out-Null
Copy-Item (Join-Path $src 'MezonAgent.exe') $InstallDir -Force
$cfgDst = Join-Path $InstallDir 'appsettings.json'
if (-not (Test-Path $cfgDst)) { Copy-Item (Join-Path $src 'appsettings.json') $cfgDst }

# Ruxsat etilgan saytlar: -Origin (vergul bilan bir nechta) yoki yangi versiyadagi appsettings.json.
# Yangilashda o'rnatilgan sozlamadagi saytlar saqlanadi, yangilari qo'shiladi.
$cfg = Get-Content $cfgDst -Raw | ConvertFrom-Json
if ($Origin) {
  $cfg.Agent.AllowedOrigins = @($Origin.Split(',') | ForEach-Object { $_.Trim().TrimEnd('/') } | Where-Object { $_ })
} else {
  $srcCfg = Get-Content (Join-Path $src 'appsettings.json') -Raw | ConvertFrom-Json
  $cfg.Agent.AllowedOrigins = @(@($cfg.Agent.AllowedOrigins) + @($srcCfg.Agent.AllowedOrigins) | Where-Object { $_ } | Select-Object -Unique)
}
$cfg | ConvertTo-Json -Depth 10 | Set-Content $cfgDst -Encoding UTF8
Write-Host ("  Ruxsat etilgan saytlar: " + (@($cfg.Agent.AllowedOrigins) -join ', '))

# Papkaga faqat Administratorlar va SYSTEM yoza oladi (dasturni almashtirib bo'lmasin)
& icacls $InstallDir /inheritance:r /grant:r '*S-1-5-32-544:(OI)(CI)F' '*S-1-5-18:(OI)(CI)F' '*S-1-5-32-545:(OI)(CI)RX' | Out-Null

Write-Host '  2/3 Windows xizmati sozlanmoqda'
$exe = '"' + (Join-Path $InstallDir 'MezonAgent.exe') + '"'
if (-not $existing) {
  & sc.exe create $serviceName binPath= $exe start= auto obj= LocalSystem DisplayName= 'Mezon E-IMZO agenti' | Out-Null
  & sc.exe description $serviceName 'Mezon: kompyuter belgilari (MAC, disk seriyasi) va qurilma kaliti bilan imzo' | Out-Null
  & sc.exe failure $serviceName reset= 86400 actions= restart/5000/restart/5000/restart/30000 | Out-Null
} else {
  & sc.exe config $serviceName binPath= $exe start= auto | Out-Null
}
Write-Host '  3/3 Xizmat ishga tushirilmoqda (birinchi marta qurilma kaliti yaratiladi, 1 daqiqagacha)'
Start-Service $serviceName

$cfg = Get-Content $cfgDst -Raw | ConvertFrom-Json
$port = $cfg.Agent.Port
$allowed = $cfg.Agent.AllowedOrigins[0]
# Birinchi ishga tushishda TPM kaliti va disk seriyasi o'qilishi vaqt oladi - 90 soniyagacha kutiladi
$info = $null
$lastError = ''
for ($i = 0; $i -lt 30 -and -not $info; $i++) {
  Start-Sleep -Seconds 3
  if ((Get-Service $serviceName).Status -eq 'Stopped') { $lastError = 'xizmat to''xtab qoldi'; break }
  try {
    $info = Invoke-RestMethod -Uri "http://127.0.0.1:$port/v1/info" -Headers @{ Origin = $allowed } -TimeoutSec 20
  } catch {
    $lastError = $_.Exception.Message
    Write-Host '.' -NoNewline
  }
}
Write-Host ''
try {
  if (-not $info) { throw $lastError }
  Write-Host 'Mezon agenti o''rnatildi.'
  if (-not $Details) { return }
  Write-Host ("  Kompyuter:      {0}" -f $info.hostname)
  Write-Host ("  MAC:            {0}" -f $info.mac)
  Write-Host ("  Disk seriyasi:  {0}" -f $info.diskSerial)
  Write-Host ("  Qurilma kaliti: {0} (SHA-256 {1})" -f $(if ($info.hardwareKey) { 'TPM' } else { 'dasturiy' }), $info.publicKeySha256)
  Write-Host ("  Ruxsat etilgan saytlar: {0}" -f (@($cfg.Agent.AllowedOrigins) -join ', '))
} catch {
  Write-Warning "Xizmat ishga tushdi, lekin javob olinmadi: $($_.Exception.Message)"
  Write-Warning 'Windows jurnali (Event Viewer > Application, manba: MezonAgent) ni tekshiring.'
}
