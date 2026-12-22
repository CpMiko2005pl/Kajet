import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { Magazyn } from '../main/magazyn.js';
import { doWyrzucenia } from '../main/historia.js';
import { nastepnyTermin, poPokazaniu, zalegle } from '../main/przypomnienia.js';
import { PNG, doc, nowyMagazyn, p, t, w, wszystkiePliki } from './pomoc.js';

test('nowa notatka, zapis częściowy i ponowny start', async (x) => {
  const m = await nowyMagazyn(x);
  assert.equal(m.pierwszyRaz, true);
  const meta = await m.zapisz({ id: 'a1', tytul: 'Zakupy', doc: doc('mleko #dom') });
  assert.deepEqual([meta.tytul, meta.tekst, meta.tagiTekst, meta.zamkniete, meta.sejf], ['Zakupy', 'mleko #dom', ['dom'], false, false]);
  assert.equal('doc' in meta, false);

  m.zegar.minelo(5);
  const po = await m.zapisz({ id: 'a1', przypieta: true });
  assert.equal(po.zmieniono, meta.zmieniono, 'przypięcie nie zmienia daty');
  assert.equal((await m.zapisz({ id: 'a1', tytul: 'Zakupy 2' })).zmieniono, m.zegar());

  const drugi = await nowyMagazyn(x, { folder: m.folder });
  assert.deepEqual([...drugi.metas.values()], [...m.metas.values()]);
  assert.deepEqual((await drugi.wczytajNotatke('a1')).doc, doc('mleko #dom'));
  assert.equal(drugi.pierwszyRaz, false);
});

test('import zachowuje daty, a okno nie może podszyć się pod sejf', async (x) => {
  const m = await nowyMagazyn(x);
  const meta = await m.zapisz({ id: 'a1', utworzono: 1000, zmieniono: 2000, sejf: true, tajne: {}, doc: doc('x') });
  assert.deepEqual([meta.utworzono, meta.zmieniono, meta.sejf], [1000, 2000, false]);
});

test('równoległe zapisy tej samej notatki nie gubią pól', async (x) => {
  const m = await nowyMagazyn(x);
  await m.zapisz({ id: 'a1', doc: doc('0') });
  await Promise.all([
    ...Array.from({ length: 25 }, (_, i) => m.zapisz({ id: 'a1', doc: doc(`wersja ${i}`) })),
    m.zapisz({ id: 'a1', tytul: 'T' }),
    m.zapisz({ id: 'a1', ulubiona: true }),
    m.zapisz({ id: 'a1', kolor: 'zielony' }),
  ]);
  const n = await m.wczytajNotatke('a1');
  assert.deepEqual([n.doc, n.tytul, n.ulubiona, n.kolor], [doc('wersja 24'), 'T', true, 'zielony']);
  assert.deepEqual((await wszystkiePliki(m.folder)).filter((f) => f.endsWith('.tmp')), []);
});

test('uszkodzone pliki nie wywracają startu', async (x) => {
  const m = await nowyMagazyn(x);
  await m.zapisz({ id: 'dobra', tytul: 'Dobra' });
  await fs.writeFile(m.sciezka('notatki', 'zla.json'), '{"id":"zla","tyt');
  await fs.writeFile(m.sciezka('notatki', 'pusta.json'), '');
  await fs.writeFile(m.sciezka('notatki', 'dobra.json.ab12.tmp'), 'resztka');
  await fs.writeFile(m.sciezka('biblioteka.json'), '[]');
  const drugi = await nowyMagazyn(x, { folder: m.folder });
  assert.deepEqual([...drugi.metas.keys()], ['dobra']);
  assert.deepEqual(drugi.foldery, []);
  const odlozone = await fs.readdir(m.sciezka('uszkodzone'));
  assert.deepEqual(odlozone.map((n) => n.replace(/^[^-]+-/, '')).sort(), ['biblioteka.json', 'pusta.json', 'zla.json']);
  assert.deepEqual(await fs.readdir(m.sciezka('notatki')), ['dobra.json']);
});

