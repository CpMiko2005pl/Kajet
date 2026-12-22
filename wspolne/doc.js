// Funkcje na dokumencie ProseMirror (JSON). Bez Node i DOM — używa ich i okno, i proces główny.

export { doMarkdown } from './markdown.js';

const BLOKI_TEKSTU = new Set(['paragraph', 'heading', 'codeBlock', 'detailsSummary']);
const LISTY = new Set(['bulletList', 'orderedList', 'taskList']);
// Zastępuje kod i elementy, w których nie szukamy tagów, żeby „`x`#tag” nie wyglądało jak początek słowa.
const ZASLEPKA = '\uFFFC';

const dzieci = (wezel) => (Array.isArray(wezel?.content) ? wezel.content : []);
const maMarke = (wezel, typ) => Array.isArray(wezel?.marks) && wezel.marks.some((m) => m?.type === typ);
const jednaLinia = (s) => s.replace(/\s+/g, ' ').trim();

/** Małe litery, bez ogonków — do szukania i porównań. */
export function norm(s) {
  return String(s ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/ł/g, 'l');
}

/** Tekst zawartości liniowej jednego bloku. */
export function tekstLiniowy(wezel, { bezTerminow = false } = {}) {
  let wynik = '';
  for (const d of dzieci(wezel)) {
    if (d?.type === 'text') wynik += d.text ?? '';
    else if (d?.type === 'hardBreak') wynik += '\n';
    else if (d?.type === 'inlineMath') wynik += `$${d.attrs?.latex ?? ''}$`;
    else if (d?.type === 'linkNotatki') wynik += d.attrs?.tytul ?? '';
    else if (d?.type === 'termin') wynik += bezTerminow ? '' : (d.attrs?.data ?? '');
    else wynik += tekstLiniowy(d, { bezTerminow });
  }
  return wynik;
}

function linie(wezel, wynik, ozdoby, wciecie = '') {
  const typ = wezel?.type;
  if (BLOKI_TEKSTU.has(typ)) {
    for (const l of tekstLiniowy(wezel).split('\n')) wynik.push(wciecie + l);
  } else if (typ === 'tableRow') {
    wynik.push(wciecie + dzieci(wezel).map((k) => jednaLinia(tekstDoc(k))).join('\t'));
  } else if (typ === 'blockMath') {
    wynik.push(`${wciecie}$${wezel.attrs?.latex ?? ''}$`);
  } else if (typ === 'obraz') {
    if (wezel.attrs?.podpis) wynik.push(wciecie + wezel.attrs.podpis);
  } else if (typ === 'nagranie' || typ === 'plik') {
    if (wezel.attrs?.nazwa) wynik.push(wciecie + wezel.attrs.nazwa);
  } else if (typ === 'horizontalRule') {
    if (ozdoby) wynik.push(`${wciecie}———`);
  } else if (ozdoby && LISTY.has(typ)) {
    dzieci(wezel).forEach((element, i) => {
      const znak =
        typ === 'orderedList' ? `${(wezel.attrs?.start ?? 1) + i}. `
        : typ === 'taskList' ? `[${element.attrs?.checked ? 'x' : ' '}] `
        : '- ';
      const wewnatrz = [];
      for (const d of dzieci(element)) linie(d, wewnatrz, ozdoby);
      wewnatrz.forEach((l, j) => wynik.push(wciecie + (j ? ' '.repeat(znak.length) : znak) + l));
    });
  } else {
    for (const d of dzieci(wezel)) linie(d, wynik, ozdoby, wciecie);
  }
  return wynik;
}

/** Sam tekst dokumentu. Z `ozdoby: true` zostają puste linie oraz znaki list (eksport do .txt). */
export function tekstDoc(doc, { ozdoby = false } = {}) {
  const wynik = linie(doc, [], ozdoby);
  return ozdoby ? wynik.join('\n') : wynik.filter((l) => l.trim()).join('\n');
}

