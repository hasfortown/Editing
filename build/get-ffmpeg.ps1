# Fetch the Windows FFmpeg that Cutroom bundles: gyan.dev "full" build, which includes the whisper speech-to-text
# filter used for auto captions. Falls back to gyan's GitHub mirror if gyan.dev is busy.
$ErrorActionPreference = 'Stop'
$out = 'vendor/ffmpeg/win32'
New-Item -ItemType Directory -Force -Path $out | Out-Null
$ok = $false
foreach ($try in 1..3) {
  try { Invoke-WebRequest -Uri 'https://www.gyan.dev/ffmpeg/builds/ffmpeg-release-full.7z' -OutFile ffmpeg.7z -MaximumRedirection 5; $ok = $true; break }
  catch { Write-Output "gyan.dev attempt $try failed: $_"; Start-Sleep -Seconds (5 * $try) }
}
if (-not $ok) {
  Write-Output 'Using the GitHub mirror (GyanD/codexffmpeg)'
  gh release download --repo GyanD/codexffmpeg --pattern '*-full_build.7z' --output ffmpeg.7z --clobber
}
& 7z x ffmpeg.7z -offmpeg-tmp -y | Out-Null
$exe = Get-ChildItem -Recurse -Path ffmpeg-tmp -Filter ffmpeg.exe | Select-Object -First 1
$lic = Get-ChildItem -Recurse -Path ffmpeg-tmp -Filter 'LICENSE*' | Select-Object -First 1
Copy-Item $exe.FullName "$out/ffmpeg.exe"
Copy-Item $lic.FullName "$out/LICENSE.txt"
$ver = (& "$out/ffmpeg.exe" -hide_banner -version | Select-Object -First 1)
$whisper = (& "$out/ffmpeg.exe" -hide_banner -filters | Select-String '\bwhisper\b')
Write-Output "Bundling: $ver ($([math]::Round((Get-Item "$out/ffmpeg.exe").Length / 1MB)) MB), speech-to-text: $([bool]$whisper)"
if (-not $whisper) { throw 'This FFmpeg build has no whisper filter — auto captions would not work' }