test('identyfikatory i nazwy załączników nie wychodzą z folderu', async (x) => {
  const m = await nowyMagazyn(x);
  await fs.writeFile(m.sciezka('ustawienia.json'), '{}');
  for (const id of ['../ustawienia', '..\\x', 'a/b', '', '.', 'CON', 'a.b', 'x'.repeat(65), null, 5, {}]) {
    await assert.rejects(async () => m.zapisz({ id, doc: doc('x') }), /identyfikator/);
    await assert.rejects(async () => m.wczytajNotatke(id), /identyfikator/);
    await assert.rejects(async () => m.usun(id), /identyfikator/);
    await assert.rejects(async () => m.historia.lista(id), /identyfikator/);
    await assert.rejects(async () => m.zapiszSzablon({ id }), /identyfikator/);
  }
  await assert.rejects(() => m.historia.wczytaj('a1', '../../ustawienia'), /wersja/);
  for (const src of ['kajet://zal/../ustawienia.json', '../ustawienia.json', 'kajet://zal/..%2Fustawienia.json', 'C:\\x.png', '/etc/passwd', 'kajet://zal/a.png:x', null]) {
    assert.equal(await m.znajdzZalacznik(src), null, String(src));
  }
  const z = await m.dodajZalacznik({ nazwa: '..\\..\\zly/../plik.PnG', dane: new Uint8Array(PNG) });
  assert.match(z.src, /^kajet:\/\/zal\/[a-f0-9]{20}\.png$/);
  assert.equal(z.nazwa, 'plik.PnG');
  assert.deepEqual(await m.daneZalacznika(z.src), PNG);
});

test('historia: co 10 minut, przywracanie i przerzedzanie', async (x) => {
  const m = await nowyMagazyn(x);
  const start = m.zegar();
  await m.zapisz({ id: 'a1', doc: doc('pierwsza') });
  m.zegar.minelo(1);
  await m.zapisz({ id: 'a1', doc: doc('druga') });
  m.zegar.minelo(1);
  await m.zapisz({ id: 'a1', doc: doc('trzecia') });
  assert.deepEqual(await m.historia.lista('a1'), [{ czas: start, slowa: 1, tekst: 'pierwsza' }]);

  m.zegar.minelo(11);
  await m.zapisz({ id: 'a1', tytul: 'bez zmiany treści' });
  assert.equal((await m.historia.lista('a1')).length, 1);
  await m.zapisz({ id: 'a1', doc: doc('czwarta') });
  assert.deepEqual((await m.historia.lista('a1')).map((h) => h.tekst), ['trzecia', 'pierwsza']);

  m.zegar.minelo(1);
  await m.przywrocWersje('a1', start);
  assert.deepEqual((await m.wczytajNotatke('a1')).doc, doc('pierwsza'));
  assert.deepEqual((await m.historia.lista('a1')).map((h) => h.tekst), ['czwarta', 'trzecia', 'pierwsza']);

  const czasy = Array.from({ length: 200 }, (_, i) => i * 600_000 + 1);
  const wyrzucone = new Set(doWyrzucenia(czasy, 200 * 600_000));
  const zostaly = czasy.filter((c) => !wyrzucone.has(c));
  assert.equal(zostaly.length, 40);
  assert.deepEqual(zostaly.slice(-10), czasy.slice(-10));
  assert.equal(zostaly[0], 1);
});

test('usuwanie: osierocone załączniki znikają, wspólne zostają, spóźniony zapis nie wskrzesza', async (x) => {
  const m = await nowyMagazyn(x);
  const [wlasny, wspolny, zHistorii, wSzablonie] = await Promise.all(['a', 'b', 'c', 'd'].map(() => m.dodajZalacznik({ nazwa: 'x.png', dane: PNG })));
  const obraz = (z) => w('obraz', { src: z.src });
  await m.zapisz({ id: 'a1', doc: doc(obraz(wlasny), obraz(wspolny), obraz(zHistorii), obraz(wSzablonie)) });
  await m.zapisz({ id: 'a2', doc: doc('z obrazem', obraz(zHistorii)), okladka: wspolny.src });
  await m.zapisz({ id: 'a2', doc: doc('bez') });
  await m.zapiszSzablon({ id: 's1', doc: doc(obraz(wSzablonie)) });
  assert.equal(await m.usun('a1'), true);
  assert.equal(await m.znajdzZalacznik(wlasny.src), null);
  for (const z of [wspolny, zHistorii, wSzablonie]) assert.ok(await m.znajdzZalacznik(z.src));
  await assert.rejects(m.zapisz({ id: 'a1', doc: doc('duch') }), /usunięta/);
  await assert.rejects(m.wczytajNotatke('a1'), /Nie ma/);
});

test('duplikat i odhaczanie zadań', async (x) => {
  const m = await nowyMagazyn(x);
  await m.zapisz({ id: 'a1', tytul: 'Lista', dziennik: '2026-12-22', doc: doc(w('taskList', {}, w('taskItem', { checked: false }, p('raz')), w('taskItem', { checked: false }, p('dwa')))) });
  const meta = await m.zadanie('a1', 1, true);
  assert.deepEqual(meta.zadania.map((z) => z.zrobione), [false, true]);
  const kopia = await m.duplikuj('a1');
  assert.deepEqual([kopia.tytul, kopia.dziennik, kopia.zadania.length], ['Lista (kopia)', null, 2]);
  assert.notEqual(kopia.id, 'a1');
});

