import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { strFromU8, unzipSync } from 'fflate';
import { kolorHex, opisObrazu, zrobDocx } from '../main/eksport-docx.js';
import { doTxt, samodzielnyHtml, zapiszMarkdown } from '../main/eksport.js';
import { odpowiedzZalacznik, zakres } from '../main/protokol.js';
import { bezpiecznaNazwa } from '../main/pliki.js';
import { PNG, doc, folderTestowy, nowyMagazyn, p, t, w } from './pomoc.js';

// PNG 400×100 — do opisu wystarcza nagłówek
const SZEROKI = Buffer.from(PNG);
SZEROKI.writeUInt32BE(400, 16);
SZEROKI.writeUInt32BE(100, 20);

const li = (...c) => w('listItem', {}, ...c);
const kom = (typ, attrs, ...c) => w(typ, attrs, ...c);

const WSZYSTKO = doc(
  w('heading', { level: 2, textAlign: 'center' }, t('Nagłówek')),
  p('Zażółć ', t('grubo', 'bold'), t('kod', 'code'), t('zielony', { type: 'textStyle', attrs: { color: '#3d8b5f' } }), t('x', { type: 'highlight', attrs: { color: 'var(--zolty)' } })),
  p(t('strona', { type: 'link', attrs: { href: 'https://prozlecenie.pl' } }), t('zły', { type: 'link', attrs: { href: 'javascript:alert(1)' } })),
  p({ type: 'inlineMath', attrs: { latex: 'a<b' } }, { type: 'linkNotatki', attrs: { id: 'x', tytul: 'Inna' } }, { type: 'termin', attrs: { data: '2026-12-24' } }, { type: 'hardBreak' }, 'po\u0007 złamaniu'),
  w('orderedList', {}, li(p('raz'), w('bulletList', {}, li(p('głębiej'), p('drugi akapit')))), li(p('dwa'))),
  w('orderedList', {}, li(p('od nowa'))),
  w('taskList', {}, w('taskItem', { checked: true }, p('gotowe')), w('taskItem', { checked: false }, p('czeka'))),
  w('blockquote', {}, p('cytat'), w('bulletList', {}, li(p('w cytacie')))),
  w('ramka', { rodzaj: 'uwaga' }, p('ostrożnie'), w('table', {}, w('tableRow', {}, kom('tableCell', {}, p('w ramce'))))),
  w('codeBlock', { language: 'js' }, t('let a;\n\tb')),
  w('table', {}, w('tableRow', {}, kom('tableHeader', { colspan: 2 }, p('Głowa'))), w('tableRow', {}, kom('tableCell', { rowspan: 1 }, p('1')), kom('tableCell', {}, p('2')))),
  w('details', {}, w('detailsSummary', {}, t('Więcej')), w('detailsContent', {}, p('ukryte'))),
  w('horizontalRule', {}),
  w('blockMath', { latex: 'E=mc^2' }),
  w('obraz', { src: 'kajet://zal/a.png', szer: 50, wyr: 'prawo', podpis: 'Podpis' }),
  w('obraz', { src: 'kajet://zal/brak.png', szer: 50 }),
  w('nagranie', { src: 'kajet://zal/a.webm', nazwa: 'Wykład' }),
  w('plik', { src: 'kajet://zal/a.pdf', nazwa: 'raport.pdf' }),
);

