import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { Kopie } from '../main/kopie.js';
import { eksportWszystko } from '../main/eksport.js';
import { podmien } from '../main/podmiana.js';
import { PNG, doc, folderTestowy, gdzieJest, nowyMagazyn, p, t, w } from './pomoc.js';

async function zKopiami(x) {
  const m = await nowyMagazyn(x);
  return { m, k: new Kopie(m, { teraz: m.zegar }) };
}

test('kopia i przywrócenie całości, z kopią bezpieczeństwa po drodze', async (x) => {
  const { m, k } = await zKopiami(x);
  const zal = await m.dodajZalacznik({ nazwa: 'o.png', dane: PNG });
  await m.zapisz({ id: 'a1', tytul: 'Zażółć', doc: doc(w('obraz', { src: zal.src }), 'pierwsza') });
  await m.zapisz({ id: 'a1', doc: doc(w('obraz', { src: zal.src }), 'stan z kopii') });
  await m.zapiszFoldery([{ id: 'f', nazwa: 'Szkoła' }]);
  const kopia = await k.zrob();
  assert.equal(kopia.plik, 'kajet-2026-12-22-1000.zip');
  assert.equal(kopia.czas, m.zegar());
  assert.ok(kopia.rozmiar > 0);
  assert.equal(Object.keys(unzipSync(await fs.readFile(m.sciezka('kopie', kopia.plik)))).some((n) => n.startsWith('kopie')), false);

  await m.usun('a1');
  await m.zapisz({ id: 'nowa', tytul: 'Późniejsza' });
  await m.zapiszFoldery([]);
  await m.zalozSejf('x');
  await k.przywroc(kopia.plik);

  assert.deepEqual([...m.metas.keys()], ['a1']);
  assert.equal(m.metas.get('a1').tekst, 'stan z kopii');
  assert.deepEqual(m.foldery, [{ id: 'f', nazwa: 'Szkoła' }]);
  assert.deepEqual(await m.daneZalacznika(zal.src), PNG);
  assert.equal((await m.historia.lista('a1')).length, 1);
  assert.deepEqual(m.sejf.stan, { jest: false, otwarty: false }, 'sejfu w kopii nie było');
  assert.deepEqual((await fs.readdir(m.folder)).filter((n) => n.startsWith('.')), []);

  // Kopia bezpieczeństwa z tej samej minuty ma inną nazwę i zawiera „Późniejszą”.
  const lista = await k.lista();
  assert.deepEqual(lista.map((l) => l.plik), ['kajet-2026-12-22-1000-2.zip', 'kajet-2026-12-22-1000.zip']);
  await k.przywroc(lista[0].plik);
  assert.deepEqual([...m.metas.keys()], ['nowa']);
  assert.equal(m.sejf.stan.jest, true);
  await m.zapisz({ id: 'a1', doc: doc('id skasowane przed przywróceniem znów działa') });
});

test('kopia dzienna raz na dobę i przycinanie do kopieIle', async (x) => {
  const { m, k } = await zKopiami(x);
  assert.equal(await k.dzienna(), null, 'pusta biblioteka');
  await m.zapisz({ id: 'a1', doc: doc('x') });
  await m.zapiszUstawienia({ kopieIle: 3 });
  assert.ok(await k.dzienna());
  assert.equal(await k.dzienna(), null);
  for (let i = 0; i < 4; i++) {
    m.zegar.minelo(24 * 60);
    assert.ok(await k.dzienna());
  }
  assert.deepEqual((await k.lista()).map((l) => l.plik.slice(6, 16)), ['2026-12-26', '2026-12-25', '2026-12-24']);
});

