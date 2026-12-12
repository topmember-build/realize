<#
  Installs a CLI-only Android SDK (adb, build-tools, platforms, emulator, system image)
  plus a local JDK 17, and creates an AVD for the Realize demo.

  Usage (from the repo root):
      powershell -ExecutionPolicy Bypass -File scripts/install-android-sdk.ps1

  No admin rights required. Re-running is safe: it skips what is already installed.
#>
param(
  [string]$SdkPath = (Join-Path $env:LOCALAPPDATA 'Android\Sdk'),
  [string]$JdkRoot = (Join-Path $env:LOCALAPPDATA 'jdk'),
  [string]$ApiLevel = '35',
  [string]$AvdName = 'realize_api35',
  [switch]$SkipEmulator
)

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'

function Step($message) { Write-Host "`n==> $message" -ForegroundColor Cyan }
function Ok($message) { Write-Host "    $message" -ForegroundColor Green }
function Warn($message) { Write-Host "    $message" -ForegroundColor Yellow }

function Test-Jdk([string]$home) {
  if (-not $home) { return $false }
  return Test-Path (Join-Path $home 'bin\java.exe')
}

# ---------------------------------------------------------------- Java ------
Step 'Checking Java 17'
$jdkHome = $null
if (Test-Jdk $env:JAVA_HOME) { $jdkHome = $env:JAVA_HOME; Ok "JAVA_HOME already set: $jdkHome" }

if (-not $jdkHome) {
  foreach ($candidate in @(
      (Join-Path $JdkRoot 'current'),
      'C:\Program Files\Microsoft\jdk-17*',
      'C:\Program Files\Eclipse Adoptium\jdk-17*',
      'C:\Program Files\Android\Android Studio\jbr'
    )) {
    $found = Get-ChildItem $candidate -Directory -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($found -and (Test-Jdk $found.FullName)) { $jdkHome = $found.FullName; break }
    if ($candidate -notlike '*`**' -and (Test-Jdk $candidate)) { $jdkHome = $candidate; break }
  }
}

if (-not $jdkHome) {
  Warn 'No JDK found. Downloading Temurin 17 (zip, no installer, no admin)...'
  New-Item -ItemType Directory -Force $JdkRoot | Out-Null
  $zip = Join-Path $env:TEMP 'temurin17.zip'
  $url = 'https://api.adoptium.net/v3/binary/latest/17/ga/windows/x64/jdk/hotspot/normal/eclipse?project=jdk'
  Invoke-WebRequest -Uri $url -OutFile $zip -UseBasicParsing -TimeoutSec 1800
  Ok ("downloaded {0:N0} MB" -f ((Get-Item $zip).Length / 1MB))
  $extract = Join-Path $JdkRoot 'unpack'
  if (Test-Path $extract) { Remove-Item -Recurse -Force $extract }
  New-Item -ItemType Directory -Force $extract | Out-Null
  & tar.exe -xf $zip -C $extract
  $inner = Get-ChildItem $extract -Directory | Select-Object -First 1
  if (-not $inner) { throw 'JDK zip did not contain a folder.' }
  $target = Join-Path $JdkRoot 'current'
  if (Test-Path $target) { Remove-Item -Recurse -Force $target }
  Move-Item $inner.FullName $target
  Remove-Item -Recurse -Force $extract
  Remove-Item $zip -Force
  $jdkHome = $target
}

$env:JAVA_HOME = $jdkHome
$env:Path = "$jdkHome\bin;$env:Path"
[Environment]::SetEnvironmentVariable('JAVA_HOME', $jdkHome, 'User')
Ok (& (Join-Path $jdkHome 'bin\java.exe') -version 2>&1 | Select-Object -First 1)

