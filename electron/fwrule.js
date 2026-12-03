// Cutroom — Windows firewall: lets people on the same network reach your live sessions.
// Shared by the app and by the Windows test run, so both use exactly the same commands.
//
// The usual reason LAN sessions fail on Windows: the first time an app listens on the network, Windows shows an
// "Allow access" box. Dismissing it (or leaving "Public networks" unticked while on a Public network) silently creates
// BLOCK rules for the app — and a block rule beats any allow rule. So the fix removes every rule Windows made for
// Cutroom, then adds one clean allow rule for all network types.
const { execFile } = require('child_process');
const FW_RULE = 'Cutroom (live sessions)';
const fwRuleCmd = (exe) => [
  `netsh advfirewall firewall delete rule name=all program="${exe}" >nul 2>&1`,
  `netsh advfirewall firewall delete rule name="Cutroom" >nul 2>&1`,
  `netsh advfirewall firewall delete rule name="${FW_RULE}" >nul 2>&1`,
  `netsh advfirewall firewall add rule name="${FW_RULE}" dir=in action=allow program="${exe}" enable=yes profile=any description="Lets people on your network join your Cutroom editing sessions"`,
].join(' & ');

const ps = (script, timeout = 30000) => new Promise((res) => {
  const enc = Buffer.from(script, 'utf16le').toString('base64');
  execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', enc], { windowsHide: true, timeout, maxBuffer: 4 * 1024 * 1024 }, (err, out) => res({ err, code: err ? (typeof err.code === 'number' ? err.code : 1) : 0, out: String(out || '') }));
});

// run cmd.exe elevated (Windows shows its "allow changes?" box); the script is base64-encoded so no quoting can break it
async function fwElevated(cmd) {
  const r = await ps(`try { $p = Start-Process -FilePath 'cmd.exe' -ArgumentList '/c ${cmd.replace(/'/g, "''")}' -Verb RunAs -WindowStyle Hidden -Wait -PassThru; exit $p.ExitCode } catch { exit 1223 }`, 120000);
  return r.code;
}

// every enabled inbound rule that applies to this program, plus whether the current network is Public or Private
async function fwStatus(exe) {
  const script = `$exe = '${exe.replace(/'/g, "''")}'
$long = $exe; try { $long = (Get-Item -LiteralPath $exe).FullName } catch {}
$rules = @()
foreach ($f in @(Get-NetFirewallApplicationFilter -ErrorAction SilentlyContinue)) {
  $p = [string]$f.Program; if (-not $p -or $p -eq 'Any' -or $p -eq 'System') { continue }
  try { $p = [Environment]::ExpandEnvironmentVariables($p) } catch {}
  if ($p -ieq $exe -or $p -ieq $long) {
    foreach ($r in @($f | Get-NetFirewallRule -ErrorAction SilentlyContinue)) {
      if ([string]$r.Enabled -eq 'True' -and [string]$r.Direction -eq 'Inbound') { $rules += @{ a = [string]$r.Action; p = [string]$r.Profile; n = [string]$r.DisplayName } }
    }
  }
}
$prof = @(Get-NetConnectionProfile -ErrorAction SilentlyContinue | ForEach-Object { @{ i = [string]$_.InterfaceAlias; c = [string]$_.NetworkCategory } })
@{ rules = $rules; profiles = $prof } | ConvertTo-Json -Compress -Depth 4`;
  const r = await ps(script);
  let d = null; try { d = JSON.parse(r.out.trim() || 'null'); } catch (_) {}
  if (!d) return null;
  const rules = [].concat(d.rules || []), profiles = [].concat(d.profiles || []);
  const cats = profiles.map((x) => x.c);                                 // e.g. ['Public'] or ['Private']
  const covers = (p) => /Any/i.test(p) || cats.every((c) => new RegExp(c === 'DomainAuthenticated' ? 'Domain' : c, 'i').test(p));
  const blocked = rules.some((x) => /Block/i.test(x.a) && covers(x.p));
  const allowed = !blocked && rules.some((x) => /Allow/i.test(x.a) && covers(x.p));
  return { supported: true, allowed, blocked, rules, profiles, publicNetwork: cats.includes('Public') };
}

module.exports = { FW_RULE, fwRuleCmd, fwElevated, fwStatus };
