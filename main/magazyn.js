import fs from 'node:fs/promises';
import path from 'node:path';
import { TYTUL_SEJFU, PUSTY_DOC, scalUstawienia } from '../wspolne/domyslne.js';
import { ADRES_ZALACZNIKA, nazwaZalacznika, pochodne, przestawZadanie, zalacznikiDoc } from '../wspolne/doc.js';
import { BladKajet } from './bledy.js';
import { Historia } from './historia.js';
import { Sejf } from './sejf.js';
import { dokoncz } from './podmiana.js';
import {
  Kolejka, czytajJson, dzien, istnieje, losowe, poprawnaNazwaZalacznika, poprawneId, rownolegle, sprawdzId,
  spisFolderu, usunPlik, zPonawianiem, zapiszJson, zapiszPlik,
} from './pliki.js';

const TAJNE_POLA = ['tytul', 'ikona', 'okladka', 'tagi', 'doc'];

const tekst = (dl) => (v) => String(v ?? '').slice(0, dl);
const prawda = (v) => Boolean(v);
const czasLubNic = (v) => (Number.isFinite(v) && v > 0 ? Math.trunc(v) : null);

// Pola, które okno może ustawić, i jak je oczyścić. `sejf` i `tajne` celowo tu nie ma.
const POLA = {
  tytul: tekst(1000),
  ikona: tekst(32),
  okladka: tekst(200),
  folder: (v) => (poprawneId(v) ? v : null),
  tagi: (v) => [...new Set((Array.isArray(v) ? v : []).map((t) => String(t).trim().slice(0, 100)).filter(Boolean))],
  przypieta: prawda,
  ulubiona: prawda,
  kolor: tekst(64),
  papier: tekst(32),
  czcionka: tekst(64),
  usunieto: czasLubNic,
  archiwum: prawda,
  dziennik: (v) => (/^\d{4}-\d\d-\d\d$/.test(v) ? v : null),
  przypomnienie: (v) => {
    const kiedy = czasLubNic(v?.kiedy);
    if (!kiedy) return null;
    const powtarzaj = ['dzien', 'tydzien', 'miesiac'].includes(v.powtarzaj) ? v.powtarzaj : '';
    const wynik = { kiedy, powtarzaj, pokazane: czasLubNic(v.pokazane) ?? 0 };
    if (Number.isInteger(v.dzien) && v.dzien >= 1 && v.dzien <= 31) wynik.dzien = v.dzien;
    return wynik;
  },
  doc: (v) => {
    if (v?.type !== 'doc' || (v.content !== undefined && !Array.isArray(v.content))) throw new BladKajet('Nieprawidłowa treść notatki.');
    return v;
  },
};

function oczysc(czesc) {
  const wynik = {};
  for (const [pole, fn] of Object.entries(POLA)) if (czesc[pole] !== undefined) wynik[pole] = fn(czesc[pole]);
  return wynik;
}

const nowaNotatka = (id, teraz) => ({
  id, tytul: '', ikona: '', okladka: '', folder: null, tagi: [], przypieta: false, ulubiona: false, kolor: '',
  papier: '', czcionka: '', utworzono: teraz, zmieniono: teraz, usunieto: null, archiwum: false, dziennik: null,
  przypomnienie: null, sejf: false, doc: PUSTY_DOC,
});

/** To, co o notatce z sejfu wolno zapisać jawnie. Lista pól, a nie wykluczanie — nowe pole nie wycieknie przez nieuwagę. */
function zaslonieta(notatka) {
  const { doc, ...pola } = nowaNotatka('', 0);
  for (const pole of Object.keys(pola)) if (!TAJNE_POLA.includes(pole)) pola[pole] = notatka[pole];
  return { ...pola, tytul: TYTUL_SEJFU };
}

const rowne = (a, b) => JSON.stringify(a) === JSON.stringify(b);

function zrobMeta(notatka, { zamkniete = false } = {}) {
  const { doc, tajne, ...pola } = notatka;
  return { ...pola, ...pochodne(zamkniete ? null : doc), zamkniete };
}

const jakoObiekt = (v) => {
  if (!v || typeof v !== 'object' || Array.isArray(v)) throw new BladKajet('Nieprawidłowe dane.');
  return v;
};

/** Cały stan notatnika w jednym folderze. Nie zna Electrona, więc testy odpalają go wprost. */
export class Magazyn {
  metas = new Map();
  foldery = [];
  ustawienia = scalUstawienia();
  szablony = [];
  fiszki = {};
  statystyki = {};
  pierwszyRaz = false;

