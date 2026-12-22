import fs from 'node:fs/promises';
import path from 'node:path';
import { ADRES_ZALACZNIKA, doMarkdown, nazwaZalacznika, tekstDoc, zalacznikiDoc } from '../wspolne/doc.js';
import { bezpiecznaNazwa, zapiszPlik } from './pliki.js';
import { typTresci } from './protokol.js';
import { zapiszZip } from './zip.js';

const STYL = `
:root { color-scheme: light; }
body { max-width: 46rem; margin: 2.5rem auto; padding: 0 1.25rem; font: 17px/1.65 system-ui, "Segoe UI", sans-serif; color: #22211f; background: #fff; }
h1, h2, h3, h4 { line-height: 1.25; margin: 1.6em 0 .5em; } h1 { font-size: 1.9rem; margin-top: 0; }
p { margin: .7em 0; } a { color: #2f5fa8; } img { max-width: 100%; height: auto; border-radius: 6px; } audio { width: 100%; }
pre { background: #f4f2ee; padding: .9em 1em; border-radius: 8px; white-space: pre-wrap; } code { font-family: Consolas, Menlo, monospace; font-size: .9em; }
blockquote { margin: 1em 0; padding-left: 1em; border-left: 3px solid #cfcac0; color: #55524c; }
table { border-collapse: collapse; width: 100%; } th, td { border: 1px solid #cfcac0; padding: .4em .6em; text-align: left; vertical-align: top; } th { background: #f4f2ee; }
ul[data-type="taskList"] { list-style: none; padding-left: .3em; } ul[data-type="taskList"] li { display: flex; gap: .5em; } ul[data-type="taskList"] li p { margin: .2em 0; }
mark { background: #fff0a8; } hr { border: 0; border-top: 1px solid #cfcac0; margin: 2em 0; }
`;

const DRUK = `
@media print {
  html, body { background: #fff !important; }
  body { max-width: none; margin: 0; padding: 0; }
  h1, h2, h3, h4 { break-after: avoid; } img, pre, blockquote, tr { break-inside: avoid; }
}
`;

