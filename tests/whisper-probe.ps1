# Probe: which Windows FFmpeg builds include the whisper (speech-to-text) filter, and does it transcribe?
$ErrorActionPreference = 'Continue'
New-Item -ItemType Directory -Force -Path wp | Out-Null
Set-Location wp
$builds = @{
  'gyan-git-full'     = 'https://www.gyan.dev/ffmpeg/builds/ffmpeg-git-full.7z'
  'gyan-release-full' = 'https://www.gyan.dev/ffmpeg/builds/ffmpeg-release-full.7z'
}
$found = $null
foreach ($k in $builds.Keys) {
  try {
    Invoke-WebRequest -Uri $builds[$k] -OutFile "$k.7z" -MaximumRedirection 5
    & 7z x "$k.7z" "-o$k" -y | Out-Null
    $exe = Get-ChildItem -Recurse -Path $k -Filter ffmpeg.exe | Select-Object -First 1
    $ver = (& $exe.FullName -hide_banner -version | Select-Object -First 1)
    $has = (& $exe.FullName -hide_banner -filters | Select-String whisper)
    $conf = (& $exe.FullName -hide_banner -buildconf | Select-String whisper)
    Write-Output "WHISPER-PROBE $k : $ver : filter=$([bool]$has) : $conf"
    if ($has -and -not $found) { $found = $exe.FullName }
  } catch { Write-Output "WHISPER-PROBE $k : error $_" }
}
if (-not $found) { Write-Output 'WHISPER-PROBE no build with whisper'; exit 0 }
# a spoken test clip from Windows' own speech synthesiser
Add-Type -AssemblyName System.Speech
$s = New-Object System.Speech.Synthesis.SpeechSynthesizer
$s.SetOutputToWaveFile("$PWD\speech.wav")
$s.Speak('Hello everyone. Welcome back to the channel. Today we are testing automatic captions in Cutroom.')
$s.Dispose()
Invoke-WebRequest -Uri 'https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-tiny.en.bin' -OutFile 'ggml-tiny.en.bin'
Write-Output "WHISPER-PROBE model bytes: $((Get-Item ggml-tiny.en.bin).Length)"
foreach ($fmt in 'srt', 'json') {
  $t0 = Get-Date
  & $found -hide_banner -loglevel error -i speech.wav -vn -af "whisper=model=ggml-tiny.en.bin:language=en:queue=3:destination=out.$($fmt):format=$fmt" -f null - 2>&1 | Select-Object -Last 5 | ForEach-Object { Write-Output "WHISPER-PROBE ffmpeg: $_" }
  Write-Output "WHISPER-PROBE $fmt took $([math]::Round(((Get-Date) - $t0).TotalSeconds,1))s"
  if (Test-Path "out.$fmt") { Get-Content "out.$fmt" | ForEach-Object { Write-Output "WHISPER-OUT[$fmt] $_" } } else { Write-Output "WHISPER-PROBE no out.$fmt" }
}
