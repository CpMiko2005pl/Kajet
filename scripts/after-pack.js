// Po spakowaniu na Windows: ikona i opis w Kajet.exe przez rcedit.
// Obrazków instalatora nie ma w repozytorium, więc gdy ich brakuje, rysujemy je tutaj, zanim ruszy NSIS.
// (signAndEditExecutable jest wyłączone, żeby electron-builder nie szukał narzędzi do podpisu)
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

exports.default = async function afterPack(context) {
  if (context.electronPlatformName !== 'win32') return;
  const info = context.packager.appInfo;
  const root = path.join(__dirname, '..');
  if (!fs.existsSync(path.join(root, 'build', 'instalator', 'partner-tab-192.bmp'))) {
    const { ELECTRON_RUN_AS_NODE, ...env } = process.env;
    execFileSync(require('electron'), [path.join(__dirname, 'make-installer-art.js')], { cwd: root, env, stdio: 'inherit', timeout: 180000 });
  }
  const exe = path.join(context.appOutDir, `${info.productFilename}.exe`);
  execFileSync(path.join(root, 'node_modules', 'rcedit', 'bin', 'rcedit-x64.exe'), [exe,
    '--set-icon', path.join(root, 'build', 'icon.ico'),
    '--set-version-string', 'ProductName', info.productName,
    '--set-version-string', 'FileDescription', 'Kajet',
    '--set-version-string', 'CompanyName', 'BiNoX',
    '--set-version-string', 'LegalCopyright', 'Copyright (c) 2026 BiNoX, licencja MIT',
    '--set-version-string', 'OriginalFilename', `${info.productFilename}.exe`,
    '--set-version-string', 'InternalName', info.productFilename,
    '--set-file-version', info.version, '--set-product-version', info.version]);
};