const doHtml = (s) => String(s ?? '').replace(/[&<>"']/g, (z) => `&#${z.charCodeAt(0)};`);
const adresDanych = (typ, bufor) => `data:${typ};base64,${bufor.toString('base64')}`;

async function podmienAsync(tekst, wzor, fn) {
  const trafienia = [...tekst.matchAll(wzor)];
  const zamiany = await Promise.all(trafienia.map(fn));
  let wynik = '';
  let od = 0;
  trafienia.forEach((t, i) => {
    wynik += tekst.slice(od, t.index) + zamiany[i];
    od = t.index + t[0].length;
  });
  return wynik + tekst.slice(od);
}

/**
 * Pełna strona z treści okna. `zalacznik(nazwa)` zwraca adres, pod którym strona znajdzie plik;
 * `czcionka(plik)` to samo dla plików z CSS-a (albo null, gdy ich nie wbudowujemy).
 */
export async function zlozHtml({ tytul, html, css }, { zalacznik, czcionka = async () => null, csp }) {
  const tresc = await podmienAsync(
    String(html ?? '')
      .replace(/<script\b[\s\S]*?(<\/script\s*>|$)/gi, '')
      .replace(/(\shref=)(["'])kajet:[^"']*\2/gi, '$1"#"'),
    /((?<![-\w])src=["']|url\((?:["']|&quot;)?)kajet:\/\/zal\/([A-Za-z0-9_-]+\.[A-Za-z0-9]+)/g,
    async ([, przed, nazwa]) => przed + ((await zalacznik(nazwa)) ?? ''),
  );
  const styl = await podmienAsync(
    String(css || STYL) + DRUK,
    /url\(\s*(["']?)(?:\.\/)?([\w.-]+\.woff2)\1\s*\)/g,
    async ([calosc, , plik]) => {
      const adres = await czcionka(plik);
      return adres ? `url("${adres}")` : calosc;
    },
  );
  return `<!DOCTYPE html>
<html lang="pl">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${csp}">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${doHtml(tytul || 'Notatka')}</title>
<style>${styl.replace(/<\/(?=style)/gi, '<\\/')}</style>
</head>
<body>
${tresc}
</body>
</html>
`;
}

/** Jeden plik .html, który działa bez internetu i bez Kajetu. */
export function samodzielnyHtml(notatka, { magazyn, folderUi }) {
  return zlozHtml(notatka, {
    csp: "default-src 'none'; img-src data: https:; media-src data:; font-src data:; style-src 'unsafe-inline'",
    zalacznik: async (nazwa) => {
      const dane = await magazyn.daneZalacznika(nazwa).catch(() => null);
      return dane && adresDanych(typTresci(nazwa), dane);
    },
    czcionka: async (plik) => {
      const dane = folderUi && (await fs.readFile(path.join(folderUi, plik)).catch(() => null));
      return dane && adresDanych('font/woff2', dane);
    },
  });
}

export const doTxt = (doc, tytul) => `${tytul ? `${tytul}\n${'='.repeat(Math.min(60, [...tytul].length))}\n\n` : ''}${tekstDoc(doc, { ozdoby: true }).trim()}\n`;

/** Markdown na dysk; obrazy i pliki z notatki lądują obok, w folderze „<nazwa>-zalaczniki”. */
export async function zapiszMarkdown(sciezka, { doc, tytul }, magazyn) {
  const folder = `${path.basename(sciezka, path.extname(sciezka))}-zalaczniki`;
  const zapisane = new Set();
  for (const nazwa of zalacznikiDoc(doc)) {
    const dane = await magazyn.daneZalacznika(nazwa).catch(() => null);
    if (!dane) continue;
    await fs.mkdir(path.join(path.dirname(sciezka), folder), { recursive: true });
    await zapiszPlik(path.join(path.dirname(sciezka), folder, nazwa), dane);
    zapisane.add(nazwa);
  }
  const src = (adres) => {
    const nazwa = nazwaZalacznika(adres);
    return zapisane.has(nazwa) ? `${encodeURIComponent(folder)}/${nazwa}` : adres;
  };
  await zapiszPlik(sciezka, doMarkdown(doc, tytul, { src }));
}

function sciezkaFolderu(id, foldery) {
  const czlony = [];
  const odwiedzone = new Set();
  for (let f = foldery.get(id); f && !odwiedzone.has(f.id); f = foldery.get(f.rodzic)) {
    odwiedzone.add(f.id);
    czlony.unshift(bezpiecznaNazwa(f.nazwa, 'Folder'));
  }
  return czlony;
}

/** Zip ze wszystkimi notatkami jako Markdown w folderach takich jak w aplikacji. Sejfu nie rusza. */
export async function eksportWszystko(magazyn, sciezka) {
  const foldery = new Map(magazyn.foldery.map((f) => [f.id, f]));
  const metas = [...magazyn.metas.values()];
  const wSejfie = metas.filter((m) => m.sejf).length;
  const wKoszu = metas.filter((m) => m.usunieto && !m.sejf).length;
  const zajete = new Set(['czytaj.txt', 'zalaczniki']);
  const zalaczniki = new Set();
  let ile = 0;

  await zapiszZip(sciezka, async (zip) => {
    for (const meta of metas.filter((m) => !m.sejf && !m.usunieto)) {
      const { doc, tytul, zmieniono, sejf } = await magazyn.wczytajNotatke(meta.id);
      if (sejf) continue; // schowana w sejfie w trakcie eksportu
      const folder = sciezkaFolderu(meta.folder, foldery);
      const rdzen = [...folder, bezpiecznaNazwa(tytul, 'Bez tytułu')].join('/');
      let nazwa = rdzen;
      for (let i = 2; zajete.has(nazwa.toLowerCase()); i++) nazwa = `${rdzen} (${i})`;
      zajete.add(nazwa.toLowerCase());
      for (const n of zalacznikiDoc(doc)) zalaczniki.add(n);
      const wGore = '../'.repeat(folder.length);
      const src = (adres) => (nazwaZalacznika(adres) ? `${wGore}zalaczniki/${adres.slice(ADRES_ZALACZNIKA.length)}` : adres);
      await zip.dodajDane(`${nazwa}.md`, doMarkdown(doc, tytul, { src }), new Date(zmieniono || Date.now()));
      ile++;
    }
    for (const n of zalaczniki) {
      const z = await magazyn.znajdzZalacznik(n);
      if (z?.sciezka) await zip.dodajPlik(`zalaczniki/${n}`, z.sciezka);
      else if (z) await zip.dodajDane(`zalaczniki/${n}`, z.bufor);
    }
    await zip.dodajDane('CZYTAJ.txt', [
      'Notatki wyeksportowane z Kajetu',
      '',
      `Notatek w tym pliku: ${ile}. Każda to osobny plik .md (Markdown), który otworzy dowolny edytor tekstu.`,
      'Obrazy, nagrania i inne pliki są w folderze „zalaczniki”.',
      '',
      `Notatek w sejfie pominiętych w eksporcie: ${wSejfie}.${wSejfie ? ' Są zaszyfrowane i nie trafiają do zwykłych plików. Żeby je wyeksportować, najpierw wyjmij je z sejfu.' : ''}`,
      `Notatek w koszu pominiętych w eksporcie: ${wKoszu}.`,
      '',
    ].join('\r\n'));
  });
  return sciezka;
}
