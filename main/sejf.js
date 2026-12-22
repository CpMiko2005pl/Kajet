import path from 'node:path';
import { createCipheriv, createDecipheriv, randomBytes, scrypt } from 'node:crypto';
import { BladKajet } from './bledy.js';
import { czytajJson, zapiszJson } from './pliki.js';

const WERSJA = 1;
const KOSZT = 2 ** 17;
const OPIS_KLUCZA = `kajet-sejf-${WERSJA}`;

const b64 = (bufor) => bufor.toString('base64');
const zB64 = (tekst) => Buffer.from(String(tekst ?? ''), 'base64');

function kluczZHasla(haslo, sol, N) {
  return new Promise((ok, blad) => {
    // NFKC: to samo hasło z „ą” wpisane na Macu i Windowsie ma dać te same bajty.
    scrypt(haslo.normalize('NFKC'), sol, 32, { N, r: 8, p: 1, maxmem: 256 * 1024 * 1024 }, (e, klucz) => (e ? blad(e) : ok(klucz)));
  });
}

function zaszyfruj(klucz, dane, opis) {
  const iv = randomBytes(12);
  const szyfr = createCipheriv('aes-256-gcm', klucz, iv).setAAD(Buffer.from(opis));
  const wynik = Buffer.concat([szyfr.update(dane), szyfr.final()]);
  return { iv: b64(iv), tag: b64(szyfr.getAuthTag()), dane: b64(wynik) };
}

function odszyfruj(klucz, { iv, tag, dane }, opis) {
  const szyfr = createDecipheriv('aes-256-gcm', klucz, zB64(iv), { authTagLength: 16 })
    .setAAD(Buffer.from(opis))
    .setAuthTag(zB64(tag));
  return Buffer.concat([szyfr.update(zB64(dane)), szyfr.final()]);
}

function sprawdzHaslo(haslo) {
  if (typeof haslo !== 'string' || !haslo) throw new BladKajet('Hasło nie może być puste.');
}

/**
 * Hasło → scrypt → klucz, którym opakowany jest losowy klucz danych. Notatki szyfruje klucz danych,
 * dlatego zmiana hasła przepisuje tylko sejf.json.
 */
export class Sejf {
  #plik;
  #uszkodzone;
  #opakowany = null;
  #klucz = null;
  #koszt;

  /** `koszt` obniżają tylko testy. */
  constructor(folder, { koszt = KOSZT } = {}) {
    this.#koszt = koszt;
    this.#plik = path.join(folder, 'sejf.json');
    this.#uszkodzone = path.join(folder, 'uszkodzone');
  }

  get stan() {
    return { jest: Boolean(this.#opakowany), otwarty: Boolean(this.#klucz) };
  }

  get otwarty() {
    return Boolean(this.#klucz);
  }

  async wczytaj() {
    this.zamknij();
    this.#opakowany = await czytajJson(this.#plik, null, this.#uszkodzone, (o) => o?.sol && o.iv && o.klucz && o.tag);
  }

  async #opakuj(haslo, klucz) {
    const sol = randomBytes(16);
    const nakladka = await kluczZHasla(haslo, sol, this.#koszt);
    const { iv, tag, dane } = zaszyfruj(nakladka, klucz, OPIS_KLUCZA);
    nakladka.fill(0);
    const opakowany = { sol: b64(sol), iv, klucz: dane, tag, wersja: WERSJA };
    await zapiszJson(this.#plik, opakowany);
    this.#opakowany = opakowany;
  }

  /** Klucz danych albo null, gdy hasło jest złe (lub ktoś ruszał sejf.json — GCM tego nie rozróżnia). */
  async #odpakuj(haslo) {
    if (!this.#opakowany) throw new BladKajet('Sejf nie został jeszcze założony.');
    if (this.#opakowany.wersja > WERSJA) throw new BladKajet('Ten sejf pochodzi z nowszej wersji Kajetu.');
    const { sol, iv, tag, klucz } = this.#opakowany;
    const nakladka = await kluczZHasla(haslo, zB64(sol), this.#koszt);
    try {
      return odszyfruj(nakladka, { iv, tag, dane: klucz }, OPIS_KLUCZA);
    } catch {
      return null;
    } finally {
      nakladka.fill(0);
    }
  }

  async zaloz(haslo) {
    sprawdzHaslo(haslo);
    if (this.#opakowany) throw new BladKajet('Sejf już istnieje.');
    const klucz = randomBytes(32);
    await this.#opakuj(haslo, klucz);
    this.#klucz = klucz;
  }

  async otworz(haslo) {
    if (typeof haslo !== 'string') return false;
    const klucz = await this.#odpakuj(haslo);
    if (!klucz) return false;
    this.#klucz?.fill(0);
    this.#klucz = klucz;
    return true;
  }

  async zmien(stare, nowe) {
    sprawdzHaslo(nowe);
    const klucz = typeof stare === 'string' ? await this.#odpakuj(stare) : null;
    if (!klucz) return false;
    try {
      await this.#opakuj(nowe, klucz);
    } finally {
      klucz.fill(0);
    }
    return true;
  }

  zamknij() {
    this.#klucz?.fill(0);
    this.#klucz = null;
  }

  zaszyfrujNotatke(id, tajnosci) {
    if (!this.#klucz) throw new BladKajet('SEJF');
    return zaszyfruj(this.#klucz, Buffer.from(JSON.stringify(tajnosci)), id);
  }

  odszyfrujNotatke(id, tajne) {
    if (!this.#klucz) throw new BladKajet('SEJF');
    try {
      return JSON.parse(odszyfruj(this.#klucz, tajne ?? {}, id).toString('utf8'));
    } catch {
      throw new BladKajet('Tej notatki nie da się odszyfrować — plik jest uszkodzony.');
    }
  }
}