  #odnosniki = new Map(); // id zwykłej notatki → Set nazw załączników
  #usuniete = new Set(); // spóźniony autozapis nie może wskrzesić skasowanej notatki
  #zSejfu = new Map(); // nazwa → Buffer; znika przy zamknięciu sejfu
  // Przy otwartym sejfie nowy załącznik czeka w pamięci, aż zapis notatki pokaże, czy ma trafić na dysk, czy do sejfu.
  #poczekalnia = new Map();
  #teraz;

  constructor(folder, { teraz = Date.now, sejf = {} } = {}) {
    this.folder = path.resolve(folder);
    this.#teraz = teraz;
    this.kolejka = new Kolejka();
    this.historia = new Historia(this.folder);
    this.sejf = new Sejf(this.folder, sejf);
  }

  sciezka(...czesci) {
    return path.join(this.folder, ...czesci);
  }

  #czytaj(nazwa, domyslne, sprawdz) {
    return czytajJson(this.sciezka(nazwa), domyslne, this.sciezka('uszkodzone'), sprawdz);
  }

  // --- Start ---

  /** Osobno, bo okno potrzebuje motywu, zanim wczytają się notatki. */
  async wczytajUstawienia() {
    await fs.mkdir(this.folder, { recursive: true });
    await dokoncz(this.folder);
    const zapisane = await this.#czytaj('ustawienia.json', null);
    this.pierwszyRaz = !zapisane;
    this.ustawienia = scalUstawienia(zapisane);
    return this.ustawienia;
  }

  async wczytaj() {
    await this.wczytajUstawienia();
    for (const f of ['notatki', 'zalaczniki', 'historia', 'szablony', 'kopie']) await fs.mkdir(this.sciezka(f), { recursive: true });
    for (const mapa of [this.metas, this.#odnosniki, this.#usuniete, this.#poczekalnia]) mapa.clear();
    this.historia.zapomnij();
    this.#wymazSejf();

    const obiekt = (o) => o && typeof o === 'object' && !Array.isArray(o);
    const [biblioteka, fiszki, statystyki, nazwy, szablony] = await Promise.all([
      this.#czytaj('biblioteka.json', { foldery: [] }, (o) => Array.isArray(o?.foldery)),
      this.#czytaj('fiszki.json', {}, obiekt),
      this.#czytaj('statystyki.json', {}, obiekt),
      this.#jsonyWFolderze('notatki'),
      this.#jsonyWFolderze('szablony'),
      this.sejf.wczytaj(),
      ...['.', 'zalaczniki', 'kopie'].map((f) => this.#usunResztki(f)),
    ]);
    this.foldery = biblioteka.foldery;
    this.fiszki = fiszki;
    this.statystyki = statystyki;
    this.szablony = (await rownolegle(szablony, 16, (id) => this.#czytaj(`szablony/${id}.json`, null))).filter(Boolean);
    await rownolegle(nazwy, 64, (id) => this.#wczytajZDysku(id));
    if (this.metas.size) this.pierwszyRaz = false;
    // Awaria w trakcie wkładania do sejfu mogła zostawić jawną historię.
    for (const meta of this.metas.values()) if (meta.sejf) await this.#sprzatnijPoWlozeniu(meta.id);
  }

  async #usunResztki(folder) {
    const nazwy = await spisFolderu(this.sciezka(folder));
    await Promise.all(nazwy.filter((n) => n.endsWith('.tmp')).map((n) => usunPlik(this.sciezka(folder, n))));
  }

  async #jsonyWFolderze(folder) {
    await this.#usunResztki(folder);
    const nazwy = await spisFolderu(this.sciezka(folder));
    return nazwy.filter((n) => n.endsWith('.json')).map((n) => n.slice(0, -5)).filter(poprawneId);
  }

  async #wczytajZDysku(id) {
    try {
      const plik = await this.#czytaj(`notatki/${id}.json`, null, (o) => (o?.sejf ? o.tajne : o?.doc?.type === 'doc'));
      if (plik) this.#zapamietaj({ ...nowaNotatka(id, plik.zmieniono ?? 0), ...plik, id }, { zamkniete: Boolean(plik.sejf) });
    } catch (e) {
      console.error('Nie udało się odczytać notatki', id, e.code ?? e.name);
    }
  }

  #zapamietaj(notatka, opcje) {
    const meta = zrobMeta(notatka, opcje);
    this.metas.set(notatka.id, meta);
    if (notatka.sejf) this.#odnosniki.delete(notatka.id);
    else this.#odnosniki.set(notatka.id, zalacznikiDoc(notatka.doc, notatka.okladka));
    return meta;
  }

  dajStan() {
    return {
      notatki: [...this.metas.values()],
      foldery: this.foldery,
      ustawienia: this.ustawienia,
      szablony: this.szablony,
      fiszki: this.fiszki,
      statystyki: this.statystyki,
      sejf: this.sejf.stan,
      folderDanych: this.folder,
      pierwszyRaz: this.pierwszyRaz,
    };
  }

  /** Czeka, aż wszystko, co już zlecono, znajdzie się na dysku. */
  oproznij() {
    return this.kolejka.wylacznie(() => {});
  }

  // --- Notatki ---

  #plikNotatki(id) {
    return this.sciezka('notatki', `${sprawdzId(id)}.json`);
  }

  async #odczytaj(id) {
    if (!this.metas.has(sprawdzId(id))) throw new BladKajet('Nie ma już takiej notatki.');
    const tresc = await zPonawianiem(() => fs.readFile(this.#plikNotatki(id), 'utf8'));
    return { ...nowaNotatka(id, 0), ...JSON.parse(tresc), id };
  }

  async #odczytajJawna(id) {
    const plik = await this.#odczytaj(id);
    if (!plik.sejf) return plik;
    const { zalaczniki, ...tajnosci } = this.sejf.odszyfrujNotatke(id, plik.tajne);
    const { tajne, ...reszta } = plik;
    return { ...reszta, ...tajnosci };
  }

  wczytajNotatke(id) {
    return this.kolejka.poKolei(sprawdzId(id), () => this.#odczytajJawna(id));
  }

  async zapisz(czesc) {
    const id = sprawdzId(czesc?.id);
    const zmiany = oczysc(czesc);
    if (!this.metas.has(id)) {
      const kiedy = this.#teraz();
      zmiany.utworzono = czasLubNic(czesc.utworzono) ?? kiedy;
      zmiany.zmieniono = czasLubNic(czesc.zmieniono) ?? kiedy;
    }
    const { meta, przeniesione } = await this.kolejka.poKolei(id, () => this.#zapisz(id, zmiany));
    if (przeniesione?.length) await this.kolejka.wylacznie(() => this.#usunNieuzywane(przeniesione));
    return meta;
  }

  async #zapisz(id, zmiany) {
    if (this.#usuniete.has(id)) throw new BladKajet('Ta notatka została usunięta.');
    const teraz = this.#teraz();

    if (!this.metas.has(id)) return this.#utrwal({ ...nowaNotatka(id, teraz), ...zmiany });

    // Notatka mogła powstać, gdy ten zapis czekał w kolejce — jej dat już nie ruszamy.
    const { utworzono, zmieniono, ...reszta } = zmiany;
    if (this.metas.get(id).sejf && !this.sejf.otwarty) {
      if (TAJNE_POLA.some((p) => p in reszta)) throw new BladKajet('SEJF');
      const nowa = { ...(await this.#odczytaj(id)), ...reszta };
      await zapiszJson(this.#plikNotatki(id), nowa);
      return { meta: this.#zapamietaj(nowa, { zamkniete: true }) };
    }

    const stara = await this.#odczytajJawna(id);
    const nowa = { ...stara, ...reszta };
    const innyDoc = 'doc' in reszta && !rowne(stara.doc, nowa.doc);
    if (innyDoc || stara.tytul !== nowa.tytul) nowa.zmieniono = teraz;
    if (innyDoc && !stara.sejf) await this.historia.zachowaj(id, stara.doc, stara.zmieniono, teraz);
    return this.#utrwal(nowa);
  }

  /** Zapisuje pełną, jawną notatkę — zależnie od `sejf` zwykłym plikiem albo zaszyfrowaną. */
  async #utrwal(notatka) {
    const nazwy = zalacznikiDoc(notatka.doc, notatka.okladka);
    if (!notatka.sejf) {
      await this.#naDysk(nazwy);
      await zapiszJson(this.#plikNotatki(notatka.id), notatka);
      return { meta: this.#zapamietaj(notatka) };
    }

    const { tytul, ikona, okladka, tagi, doc } = notatka;
    const bufory = new Map();
    for (const nazwa of nazwy) {
      const bufor = this.#wPamieci(nazwa) ?? (await this.#zDysku(nazwa));
      if (bufor) bufory.set(nazwa, bufor);
    }
    const zalaczniki = Object.fromEntries([...bufory].map(([n, b]) => [n, b.toString('base64')]));
    const tajne = this.sejf.zaszyfrujNotatke(notatka.id, { tytul, ikona, okladka, tagi, doc, zalaczniki });
    await zapiszJson(this.#plikNotatki(notatka.id), { ...zaslonieta(notatka), doc: null, tajne });
    // W pamięci zostają też obrazy wyrzucone przed chwilą z treści — cofnięcie (Ctrl+Z) musi je odnaleźć.
    for (const [nazwa, bufor] of bufory) {
      this.#zSejfu.set(nazwa, bufor);
      this.#poczekalnia.delete(nazwa);
    }
    return { meta: this.#zapamietaj(notatka), przeniesione: [...bufory.keys()] };
  }

  async usun(id) {
    sprawdzId(id);
    return this.kolejka.wylacznie(async () => {
      if (!this.metas.has(id)) return true;
      const nazwy = new Set(this.#odnosniki.get(id));
      for (const doc of await this.historia.dokumenty(id)) for (const n of zalacznikiDoc(doc)) nazwy.add(n);
      await usunPlik(this.#plikNotatki(id));
      this.#usuniete.add(id);
      this.metas.delete(id);
      this.#odnosniki.delete(id);
      await this.historia.usun(id);
      await this.#usunNieuzywane([...nazwy]);
      return true;
    });
  }

  async duplikuj(id) {
    const zrodlo = await this.wczytajNotatke(id);
    const teraz = this.#teraz();
    const kopia = {
      ...zrodlo, id: losowe(8), tytul: `${zrodlo.tytul || 'Bez tytułu'} (kopia)`, utworzono: teraz, zmieniono: teraz,
      przypieta: false, usunieto: null, dziennik: null, przypomnienie: null,
    };
    return (await this.kolejka.poKolei(kopia.id, () => this.#utrwal(kopia))).meta;
  }

  async zadanie(id, nr, zrobione) {
    sprawdzId(id);
    const { meta } = await this.kolejka.poKolei(id, async () => {
      const { doc } = await this.#odczytajJawna(id);
      return this.#zapisz(id, { doc: przestawZadanie(doc, nr, zrobione) });
    });
    return meta;
  }

  async przywrocWersje(id, czas) {
    const doc = await this.historia.wczytaj(id, czas);
    const { meta } = await this.kolejka.poKolei(id, async () => {
      const stara = await this.#odczytajJawna(id);
      if (stara.sejf) throw new BladKajet('Notatki w sejfie nie mają historii.');
      const teraz = this.#teraz();
      await this.historia.zachowaj(id, stara.doc, stara.zmieniono, teraz, { zawsze: true });
      return this.#utrwal({ ...stara, doc, zmieniono: teraz });
    });
    return meta;
  }

  // --- Załączniki ---

  #wPamieci(nazwa) {
    return this.#zSejfu.get(nazwa) ?? this.#poczekalnia.get(nazwa) ?? null;
  }

  /** Brak pliku → null; każdy inny błąd przerywa zapis, żeby nie zgubić załącznika po cichu. */
  async #zDysku(nazwa) {
    try {
      return await zPonawianiem(() => fs.readFile(this.sciezka('zalaczniki', nazwa)));
    } catch (e) {
      if (e.code === 'ENOENT') return null;
      throw e;
    }
  }

  /** Obraz wklejony z sejfu do zwykłej notatki musi trafić na dysk, inaczej zniknie po zamknięciu sejfu. */
  async #naDysk(nazwy) {
    for (const nazwa of nazwy) {
      const bufor = this.#wPamieci(nazwa);
      if (bufor && !(await istnieje(this.sciezka('zalaczniki', nazwa)))) await zapiszPlik(this.sciezka('zalaczniki', nazwa), bufor);
      this.#poczekalnia.delete(nazwa);
    }
  }

  async #usunNieuzywane(nazwy) {
    const zajete = new Set();
    for (const zbior of this.#odnosniki.values()) for (const n of zbior) zajete.add(n);
    const szablony = JSON.stringify(this.szablony);
    const podejrzane = [];
    for (const n of nazwy) {
      if (!zajete.has(n) && !szablony.includes(n) && (await istnieje(this.sciezka('zalaczniki', n)))) podejrzane.push(n);
    }
    const wHistorii = await this.historia.wspomina(podejrzane);
    await Promise.all(podejrzane.filter((n) => !wHistorii.has(n)).map((n) => usunPlik(this.sciezka('zalaczniki', n))));
  }

  async dodajZalacznik({ nazwa, dane } = {}) {
    const bufor = dane instanceof ArrayBuffer ? Buffer.from(dane) : ArrayBuffer.isView(dane) ? Buffer.from(dane.buffer, dane.byteOffset, dane.byteLength) : null;
    if (!bufor) throw new BladKajet('Nie udało się odczytać pliku.');
    const pelna = path.basename(String(nazwa ?? '').replace(/\\/g, '/')) || 'plik';
    const ext = /\.([A-Za-z0-9]{1,10})$/.exec(pelna)?.[1].toLowerCase() ?? 'bin';
    const plik = `${losowe(10)}.${ext}`;
    if (this.sejf.otwarty) this.#poczekalnia.set(plik, Buffer.from(bufor));
    else await zapiszPlik(this.sciezka('zalaczniki', plik), bufor);
    return { src: ADRES_ZALACZNIKA + plik, nazwa: pelna, rozmiar: bufor.length };
  }

  /** Skąd wziąć załącznik: { bufor } z pamięci (sejf) albo { sciezka } na dysku; null, gdy go nie ma. */
  async znajdzZalacznik(src) {
    const nazwa = nazwaZalacznika(src);
    if (!nazwa || !poprawnaNazwaZalacznika(nazwa)) return null;
    const bufor = this.#wPamieci(nazwa);
    if (bufor) return { nazwa, bufor, rozmiar: bufor.length };
    const sciezka = this.sciezka('zalaczniki', nazwa);
    const stat = await fs.lstat(sciezka).catch(() => null);
    return stat?.isFile() ? { nazwa, sciezka, rozmiar: stat.size } : null;
  }

  async daneZalacznika(src) {
    const z = await this.znajdzZalacznik(src);
    if (!z) throw new BladKajet('Nie znaleziono załącznika.');
    return z.bufor ? Buffer.from(z.bufor) : fs.readFile(z.sciezka);
  }

  async jsonZalacznika(src) {
    const dane = await this.daneZalacznika(src);
    try {
      return JSON.parse(dane.toString('utf8'));
    } catch {
      throw new BladKajet('Nie udało się odczytać rysunku.');
    }
  }

  // --- Sejf ---

  #wymazSejf() {
    // Bez zerowania buforów: strumień obrazu w toku mógłby wysłać śmieci, a i tak zaraz zje je GC.
    this.#zSejfu.clear();
    this.sejf.zamknij();
  }

  async zalozSejf(haslo) {
    await this.kolejka.wylacznie(() => this.sejf.zaloz(haslo));
  }

  /** Zwraca metas odszyfrowanych notatek albo null przy złym haśle. */
  otworzSejf(haslo) {
    return this.kolejka.wylacznie(async () => {
      if (!(await this.sejf.otworz(haslo))) return null;
      const nazwy = new Set();
      const zmienione = [];
      for (const meta of [...this.metas.values()].filter((m) => m.sejf)) {
        try {
          const plik = await this.#odczytaj(meta.id);
          const { zalaczniki = {}, ...tajnosci } = this.sejf.odszyfrujNotatke(meta.id, plik.tajne);
          for (const [nazwa, dane] of Object.entries(zalaczniki)) {
            if (!poprawnaNazwaZalacznika(nazwa)) continue;
            this.#zSejfu.set(nazwa, Buffer.from(dane, 'base64'));
            nazwy.add(nazwa);
          }
          const { tajne, ...reszta } = plik;
          zmienione.push(this.#zapamietaj({ ...reszta, ...tajnosci }));
        } catch (e) {
          console.error('Notatka z sejfu nie daje się otworzyć', meta.id, e.code ?? e.name);
          const uszkodzona = { ...meta, uszkodzona: true };
          this.metas.set(meta.id, uszkodzona);
          zmienione.push(uszkodzona);
        }
      }
      // Jawne resztki po przerwanym wkładaniu lub wyjmowaniu — zawartość jest już w sejfie.
      await this.#usunNieuzywane([...nazwy]);
      return zmienione;
    });
  }

  /** Czeka na trwające zapisy, po czym zapomina klucz i całą odszyfrowaną treść. Zwraca zamknięte metas. */
  zamknijSejf() {
    return this.kolejka.wylacznie(async () => {
      if (!this.sejf.otwarty) return [];
      this.#wymazSejf();
      const zmienione = [];
      for (const { id, sejf } of [...this.metas.values()]) {
        if (!sejf) continue;
        const zamknieta = zrobMeta(zaslonieta(this.metas.get(id)), { zamkniete: true });
        this.metas.set(id, zamknieta);
        zmienione.push(zamknieta);
      }
      return zmienione;
    });
  }


  zmienHaslo(stare, nowe) {
    return this.kolejka.wylacznie(() => this.sejf.zmien(stare, nowe));
  }

  wlozDoSejfu(id) {
    sprawdzId(id);
    return this.kolejka.wylacznie(async () => {
      if (!this.sejf.otwarty) throw new BladKajet('SEJF');
      const notatka = await this.#odczytajJawna(id);
      if (notatka.sejf) return this.metas.get(id);
      const { meta, przeniesione } = await this.#utrwal({ ...notatka, sejf: true });
      await this.#sprzatnijPoWlozeniu(id, przeniesione);
      return meta;
    });
  }

  /** Zaszyfrowany plik już leży na dysku; dopiero teraz wolno skasować jawną historię i załączniki. */
  async #sprzatnijPoWlozeniu(id, przeniesione = []) {
    const nazwy = new Set(przeniesione);
    for (const doc of await this.historia.dokumenty(id)) for (const n of zalacznikiDoc(doc)) nazwy.add(n);
    await this.historia.usun(id);
    await this.#usunNieuzywane([...nazwy]);
  }

  wyjmijZSejfu(id) {
    sprawdzId(id);
    return this.kolejka.wylacznie(async () => {
      const notatka = await this.#odczytajJawna(id);
      if (!notatka.sejf) return this.metas.get(id);
      return (await this.#utrwal({ ...notatka, sejf: false })).meta;
    });
  }

  // --- Reszta plików ---

  #zapiszWspolny(nazwa, dane) {
    return this.kolejka.poKolei(nazwa, () => zapiszJson(this.sciezka(nazwa), dane));
  }

  async zapiszFoldery(foldery) {
    if (!Array.isArray(foldery)) throw new BladKajet('Nieprawidłowe dane.');
    this.foldery = foldery;
    await this.#zapiszWspolny('biblioteka.json', { foldery });
    return foldery;
  }

  async zapiszUstawienia(zmiany) {
    this.ustawienia = scalUstawienia(this.ustawienia, jakoObiekt(zmiany));
    await this.#zapiszWspolny('ustawienia.json', this.ustawienia);
    return this.ustawienia;
  }

  async zapiszFiszki(fiszki) {
    this.fiszki = jakoObiekt(fiszki);
    await this.#zapiszWspolny('fiszki.json', this.fiszki);
    return this.fiszki;
  }

  async dodajSlowa(slowa) {
    const ile = Math.trunc(Number(slowa));
    if (ile > 0) {
      const dzis = dzien(this.#teraz());
      this.statystyki = { ...this.statystyki, [dzis]: (this.statystyki[dzis] ?? 0) + Math.min(ile, 1_000_000) };
      await this.#zapiszWspolny('statystyki.json', this.statystyki);
    }
    return this.statystyki;
  }

  async zapiszSzablon(szablon) {
    const id = sprawdzId(szablon?.id);
    await this.kolejka.poKolei(`szablon:${id}`, async () => {
      await this.#naDysk(zalacznikiDoc(szablon.doc, szablon.okladka));
      await zapiszJson(this.sciezka('szablony', `${id}.json`), szablon);
    });
    const gdzie = this.szablony.findIndex((s) => s.id === id);
    this.szablony = gdzie < 0 ? [...this.szablony, szablon] : this.szablony.with(gdzie, szablon);
    return this.szablony;
  }

  async usunSzablon(id) {
    sprawdzId(id);
    await this.kolejka.poKolei(`szablon:${id}`, () => usunPlik(this.sciezka('szablony', `${id}.json`)));
    this.szablony = this.szablony.filter((s) => s.id !== id);
    return this.szablony;
  }
}
