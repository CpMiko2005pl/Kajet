import { signal, computed, batch, effect } from '@preact/signals';
import { norm } from '../wspolne/doc.js';
import { USTAWIENIA } from '../wspolne/domyslne.js';
import { dzis, dataSlownie } from './daty.js';

export const K = window.kajet;

export const gotowe = signal(false);
export const notatki = signal(new Map());
export const foldery = signal([]);
export const ustawienia = signal({ ...USTAWIENIA });
export const szablony = signal([]);
export const fiszki = signal({});
export const statystyki = signal({});
export const sejf = signal({ jest: false, otwarty: false });
export const info = signal({ wersja: '', folderDanych: '' });

export const widok = signal({ typ: 'dzis' });
export const otwarta = signal(null);
export const zaznaczone = signal([]);
export const szukane = signal('');
export const skupienie = signal(false);
export const okienko = signal(null); // { typ, ...dane } — jedno okno modalne naraz
export const menu = signal(null);
export const toasty = signal([]);
export const ciemny = signal(false);
const mqWasko = matchMedia('(max-width: 900px)');
export const wasko = signal(mqWasko.matches);
mqWasko.addEventListener('change', e => { wasko.value = e.matches; });

/* ---------- drobne ---------- */
export const nowyId = () => Date.now().toString(36) + crypto.getRandomValues(new Uint32Array(1))[0].toString(36);

let nrToasta = 0;
export function toast(tekst, akcja, ms = 5000) {
  const id = ++nrToasta;
  toasty.value = [...toasty.value.slice(-2), { id, tekst, akcja }];
  setTimeout(() => zamknijToast(id), ms);
}
export const zamknijToast = id => { toasty.value = toasty.value.filter(t => t.id !== id); };

export const komunikat = e => String(e?.message || e).replace(/^Error invoking remote method '[^']+': (\w*Error: )?/, '');
export async function sprobuj(fn, gdyBlad = 'Coś poszło nie tak') {
  try { return await fn(); } catch (e) { console.error(e); toast(`${gdyBlad}: ${komunikat(e)}`, null, 8000); return undefined; }
}

export function pokazMenu(e, pozycje, opcje = {}) {
  e.preventDefault?.(); e.stopPropagation?.();
  const r = opcje.przy?.getBoundingClientRect();
  menu.value = { x: r ? r.left : e.clientX, y: r ? r.bottom + 4 : e.clientY, pozycje: pozycje.filter(Boolean) };
}

/* ---------- notatki ---------- */
export function przyjmij(...metas) {
  const m = new Map(notatki.value);
  for (const x of metas.flat()) if (x) m.set(x.id, x);
  notatki.value = m;
}

const PUSTY = { type: 'doc', content: [{ type: 'paragraph' }] };

export async function nowaNotatka(pola = {}, otworzJa = true) {
  const w = widok.value;
  const n = {
    id: nowyId(), tytul: '', ikona: '', okladka: '', folder: null, tagi: [], przypieta: false, ulubiona: false, kolor: '', papier: '',
    czcionka: '', utworzono: Date.now(), usunieto: null, archiwum: false, dziennik: null, przypomnienie: null, sejf: false, doc: PUSTY,
    ...(w.typ === 'notatki' && w.filtr?.rodzaj === 'folder' ? { folder: w.filtr.id } : {}),
    ...(w.typ === 'notatki' && w.filtr?.rodzaj === 'tag' ? { tagi: [w.filtr.id] } : {}),
    ...(w.typ === 'notatki' && w.filtr?.rodzaj === 'ulubione' ? { ulubiona: true } : {}),
    ...pola,
  };
  const meta = await sprobuj(() => K.notatka.zapisz(n), 'Nie udało się utworzyć notatki');
  if (!meta) return null;
  przyjmij(meta);
  if (otworzJa) {
    if (w.typ !== 'notatki' || ['archiwum', 'kosz', 'sejf'].includes(w.filtr?.rodzaj)) widok.value = { typ: 'notatki', filtr: { rodzaj: 'wszystkie' } };
    szukane.value = '';
    otworz(meta.id, { nowa: true });
  }
  return meta;
}

export async function zmien(id, pola) {
  const stara = notatki.value.get(id);
  if (stara) przyjmij({ ...stara, ...pola });
  const meta = await sprobuj(() => K.notatka.zapisz({ id, ...pola }), 'Nie zapisano zmiany');
  if (meta) przyjmij(meta); else if (stara) przyjmij(stara);
  return meta;
}

/* historia przeglądania (Alt+← / Alt+→) */
const sciezka = []; let wSciezce = -1;
export const swiezo = signal(null); // id nowo utworzonej notatki: kursor idzie do tytułu
export const szukajPoOtwarciu = signal('');
export function otworz(id, { nowa = false, zHistorii = false, fraza = '' } = {}) {
  if (!notatki.value.has(id)) { toast('Tej notatki już nie ma'); return; }
  batch(() => {
    swiezo.value = nowa ? id : null;
    szukajPoOtwarciu.value = fraza;
    zaznaczone.value = [];
    if (widok.value.typ !== 'notatki') widok.value = { typ: 'notatki', filtr: { rodzaj: 'wszystkie' } };
    otwarta.value = id;
  });
  if (!zHistorii && sciezka[wSciezce] !== id) { sciezka.splice(wSciezce + 1); sciezka.push(id); wSciezce = sciezka.length - 1; }
}
export function wstecz(o) {
  let i = wSciezce + o;
  while (sciezka[i] && !notatki.value.has(sciezka[i])) i += o;
  if (sciezka[i]) { wSciezce = i; otworz(sciezka[i], { zHistorii: true }); }
}