test('docx: wszystkie węzły w poprawnym dokumencie', async () => {
  const bufor = await zrobDocx({ tytul: 'Mój & dokument', doc: WSZYSTKO }, { obraz: async (n) => (n === 'a.png' ? SZEROKI : null) });
  const zip = unzipSync(bufor);
  const xml = strFromU8(zip['word/document.xml']);
  for (const napis of ['Mój &amp; dokument', 'Nagłówek', 'Zażółć', 'grubo', 'a&lt;b', 'Inna', '2026-12-24', 'głębiej', 'drugi akapit', '☑', '☐', 'cytat', 'Uwaga', 'ostrożnie', 'w ramce', 'let a;', 'Głowa', 'Więcej', 'ukryte', 'E=mc^2', 'Podpis', 'Wykład', 'raport.pdf', 'po złamaniu']) {
    assert.ok(xml.includes(napis), napis);
  }
  assert.ok(xml.includes('3D8B5F'));
  assert.ok(!xml.includes('javascript:'));
  const relacje = strFromU8(zip['word/_rels/document.xml.rels']);
  assert.ok(relacje.includes('https://prozlecenie.pl') && !relacje.includes('javascript:'));
  assert.equal(Object.keys(zip).filter((n) => /^word\/media\/.+\.png$/.test(n)).length, 1);

  const [, cx, cy] = xml.match(/<wp:extent cx="(\d+)" cy="(\d+)"/).map(Number);
  assert.ok(Math.abs(cx / cy - 4) < 0.05, `proporcje ${cx}/${cy}`);
  assert.match(xml, /gridSpan w:val="2"/);

  // Dwie listy numerowane = dwie osobne numeracje, a zagnieżdżona jest o poziom niżej.
  const numery = [...xml.matchAll(/<w:ilvl w:val="(\d)"\/><w:numId w:val="(\d+)"\/>/g)].map((m) => m.slice(1));
  assert.equal(numery.length, 4);
  assert.equal(numery[0][1], numery[2][1]);
  assert.notEqual(numery[2][1], numery[3][1]);
  assert.equal(numery[1][0], '1');
  // Komórki muszą się kończyć akapitem.
  assert.equal(/<\/w:tbl><\/w:tc>/.test(xml), false);
});

test('docx: pusty dokument, kolory i nagłówki obrazów', async () => {
  assert.ok((await zrobDocx({ tytul: '', doc: null }, { obraz: async () => null })).length > 1000);
  assert.deepEqual(['#abc', '#AABBCC80', 'rgb(1, 2, 300)', 'var(--x)', 'red', null].map(kolorHex), ['AABBCC', 'AABBCC', '0102FF', null, null, null]);
  assert.deepEqual(opisObrazu(SZEROKI), { type: 'png', w: 400, h: 100 });
  const sof = [0xff, 0xc0, 0, 17, 8, 0, 100, 1, 0x90, 3, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  assert.deepEqual(opisObrazu(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 4, 1, 2, ...sof])), { type: 'jpg', w: 400, h: 100 });
  const exif = Buffer.from([...Buffer.from('Exif\0\0MM\0*'), 0, 0, 0, 8, 0, 1, 1, 0x12, 0, 3, 0, 0, 0, 1, 0, 6, 0, 0]);
  assert.deepEqual(opisObrazu(Buffer.from([0xff, 0xd8, 0xff, 0xe1, 0, exif.length + 2, ...exif, ...sof])), { type: 'jpg', w: 100, h: 400 });
  assert.equal(opisObrazu(Buffer.from('RIFF0000WEBPVP8 ')), null);
  assert.equal(opisObrazu(Buffer.alloc(0)), null);
});

test('html jest samodzielny, bez skryptów i linków kajet://', async (x) => {
  const m = await nowyMagazyn(x);
  const z = await m.dodajZalacznik({ nazwa: 'a.png', dane: PNG });
  const ui = await folderTestowy(x);
  await fs.writeFile(path.join(ui, 'figtree-AB12.woff2'), 'czcionka');
  const html = await samodzielnyHtml(
    { tytul: '<b>', html: `<p>ok</p><script>zlo()</script><img src="${z.src}"><a href="${z.src}">plik</a><img src="kajet://zal/brak.png">`, css: '@font-face{src:url(./figtree-AB12.woff2)}</style><i>' },
    { magazyn: m, folderUi: ui },
  );
  assert.ok(html.includes(`src="data:image/png;base64,${PNG.toString('base64')}"`));
  assert.ok(html.includes('url("data:font/woff2;base64,'));
  assert.ok(html.includes('<title>&#60;b&#62;</title>'));
  assert.equal(/<script|kajet:\/\/|<\/style><i>/.test(html), false);
});

