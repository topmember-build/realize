<#
  Installs a CLI-only Android SDK (adb, sdkmanager, build-tools, platforms),
  a local JDK 17, and optionally the emulator + an AVD.

  No admin rights. No Android Studio. Safe to re-run: finished pieces are skipped,
  and downloads resume from where the last attempt stopped.

  Usage (from the repo root):
      powershell -ExecutionPolicy Bypass -File scripts/install-android-sdk.ps1

  Add the emulator and an AVD (bigger download, ~1.9 GB):
      powershell -ExecutionPolicy Bypass -File scripts/install-android-sdk.ps1 -IncludeEmulator

  This machine's link to dl.google.com is slow, so archives come from the Tencent
  mirror by default. Pass -Mirror 'https://dl.google.com/android/repository' to use Google.
#>
param(
  [string]$SdkPath = (Join-Path $env:LOCALAPPDATA 'Android\Sdk'),
  [string]$JdkRoot = (Join-Path $env:LOCALAPPDATA 'jdk'),
  [string]$AvdName = 'realize_api35',
  [string]$Mirror = 'https://mirrors.cloud.tencent.com/AndroidSDK',
  [switch]$IncludeEmulator,
  [switch]$SkipEmulator
)

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$DownloadDir = Join-Path $env:TEMP 'realize-dl'

function Step([string]$message) { Write-Host "`n==> $message" -ForegroundColor Cyan }
function Ok([string]$message) { Write-Host "    $message" -ForegroundColor Green }
function Warn([string]$message) { Write-Host "    $message" -ForegroundColor Yellow }

# Native tools (java, sdkmanager, avdmanager) write progress to stderr. PowerShell
# turns that into error records, and with $ErrorActionPreference = 'Stop' the
# script would abort on a perfectly successful `java -version`. Capture, never throw.
function Capture-Native([scriptblock]$call) {
  $previous = $ErrorActionPreference
  $ErrorActionPreference = 'Continue'
  try { return (& $call 2>&1 | Out-String) } finally { $ErrorActionPreference = $previous }
}

New-Item -ItemType Directory -Force $DownloadDir, $SdkPath | Out-Null

# ---------------------------------------------------------------- helpers ---

function Get-Curl {
  $curl = Get-Command curl.exe -ErrorAction SilentlyContinue
  if (-not $curl) { throw 'curl.exe not found. It ships with Windows 10 1803+.' }
  return $curl.Source
}

