import fs from 'node:fs/promises';
import path from 'node:path';
import { BladKajet } from './bledy.js';
import { FOLDERY, NOWE, PLIKI, podmien } from './podmiana.js';
import { Kolejka, dzien, istnieje, rownolegle, spisFolderu, usunFolder, usunPlik } from './pliki.js';
import { czlonySciezki, rozpakuj, spisZipa, zapiszZip } from './zip.js';

const NAZWA = /^kajet-(\d{4})-(\d\d)-(\d\d)-(\d\d)(\d\d)(?:-(\d+))?\.zip$/;

function czasZNazwy(plik) {
  const [, r, m, d, g, min] = NAZWA.exec(plik).map(Number);
  return new Date(r, m - 1, d, g, min).getTime();
}

const numerZNazwy = (plik) => Number(NAZWA.exec(plik)[6] ?? 1);

export class Kopie {
  #magazyn;
  #teraz;
  #kolejka = new Kolejka();

  constructor(magazyn, { teraz = Date.now } = {}) {
    this.#magazyn = magazyn;
    this.#teraz = teraz;
  }

  /** Kopia robiona w tle nie może się spotkać z przywracaniem. */
  #poKolei(fn) {
    return this.#kolejka.poKolei('kopie', fn);
  }

  #sciezka(...czesci) {
    return this.#magazyn.sciezka('kopie', ...czesci);
  }

  /** Od najnowszej. */
  async lista() {
    const pliki = (await spisFolderu(this.#sciezka())).filter((p) => NAZWA.test(p));
    const kopie = await rownolegle(pliki, 16, async (plik) => {
      const stat = await fs.stat(this.#sciezka(plik)).catch(() => null);
      return stat && { plik, czas: czasZNazwy(plik), rozmiar: stat.size };
    });
    return kopie.filter(Boolean).sort((a, b) => b.czas - a.czas || numerZNazwy(b.plik) - numerZNazwy(a.plik));
  }

  async #nowaNazwa() {
    const d = new Date(this.#teraz());
    const dwa = (n) => String(n).padStart(2, '0');
    const rdzen = `kajet-${dzien(d.getTime())}-${dwa(d.getHours())}${dwa(d.getMinutes())}`;
    for (let i = 1; ; i++) {
      const nazwa = `${rdzen}${i > 1 ? `-${i}` : ''}.zip`;
      if (!(await istnieje(this.#sciezka(nazwa)))) return nazwa;
    }
  }

  async #pliki(folder, wewnatrz = '') {
    const wynik = [];
    for (const w of await fs.readdir(this.#magazyn.sciezka(folder, wewnatrz), { withFileTypes: true }).catch(() => [])) {
      const nazwa = wewnatrz ? `${wewnatrz}/${w.name}` : w.name;
      if (w.isDirectory()) wynik.push(...(await this.#pliki(folder, nazwa)));
      else if (w.isFile() && !w.name.endsWith('.tmp')) wynik.push(nazwa);
    }
    return wynik;
  }

  async #zapisz() {
    await fs.mkdir(this.#sciezka(), { recursive: true });
    const plik = await this.#nowaNazwa();
    await zapiszZip(this.#sciezka(plik), async (zip) => {
      // Teksty pakujemy przy wstrzymanych zapisach, żeby kopia była z jednej chwili.
      // Załączniki się nie zmieniają, więc wielkie nagrania nie blokują pisania.
      await this.#magazyn.kolejka.wylacznie(async () => {
        for (const p of PLIKI) await zip.dodajPlik(p, this.#magazyn.sciezka(p));
        for (const f of FOLDERY.filter((f) => f !== 'zalaczniki')) {
          for (const p of await this.#pliki(f)) await zip.dodajPlik(`${f}/${p}`, this.#magazyn.sciezka(f, p));
        }
      });
      for (const p of await this.#pliki('zalaczniki')) await zip.dodajPlik(`zalaczniki/${p}`, this.#magazyn.sciezka('zalaczniki', p));
    });
    return (await this.lista()).find((k) => k.plik === plik);
  }

  async #przytnij() {
    const ile = Math.max(1, Math.trunc(this.#magazyn.ustawienia.kopieIle) || 1);
    for (const { plik } of (await this.lista()).slice(ile)) await usunPlik(this.#sciezka(plik));
  }

  zrob() {
    return this.#poKolei(async () => {
      const kopia = await this.#zapisz();
      await this.#przytnij();
      return kopia;
    });
  }

  /** Kopia automatyczna: raz dziennie i tylko, gdy jest co kopiować. */
  async dzienna() {
    if (!this.#magazyn.metas.size) return null;
    const dzis = dzien(this.#teraz());
    if ((await this.lista()).some((k) => dzien(k.czas) === dzis)) return null;
    return this.zrob();
  }

  przywroc(plik) {
    if (typeof plik !== 'string' || !NAZWA.test(plik)) throw new BladKajet('Nie ma takiej kopii.');
    return this.przywrocZPliku(this.#sciezka(plik));
  }

  przywrocZPliku(sciezka) {
    return this.#poKolei(() => this.#przywroc(sciezka));
  }

  async #przywroc(sciezka) {
    if (!(await istnieje(sciezka))) throw new BladKajet('Nie ma takiej kopii.');
    const zip = await spisZipa(sciezka);
    const czlony = zip.wpisy.map((w) => czlonySciezki(w.nazwa));
    const jestKajetem = czlony.some((c) => (c.length === 1 && c[0] === 'biblioteka.json') || (c.length > 1 && c[0] === 'notatki'));
    if (!jestKajetem) throw new BladKajet('To nie jest kopia zapasowa Kajetu.');

    await this.#zapisz();
    const nowe = this.#magazyn.sciezka(NOWE);
    try {
      await usunFolder(nowe);
      await fs.mkdir(nowe);
      await rozpakuj(zip, nowe, (c) => (c.length === 1 ? PLIKI.includes(c[0]) : FOLDERY.includes(c[0])));
      await this.#magazyn.kolejka.wylacznie(async () => {
        try {
          await podmien(this.#magazyn.folder);
        } finally {
          await this.#magazyn.wczytaj();
        }
      });
    } finally {
      await usunFolder(nowe).catch(() => {});
    }
    return true;
  }
}
