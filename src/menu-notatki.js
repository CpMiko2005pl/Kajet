import {
  pokazMenu, foldery, zmien, duplikuj, doKosza, usunNaZawsze, okienko, sejf, K, sprobuj, przyjmij, toast, ustawienia, dodajFolder, szablony, zapiszTeraz, nowyId,
} from './stan.js';
import { pytaj } from './skladniki.jsx';
import { eksportuj, drukuj } from './wymiana.js';

export const KOLORY_KARTEK = [['Bez koloru', ''], ['Czerwony', '#e2546a'], ['Pomarańczowy', '#e08a2e'], ['Żółty', '#d9b52a'], ['Zielony', '#3f9d6e'], ['Niebieski', '#3d7fe0'], ['Fioletowy', '#9560d0']];

const PAPIERY = [['', 'Jak w ustawieniach'], ['gladki', 'Gładki'], ['linie', 'Linie'], ['kratka', 'Kratka'], ['kropki', 'Kropki']];
const PISMA = [['', 'Jak w ustawieniach'], ['figtree', 'Zwykła'], ['literata', 'Książkowa'], ['odreczna', 'Odręczna'], ['mono', 'Maszynowa']];

export function pozycjeFolderow(wybierz, obecny) {
  const w = [];
  const idz = (rodzic, g) => foldery.value.filter(f => (f.rodzic || null) === rodzic).sort((a, b) => a.kolejnosc - b.kolejnosc)
    .forEach(f => { w.push({ nazwa: '\u2003'.repeat(g) + f.nazwa, ikona: 'folder', emoji: f.ikona, zazn: f.id === obecny, fn: () => wybierz(f.id) }); idz(f.id, g + 1); });
  idz(null, 0);
  return [
    { nazwa: 'Bez folderu', ikona: 'inbox', zazn: !obecny, fn: () => wybierz(null) }, ...w, '-',
    { nazwa: 'Nowy folder…', ikona: 'folderPlus', fn: async () => { const n = await pytaj({ tytul: 'Nowy folder', pole: 'tekst', podpowiedz: 'Nazwa folderu', tak: 'Utwórz' }); if (n) wybierz(dodajFolder(null, n.trim()).id); } },
  ];
}

// Zakłada albo otwiera sejf. Zwraca true, gdy można z niego korzystać.
export async function wymagajSejfu() {
  if (sejf.value.otwarty) return true;
  if (!sejf.value.jest) {
    const h = await pytaj({
      tytul: 'Załóż sejf', pole: 'haslo', powtorz: true, min: 8, podpowiedz: 'Hasło (co najmniej 8 znaków)', tak: 'Załóż sejf',
      tekst: 'Notatki w sejfie są szyfrowane i bez hasła nikt ich nie przeczyta. Zapisz hasło w bezpiecznym miejscu, bo nie da się go odzyskać.',
    });
    if (!h) return false;
    toast('Zakładam sejf…', null, 3000);
    if ((await sprobuj(async () => { await K.sejf.zaloz(h); return true; }, 'Nie założono sejfu')) !== true) return false;
  } else {
    const h = await pytaj({ tytul: 'Otwórz sejf', pole: 'haslo', podpowiedz: 'Hasło sejfu', tak: 'Otwórz', sprawdz: async x => ((await K.sejf.otworz(x)) ? '' : 'To nie jest właściwe hasło.') });
    if (!h) return false;
  }
  sejf.value = { jest: true, otwarty: true };
  return true;
}
async function przelaczSejf(n) {
  if (!(await wymagajSejfu())) return;
  await zapiszTeraz();
  const m = await sprobuj(() => (n.sejf ? K.sejf.wyjmij(n.id) : K.sejf.wloz(n.id)), 'Nie udało się przenieść notatki');
  if (m) { przyjmij(m); toast(n.sejf ? 'Notatka jest już poza sejfem' : 'Notatka jest w sejfie. Wcześniejsze kopie zapasowe mogą jeszcze mieć ją jawnie.', null, 7000); }
}

async function jakoSzablon(n) {
  const nazwa = await pytaj({ tytul: 'Zapisz jako szablon', pole: 'tekst', wartosc: n.tytul, podpowiedz: 'Nazwa szablonu' });
  if (!nazwa) return;
  await zapiszTeraz();
  const s = await sprobuj(async () => { const p = await K.notatka.wczytaj(n.id); const sz = { id: nowyId(), nazwa, ikona: p.ikona, tytul: p.tytul, doc: p.doc }; await K.szablony.zapisz(sz); return sz; }, 'Nie zapisano szablonu');
  if (s) { szablony.value = [...szablony.value, s]; toast('Szablon zapisany. Znajdziesz go przy tworzeniu nowej notatki.'); }
}