test('złe pliki zip są odrzucane i niczego nie ruszają', async (x) => {
  const { m, k } = await zKopiami(x);
  await m.zapisz({ id: 'a1', tytul: 'Moja' });
  const obok = await folderTestowy(x);
  const biblioteka = strToU8('{"foldery":[]}');
  const przypadki = {
    'wyjscie.zip': [zipSync({ 'biblioteka.json': biblioteka, '../zlo.txt': strToU8('x') }), /niebezpieczne/],
    'wsteczny.zip': [zipSync({ 'biblioteka.json': biblioteka, 'notatki\\..\\..\\zlo.txt': strToU8('x') }), /niebezpieczne/],
    'dysk.zip': [zipSync({ 'biblioteka.json': biblioteka, 'C:/zlo.txt': strToU8('x') }), /niebezpieczne/],
    'korzen.zip': [zipSync({ 'biblioteka.json': biblioteka, '/zlo.txt': strToU8('x') }), /niebezpieczne/],
    'kropki.zip': [zipSync({ 'biblioteka.json': biblioteka, 'notatki/.. /zlo.txt': strToU8('x') }), /niebezpieczne/],
    'inny.zip': [zipSync({ 'readme.txt': strToU8('x') }), /nie jest kopia/],
    'smieci.zip': [strToU8('to nie zip'), /zip/],
  };
  for (const [nazwa, [dane, blad]] of Object.entries(przypadki)) {
    await fs.writeFile(path.join(obok, nazwa), dane);
    await assert.rejects(k.przywrocZPliku(path.join(obok, nazwa)), blad, nazwa);
  }
  await assert.rejects(async () => k.przywroc('../../x.zip'), /Nie ma takiej/);
  assert.deepEqual([...m.metas.keys()], ['a1']);
  assert.deepEqual(await k.lista(), []);
  assert.equal((await fs.readdir(path.dirname(m.folder))).includes('zlo.txt'), false);

  // Obce pliki w poprawnej kopii pomijamy.
  await fs.writeFile(path.join(obok, 'ok.zip'), zipSync({ 'biblioteka.json': biblioteka, 'wirus.exe': strToU8('MZ'), 'kopie/x.zip': strToU8('x') }));
  await k.przywrocZPliku(path.join(obok, 'ok.zip'));
  assert.equal(m.metas.size, 0);
  assert.equal((await fs.readdir(m.folder)).includes('wirus.exe'), false);
});

test('przerwana podmiana cofa się przy starcie', async (x) => {
  const { m } = await zKopiami(x);
  await m.zapisz({ id: 'a1', tytul: 'Stara' });
  await m.zapiszFoldery([{ id: 'f', nazwa: 'F' }]);
  await fs.mkdir(m.sciezka('.przywracanie', 'notatki'), { recursive: true });
  await fs.writeFile(m.sciezka('.przywracanie', 'sejf.json'), '{}');

  // Zamrażamy proces tuż po wstawieniu nowego folderu notatek.
  const rename = fs.rename;
  let przeniesiono;
  const stop = new Promise((ok) => (przeniesiono = ok));
  x.mock.method(fs, 'rename', async (a, b) => {
    await rename(a, b);
    if (a.includes('.przywracanie')) {
      przeniesiono();
      await new Promise(() => {});
    }
  });
  podmien(m.folder);
  await stop;
  x.mock.restoreAll();
  assert.deepEqual(await fs.readdir(m.sciezka('notatki')), []);

  const d = await nowyMagazyn(x, { folder: m.folder });
  assert.equal(d.metas.get('a1').tytul, 'Stara');
  assert.deepEqual(d.foldery, [{ id: 'f', nazwa: 'F' }]);
  assert.deepEqual((await fs.readdir(m.folder)).filter((n) => n.startsWith('.')), []);
});

test('eksport wszystkiego: foldery, linki do załączników, bez sejfu i kosza', async (x) => {
  const { m } = await zKopiami(x);
  const zal = await m.dodajZalacznik({ nazwa: 'o.png', dane: PNG });
  await m.zapiszFoldery([{ id: 'f1', nazwa: 'Szkoła', rodzic: null }, { id: 'f2', nazwa: 'Fizyka: 1/2', rodzic: 'f1' }]);
  await m.zapisz({ id: 'a1', tytul: 'Optyka', folder: 'f2', doc: doc(w('obraz', { src: zal.src, podpis: 'Soczewka' }), p(t('ważne', 'bold'))) });
  await m.zapisz({ id: 'a2', tytul: 'optyka', folder: 'f2' });
  await m.zapisz({ id: 'a3', tytul: 'Kosz', usunieto: 5 });
  await m.zapisz({ id: 'a4', tytul: 'Prywatna', doc: doc('sekret-w-sejfie') });
  await m.zalozSejf('h');
  await m.wlozDoSejfu('a4');
  const plik = path.join(await folderTestowy(x), 'e.zip');
  await eksportWszystko(m, plik);
  const zip = unzipSync(await fs.readFile(plik));
  assert.deepEqual(Object.keys(zip).sort(), ['CZYTAJ.txt', 'Szkoła/Fizyka 1 2/Optyka.md', 'Szkoła/Fizyka 1 2/optyka (2).md', `zalaczniki/${zal.src.split('/').pop()}`].sort());
  assert.equal(strFromU8(zip['Szkoła/Fizyka 1 2/Optyka.md']), `# Optyka\n\n![Soczewka](../../zalaczniki/${zal.src.split('/').pop()})\n\n**ważne**\n`);
  assert.match(strFromU8(zip['CZYTAJ.txt']), /sejfie pominiętych w eksporcie: 1/);
  assert.deepEqual(await gdzieJest(path.dirname(plik), 'Prywatna'), []);
});
