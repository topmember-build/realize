<#
  Downloads the latest Solana Mobile "Fake Wallet" APK and installs it on the
  connected emulator or device. This is the wallet judges use to test the
  connect + sign flow without a real Seeker.

  Usage (after the emulator is running):
      powershell -ExecutionPolicy Bypass -File scripts/install-fakewallet.ps1
#>
param(
  [string]$Adb = "$env:ANDROID_HOME\platform-tools\adb.exe",
  [string]$ApkUrl = ''
)

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'

if (-not (Test-Path $Adb)) {
  $Adb = Join-Path $env:LOCALAPPDATA 'Android\Sdk\platform-tools\adb.exe'
}
if (-not (Test-Path $Adb)) { throw 'adb not found. Run scripts/install-android-sdk.ps1 first.' }

$devices = & $Adb devices | Select-String -Pattern '\tdevice$'
if (-not $devices) { throw 'No device or emulator connected. Start the AVD first (emulator -avd realize_api35).' }

if (-not $ApkUrl) {
  Write-Host 'Looking up the latest fakewallet release...' -ForegroundColor Cyan
  $release = Invoke-RestMethod -Uri 'https://api.github.com/repos/solana-mobile/mobile-wallet-adapter/releases/latest' `
    -Headers @{ 'User-Agent' = 'realize-setup' } -TimeoutSec 120
  $asset = $release.assets |
    Where-Object { $_.name -match 'fakewallet.*\.apk$' } |
    Select-Object -First 1
  if (-not $asset) {
    $asset = $release.assets | Where-Object { $_.name -match '\.apk$' } | Select-Object -First 1
  }
  if (-not $asset) { throw "No APK in release $($release.tag_name). Download it manually from https://github.com/solana-mobile/mobile-wallet-adapter/releases" }
  $ApkUrl = $asset.browser_download_url
  Write-Host "    $($release.tag_name): $($asset.name)" -ForegroundColor Green
}

$apk = Join-Path $env:TEMP 'fakewallet.apk'
Write-Host "Downloading $ApkUrl" -ForegroundColor Cyan
Invoke-WebRequest -Uri $ApkUrl -OutFile $apk -UseBasicParsing -TimeoutSec 900

Write-Host 'Installing...' -ForegroundColor Cyan
& $Adb install -r $apk
& $Adb shell pm list packages | Select-String 'fakewallet'
Write-Host 'Done. The Fake Wallet should appear in the emulator app drawer.' -ForegroundColor Cyan
