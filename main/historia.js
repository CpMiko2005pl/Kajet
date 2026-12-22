import fs from 'node:fs/promises';
import path from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { policzSlowa, tekstDoc } from '../wspolne/doc.js';
import { BladKajet } from './bledy.js';
import { rownolegle, sprawdzId, spisFolderu, usunFolder, usunPlik, zapiszJson } from './pliki.js';

const ODSTEP = 10 * 60 * 1000;
const NAJWYZEJ = 40;
const NIETYKALNE = 10;

/** Które wersje wyrzucić: ostatnie zostają co 10 minut, starsze rzedną proporcjonalnie do wieku. */
export function doWyrzucenia(czasy, teraz, najwyzej = NAJWYZEJ) {
  const zostaja = [...czasy].sort((a, b) => a - b);
  const wyrzucone = [];
  while (zostaja.length > najwyzej) {
    let najgorsza = 1;
    let najmniej = Infinity;
    for (let i = 1; i < zostaja.length - NIETYKALNE; i++) {
      const waga = (zostaja[i + 1] - zostaja[i - 1]) / Math.max(1, teraz - zostaja[i]);
      if (waga < najmniej) [najmniej, najgorsza] = [waga, i];
    }
    wyrzucone.push(...zostaja.splice(najgorsza, 1));
  }
  return wyrzucone;
}

const pusty = (doc) => !doc || !(doc.content ?? []).some((w) => w?.type !== 'paragraph' || w.content?.length);

export class Historia {
  #folder;
  #ostatnio = new Map(); // id → kiedy ostatnio coś odłożyliśmy

  constructor(folder) {
    this.#folder = path.join(folder, 'historia');
  }

  zapomnij() {
    this.#ostatnio.clear();
  }

  #sciezka(id, czas) {
    const folder = path.join(this.#folder, sprawdzId(id));
    if (czas === undefined) return folder;
    if (!Number.isSafeInteger(czas) || czas < 0) throw new BladKajet('Nieprawidłowa wersja notatki.');
    return path.join(folder, `${czas}.json`);
  }

  async #czasy(id) {
    const pliki = await spisFolderu(this.#sciezka(id));
    return pliki.filter((p) => /^\d{1,15}\.json$/.test(p)).map((p) => parseInt(p, 10)).sort((a, b) => b - a);
  }

  /** Odkłada wersję sprzed zmiany. `czasWersji` = kiedy ta treść powstała i pod tą datą widać ją na liście. */
  async zachowaj(id, doc, czasWersji, teraz, { zawsze = false } = {}) {
    if (pusty(doc)) return;
    const czasy = await this.#czasy(id);
    const ostatnia = this.#ostatnio.get(id) ?? czasy[0];
    if (!zawsze && ostatnia !== undefined && teraz - ostatnia < ODSTEP) return;
    let czas = Math.trunc(czasWersji) || teraz;
    // Ta sama data, ale inna treść (cofnięty zegar) — szukamy najbliższego wolnego miejsca.
    while (czasy.includes(czas) && !isDeepStrictEqual(await this.wczytaj(id, czas).catch(() => null), doc)) czas++;
    if (!czasy.includes(czas)) {
      await fs.mkdir(this.#sciezka(id), { recursive: true });
      await zapiszJson(this.#sciezka(id, czas), doc);
      czasy.push(czas);
    }
    this.#ostatnio.set(id, teraz);
    await Promise.all(doWyrzucenia(czasy, teraz).map((c) => usunPlik(this.#sciezka(id, c))));
  }

  async wczytaj(id, czas) {
    try {
      return JSON.parse(await fs.readFile(this.#sciezka(id, czas), 'utf8'));
    } catch (e) {
      if (e instanceof BladKajet) throw e;
      throw new BladKajet('Nie udało się wczytać tej wersji notatki.');
    }
  }

  async lista(id) {
    const wersje = await rownolegle(await this.#czasy(id), 16, async (czas) => {
      const doc = await this.wczytaj(id, czas).catch(() => null);
      if (!doc) return null;
      const tekst = tekstDoc(doc);
      return { czas, slowa: policzSlowa(tekst), tekst: tekst.slice(0, 200) };
    });
    return wersje.filter(Boolean);
  }

  async usun(id) {
    this.#ostatnio.delete(id);
    await usunFolder(this.#sciezka(id));
  }

  async dokumenty(id) {
    const docs = await rownolegle(await this.#czasy(id), 16, (czas) => this.wczytaj(id, czas).catch(() => null));
    return docs.filter(Boolean);
  }

  /** Które z podanych nazw występują w historii którejkolwiek notatki. */
  async wspomina(nazwy) {
    const znalezione = new Set();
    const foldery = nazwy.length ? await spisFolderu(this.#folder) : [];
    await rownolegle(foldery, 8, async (id) => {
      for (const plik of await spisFolderu(path.join(this.#folder, id)).catch(() => [])) {
        const tresc = await fs.readFile(path.join(this.#folder, id, plik)).catch(() => null);
        // Nieczytelna wersja = nie wiemy, więc zakładamy, że załącznik jest potrzebny.
        for (const nazwa of nazwy) if (!tresc || tresc.includes(nazwa)) znalezione.add(nazwa);
      }
    });
    return znalezione;
  }
}