# ------------------------------------------------------- Command line tools -
Step "Preparing SDK at $SdkPath"
New-Item -ItemType Directory -Force $SdkPath | Out-Null
$sdkManager = Join-Path $SdkPath 'cmdline-tools\latest\bin\sdkmanager.bat'
if (-not (Test-Path $sdkManager)) {
  $zip = Join-Path $env:TEMP 'android-cmdline-tools.zip'
  $urls = @(
    'https://dl.google.com/android/repository/commandlinetools-win-13114758_latest.zip',
    'https://dl.google.com/android/repository/commandlinetools-win-11076708_latest.zip'
  )
  $downloaded = $false
  foreach ($url in $urls) {
    try {
      Write-Host "    downloading $url"
      Invoke-WebRequest -Uri $url -OutFile $zip -UseBasicParsing -TimeoutSec 900
      $downloaded = $true
      break
    } catch {
      Warn "download failed ($($_.Exception.Message)); trying next mirror"
    }
  }
  if (-not $downloaded) { throw 'Could not download Android command line tools.' }

  $tmp = Join-Path $SdkPath 'cmdline-tools-tmp'
  if (Test-Path $tmp) { Remove-Item -Recurse -Force $tmp }
  New-Item -ItemType Directory -Force $tmp | Out-Null
  & tar.exe -xf $zip -C $tmp
  New-Item -ItemType Directory -Force (Join-Path $SdkPath 'cmdline-tools') | Out-Null
  Move-Item (Join-Path $tmp 'cmdline-tools') (Join-Path $SdkPath 'cmdline-tools\latest') -Force
  Remove-Item -Recurse -Force $tmp
  Ok 'command line tools installed'
} else {
  Ok 'command line tools already present'
}

# ------------------------------------------------------------- Licences -----
Step 'Accepting SDK licences'
$yes = ("y`n" * 60)
$yes | & $sdkManager --sdk_root=$SdkPath --licenses | Out-Null

# ------------------------------------------------------------- Packages -----
Step 'Installing SDK packages (this is the long part)'
$packages = @(
  'platform-tools',
  "platforms;android-$ApiLevel",
  "build-tools;$ApiLevel.0.0",
  'platforms;android-36',
  'build-tools;36.0.0'
)
if (-not $SkipEmulator) {
  $packages += 'emulator'
  $packages += "system-images;android-$ApiLevel;google_apis;x86_64"
}
foreach ($package in $packages) {
  try {
    & $sdkManager --sdk_root=$SdkPath $package 2>&1 | Select-Object -Last 2 | ForEach-Object { Write-Host "    $_" }
  } catch {
    Warn "package $package failed: $($_.Exception.Message)"
  }
}

# ----------------------------------------------------------- Environment ----
Step 'Setting ANDROID_HOME, JAVA_HOME and PATH (user scope)'
[Environment]::SetEnvironmentVariable('ANDROID_HOME', $SdkPath, 'User')
[Environment]::SetEnvironmentVariable('ANDROID_SDK_ROOT', $SdkPath, 'User')
$env:ANDROID_HOME = $SdkPath
$env:ANDROID_SDK_ROOT = $SdkPath
$userPath = [Environment]::GetEnvironmentVariable('Path', 'User')
foreach ($dir in @('platform-tools', 'emulator', 'cmdline-tools\latest\bin', 'build-tools\latest')) {
  $full = Join-Path $SdkPath $dir
  if ($userPath -notlike "*$full*") { $userPath = if ($userPath) { "$userPath;$full" } else { $full } }
  if ($env:Path -notlike "*$full*") { $env:Path = "$full;$env:Path" }
}
[Environment]::SetEnvironmentVariable('Path', $userPath, 'User')
Ok 'environment updated (open a new terminal to see it)'

# ------------------------------------------------------------------ AVD -----
if (-not $SkipEmulator) {
  Step "Creating AVD $AvdName"
  $avdManager = Join-Path $SdkPath 'cmdline-tools\latest\bin\avdmanager.bat'
  $image = "system-images;android-$ApiLevel;google_apis;x86_64"
  $existing = & $avdManager list avd 2>&1 | Out-String
  if ($existing -match [regex]::Escape($AvdName)) {
    Ok 'AVD already exists'
  } else {
    'no' | & $avdManager create avd -n $AvdName -k $image --force 2>&1 | Select-Object -Last 2 | ForEach-Object { Write-Host "    $_" }
  }
}

# ----------------------------------------------------------------- Verify ---
Step 'Verifying'
$adb = Join-Path $SdkPath 'platform-tools\adb.exe'
if (Test-Path $adb) { & $adb version | Select-Object -First 2 | ForEach-Object { Write-Host "    $_" } } else { Warn 'adb missing' }
$emu = Join-Path $SdkPath 'emulator\emulator.exe'
if (Test-Path $emu) {
  & $emu -list-avds | ForEach-Object { Write-Host "    AVD: $_" }
  & $emu -accel-check 2>&1 | Select-Object -First 3 | ForEach-Object { Write-Host "    $_" }
} else {
  Warn 'emulator missing'
}
Write-Host "`nDone. Open a new terminal, then: adb devices" -ForegroundColor Cyan
Write-Host "Start the emulator with: emulator -avd $AvdName" -ForegroundColor Cyan
