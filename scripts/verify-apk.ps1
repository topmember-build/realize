# Verifies a built APK before it is handed to judges.
#
#   powershell -ExecutionPolicy Bypass -File scripts/verify-apk.ps1 -Apk path\to\app-release.apk
#
# Checks:
#   1. package id, version, min/target SDK and ABIs (aapt2)
#   2. signature (apksigner)
#   3. the CoinGecko key and key prefixes are absent from the bundle and dex
#
# The key is read from server/.dev.vars, so the check uses the real secret rather
# than a guess. Exit code 1 means do not ship this build.

param(
  [Parameter(Mandatory = $true)][string]$Apk,
  # Resolved in the body: $PSScriptRoot is not available in a parameter default
  # under Windows PowerShell 5.1.
  [string]$KeyFile
)

$ErrorActionPreference = 'Stop'
if (-not $KeyFile) { $KeyFile = Join-Path $PSScriptRoot '..\server\.dev.vars' }
if (-not (Test-Path $Apk)) { throw "APK not found: $Apk" }
$Apk = (Resolve-Path $Apk).Path
$sdk = $env:ANDROID_HOME
if (-not $sdk) { $sdk = Join-Path $env:LOCALAPPDATA 'Android\Sdk' }

function Ok([string]$m) { Write-Host "  OK   $m" -ForegroundColor Green }
function Bad([string]$m) { Write-Host "  FAIL $m" -ForegroundColor Red }
function Info([string]$m) { Write-Host "       $m" }

$failed = $false

Write-Host "`nAPK: $Apk"
Info ("{0:N1} MB" -f ((Get-Item $Apk).Length / 1MB))

$stage = Join-Path $env:TEMP ('apk-verify-' + [guid]::NewGuid().ToString('N').Substring(0, 8))
New-Item -ItemType Directory -Force $stage | Out-Null
& tar.exe -xf $Apk -C $stage
if ($LASTEXITCODE -ne 0) { throw 'Could not unpack the APK.' }

# apksigner is a jar launcher: it needs a JDK even though nothing here compiles.
if (-not $env:JAVA_HOME -or -not (Test-Path (Join-Path $env:JAVA_HOME 'bin\java.exe'))) {
  $jdk = Join-Path $env:LOCALAPPDATA 'jdk\current'
  if (Test-Path (Join-Path $jdk 'bin\java.exe')) {
    $env:JAVA_HOME = $jdk
    $env:Path = "$jdk\bin;$env:Path"
  }
}

$bundle = Join-Path $stage 'assets\index.android.bundle'

# ------------------------------------------------------------------ package --
$aapt = Get-ChildItem (Join-Path $sdk 'build-tools') -Directory -ErrorAction SilentlyContinue |
  Sort-Object Name -Descending | ForEach-Object { Join-Path $_.FullName 'aapt2.exe' } |
  Where-Object { Test-Path $_ } | Select-Object -First 1

Write-Host "`nPackage"
if ($aapt) {
  $badging = & $aapt dump badging $Apk 2>&1 | Out-String
  ($badging -split "`r?`n" | Select-String -Pattern '^package:|^sdkVersion|^targetSdkVersion|^native-code') |
    ForEach-Object { Info $_.Line.Trim() }
} else {
  Bad 'aapt2 not found (install build-tools)'
  $failed = $true
}

# ---------------------------------------------------------------- signature --
Write-Host "`nSignature"
$signer = Get-ChildItem (Join-Path $sdk 'build-tools') -Directory -ErrorAction SilentlyContinue |
  Sort-Object Name -Descending | ForEach-Object { Join-Path $_.FullName 'apksigner.bat' } |
  Where-Object { Test-Path $_ } | Select-Object -First 1
if ($signer) {
  # Capture before slicing: piping into Select-Object -First stops apksigner
  # mid-write and turns a good signature into a non-zero exit.
  $verify = (& $signer verify --print-certs $Apk 2>&1 | Out-String)
  $code = $LASTEXITCODE
  ($verify -split "`r?`n" | Where-Object { $_ -match 'Signer|scheme' } | Select-Object -First 4) |
    ForEach-Object { Info $_.Trim() }
  if ($code -eq 0) { Ok 'signature verifies' } else { Bad 'signature did not verify'; $failed = $true }
} else {
  Bad 'apksigner not found'
  $failed = $true
}

# -------------------------------------------------------------------- leaks --
Write-Host "`nSecrets"
$needles = @('CG-', 'x-cg-pro-api-key', 'x-cg-demo-api-key')
if (Test-Path $KeyFile) {
  foreach ($line in Get-Content $KeyFile) {
    if ($line -match '^\s*CG_KEY\s*=\s*(\S+)') { $needles += $Matches[1] }
  }
  Info "checked against the key in $KeyFile"
} else {
  Info "no $KeyFile; checking prefixes only"
}

$targets = @()
if (Test-Path $bundle) { $targets += $bundle } else { Bad 'assets/index.android.bundle missing (no JS bundle?)'; $failed = $true }
$targets += Get-ChildItem $stage -Filter 'classes*.dex' -File | Select-Object -ExpandProperty FullName
$targets += Get-ChildItem $stage -Recurse -File -Include '*.bundle', '*.json', '*.arsc' |
  Where-Object { $_.FullName -ne $bundle } | Select-Object -ExpandProperty FullName

$hits = 0
foreach ($target in $targets) {
  foreach ($needle in $needles) {
    $found = & findstr.exe /m /c:$needle $target 2>$null
    if ($LASTEXITCODE -eq 0 -and $found) {
      Bad "found `"$needle`" in $(Split-Path $target -Leaf)"
      $hits++
    }
  }
}
if ($hits -eq 0) { Ok 'no CoinGecko key or key header in the bundle, dex or resources' } else { $failed = $true }

# The proxy URL is what the APK is allowed to know.
if (Test-Path $bundle) {
  $api = & findstr.exe /m /c:"EXPO_PUBLIC_REALIZE_API" $bundle 2>$null
  $https = & findstr.exe /m /c:"https://" $bundle 2>$null
  if ($api) { Info 'bundle carries a configured API base' }
  Info ('bundle mentions https:// at least once: ' + [bool]$https)
}

Remove-Item $stage -Recurse -Force -ErrorAction SilentlyContinue

Write-Host ''
if ($failed) {
  Write-Host 'NOT SAFE TO SHIP' -ForegroundColor Red
  exit 1
}
Write-Host 'APK checks passed' -ForegroundColor Green
