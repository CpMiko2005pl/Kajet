import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { doc, gdzieJest, nowyMagazyn, w } from './pomoc.js';

const SEKRET = 'Ściśle tajne hasło do banku 7391';
const OBRAZ = Buffer.from('udawany-png-z-tajnym-zdjeciem-0123456789');

async function zSejfem(x) {
  const m = await nowyMagazyn(x);
  await m.zalozSejf('hasło ąę');
  await m.zamknijSejf();
  const zal = await m.dodajZalacznik({ nazwa: 'foto.png', dane: OBRAZ });
  await m.zapisz({ id: 'a1', tytul: 'Tytuł prywatny', tagi: ['sekretny-tag'], ikona: '🔑', doc: doc('zwykły początek') });
  await m.zapisz({ id: 'a1', doc: doc(SEKRET, w('obraz', { src: zal.src })) });
  m.zegar.minelo(20);
  await m.zapisz({ id: 'a1', doc: doc(SEKRET, 'dopisek', w('obraz', { src: zal.src })) });
  assert.equal((await m.historia.lista('a1')).length, 2);
  assert.equal((await gdzieJest(m.folder, SEKRET)).length, 2);
  await m.otworzSejf('hasło ąę');
  return { m, zal };
}

test('pełny koszt scrypt (2^17) działa', async (x) => {
  const m = await nowyMagazyn(x, { sejf: {} });
  await m.zalozSejf('hasło');
  await m.zamknijSejf();
  assert.deepEqual(await m.otworzSejf('hasło'), []);
});

test('włożenie do sejfu nie zostawia jawnej treści na dysku', async (x) => {
  const { m, zal } = await zSejfem(x);
  const meta = await m.wlozDoSejfu('a1');
  assert.deepEqual([meta.tytul, meta.sejf, meta.zamkniete], ['Tytuł prywatny', true, false]);
  for (const napis of [SEKRET, 'Tytuł prywatny', 'sekretny-tag', 'zwykły początek', OBRAZ.toString()]) {
    assert.deepEqual(await gdzieJest(m.folder, napis), [], napis);
  }
  assert.deepEqual(await fs.readdir(m.sciezka('zalaczniki')), []);
  assert.deepEqual(await fs.readdir(m.sciezka('historia')), []);
  assert.deepEqual(await m.daneZalacznika(zal.src), OBRAZ);
  const plik = JSON.parse(await fs.readFile(m.sciezka('notatki', 'a1.json'), 'utf8'));
  assert.deepEqual([plik.tytul, plik.doc, plik.tagi, plik.ikona, Object.keys(plik.tajne)], ['Notatka w sejfie', null, [], '', ['iv', 'tag', 'dane']]);

  // Zapis przy otwartym sejfie: bez historii, świeży IV i nadal nic jawnego.
  m.zegar.minelo(60);
  const nowy = await m.dodajZalacznik({ nazwa: 'drugi.png', dane: Buffer.from('drugi-tajny-obraz-abcdefgh') });
  assert.deepEqual(await gdzieJest(m.folder, 'drugi-tajny-obraz-abcdefgh'), []);
  await m.zapisz({ id: 'a1', doc: doc(`${SEKRET} v2`, w('obraz', { src: nowy.src })) });
  const po = JSON.parse(await fs.readFile(m.sciezka('notatki', 'a1.json'), 'utf8'));
  assert.notEqual(po.tajne.iv, plik.tajne.iv);
  assert.deepEqual(await gdzieJest(m.folder, SEKRET), []);
  assert.deepEqual(await gdzieJest(m.folder, 'drugi-tajny-obraz-abcdefgh'), []);
  assert.deepEqual(await m.daneZalacznika(zal.src), OBRAZ, 'Ctrl+Z ma jeszcze skąd wziąć stary obraz');
});