function Save-File([string]$Url, [string]$Dest, [string]$Sha1 = '') {
  if (Test-Path $Dest) {
    $complete = if ($Sha1) {
      (Get-FileHash $Dest -Algorithm SHA1).Hash -eq $Sha1.ToUpperInvariant()
    } else {
      Test-Zip $Dest
    }
    if ($complete) {
      Ok "$(Split-Path $Dest -Leaf) already downloaded"
      return
    }
    Remove-Item $Dest -Force
  }

  $curl = Get-Curl
  Write-Host "    downloading $(Split-Path $Dest -Leaf) ($Url)"
  # -C - resumes a partial file; --retry-all-errors survives a dropped connection.
  & $curl -L -C - -sS --retry 12 --retry-delay 5 --retry-all-errors `
    --speed-time 120 --speed-limit 1000 -o $Dest $Url
  if ($LASTEXITCODE -ne 0) { throw "download failed: $Url (curl exit $LASTEXITCODE)" }

  if ($Sha1) {
    $actual = (Get-FileHash $Dest -Algorithm SHA1).Hash
    if ($actual -ne $Sha1.ToUpperInvariant()) {
      Remove-Item $Dest -Force
      throw "checksum mismatch for $(Split-Path $Dest -Leaf)"
    }
  }
  Ok ("{0} ({1:N1} MB)" -f (Split-Path $Dest -Leaf), ((Get-Item $Dest).Length / 1MB))
}

function Expand-Zip([string]$Zip, [string]$Dest) {
  New-Item -ItemType Directory -Force $Dest | Out-Null
  # bsdtar (tar.exe) is much faster than Expand-Archive on these archives.
  & tar.exe -xf $Zip -C $Dest
  if ($LASTEXITCODE -ne 0) { throw "could not extract $Zip" }
}

function Test-Zip([string]$Zip) {
  & tar.exe -tf $Zip *> $null
  return $LASTEXITCODE -eq 0
}

function Install-Arc([string]$Zip, [string]$Target, [string]$ExpectedName) {
  $stage = Join-Path $DownloadDir ('stage-' + [guid]::NewGuid().ToString('N'))
  Expand-Zip $Zip $stage
  $root = Get-ChildItem $stage -Directory | Select-Object -First 1
  if (-not $root) { throw "$Zip did not contain a directory" }
  if (Test-Path $Target) { Remove-Item -Recurse -Force $Target }
  New-Item -ItemType Directory -Force (Split-Path $Target -Parent) | Out-Null
  Move-Item $root.FullName $Target
  Remove-Item -Recurse -Force $stage
  if ($ExpectedName -and -not (Test-Path (Join-Path $Target $ExpectedName))) {
    throw "$Target does not look right (missing $ExpectedName)"
  }
}

function Get-RepoIndex([string]$RelativeXml) {
  $cache = Join-Path $DownloadDir (($RelativeXml -replace '/', '-'))
  $stale = (-not (Test-Path $cache)) -or ((Get-Date) - (Get-Item $cache).LastWriteTime).TotalDays -gt 7
  if ($stale) {
    Write-Host "    fetching $RelativeXml"
    & (Get-Curl) -L -sS --retry 5 --retry-all-errors -o $cache ($Mirror.TrimEnd('/') + '/' + $RelativeXml)
    if ($LASTEXITCODE -ne 0) { throw "could not fetch $RelativeXml" }
  }
  $xml = New-Object System.Xml.XmlDocument
  $xml.Load($cache)
  return $xml
}

function Get-Package([xml]$Index, [string]$Path) {
  $nodes = $Index.SelectNodes("//*[local-name()='remotePackage' and @path='$Path']")
  if ($nodes.Count -eq 0) { throw "package not found in index: $Path" }
  # channel-0 is stable. A package can appear once per channel; prefer stable.
  $node = $nodes | Where-Object { $_.channelRef.ref -eq 'channel-0' } | Select-Object -Last 1
  if (-not $node) { $node = $nodes | Select-Object -Last 1 }

  $archive = $node.SelectNodes(".//*[local-name()='archive']") |
    Where-Object {
      $os = $_.SelectSingleNode("./*[local-name()='host-os']")
      $arch = $_.SelectSingleNode("./*[local-name()='host-arch']")
      (-not $os -or $os.InnerText -eq 'windows') -and (-not $arch -or $arch.InnerText -eq 'x64')
    } | Select-Object -First 1
  if (-not $archive) { throw "no windows x64 archive for $Path" }

  $complete = $archive.SelectSingleNode("./*[local-name()='complete']")
  return [pscustomobject]@{
    Path   = $Path
    Url    = $Mirror.TrimEnd('/') + '/' + $complete.SelectSingleNode("./*[local-name()='url']").InnerText
    Sha1   = $complete.SelectSingleNode("./*[local-name()='checksum']").InnerText
    Size   = [long]$complete.SelectSingleNode("./*[local-name()='size']").InnerText
  }
}

function Install-SdkPackage([xml]$Index, [string]$Path, [string]$RelativeTarget, [string]$Check) {
  $package = Get-Package $Index $Path
  $zip = Join-Path $DownloadDir ((Split-Path $package.Url -Leaf))
  Ok "$Path"
  Save-File $package.Url $zip $package.Sha1
  $target = Join-Path $SdkPath $RelativeTarget
  Install-Arc $zip $target $Check
}

# ------------------------------------------------------------------ Java ----
Step 'Java 17'

function Test-Jdk([string]$jdkPath) {
  if (-not $jdkPath) { return $false }
  return Test-Path (Join-Path $jdkPath 'bin\java.exe')
}

$jdkHome = $null
if (Test-Jdk $env:JAVA_HOME) { $jdkHome = $env:JAVA_HOME }
if (-not $jdkHome) {
  foreach ($candidate in @(
      (Join-Path $JdkRoot 'current'),
      'C:\Program Files\Microsoft\jdk-17*',
      'C:\Program Files\Eclipse Adoptium\jdk-17*',
      'C:\Program Files\Android\Android Studio\jbr'
    )) {
    if ($candidate -match '\*') {
      $found = Get-ChildItem $candidate -Directory -ErrorAction SilentlyContinue | Select-Object -First 1
      if ($found -and (Test-Jdk $found.FullName)) { $jdkHome = $found.FullName; break }
    } elseif (Test-Jdk $candidate) {
      $jdkHome = $candidate
      break
    }
  }
}

if (-not $jdkHome) {
  $zip = Join-Path $DownloadDir 'jdk17.zip'
  $legacy = Join-Path $env:TEMP 'temurin17.zip'
  if ((Test-Path $legacy) -and -not (Test-Path $zip)) { Move-Item $legacy $zip }

  $mirrors = @(
    # Microsoft's CDN was the only one that sustained a useful rate here; the
    # Adoptium API redirect stalls on this network.
    'https://aka.ms/download-jdk/microsoft-jdk-17-windows-x64.zip',
    'https://corretto.aws/downloads/latest/amazon-corretto-17-x64-windows-jdk.zip',
    'https://api.adoptium.net/v3/binary/latest/17/ga/windows/x64/jdk/hotspot/normal/eclipse?project=jdk'
  )
  $downloaded = $false
  foreach ($url in $mirrors) {
    try {
      Save-File $url $zip
      $downloaded = $true
      break
    } catch {
      Warn $_.Exception.Message
      # A partial from one mirror must never be resumed from another.
      if (Test-Path $zip) { Remove-Item $zip -Force }
    }
  }
  if (-not $downloaded) { throw 'Could not download a JDK 17. Set JAVA_HOME to an existing JDK and re-run.' }

  $stage = Join-Path $DownloadDir 'stage-jdk'
  if (Test-Path $stage) { Remove-Item -Recurse -Force $stage }
  Expand-Zip $zip $stage
  $inner = Get-ChildItem $stage -Directory | Select-Object -First 1
  if (-not $inner) { throw 'JDK archive did not contain a folder.' }
  $target = Join-Path $JdkRoot 'current'
  if (Test-Path $target) { Remove-Item -Recurse -Force $target }
  New-Item -ItemType Directory -Force $JdkRoot | Out-Null
  Move-Item $inner.FullName $target
  Remove-Item -Recurse -Force $stage
  $jdkHome = $target
}

$env:JAVA_HOME = $jdkHome
$env:Path = "$jdkHome\bin;$env:Path"
$javaVersion = (Capture-Native { & (Join-Path $jdkHome 'bin\java.exe') -version }) -split "`r?`n" | Select-Object -First 1
Ok $javaVersion.Trim()

# ------------------------------------------------------- Command line tools -
Step "Android SDK at $SdkPath"
$index = Get-RepoIndex 'repository2-1.xml'

# Reuse any command line tools archive already on disk (a parallel download may have
# fetched an older build than the index now advertises).
$cachedTools = Get-ChildItem $DownloadDir -Filter 'commandlinetools-win-*_latest.zip' -ErrorAction SilentlyContinue |
  Where-Object { (Test-Zip $_.FullName) } | Select-Object -First 1
if ($cachedTools) {
  Ok "command line tools ($($cachedTools.Name))"
  Install-Arc $cachedTools.FullName (Join-Path $SdkPath 'cmdline-tools\latest') 'bin\sdkmanager.bat'
} else {
  Install-SdkPackage $index 'cmdline-tools;latest' 'cmdline-tools\latest' 'bin\sdkmanager.bat'
}

# ------------------------------------------------------------- Licences -----
Step 'Accepting SDK licences'
$licenses = Join-Path $SdkPath 'licenses'
New-Item -ItemType Directory -Force $licenses | Out-Null
@(
  '8933bad161af4178b1185d1a37fbf41ea5269c55',
  'd56f5187479451eabf01fb78af6dfcb131a6481e',
  '24333f8a63b6825ea9c5514f83c2829b004d1fee'
) | Set-Content (Join-Path $licenses 'android-sdk-license')
'84831b9409646a918e30573bab4c9c91346d8abd' | Set-Content (Join-Path $licenses 'android-sdk-preview-license')
Ok 'licence hashes written'

# ------------------------------------------------------------- Packages -----
Step 'Installing SDK packages'
Install-SdkPackage $index 'platform-tools' 'platform-tools' 'adb.exe'
Install-SdkPackage $index 'platforms;android-35' 'platforms\android-35' 'android.jar'
Install-SdkPackage $index 'platforms;android-36' 'platforms\android-36' 'android.jar'
Install-SdkPackage $index 'build-tools;35.0.0' 'build-tools\35.0.0' 'aapt2.exe'
Install-SdkPackage $index 'build-tools;36.0.0' 'build-tools\36.0.0' 'aapt2.exe'

# ------------------------------------------------------------- Emulator -----
if ($IncludeEmulator -and -not $SkipEmulator) {
  Step 'Installing emulator and an API 35 system image (large)'
  Install-SdkPackage $index 'emulator' 'emulator' 'emulator.exe'

  $sysImage = 'system-images;android-35;google_apis;x86_64'
  $sysIndex = Get-RepoIndex 'sys-img/google_apis/sys-img2-1.xml'
  $package = Get-Package $sysIndex $sysImage
  $zip = Join-Path $DownloadDir ((Split-Path $package.Url -Leaf))
  Save-File $package.Url $zip $package.Sha1
  Install-Arc $zip (Join-Path $SdkPath 'system-images\android-35\google_apis\x86_64') 'system.img'

  Step "Creating AVD $AvdName"
  $avdManager = Join-Path $SdkPath 'cmdline-tools\latest\bin\avdmanager.bat'
  $existing = Capture-Native { & $avdManager list avd }
  if ($existing -match [regex]::Escape($AvdName)) {
    Ok 'AVD already exists'
  } else {
    $env:ANDROID_HOME = $SdkPath
    $created = Capture-Native { 'no' | & $avdManager create avd -n $AvdName -k $sysImage -d pixel_6 --force }
    if ($created -match '(?i)\berror\b') {
      # Older/newer tools may not have the pixel_6 device profile.
      $created = Capture-Native { 'no' | & $avdManager create avd -n $AvdName -k $sysImage --force }
    }
    $created -split "`r?`n" | Select-Object -Last 3 | ForEach-Object { Write-Host "    $_" }
  }
}

# ----------------------------------------------------------- Environment ----
Step 'Setting ANDROID_HOME, JAVA_HOME and PATH (user scope)'
[Environment]::SetEnvironmentVariable('ANDROID_HOME', $SdkPath, 'User')
[Environment]::SetEnvironmentVariable('ANDROID_SDK_ROOT', $SdkPath, 'User')
[Environment]::SetEnvironmentVariable('JAVA_HOME', $jdkHome, 'User')
$env:ANDROID_HOME = $SdkPath
$env:ANDROID_SDK_ROOT = $SdkPath

$userPath = [Environment]::GetEnvironmentVariable('Path', 'User')
foreach ($dir in @('platform-tools', 'emulator', 'cmdline-tools\latest\bin')) {
  $full = Join-Path $SdkPath $dir
  if ($userPath -notlike "*$full*") { $userPath = if ($userPath) { "$userPath;$full" } else { $full } }
  if ($env:Path -notlike "*$full*") { $env:Path = "$full;$env:Path" }
}
[Environment]::SetEnvironmentVariable('Path', $userPath, 'User')
Ok 'environment updated (open a new terminal to pick it up)'

# --------------------------------------------------------------- Verify -----
Step 'Verifying'
$adb = Join-Path $SdkPath 'platform-tools\adb.exe'
& $adb version | Select-Object -First 2 | ForEach-Object { Write-Host "    $_" }
# Read the installed tree instead of calling `sdkmanager --list_installed`:
# that command refreshes the remote repository index, which stalls for minutes
# on this network even though every package is already on disk.
$installed = @()
foreach ($dir in @('platforms', 'build-tools', 'platform-tools', 'system-images')) {
  $path = Join-Path $SdkPath $dir
  if (Test-Path $path) {
    $installed += Get-ChildItem $path -Directory | ForEach-Object { "$dir/$($_.Name)" }
  }
}
if (Test-Path (Join-Path $SdkPath 'emulator\emulator.exe')) { $installed += 'emulator' }
if (Test-Path (Join-Path $SdkPath 'platform-tools\adb.exe')) { $installed += 'platform-tools' }
if (Test-Path (Join-Path $SdkPath 'cmdline-tools\latest')) { $installed += 'cmdline-tools/latest' }
$installed | ForEach-Object { Write-Host "    $_" }

$emu = Join-Path $SdkPath 'emulator\emulator.exe'
if (Test-Path $emu) {
  Capture-Native { & $emu -accel-check } -split "`r?`n" | Select-Object -First 3 | ForEach-Object { Write-Host "    $_" }
  & $emu -list-avds | ForEach-Object { Write-Host "    AVD: $_" }
} else {
  Write-Host '    emulator: skipped (re-run with -IncludeEmulator to add it)' -ForegroundColor Yellow
}

Write-Host "`nDone. Open a new terminal, then:" -ForegroundColor Cyan
Write-Host "    adb devices" -ForegroundColor Cyan
if (Test-Path $emu) { Write-Host "    emulator -avd $AvdName" -ForegroundColor Cyan }
Write-Host "    cd realize; npm run android" -ForegroundColor Cyan