export function menuNotatki(e, n, { tylko, przy, pelne } = {}) {
  const doFolderu = id => zmien(n.id, { folder: id });
  if (tylko === 'folder') return pokazMenu(e, pozycjeFolderow(doFolderu, n.folder), { przy });
  if (n.usunieto) {
    return pokazMenu(e, [
      { nazwa: 'Przywróć', ikona: 'restore', fn: () => zmien(n.id, { usunieto: null }) },
      { nazwa: 'Usuń na zawsze', ikona: 'trash', zla: true, fn: async () => { if (await pytaj({ tytul: 'Usunąć na zawsze?', tekst: 'Notatki i jej załączników nie da się potem odzyskać.', tak: 'Usuń na zawsze', zla: true })) usunNaZawsze([n.id]); } },
    ], { przy });
  }
  const wybor = (lista, pole) => lista.map(([w, nazwa]) => ({ nazwa, zazn: (n[pole] || '') === w, fn: () => zmien(n.id, { [pole]: w }) }));
  const z = n.zamkniete;
  return pokazMenu(e, [
    { nazwa: n.przypieta ? 'Odepnij' : 'Przypnij na górze', ikona: n.przypieta ? 'pinOff' : 'pin', fn: () => zmien(n.id, { przypieta: !n.przypieta }) },
    !pelne && { nazwa: n.ulubiona ? 'Usuń z ulubionych' : 'Dodaj do ulubionych', ikona: 'star', fn: () => zmien(n.id, { ulubiona: !n.ulubiona }) },
    { nazwa: 'Przenieś do folderu', ikona: 'folderIn', pod: pozycjeFolderow(doFolderu, n.folder) },
    { nazwa: 'Kolor na liście', ikona: 'palette', pod: KOLORY_KARTEK.map(([nazwa, k]) => ({ nazwa, kolor: k || 'var(--linia)', zazn: n.kolor === k, fn: () => zmien(n.id, { kolor: k }) })) },
    pelne && { nazwa: 'Papier', ikona: 'grid', pod: wybor(PAPIERY, 'papier') },
    pelne && { nazwa: 'Pismo', ikona: 'type', pod: wybor(PISMA, 'czcionka') },
    '-',
    { nazwa: n.przypomnienie ? 'Zmień przypomnienie…' : 'Przypomnij mi…', ikona: 'bell', fn: () => { okienko.value = { typ: 'przypomnienie', id: n.id }; } },
    { nazwa: n.sejf ? 'Wyjmij z sejfu' : 'Włóż do sejfu', ikona: n.sejf ? 'unlock' : 'lock', fn: () => przelaczSejf(n) },
    !z && { nazwa: 'Duplikuj', ikona: 'copy', fn: () => duplikuj(n.id) },
    !z && { nazwa: 'Zapisz jako szablon…', ikona: 'files', fn: () => jakoSzablon(n) },
    !z && { nazwa: 'Eksportuj', ikona: 'download', pod: [['pdf', 'PDF'], ['docx', 'Word (.docx)'], ['md', 'Markdown (.md)'], ['html', 'Strona (.html)'], ['txt', 'Zwykły tekst (.txt)']].map(([f, nazwa]) => ({ nazwa, ikona: 'file', fn: async () => { await zapiszTeraz(); eksportuj(n.id, f); } })) },
    !z && { nazwa: 'Drukuj…', ikona: 'printer', skrot: 'Ctrl+P', fn: async () => { await zapiszTeraz(); drukuj(n.id); } },
    '-',
    { nazwa: n.archiwum ? 'Wyjmij z archiwum' : 'Przenieś do archiwum', ikona: 'archive', fn: () => { zmien(n.id, { archiwum: !n.archiwum }); if (!n.archiwum) toast('Notatka jest w archiwum', { nazwa: 'Cofnij', fn: () => zmien(n.id, { archiwum: false }) }); } },
    { nazwa: 'Do kosza', ikona: 'trash', zla: true, fn: () => doKosza(n.id) },
  ], { przy });
}