test('zamknięcie czyści pamięć, a otwarcie po restarcie oddaje wszystko', async (x) => {
  const { m, zal } = await zSejfem(x);
  await m.wlozDoSejfu('a1');
  const [zamknieta] = await m.zamknijSejf();
  assert.deepEqual(
    [zamknieta.tytul, zamknieta.zamkniete, zamknieta.tekst, zamknieta.tagi, zamknieta.obraz],
    ['Notatka w sejfie', true, '', [], ''],
  );
  assert.equal(JSON.stringify(m.dajStan()).includes('tajne'), false);
  assert.equal(await m.znajdzZalacznik(zal.src), null);
  await assert.rejects(m.wczytajNotatke('a1'), { message: 'SEJF' });
  await assert.rejects(m.zapisz({ id: 'a1', doc: doc('x') }), { message: 'SEJF' });
  await assert.rejects(m.wyjmijZSejfu('a1'), { message: 'SEJF' });
  assert.equal((await m.zapisz({ id: 'a1', przypieta: true })).przypieta, true);

  const d = await nowyMagazyn(x, { folder: m.folder });
  assert.deepEqual(d.sejf.stan, { jest: true, otwarty: false });
  assert.equal(await d.otworzSejf('złe'), null);
  assert.equal(d.sejf.otwarty, false);
  const [otwarta] = await d.otworzSejf('hasło ąę');
  assert.deepEqual([otwarta.tytul, otwarta.przypieta, otwarta.zamkniete], ['Tytuł prywatny', true, false]);
  assert.match(otwarta.tekst, /banku 7391/);
  assert.deepEqual(await d.daneZalacznika(zal.src), OBRAZ);
});

test('wyjęcie z sejfu oddaje notatkę i załączniki na dysk', async (x) => {
  const { m, zal } = await zSejfem(x);
  await m.wlozDoSejfu('a1');
  const meta = await m.wyjmijZSejfu('a1');
  assert.equal(meta.sejf, false);
  await m.zamknijSejf();
  assert.match((await m.wczytajNotatke('a1')).doc.content[0].content[0].text, /banku/);
  assert.deepEqual(await m.daneZalacznika(zal.src), OBRAZ);
});

test('wspólny załącznik zostaje dla drugiej notatki, a kopia z sejfu trafia na dysk', async (x) => {
  const { m, zal } = await zSejfem(x);
  await m.zapisz({ id: 'b1', doc: doc(w('obraz', { src: zal.src })) });
  await m.wlozDoSejfu('a1');
  const tajny = await m.dodajZalacznik({ nazwa: 'n.png', dane: Buffer.from('nowy') });
  await m.zapisz({ id: 'a1', doc: doc(w('obraz', { src: tajny.src })) });
  await m.zapisz({ id: 'b2', doc: doc(w('obraz', { src: tajny.src })) }); // wklejone świadomie do zwykłej notatki
  await m.zamknijSejf();
  assert.deepEqual(await m.daneZalacznika(zal.src), OBRAZ);
  assert.equal((await m.daneZalacznika(tajny.src)).toString(), 'nowy');
  await m.usun('b1');
  assert.equal(await m.znajdzZalacznik(zal.src), null);
  await m.otworzSejf('hasło ąę');
  assert.equal((await m.daneZalacznika(tajny.src)).toString(), 'nowy');
});

test('zmiana hasła przepisuje tylko klucz', async (x) => {
  const { m } = await zSejfem(x);
  await m.wlozDoSejfu('a1');
  const przed = await fs.readFile(m.sciezka('notatki', 'a1.json'));
  assert.equal(await m.zmienHaslo('złe', 'nowe'), false);
  assert.equal(await m.zmienHaslo('hasło ąę', 'nowe'), true);
  assert.deepEqual(await fs.readFile(m.sciezka('notatki', 'a1.json')), przed);
  await m.zamknijSejf();
  assert.equal(await m.otworzSejf('hasło ąę'), null);
  assert.equal((await m.otworzSejf('nowe')).length, 1);
  await assert.rejects(m.zalozSejf('drugi'), /już istnieje/);
  await assert.rejects(m.zmienHaslo('nowe', ''), /puste/);
});

test('podmieniony plik notatki nie otwiera się i nie psuje reszty', async (x) => {
  const { m } = await zSejfem(x);
  await m.zapisz({ id: 'c1', tytul: 'Cała', doc: doc('zdrowa') });
  await m.zapisz({ id: 'd1', tytul: 'Podmieniona', doc: doc('inna') });
  for (const id of ['a1', 'c1', 'd1']) await m.wlozDoSejfu(id);
  await m.zamknijSejf();
  const czytaj = async (id) => JSON.parse(await fs.readFile(m.sciezka('notatki', `${id}.json`), 'utf8'));
  const a = await czytaj('a1');
  const bajty = Buffer.from(a.tajne.dane, 'base64');
  bajty[10] ^= 1;
  a.tajne.dane = bajty.toString('base64');
  await fs.writeFile(m.sciezka('notatki', 'a1.json'), JSON.stringify(a));
  // Szyfrogram innej notatki pod cudzym id (AAD).
  await fs.writeFile(m.sciezka('notatki', 'd1.json'), JSON.stringify({ ...(await czytaj('d1')), tajne: (await czytaj('c1')).tajne }));

  const metas = Object.fromEntries((await m.otworzSejf('hasło ąę')).map((n) => [n.id, n]));
  assert.deepEqual([metas.c1.tytul, metas.c1.zamkniete], ['Cała', false]);
  for (const id of ['a1', 'd1']) {
    assert.deepEqual([metas[id].uszkodzona, metas[id].zamkniete], [true, true]);
    await assert.rejects(m.wczytajNotatke(id), /odszyfrować/);
  }

  const sejf = JSON.parse(await fs.readFile(m.sciezka('sejf.json'), 'utf8'));
  sejf.tag = Buffer.alloc(16).toString('base64');
  await fs.writeFile(m.sciezka('sejf.json'), JSON.stringify(sejf));
  const d = await nowyMagazyn(x, { folder: m.folder });
  assert.equal(await d.otworzSejf('hasło ąę'), null);
});