export async function doKosza(ids) {
  ids = [ids].flat();
  if (ids.includes(otwarta.value)) otwarta.value = null;
  zaznaczone.value = [];
  await Promise.all(ids.map(id => zmien(id, { usunieto: Date.now() })));
  toast(ids.length > 1 ? `Przeniesiono do kosza: ${ids.length}` : 'Notatka jest w koszu', { nazwa: 'Cofnij', fn: () => ids.forEach(id => zmien(id, { usunieto: null })) });
}
export async function usunNaZawsze(ids) {
  for (const id of ids) {
    if (await sprobuj(() => K.notatka.usun(id), 'Nie usunięto')) { const m = new Map(notatki.value); m.delete(id); notatki.value = m; if (otwarta.value === id) otwarta.value = null; }
  }
}
export async function duplikuj(id) {
  const m = await sprobuj(() => K.notatka.duplikuj(id), 'Nie udało się zduplikować');
  if (m) { przyjmij(m); otworz(m.id); }
}

export async function otworzDziennik(data = dzis()) {
  const jest = [...notatki.value.values()].find(n => n.dziennik === data && !n.usunieto);
  if (jest) return otworz(jest.id);
  const d = dataSlownie(data, true);
  return nowaNotatka({
    tytul: d[0].toUpperCase() + d.slice(1), ikona: '📓', dziennik: data, folder: null, tagi: [], ulubiona: false,
  });
}

/* ---------- pochodne listy ---------- */
export const zywe = computed(() => [...notatki.value.values()].filter(n => !n.usunieto));
export const aktywne = computed(() => zywe.value.filter(n => !n.archiwum));
export const tagiNotatki = n => [...new Set([...(n.tagi || []), ...(n.tagiTekst || [])])];

export const tagi = computed(() => {
  const m = new Map();
  for (const n of aktywne.value) for (const t of tagiNotatki(n)) m.set(t, (m.get(t) || 0) + 1);
  return [...m].map(([nazwa, liczba]) => ({ nazwa, liczba })).sort((a, b) => a.nazwa.localeCompare(b.nazwa, 'pl'));
});

export const potomkowie = id => { const w = [id]; for (let i = 0; i < w.length; i++) for (const f of foldery.value) if (f.rodzic === w[i]) w.push(f.id); return w; };
export const folder = id => foldery.value.find(f => f.id === id);

export function pasuje(n, f) {
  if (f?.rodzaj === 'kosz') return !!n.usunieto;
  if (n.usunieto) return false;
  if (f?.rodzaj === 'archiwum') return n.archiwum;
  if (n.archiwum) return false;
  switch (f?.rodzaj) {
    case 'folder': return potomkowie(f.id).includes(n.folder);
    case 'tag': return tagiNotatki(n).some(t => t === f.id || t.startsWith(f.id + '/'));
    case 'ulubione': return n.ulubiona;
    case 'bezfolderu': return !n.folder && !n.dziennik;
    case 'dziennik': return !!n.dziennik;
    case 'sejf': return n.sejf;
    default: return true;
  }
}

const SORTY = {
  zmieniono: (a, b) => b.zmieniono - a.zmieniono,
  utworzono: (a, b) => b.utworzono - a.utworzono,
  tytul: (a, b) => (a.tytul || 'żż').localeCompare(b.tytul || 'żż', 'pl', { numeric: true }),
};

const indeks = new WeakMap(); // meta → znormalizowany tekst; meta jest wymieniana przy każdym zapisie
export function igla(n) {
  let s = indeks.get(n);
  if (!s) { s = { tytul: norm(n.tytul || ''), tagi: norm(tagiNotatki(n).map(t => '#' + t).join(' ')), tekst: norm(n.tekst || '') }; indeks.set(n, s); }
  return s;
}
// Indeks liczy się w wolnych chwilach po starcie, żeby pierwsze szukanie też było natychmiastowe.
export function rozgrzej() {
  const l = [...notatki.value.values()];
  const krok = d => { while (l.length && d.timeRemaining() > 2) igla(l.pop()); if (l.length) requestIdleCallback(krok); };
  requestIdleCallback(krok);
}
export function szukajW(lista, q) {
  const slowa = norm(q).split(/\s+/).filter(Boolean);
  if (!slowa.length) return lista;
  const calosc = slowa.join(' ');
  return lista.map(n => {
    const s = igla(n);
    let p = 0;
    for (const w of slowa) {
      if (s.tytul.includes(w)) p += s.tytul.startsWith(w) ? 14 : 10;
      else if (s.tagi.includes(w)) p += 6;
      else if (s.tekst.includes(w)) p += 2;
      else return null;
    }
    if (s.tekst.includes(calosc)) p += 3;
    return { n, p };
  }).filter(Boolean).sort((a, b) => b.p - a.p || b.n.zmieniono - a.n.zmieniono).map(x => x.n);
}