test('ustawienia, fiszki, statystyki, foldery i szablony', async (x) => {
  const m = await nowyMagazyn(x);
  await m.zapiszUstawienia({ rozmiar: 'duży', imie: 'Ola', nowe: 1 });
  await m.zapiszUstawienia({ motyw: 'ciemny' });
  await m.zapiszFoldery([{ id: 'f1', nazwa: 'Szkoła' }]);
  await m.zapiszFiszki({ k: { pudelko: 2 } });
  await Promise.all([m.dodajSlowa(3), m.dodajSlowa(4), m.dodajSlowa(-5)]);
  await m.zapiszSzablon({ id: 's1', nazwa: 'Raport' });
  await m.zapiszSzablon({ id: 's1', nazwa: 'Raport 2' });
  const d = await nowyMagazyn(x, { folder: m.folder });
  assert.deepEqual([d.ustawienia.rozmiar, d.ustawienia.imie, d.ustawienia.motyw, d.ustawienia.nowe], [17, 'Ola', 'ciemny', 1]);
  assert.deepEqual([d.foldery, d.fiszki, d.statystyki], [[{ id: 'f1', nazwa: 'Szkoła' }], { k: { pudelko: 2 } }, { '2026-12-22': 7 }]);
  assert.deepEqual(d.szablony, [{ id: 's1', nazwa: 'Raport 2' }]);
  assert.deepEqual(await d.usunSzablon('s1'), []);
});

test('przypomnienia: zaległe, powtarzane i koniec miesiąca', () => {
  const d = (...a) => new Date(...a).getTime();
  assert.equal(nastepnyTermin(d(2026, 0, 1, 8), 'dzien', d(2026, 11, 22, 10)), d(2026, 11, 23, 8));
  assert.equal(nastepnyTermin(d(2026, 11, 21, 8), 'tydzien', d(2026, 11, 22)), d(2026, 11, 28, 8));
  assert.equal(nastepnyTermin(d(2026, 2, 1, 8), '', d(2026, 11, 22)), null);
  let pr = { kiedy: d(2026, 0, 31, 9), powtarzaj: 'miesiac', pokazane: 0 };
  pr = poPokazaniu(pr, d(2026, 0, 31, 9, 1));
  assert.equal(pr.kiedy, d(2026, 1, 28, 9));
  pr = poPokazaniu(pr, d(2026, 1, 28, 9, 1));
  assert.equal(pr.kiedy, d(2026, 2, 31, 9));

  const teraz = d(2026, 11, 22);
  const m = (id, kiedy, pokazane, usunieto = null) => ({ id, usunieto, przypomnienie: { kiedy, powtarzaj: '', pokazane } });
  const lista = [m('nowe', teraz - 5, 0), m('byłe', teraz - 5, teraz), m('przyszłe', teraz + 5, 0), m('kosz', teraz - 5, 0, 1), { id: 'brak' }];
  assert.deepEqual(zalegle(lista, teraz).map((n) => n.id), ['nowe']);
  assert.deepEqual(zalegle([{ ...lista[0], przypomnienie: poPokazaniu(lista[0].przypomnienie, teraz) }], teraz), []);
});

test('duża biblioteka wczytuje się w całości', async (x) => {
  const m = await nowyMagazyn(x);
  const n = { ...(await m.wczytajNotatke((await m.zapisz({ id: 'wzor', doc: doc(...Array(40).fill('Zdanie testowe #tag z kilkoma słowami.')) })).id)) };
  await Promise.all(Array.from({ length: 1000 }, (_, i) => fs.writeFile(m.sciezka('notatki', `n${i}.json`), JSON.stringify({ ...n, id: `n${i}` }))));
  const start = performance.now();
  const d = new Magazyn(m.folder);
  await d.wczytaj();
  const ms = performance.now() - start;
  assert.equal(d.metas.size, 1001);
  x.diagnostic(`1001 notatek: ${Math.round(ms)} ms`);
});

test('ścieżka z ukośnikami w środku notatki nie jest traktowana jak załącznik', async (x) => {
  const m = await nowyMagazyn(x);
  const meta = await m.zapisz({ id: 'a1', doc: doc(w('obraz', { src: 'kajet://zal/../../x.png' }), p(t('ok'))) });
  assert.equal(meta.tekst, 'ok');
  assert.ok(path.isAbsolute(m.folder));
});