test('kolejność przy wkładaniu: najpierw nowy plik, potem kasowanie', async (x) => {
  const { m, zal } = await zSejfem(x);
  const plik = m.sciezka('zalaczniki', zal.src.split('/').pop());

  // Zapis zaszyfrowanej notatki się nie udaje → nic jawnego nie mogło jeszcze zniknąć.
  const notatka = m.sciezka('notatki', 'a1.json');
  const tresc = await fs.readFile(notatka);
  const rename = fs.rename;
  x.mock.method(fs, 'rename', async (a, b) => {
    if (b === notatka) throw Object.assign(new Error('pełny'), { code: 'ENOSPC' });
    return rename(a, b);
  });
  await assert.rejects(m.wlozDoSejfu('a1'), { code: 'ENOSPC' });
  x.mock.restoreAll();
  assert.deepEqual(await fs.readFile(notatka), tresc);
  assert.deepEqual(await fs.readFile(plik), OBRAZ);
  assert.equal((await m.historia.lista('a1')).length, 2);

  // „Zanik prądu” zaraz po zapisie: kasowanie się nie odbywa.
  const rm = fs.rm;
  x.mock.method(fs, 'rm', async (co, ...reszta) => {
    if (/historia|zalaczniki/.test(co)) throw new Error('prąd');
    return rm(co, ...reszta);
  });
  await assert.rejects(m.wlozDoSejfu('a1'), /prąd/);
  x.mock.restoreAll();
  assert.ok(JSON.parse(await fs.readFile(notatka, 'utf8')).tajne, 'zaszyfrowany plik już jest');
  assert.ok((await gdzieJest(m.folder, SEKRET)).length > 0);

  // Następny start i otwarcie sejfu sprzątają resztki.
  const d = await nowyMagazyn(x, { folder: m.folder });
  assert.deepEqual(await gdzieJest(m.folder, SEKRET), []);
  await d.otworzSejf('hasło ąę');
  assert.deepEqual(await fs.readdir(m.sciezka('zalaczniki')), []);
  assert.deepEqual(await d.daneZalacznika(zal.src), OBRAZ);
});

test('kolejność przy wyjmowaniu: załączniki przed notatką', async (x) => {
  const { m, zal } = await zSejfem(x);
  await m.wlozDoSejfu('a1');
  const rename = fs.rename;
  x.mock.method(fs, 'rename', async (a, b) => {
    if (b.includes('zalaczniki')) throw Object.assign(new Error('pełny'), { code: 'ENOSPC' });
    return rename(a, b);
  });
  await assert.rejects(m.wyjmijZSejfu('a1'), { code: 'ENOSPC' });
  x.mock.restoreAll();
  assert.ok(JSON.parse(await fs.readFile(m.sciezka('notatki', 'a1.json'), 'utf8')).tajne);
  assert.deepEqual(await m.daneZalacznika(zal.src), OBRAZ);
});

test('zadania, duplikat i usuwanie w sejfie', async (x) => {
  const { m } = await zSejfem(x);
  await m.wlozDoSejfu('a1');
  await m.zapisz({ id: 'a1', doc: doc(w('taskList', {}, w('taskItem', { checked: false }, ...doc('zadanie tajne').content))) });
  assert.equal((await m.zadanie('a1', 0, true)).zadania[0].zrobione, true);
  const kopia = await m.duplikuj('a1');
  assert.equal(kopia.sejf, true);
  assert.deepEqual(await gdzieJest(m.folder, 'zadanie tajne'), []);
  await m.zamknijSejf();
  assert.equal(await m.usun(kopia.id), true);
  assert.equal((await m.otworzSejf('hasło ąę')).length, 1);
});
