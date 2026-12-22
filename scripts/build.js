// Buduje dist-app/. Użycie: node scripts/build.js [--prod]
const fs = require('node:fs');
const path = require('node:path');
const esbuild = require('esbuild');

const KORZEN = path.join(__dirname, '..');
const CEL = path.join(KORZEN, 'dist-app');
const prod = process.argv.includes('--prod');
const zrodlo = (...p) => path.join(KORZEN, ...p);
const cel = (...p) => path.join(CEL, ...p);

const wspolne = { bundle: true, minify: prod, sourcemap: prod ? false : 'linked', logLevel: 'warning', charset: 'utf8', legalComments: 'none' };
const wezel = { ...wspolne, platform: 'node', format: 'cjs', target: 'node20', external: ['electron'] };
const okno = {
  ...wspolne,
  platform: 'browser',
  format: 'iife',
  target: 'chrome130',
  jsx: 'automatic',
  jsxImportSource: 'preact',
  loader: { '.woff2': 'file', '.woff': 'empty', '.ttf': 'empty', '.svg': 'text', '.png': 'file', '.webp': 'file' },
  assetNames: '[name]-[hash]',
  define: { 'process.env.NODE_ENV': JSON.stringify(prod ? 'production' : 'development') },
};

function jest(plik) {
  if (fs.existsSync(zrodlo(plik))) return true;
  if (prod) throw new Error(`Brakuje pliku ${plik}`);
  console.warn(`Pomijam ${plik} — jeszcze go nie ma.`);
  return false;
}

async function buduj() {
  fs.rmSync(CEL, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  fs.mkdirSync(cel('ui'), { recursive: true });

  const zadania = [
    ['main/main.js', wezel, 'main.js'],
    ['preload.js', wezel, 'preload.js'],
    ['src/app.jsx', okno, 'ui/app.js'],
    ['src/szybka.js', okno, 'ui/szybka.js'],
  ];
  await Promise.all(zadania.filter(([wejscie]) => jest(wejscie)).map(([wejscie, opcje, wyjscie]) =>
    esbuild.build({ ...opcje, entryPoints: [zrodlo(wejscie)], outfile: cel(wyjscie) })));

  // KaTeX podaje też czcionki woff i ttf; loader 'empty' zostawia po nich puste adresy, na których wywraca się Electron.
  if (fs.existsSync(cel('ui', 'app.css'))) {
    const css = fs.readFileSync(cel('ui', 'app.css'), 'utf8');
    fs.writeFileSync(cel('ui', 'app.css'), css.replace(/,\s*url\((?:"")?\)\s*format\("?\w+"?\)/g, ''));
  }

  for (const plik of ['index.html', 'szybka.html']) if (jest(`src/${plik}`)) fs.copyFileSync(zrodlo('src', plik), cel('ui', plik));
  if (fs.existsSync(zrodlo('src', 'img'))) fs.cpSync(zrodlo('src', 'img'), cel('ui', 'img'), { recursive: true });
  fs.mkdirSync(cel('ikony'), { recursive: true });
  for (const plik of ['icon.png', 'icon.ico']) if (jest(`build/${plik}`)) fs.copyFileSync(zrodlo('build', plik), cel('ikony', plik));
}

buduj().catch((e) => {
  if (!e.errors) console.error(e.message); // błędy esbuilda są już wypisane
  process.exit(1);
});
