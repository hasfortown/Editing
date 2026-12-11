// Stamp icon + version info into Cutroom.exe (pure JS — no Wine needed when building on Linux/macOS)
const fs = require('fs');
const path = require('path');
module.exports = async function afterPack(ctx) {
  if (ctx.electronPlatformName !== 'win32') return;
  const ResEdit = require('resedit');
  const exe = path.join(ctx.appOutDir, `${ctx.packager.appInfo.productFilename}.exe`);
  const data = fs.readFileSync(exe);
  const pe = ResEdit.NtExecutable.from(data, { ignoreCert: true });
  const res = ResEdit.NtExecutableResource.from(pe);
  const ico = ResEdit.Data.IconFile.from(fs.readFileSync(path.join(__dirname, 'icon.ico')));
  ResEdit.Resource.IconGroupEntry.replaceIconsForResource(res.entries, 1, 1033, ico.icons.map((i) => i.data));
  const vi = ResEdit.Resource.VersionInfo.fromEntries(res.entries)[0] || ResEdit.Resource.VersionInfo.createEmpty();
  const v = ctx.packager.appInfo.version.split('.').map((n) => parseInt(n, 10) || 0);
  vi.setFileVersion(v[0], v[1], v[2], 0, 1033);
  vi.setProductVersion(v[0], v[1], v[2], 0, 1033);
  vi.setStringValues({ lang: 1033, codepage: 1200 }, {
    ProductName: 'Cutroom', FileDescription: 'Cutroom Video Editor', CompanyName: 'Cutroom',
    LegalCopyright: 'Cutroom', OriginalFilename: 'Cutroom.exe', InternalName: 'Cutroom',
  });
  vi.outputToResourceEntries(res.entries);
  res.outputResource(pe);
  fs.writeFileSync(exe, Buffer.from(pe.generate()));
  // the Claude connector (resources\mcp) reports this version to Claude without opening app.asar
  const mcpDir = path.join(ctx.appOutDir, 'resources', 'mcp');
  fs.mkdirSync(mcpDir, { recursive: true });
  fs.writeFileSync(path.join(mcpDir, 'version.json'), JSON.stringify({ version: ctx.packager.appInfo.version }));
  console.log('  • stamped icon & version info into', path.basename(exe));
};
