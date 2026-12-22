import fs from 'node:fs/promises';
import path from 'node:path';
import { Zip, ZipDeflate, ZipPassThrough, unzipSync } from 'fflate';
import { BladKajet } from './bledy.js';
import { losowe, przenies, rownolegle } from './pliki.js';

const KAWALEK = 1024 * 1024;
const LIMIT = 4 * 1024 ** 3 - 64 * 1024 ** 2; // fflate nie zna Zip64
const DO_SCISKANIA = /\.(json|md|txt|html|css|svg|csv)$/i;

/** Zapisuje zip kawałkami na dysk, więc duże nagrania nie muszą się mieścić w pamięci. */
export class ZapisZip {
  #docelowy;
  #tmp;
  #plik;
  #kawalki = [];
  #blad = null;
  #rozmiar = 0;
  #zip = new Zip((blad, kawalek) => {
    if (blad) this.#blad = blad;
    else this.#kawalki.push(kawalek);
  });

  static async otworz(sciezka) {
    const z = new ZapisZip();
    z.#docelowy = sciezka;
    z.#tmp = `${sciezka}.${losowe()}.tmp`;
    z.#plik = await fs.open(z.#tmp, 'w');
    return z;
  }

  async #spusc() {
    if (this.#blad) throw this.#blad;
    for (const k of this.#kawalki.splice(0)) {
      this.#rozmiar += k.length;
      if (this.#rozmiar > LIMIT) throw new BladKajet('Notatki z załącznikami zajmują ponad 4 GB i nie mieszczą się w jednym pliku zip.');
      await this.#plik.writeFile(k);
    }
  }

  #wpis(nazwa, mtime) {
    const wpis = DO_SCISKANIA.test(nazwa) ? new ZipDeflate(nazwa, { level: 6 }) : new ZipPassThrough(nazwa);
    wpis.mtime = mtime;
    this.#zip.add(wpis);
    return wpis;
  }

  async dodajDane(nazwa, dane, mtime = new Date()) {
    this.#wpis(nazwa, mtime).push(typeof dane === 'string' ? Buffer.from(dane) : dane, true);
    await this.#spusc();
  }

  /** Plik, który w międzyczasie zniknął, pomijamy — zwraca false. */
  async dodajPlik(nazwa, sciezka) {
    let zrodlo;
    try {
      zrodlo = await fs.open(sciezka, 'r');
    } catch (e) {
      if (e.code === 'ENOENT') return false;
      throw e;
    }
    try {
      const wpis = this.#wpis(nazwa, (await zrodlo.stat()).mtime);
      for (;;) {
        const { bytesRead, buffer } = await zrodlo.read(Buffer.allocUnsafe(KAWALEK), 0, KAWALEK);
        wpis.push(buffer.subarray(0, bytesRead), bytesRead === 0);
        await this.#spusc();
        if (bytesRead === 0) return true;
      }
    } finally {
      await zrodlo.close();
    }
  }

  async zakoncz() {
    this.#zip.end();
    await this.#spusc();
    await this.#plik.sync();
    await this.#plik.close();
    this.#plik = null;
    await przenies(this.#tmp, this.#docelowy);
  }

  async porzuc() {
    this.#zip.terminate();
    await this.#plik?.close().catch(() => {});
    await fs.rm(this.#tmp, { force: true }).catch(() => {});
  }
}

/** Otwiera zip, oddaje go funkcji i dopiero po sukcesie wstawia pod docelową nazwę. */
export async function zapiszZip(sciezka, fn) {
  const zip = await ZapisZip.otworz(sciezka);
  try {
    await fn(zip);
    await zip.zakoncz();
  } catch (e) {
    await zip.porzuc();
    throw e;
  }
  return sciezka;
}

/** Ścieżka z obcego zipa jako lista członów; wyjątek, gdy próbuje wyjść z folderu. */
export function czlonySciezki(nazwa) {
  const czlony = nazwa.replace(/\/$/, '').split('/');
  // Ukośnik wsteczny, dwukropek (dysk, strumień NTFS) i kropki na końcu Windows rozumie po swojemu.
  const zle = /[\\:\u0000]/.test(nazwa) || czlony.some((c) => !c || /^\.+$/.test(c) || /[. ]$/.test(c));
  if (zle) throw new BladKajet('Ten plik zip zawiera niebezpieczne ścieżki, więc go nie rozpakuję.');
  return czlony;
}

export async function spisZipa(plik) {
  const dane = await fs.readFile(plik);
  const wpisy = [];
  try {
    unzipSync(dane, { filter: (w) => (wpisy.push({ nazwa: w.name, rozmiar: w.originalSize ?? 0 }), false) });
  } catch {
    throw new BladKajet('To nie jest poprawny plik zip albo jest uszkodzony.');
  }
  return { dane, wpisy };
}

/** Rozpakowuje wybrane wpisy partiami, żeby w pamięci nie leżało wszystko naraz. */
export async function rozpakuj({ dane, wpisy }, dokad, czyBrac) {
  const cel = path.resolve(dokad);
  let od = 0;
  while (od < wpisy.length) {
    let doKad = od;
    for (let suma = 0; doKad < wpisy.length && (doKad === od || suma + wpisy[doKad].rozmiar < 64 * KAWALEK); doKad++) suma += wpisy[doKad].rozmiar;
    let nr = 0;
    let partia;
    try {
      partia = unzipSync(dane, {
        filter: (w) => {
          const i = nr++;
          return i >= od && i < doKad && !w.name.endsWith('/') && czyBrac(czlonySciezki(w.name));
        },
      });
    } catch (e) {
      if (e instanceof BladKajet) throw e;
      throw new BladKajet('Ten plik zip jest uszkodzony.');
    }
    await rownolegle(Object.entries(partia), 16, async ([nazwa, tresc]) => {
      const sciezka = path.resolve(cel, ...czlonySciezki(nazwa));
      if (!sciezka.startsWith(cel + path.sep)) throw new BladKajet('Ten plik zip zawiera niebezpieczne ścieżki, więc go nie rozpakuję.');
      await fs.mkdir(path.dirname(sciezka), { recursive: true });
      await fs.writeFile(sciezka, tresc, { flag: 'wx' });
    });
    od = doKad;
  }
}
