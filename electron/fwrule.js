// Cutroom — Windows firewall rule that lets people on the same network join your live sessions.
// Shared by the app and by the Windows test run, so both use exactly the same commands.
const { execFile } = require('child_process');
const FW_RULE = 'Cutroom (live sessions)';
const fwRuleCmd = (exe) => `netsh advfirewall firewall delete rule name="${FW_RULE}" >nul 2>&1 & netsh advfirewall firewall add rule name="${FW_RULE}" dir=in action=allow program="${exe}" enable=yes profile=any description="Lets people on your network join your Cutroom editing sessions"`;
// run cmd.exe elevated (Windows shows its "allow changes?" box); the PowerShell script is base64-encoded so no quoting can break it
function fwElevated(cmd) {
  const ps = `try { $p = Start-Process -FilePath 'cmd.exe' -ArgumentList '/c ${cmd.replace(/'/g, "''")}' -Verb RunAs -WindowStyle Hidden -Wait -PassThru; exit $p.ExitCode } catch { exit 1223 }`;
  const enc = Buffer.from(ps, 'utf16le').toString('base64');
  return new Promise((res) => execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', enc], { windowsHide: true, timeout: 120000 }, (err) => res(err ? (typeof err.code === 'number' ? err.code : 1) : 0)));
}
module.exports = { FW_RULE, fwRuleCmd, fwElevated };