test('md i txt na dysku', async (x) => {
  const m = await nowyMagazyn(x);
  const z = await m.dodajZalacznik({ nazwa: 'a.png', dane: PNG });
  const folder = await folderTestowy(x);
  await zapiszMarkdown(path.join(folder, 'Moja.md'), { tytul: 'Moja', doc: doc(w('obraz', { src: z.src, podpis: 'P' })) }, m);
  const nazwa = z.src.split('/').pop();
  assert.equal(await fs.readFile(path.join(folder, 'Moja.md'), 'utf8'), `# Moja\n\n![P](Moja-zalaczniki/${nazwa})\n`);
  assert.deepEqual(await fs.readFile(path.join(folder, 'Moja-zalaczniki', nazwa)), PNG);
  assert.equal(doTxt(doc('a', 'b'), 'Tak'), 'Tak\n===\n\na\nb\n');
  assert.deepEqual(['a/b:c?', '  ..x. ', '', 'CON', 'nul.txt'].map((n) => bezpiecznaNazwa(n)), ['a b c', 'x', 'Notatka', '_CON', '_nul.txt']);
});

test('protokół: zakresy, typy i odmowy', async (x) => {
  assert.deepEqual([zakres(null, 10), zakres('bytes=2-4', 10), zakres('bytes=5-', 10), zakres('bytes=-3', 10), zakres('bytes=0-99', 10), zakres('bytes=10-', 10), zakres('zle', 10)],
    [null, { od: 2, doKad: 4 }, { od: 5, doKad: 9 }, { od: 7, doKad: 9 }, { od: 0, doKad: 9 }, undefined, null]);
  const m = await nowyMagazyn(x);
  const audio = await m.dodajZalacznik({ nazwa: 'a.webm', dane: Buffer.from('0123456789') });
  const strona = await m.dodajZalacznik({ nazwa: 'a.html', dane: Buffer.from('<script>') });
  const pytaj = (url, headers = {}, method = 'GET') => odpowiedzZalacznik(m, new Request(url, { headers, method }));
  const sprawdz = async () => {
    const calosc = await pytaj(audio.src);
    assert.deepEqual([calosc.status, calosc.headers.get('content-type'), calosc.headers.get('content-length'), await calosc.text()], [200, 'audio/webm', '10', '0123456789']);
    const kawalek = await pytaj(audio.src, { range: 'bytes=3-5' });
    assert.deepEqual([kawalek.status, kawalek.headers.get('content-range'), await kawalek.text()], [206, 'bytes 3-5/10', '345']);
    assert.equal((await pytaj(audio.src, { range: 'bytes=50-' })).status, 416);
  };
  await sprawdz();
  const h = await pytaj(strona.src);
  assert.deepEqual([h.headers.get('content-type'), h.headers.get('x-content-type-options'), await h.text()], ['application/octet-stream', 'nosniff', '<script>']);
  for (const url of ['kajet://zal/brak.png', 'kajet://inny/a.png', 'kajet://zal/..%2f..%2fustawienia.json', 'kajet://zal/']) assert.equal((await pytaj(url)).status, 404, url);

  await m.zalozSejf('h');
  await m.zapisz({ id: 'a1', doc: doc(w('nagranie', { src: audio.src })) });
  await m.wlozDoSejfu('a1');
  assert.deepEqual(await fs.readdir(m.sciezka('zalaczniki')), [strona.src.split('/').pop()]);
  await sprawdz();
  assert.equal((await pytaj(audio.src)).headers.get('cache-control'), 'no-store');
  await m.zamknijSejf();
  assert.equal((await pytaj(audio.src)).status, 404);
});