export function policzSlowa(tekst) {
  return (tekst.match(/[\p{L}\p{N}]+(?:['’.,-][\p{L}\p{N}]+)*/gu) ?? []).length;
}

function przejdz(wezel, fn) {
  if (!wezel || typeof wezel !== 'object') return;
  fn(wezel);
  for (const d of dzieci(wezel)) przejdz(d, fn);
}

function tagiBloku(blok) {
  if (!dzieci(blok).some((d) => d?.text?.includes('#'))) return [];
  const tekst = dzieci(blok)
    .map((d) => {
      if (d?.type === 'text') return maMarke(d, 'code') ? ZASLEPKA : (d.text ?? '');
      return d?.type === 'hardBreak' ? '\n' : ZASLEPKA;
    })
    .join('');
  return [...tekst.matchAll(/(?<=^|\s)#(\p{L}[\p{L}\p{M}\p{N}_/-]*)/gu)].map((m) => m[1].replace(/[/-]+$/, ''));
}

/** Krótki skrót tekstu (cyrb53), stały między uruchomieniami i systemami. */
export function skrotTekstu(tekst) {
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (let i = 0; i < tekst.length; i++) {
    const z = tekst.charCodeAt(i);
    a = Math.imul(a ^ z, 2654435761);
    b = Math.imul(b ^ z, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}

function fiszkaZTekstu(tekst) {
  const gdzie = tekst.indexOf(' :: ');
  if (gdzie < 0) return null;
  const przod = jednaLinia(tekst.slice(0, gdzie));
  const tyl = tekst.slice(gdzie + 4).trim();
  return przod && tyl ? { klucz: skrotTekstu(przod), przod, tyl } : null;
}

function terminZadania(element) {
  for (const d of dzieci(element)) {
    if (d?.type === 'termin' && d.attrs?.data) return d.attrs.data;
    if (d?.type === 'taskItem') continue;
    const glebiej = terminZadania(d);
    if (glebiej) return glebiej;
  }
  return null;
}

function tekstZadania(element) {
  return jednaLinia(
    dzieci(element)
      .filter((d) => BLOKI_TEKSTU.has(d?.type))
      .map((d) => tekstLiniowy(d, { bezTerminow: true }))
      .join(' '),
  );
}

/** Wszystko, co lista, wyszukiwarka, zadania, fiszki i mapa muszą wiedzieć o treści. */
export function pochodne(doc) {
  const linki = new Set();
  const tagi = new Map();
  const zadania = [];
  const fiszki = new Map();
  let obraz = '';

  przejdz(doc, (wezel) => {
    switch (wezel.type) {
      case 'linkNotatki':
        if (wezel.attrs?.id) linki.add(wezel.attrs.id);
        break;
      case 'obraz':
        obraz ||= wezel.attrs?.src ?? '';
        break;
      case 'taskItem':
        zadania.push({
          nr: zadania.length,
          tekst: tekstZadania(wezel),
          zrobione: Boolean(wezel.attrs?.checked),
          termin: terminZadania(wezel),
        });
        break;
      case 'paragraph': {
        const fiszka = fiszkaZTekstu(tekstLiniowy(wezel));
        if (fiszka && !fiszki.has(fiszka.klucz)) fiszki.set(fiszka.klucz, fiszka);
      }
      // falls through — akapit też może mieć tagi
      case 'heading':
      case 'detailsSummary':
        for (const tag of tagiBloku(wezel)) {
          const klucz = tag.toLowerCase();
          if (!tagi.has(klucz)) tagi.set(klucz, tag);
        }
        break;
    }
  });

  const tekst = tekstDoc(doc);
  return {
    tekst,
    slowa: policzSlowa(tekst),
    linki: [...linki],
    tagiTekst: [...tagi.values()],
    zadania,
    fiszki: [...fiszki.values()],
    obraz,
  };
}

/** Zwraca kopię dokumentu z odhaczonym (lub nie) zadaniem o danym numerze; bez trafienia — ten sam obiekt. */
export function przestawZadanie(doc, nr, zrobione) {
  let licznik = 0;
  const zmien = (wezel) => {
    if (!wezel || typeof wezel !== 'object') return wezel;
    const trafiony = wezel.type === 'taskItem' && licznik++ === nr;
    let nowy = trafiony ? { ...wezel, attrs: { ...wezel.attrs, checked: Boolean(zrobione) } } : wezel;
    if (Array.isArray(wezel.content)) {
      const content = wezel.content.map(zmien);
      if (content.some((d, i) => d !== wezel.content[i])) nowy = { ...nowy, content };
    }
    return nowy;
  };
  return zmien(doc);
}

const NAZWA_ZALACZNIKA = /^[A-Za-z0-9_-]{1,64}\.[A-Za-z0-9]{1,10}$/;
export const ADRES_ZALACZNIKA = 'kajet://zal/';

/** 'kajet://zal/x.png' albo 'x.png' → 'x.png'; cokolwiek innego → null. */
export function nazwaZalacznika(src) {
  if (typeof src !== 'string') return null;
  const nazwa = src.startsWith(ADRES_ZALACZNIKA) ? src.slice(ADRES_ZALACZNIKA.length) : src;
  return NAZWA_ZALACZNIKA.test(nazwa) ? nazwa : null;
}

/** Nazwy plików z zalaczniki/, do których odwołuje się dokument (i okładka). */
export function zalacznikiDoc(doc, okladka = '') {
  const nazwy = new Set();
  const dodaj = (src) => {
    const nazwa = nazwaZalacznika(src);
    if (nazwa) nazwy.add(nazwa);
  };
  if (String(okladka ?? '').startsWith(ADRES_ZALACZNIKA)) dodaj(okladka);
  przejdz(doc, (wezel) => {
    for (const [klucz, wartosc] of Object.entries(wezel.attrs ?? {})) {
      if (klucz === 'rysunek' || (typeof wartosc === 'string' && wartosc.startsWith(ADRES_ZALACZNIKA))) dodaj(wartosc);
    }
    for (const marka of Array.isArray(wezel.marks) ? wezel.marks : []) {
      if (String(marka?.attrs?.href ?? '').startsWith(ADRES_ZALACZNIKA)) dodaj(marka.attrs.href);
    }
  });
  return nazwy;
}