export const lista = computed(() => {
  const w = widok.value;
  if (w.typ !== 'notatki') return [];
  const f = w.filtr || { rodzaj: 'wszystkie' };
  const baza = [...notatki.value.values()].filter(n => pasuje(n, f));
  if (szukane.value.trim()) return szukajW(baza, szukane.value);
  const s = SORTY[ustawienia.value.sortowanie] || SORTY.zmieniono;
  return baza.sort((a, b) => (b.przypieta - a.przypieta) || s(a, b));
});

export const zadania = computed(() => aktywne.value.flatMap(n => (n.zadania || []).map(z => ({ ...z, notatka: n }))));
export const kartyFiszek = computed(() => {
  const w = new Map();
  for (const n of aktywne.value) for (const f of n.fiszki || []) w.set(n.id + f.klucz, { ...f, notatka: n });
  return [...w.values()];
});

/* ---------- foldery, ustawienia ---------- */
export function zapiszFoldery(f) { foldery.value = f; return sprobuj(() => K.foldery.zapisz(f), 'Nie zapisano folderów'); }
export function dodajFolder(rodzic = null, nazwa = 'Nowy folder') {
  const f = { id: nowyId(), nazwa, rodzic, ikona: '', kolor: '', kolejnosc: foldery.value.length };
  zapiszFoldery([...foldery.value, f]);
  return f;
}
export function ustaw(pola) {
  ustawienia.value = { ...ustawienia.value, ...pola };
  return sprobuj(() => K.ustawienia.zapisz(ustawienia.value), 'Nie zapisano ustawień');
}

/* ---------- wygląd ---------- */
export const AKCENTY = {
  atrament: ['Atrament', '#2743c4', '#93a7ff'],
  butelka: ['Butelkowa zieleń', '#12705b', '#5fd0b0'],
  wisnia: ['Wiśnia', '#b1233f', '#ff93a4'],
  sliwka: ['Śliwka', '#7a35a6', '#d3a0f7'],
  miod: ['Miód', '#96610a', '#efbd5b'],
  grafit: ['Grafit', '#46526b', '#b1bdd3'],
};
const mq = matchMedia('(prefers-color-scheme: dark)');
const systemowy = signal(mq.matches);
mq.addEventListener('change', e => { systemowy.value = e.matches; });
effect(() => {
  const u = ustawienia.value;
  const c = u.motyw === 'ciemny' || (u.motyw === 'system' && systemowy.value);
  ciemny.value = c;
  const r = document.documentElement;
  r.dataset.motyw = c ? 'ciemny' : 'jasny';
  r.dataset.platforma = K.platforma;
  r.style.setProperty('--akcent', (AKCENTY[u.akcent] || AKCENTY.atrament)[c ? 2 : 1]);
  r.style.setProperty('--rozmiar', u.rozmiar + 'px');
  r.dataset.szerokosc = u.szerokosc;
});
// Systemowe przyciski okna leżą na górnym pasku, więc muszą mieć dokładnie jego kolor.
const naHex = zmienna => {
  const p = document.createElement('i');
  p.style.cssText = `display:none;color:var(${zmienna})`;
  document.body.append(p);
  const g = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d');
  g.fillStyle = getComputedStyle(p).color; g.fillRect(0, 0, 1, 1); p.remove();
  return '#' + [...g.getImageData(0, 0, 1, 1).data].slice(0, 3).map(x => x.toString(16).padStart(2, '0')).join('');
};
effect(() => {
  ciemny.value; ustawienia.value.akcent;
  const tlo = skupienie.value && widok.value.typ === 'notatki' ? '--kartka' : '--lista';
  if (gotowe.value) K.okno.motyw({ tlo: naHex(tlo), tekst: naHex('--tekst2') })?.catch?.(() => {});
});

/* ---------- start ---------- */
export async function wczytajWszystko() {
  const s = await K.start();
  batch(() => {
    notatki.value = new Map(s.notatki.map(n => [n.id, n]));
    foldery.value = s.foldery || [];
    ustawienia.value = { ...USTAWIENIA, ...s.ustawienia };
    szablony.value = s.szablony || [];
    fiszki.value = s.fiszki || {};
    statystyki.value = s.statystyki || {};
    sejf.value = s.sejf;
    info.value = { wersja: s.wersja, folderDanych: s.folderDanych, pierwszyRaz: s.pierwszyRaz };
    if (otwarta.value && !notatki.value.has(otwarta.value)) otwarta.value = null;
    gotowe.value = true;
  });
  return s;
}

// Edytor rejestruje tu funkcję, która natychmiast zapisuje to, co czeka na zapis.
export const doZapisu = new Set();
export const zapiszTeraz = () => Promise.all([...doZapisu].map(f => f()));
