import fs from 'node:fs/promises';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import { BladKajet } from './bledy.js';

export const losowe = (bajty = 6) => randomBytes(bajty).toString('hex');
const poczekaj = (ms) => new Promise((ok) => setTimeout(ok, ms));

/** Windows potrafi na chwilę zablokować plik (antywirus, indeksowanie, OneDrive). */
export async function zPonawianiem(fn, proby = 10) {
  for (let i = 0; ; i++) {
    try {
      return await fn();
    } catch (e) {
      if (i >= proby || !['EPERM', 'EBUSY', 'EACCES'].includes(e.code)) throw e;
      await poczekaj(Math.min(20 * 2 ** i, 400));
    }
  }
}

export const przenies = (skad, dokad) => zPonawianiem(() => fs.rename(skad, dokad));

/** Zapis atomowy: po awarii zostaje albo stara, albo nowa wersja, nigdy połowa. */
export async function zapiszPlik(sciezka, dane) {
  const tmp = `${sciezka}.${losowe()}.tmp`;
  try {
    const plik = await fs.open(tmp, 'w');
    try {
      await plik.writeFile(dane);
      await plik.sync();
    } finally {
      await plik.close();
    }
    await przenies(tmp, sciezka);
  } catch (e) {
    await fs.rm(tmp, { force: true }).catch(() => {});
    throw e;
  }
}

export const zapiszJson = (sciezka, obiekt) => zapiszPlik(sciezka, JSON.stringify(obiekt));

export async function istnieje(sciezka) {
  return fs.access(sciezka).then(() => true, () => false);
}

export const usunPlik = (sciezka) => zPonawianiem(() => fs.rm(sciezka, { force: true }));
export const usunFolder = (sciezka) => zPonawianiem(() => fs.rm(sciezka, { force: true, recursive: true }));

export async function spisFolderu(folder) {
  try {
    return await fs.readdir(folder);
  } catch (e) {
    if (e.code === 'ENOENT') return [];
    throw e;
  }
}

/**
 * Czyta JSON-a. Brak pliku → `domyslne`. Plik uszkodzony → odkładamy go do `uszkodzone/`
 * i też zwracamy `domyslne`; błąd samego odczytu leci dalej, bo plik może być w porządku.
 */
export async function czytajJson(sciezka, domyslne, folderUszkodzonych, sprawdz = (o) => o && typeof o === 'object') {
  let tresc;
  try {
    tresc = await zPonawianiem(() => fs.readFile(sciezka, 'utf8'));
  } catch (e) {
    if (e.code === 'ENOENT') return domyslne;
    throw e;
  }
  try {
    const obiekt = JSON.parse(tresc.replace(/^\uFEFF/, ''));
    if (sprawdz(obiekt)) return obiekt;
  } catch {
    // niżej
  }
  if (folderUszkodzonych) {
    await fs.mkdir(folderUszkodzonych, { recursive: true });
    await przenies(sciezka, path.join(folderUszkodzonych, `${losowe(3)}-${path.basename(sciezka)}`));
  }
  return domyslne;
}

/** Jak Promise.all, ale najwyżej `naraz` zadań jednocześnie. */
export async function rownolegle(elementy, naraz, fn) {
  const wynik = new Array(elementy.length);
  let nastepny = 0;
  const pracownik = async () => {
    while (nastepny < elementy.length) {
      const i = nastepny++;
      wynik[i] = await fn(elementy[i], i);
    }
  };
  await Promise.all(Array.from({ length: Math.min(naraz, elementy.length) }, pracownik));
  return wynik;
}

/** Zadania o tym samym kluczu idą po kolei, a `wylacznie` czeka na wszystkie i wstrzymuje nowe. */
export class Kolejka {
  #brama = Promise.resolve();
  #ogony = new Map();

  poKolei(klucz, fn) {
    const praca = Promise.all([this.#brama, this.#ogony.get(klucz)]).then(fn);
    const ogon = praca.then(() => {}, () => {}).then(() => {
      if (this.#ogony.get(klucz) === ogon) this.#ogony.delete(klucz);
    });
    this.#ogony.set(klucz, ogon);
    return praca;
  }

  wylacznie(fn) {
    const praca = Promise.all([this.#brama, ...this.#ogony.values()]).then(fn);
    this.#brama = praca.then(() => {}, () => {});
    return praca;
  }
}

// --- Nazwy przychodzące z okna, z dysku i z kopii ---

const ZAREZERWOWANE = /^(con|prn|aux|nul|com\d|lpt\d)$/i;

export const poprawneId = (id) => typeof id === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(id) && !ZAREZERWOWANE.test(id);

export function sprawdzId(id) {
  if (!poprawneId(id)) throw new BladKajet('Nieprawidłowy identyfikator.');
  return id;
}

const OPIS_ZALACZNIKA = /^([A-Za-z0-9_-]{1,64})\.([A-Za-z0-9]{1,10})$/;

export function poprawnaNazwaZalacznika(nazwa) {
  const m = typeof nazwa === 'string' && OPIS_ZALACZNIKA.exec(nazwa);
  return Boolean(m) && !ZAREZERWOWANE.test(m[1]);
}

/** Nazwa pliku dla systemu: bez znaków zakazanych w Windows, niepusta, niezbyt długa. */
export function bezpiecznaNazwa(nazwa, zapas = 'Notatka') {
  let n = String(nazwa ?? '')
    .replace(/[<>:"/\\|?*\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  n = [...n].slice(0, 100).join('').replace(/^\.+|[. ]+$/g, '').trim();
  if (!n) return zapas;
  return ZAREZERWOWANE.test(n.split('.')[0]) ? `_${n}` : n;
}

export function dzien(ms = Date.now()) {
  const d = new Date(ms);
  const dwa = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${dwa(d.getMonth() + 1)}-${dwa(d.getDate())}`;
}
