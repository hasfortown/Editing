# Installs the freshly built Cutroom installer the way a person (and the in-app updater) would,
# checks everything landed, starts the installed app, updates over the top, then uninstalls.
$ErrorActionPreference = 'Stop'
$fails = 0
function Check($name, $ok, $info = '') {
  if ($ok) { Write-Host "PASS $name $info" } else { Write-Host "FAIL $name $info"; $script:fails++ }
}

$ver = node -p "require('./package.json').version"
$setup = Join-Path (Get-Location) "dist\Cutroom-Setup-$ver.exe"
Check 'installer was built' (Test-Path $setup) $setup
if (!(Test-Path $setup)) { exit 1 }
$mb = [math]::Round((Get-Item $setup).Length / 1MB, 1)
Check 'installer size looks right' ($mb -gt 60 -and $mb -lt 400) "($mb MB)"

$dir = Join-Path $env:LOCALAPPDATA 'Programs\Cutroom'
$exe = Join-Path $dir 'Cutroom.exe'

# 1) quiet install, just for this user (no admin rights)
$p = Start-Process -FilePath $setup -ArgumentList '/S' -Wait -PassThru
Check 'silent install finished' ($p.ExitCode -eq 0) "(exit $($p.ExitCode))"
Check 'Cutroom.exe is installed' (Test-Path $exe) $exe
Check 'FFmpeg is bundled' (Test-Path (Join-Path $dir 'resources\ffmpeg\ffmpeg.exe'))
$fv = (Get-Item $exe).VersionInfo
Check 'version and icon info are stamped into Cutroom.exe' ($fv.ProductVersion -like "$ver*" -and $fv.ProductName -eq 'Cutroom') "($($fv.ProductName) $($fv.ProductVersion))"

foreach ($ext in '.cutroom', '.cutroompack', '.cutphoto', '.cutanim', '.cuttheme', '.cutkf') {
  Check "double-clicking $ext files opens Cutroom" (Test-Path "HKCU:\Software\Classes\$ext")
}
$un = Get-ChildItem 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall' -ErrorAction SilentlyContinue | Get-ItemProperty | Where-Object { $_.DisplayName -like 'Cutroom*' } | Select-Object -First 1
Check 'listed in Apps & features' ($null -ne $un) "($($un.DisplayName) $($un.DisplayVersion))"
$lnk = Join-Path $env:APPDATA 'Microsoft\Windows\Start Menu\Programs\Cutroom.lnk'
Check 'Start menu shortcut' (Test-Path $lnk)
$cmdKey = 'HKCU:\Software\Classes\cutroom\shell\open\command'
$cmd = if (Test-Path $cmdKey) { (Get-ItemProperty $cmdKey).'(default)' } else { '' }
Check 'cutroom:// join links open Cutroom' ($cmd -like "*Cutroom.exe*%1*") "($cmd)"

# Claude connector: Claude Desktop runs the installed Cutroom.exe in node mode with resources\mcp\cutroom-mcp.js
$mcp = Join-Path $dir 'resources\mcp\cutroom-mcp.js'
Check 'Claude connector is installed' (Test-Path $mcp) $mcp
if (Test-Path $mcp) {
  $psi = New-Object System.Diagnostics.ProcessStartInfo
  $psi.FileName = $exe
  $psi.Arguments = '"' + $mcp + '"'
  $psi.UseShellExecute = $false
  $psi.CreateNoWindow = $true
  $psi.RedirectStandardInput = $true
  $psi.RedirectStandardOutput = $true
  $psi.RedirectStandardError = $true
  $psi.EnvironmentVariables['ELECTRON_RUN_AS_NODE'] = '1'
  $psi.EnvironmentVariables['CUTROOM_USER_DATA'] = Join-Path $env:RUNNER_TEMP 'cutroom-mcp-check'
  $mp = [System.Diagnostics.Process]::Start($psi)
  $mp.StandardInput.WriteLine('{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-06-18","capabilities":{},"clientInfo":{"name":"installer-check","version":"1"}}}')
  $mp.StandardInput.WriteLine('{"jsonrpc":"2.0","id":2,"method":"tools/list","params":{}}')
  $mp.StandardInput.Flush()
  $lines = @()
  for ($i = 0; $i -lt 2; $i++) { $t = $mp.StandardOutput.ReadLineAsync(); if ($t.Wait(30000)) { $lines += $t.Result } }
  $r1 = $null; $r2 = $null
  try { $r1 = $lines[0] | ConvertFrom-Json; $r2 = $lines[1] | ConvertFrom-Json } catch { }
  Check 'the installed Cutroom.exe answers Claude (MCP) with its version' ($null -ne $r1 -and $r1.result.serverInfo.name -eq 'cutroom' -and $r1.result.serverInfo.version -eq $ver) "($($r1.result.serverInfo.name) $($r1.result.serverInfo.version))"
  Check 'the installed connector lists its 26 tools' ($null -ne $r2 -and $r2.result.tools.Count -eq 26) "($($r2.result.tools.Count))"
  $mp.StandardInput.Close()
  if (!$mp.WaitForExit(10000)) { $mp.Kill() }
  Check 'the connector closes when Claude does' ($mp.HasExited) ''
  if ($null -eq $r1) { Write-Host ('connector stderr: ' + $mp.StandardError.ReadToEnd()) }
}

# 2) the installed app starts and stays up
$env:CUTROOM_USER_DATA = Join-Path $env:RUNNER_TEMP 'cutroom-installed-check'
$app = Start-Process -FilePath $exe -PassThru
Start-Sleep -Seconds 12
$alive = -not $app.HasExited
Check 'the installed app starts' $alive
Get-Process Cutroom -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
Start-Sleep -Seconds 2

# 3) update over the top, exactly like the in-app updater runs it (minus starting the app)
$p = Start-Process -FilePath $setup -ArgumentList '--updated', '/S' -Wait -PassThru
Check 'quiet update over an existing install' ($p.ExitCode -eq 0 -and (Test-Path $exe)) "(exit $($p.ExitCode))"
Check 'join links still work after the update' (Test-Path $cmdKey)

# 4) uninstall (it copies itself to a temp folder, so wait for the files to go)
$unexe = Join-Path $dir 'Uninstall Cutroom.exe'
Check 'uninstaller is there' (Test-Path $unexe)
if (Test-Path $unexe) {
  Start-Process -FilePath $unexe -ArgumentList '/S' -Wait | Out-Null
  $gone = $false
  for ($i = 0; $i -lt 60; $i++) { if (!(Test-Path $exe)) { $gone = $true; break }; Start-Sleep -Milliseconds 500 }
  Check 'uninstall removes Cutroom' $gone
  Check 'uninstall removes the join-link entry' (!(Test-Path 'HKCU:\Software\Classes\cutroom'))
}

if ($fails) { Write-Host "$fails installer check(s) failed"; exit 1 }
Write-Host 'Installer check passed'
