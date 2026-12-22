import fs from 'node:fs/promises';
import path from 'node:path';
import { app, dialog, ipcMain, shell } from 'electron';
import { nazwaZalacznika } from '../wspolne/doc.js';
import { notatkaZTekstu } from '../wspolne/szybka.js';
import { BladKajet, komunikat } from './bledy.js';
import { drukuj, naPng, zrobPdf } from './druk.js';
import { doTxt, eksportWszystko, samodzielnyHtml, zapiszMarkdown } from './eksport.js';
import { przygotujMiejsce, zapamietajFolder } from './miejsce.js';
import { bezpiecznyLink } from './menu.js';
import { ustawMotywOkna } from './okna.js';
import { bezpiecznaNazwa, dzien, losowe, zapiszPlik } from './pliki.js';
import { ADRES_UI, UI, oknoWystartowalo, stan, wyslij } from './stan.js';
import { zastosuj } from './system.js';

const OBRAZY = ['png', 'jpg', 'jpeg', 'gif', 'webp', 'avif', 'bmp', 'svg'];
// Tego nie uruchamiamy jednym kliknięciem z notatki — pokazujemy tylko, gdzie leży.
const URUCHAMIALNE = /\.(exe|com|bat|cmd|ps1|psm1|vbs|vbe|js|jse|wsf|wsh|hta|msi|msp|scr|pif|cpl|lnk|url|reg|jar|sh|app|command|desktop|appimage|deb|rpm|dmg|pkg|html?|xhtml|svg|settingcontent-ms|scf|inf|chm|py|pyw|rb|pl)$/i;
const FORMATY = { md: 'Markdown', html: 'Strona HTML', txt: 'Zwykły tekst', pdf: 'PDF', docx: 'Dokument Word' };

let ostatniaAktywnosc = Date.now();
let koniec = null; // rozwiązuje się, gdy okno zgłosi, że zapisało wszystko

const oknoDialogu = () => (stan.okno?.isVisible() ? [stan.okno] : []);
const otworzDialog = (opcje) => dialog.showOpenDialog(...oknoDialogu(), opcje);

async function zapiszDialog(nazwa, ext, opis) {
  const { canceled, filePath } = await dialog.showSaveDialog(...oknoDialogu(), {
    defaultPath: path.join(app.getPath('documents'), nazwa.toLowerCase().endsWith(`.${ext}`) ? nazwa : `${nazwa}.${ext}`),
    filters: [{ name: opis, extensions: [ext] }],
  });
  if (canceled || !filePath) return null;
  return path.extname(filePath) ? filePath : `${filePath}.${ext}`;
}

// --- Sejf i odświeżanie okna ---

export async function zamknijSejf() {
  const metas = await stan.magazyn.zamknijSejf();
  wyslij('sejf', stan.magazyn.sejf.stan);
  if (metas.length) wyslij('notatki', metas);
}

export function pilnujSejfu() {
  setInterval(() => {
    const minuty = Number(stan.magazyn?.ustawienia.sejfMinuty) || 0;
    if (minuty > 0 && stan.magazyn.sejf.otwarty && Date.now() - ostatniaAktywnosc > minuty * 60_000) {
      zamknijSejf().catch((e) => zapiszBlad('sejf', e));
    }
  }, 10_000);
}

async function poPodmianieDanych(przed) {
  await zastosuj(stan.magazyn.ustawienia, przed);
  wyslij('sejf', stan.magazyn.sejf.stan);
  wyslij('odswiez');
}

async function przywracanie(fn) {
  const przed = stan.magazyn.ustawienia;
  await fn();
  await poPodmianieDanych(przed);
  return true;
}

// --- Import i eksport ---

function rozkoduj(dane) {
  if (dane[0] === 0xff && dane[1] === 0xfe) return new TextDecoder('utf-16le').decode(dane);
  if (dane[0] === 0xfe && dane[1] === 0xff) return new TextDecoder('utf-16be').decode(dane);
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(dane);
  } catch {
    return new TextDecoder('windows-1250').decode(dane); // stare pliki z polskiego Windowsa
  }
}

async function importuj() {
  const { canceled, filePaths } = await otworzDialog({
    title: 'Wybierz pliki do zaimportowania',
    properties: ['openFile', 'multiSelections'],
    filters: [{ name: 'Notatki (Markdown, HTML, tekst)', extensions: ['md', 'markdown', 'html', 'htm', 'txt'] }],
  });
  if (canceled) return [];
  const wynik = [];
  for (const plik of filePaths) {
    const { size } = await fs.stat(plik);
    if (size > 20 * 1024 * 1024) throw new BladKajet(`Plik „${path.basename(plik)}” jest za duży (ponad 20 MB).`);
    const ext = path.extname(plik).slice(1).toLowerCase();
    const typ = /^html?$/.test(ext) ? 'html' : ext === 'txt' ? 'txt' : 'md';
    wynik.push({ nazwa: path.basename(plik, path.extname(plik)), typ, tresc: rozkoduj(await fs.readFile(plik)) });
  }
  return wynik;
}

async function obrazDoWorda(nazwa) {
  if (/\.(png|jpe?g|gif|bmp)$/i.test(nazwa)) return stan.magazyn.daneZalacznika(nazwa);
  return naPng(nazwa);
}

async function eksportuj({ format, tytul, doc, html, css } = {}) {
  if (!Object.hasOwn(FORMATY, format)) throw new BladKajet('Nieznany format eksportu.');
  const sciezka = await zapiszDialog(bezpiecznaNazwa(tytul), format, FORMATY[format]);
  if (!sciezka) return null;
  const { magazyn } = stan;
  if (format === 'md') await zapiszMarkdown(sciezka, { doc, tytul }, magazyn);
  else if (format === 'txt') await zapiszPlik(sciezka, doTxt(doc, tytul));
  else if (format === 'html') await zapiszPlik(sciezka, await samodzielnyHtml({ tytul, html, css }, { magazyn, folderUi: UI }));
  else if (format === 'pdf') await zapiszPlik(sciezka, await zrobPdf({ tytul, html, css }));
  else {
    const { zrobDocx } = await import('./eksport-docx.js');
    await zapiszPlik(sciezka, await zrobDocx({ tytul, doc }, { obraz: obrazDoWorda }));
  }
  return sciezka;
}

// --- Załączniki ---

async function wybierzZalaczniki(rodzaj) {
  const { canceled, filePaths } = await otworzDialog({
    title: rodzaj === 'obraz' ? 'Wybierz obrazy' : 'Wybierz pliki',
    properties: ['openFile', 'multiSelections'],
    ...(rodzaj === 'obraz' ? { filters: [{ name: 'Obrazy', extensions: OBRAZY }] } : {}),
  });
  if (canceled) return [];
  const wynik = [];
  for (const plik of filePaths) {
    const { size } = await fs.stat(plik);
    if (size > 512 * 1024 * 1024) throw new BladKajet(`Plik „${path.basename(plik)}” jest za duży (ponad 512 MB).`);
    wynik.push(await stan.magazyn.dodajZalacznik({ nazwa: path.basename(plik), dane: await fs.readFile(plik) }));
  }
  return wynik;
}

async function otworzZalacznik(src) {
  const z = await stan.magazyn.znajdzZalacznik(src);
  if (!z) throw new BladKajet('Nie znaleziono załącznika.');
  if (z.bufor) throw new BladKajet('Ten plik jest w sejfie, a inny program potrzebowałby odszyfrowanej kopii na dysku. Użyj „Zapisz jako”.');
  if (URUCHAMIALNE.test(z.nazwa)) return shell.showItemInFolder(z.sciezka);
  const blad = await shell.openPath(z.sciezka);
  if (blad) throw new BladKajet('Żaden program nie potrafi otworzyć tego pliku.');
}

async function zapiszZalacznikJako(src, nazwa) {
  const wlasna = nazwaZalacznika(src);
  const dane = await stan.magazyn.daneZalacznika(src);
  const ext = path.extname(wlasna).slice(1);
  const rdzen = String(nazwa || 'plik').replace(new RegExp(`\\.${ext}$`, 'i'), '');
  const sciezka = await zapiszDialog(bezpiecznaNazwa(rdzen, 'plik'), ext, `Plik ${ext.toUpperCase()}`);
  if (sciezka) await zapiszPlik(sciezka, dane);
  return sciezka;
}

// --- Folder danych ---

async function zmienFolder(przelaczMagazyn) {
  const { canceled, filePaths } = await otworzDialog({ title: 'Wybierz folder na notatki', properties: ['openDirectory', 'createDirectory'] });
  if (canceled || !filePaths[0]) return null;
  const obecny = stan.magazyn.folder;
  const przed = stan.magazyn.ustawienia;
  await stan.magazyn.kolejka.wylacznie(async () => {
    const cel = await przygotujMiejsce(obecny, filePaths[0]);
    if (cel === obecny) throw new BladKajet('Notatki już są w tym folderze.');
    await zapamietajFolder(app.getPath('userData'), cel);
    stan.magazyn.sejf.zamknij();
    await przelaczMagazyn(cel);
  });
  await poPodmianieDanych(przed);
  return stan.magazyn.folder;
}

// --- Szybka notatka ---

async function zapiszSzybka(tekst) {
  if (!String(tekst ?? '').trim()) throw new BladKajet('Najpierw coś napisz.');
  const meta = await stan.magazyn.zapisz({ id: losowe(8), ...notatkaZTekstu(tekst) });
  wyslij('notatki', [meta]);
  stan.szybka?.hide();
  return true;
}

// --- Koniec pracy ---

export function poprosOZapis(ms = 3000) {
  if (!stan.oknoGotowe || !stan.okno || stan.okno.webContents.isCrashed()) return Promise.resolve();
  return new Promise((ok) => {
    const zegar = setTimeout(ok, ms);
    koniec = () => {
      clearTimeout(zegar);
      ok();
    };
    wyslij('zaraz-koniec');
  });
}

function zapiszBlad(gdzie, e) {
  // Bez treści błędu: JSON.parse cytuje w niej kawałek pliku, czyli czyjąś notatkę.
  const slad = String(e?.stack ?? '').split('\n').filter((l) => /^\s+at /.test(l)).slice(0, 6).join('\n');
  console.error(`[${gdzie}] ${e?.code ?? e?.name}\n${slad}`);
}

export function podlaczIpc({ przelaczMagazyn }) {
  const m = () => stan.magazyn;

  const TYLKO_SZYBKA = {
    'szybka.zapisz': zapiszSzybka,
    'szybka.zamknij': () => stan.szybka?.hide(),
  };

  const WSZYSTKIE = {
    ...TYLKO_SZYBKA,
    start: () => {
      oknoWystartowalo();
      return { ...m().dajStan(), wersja: app.getVersion() };
    },
    gotoweDoZamkniecia: () => koniec?.(),

    'notatka.wczytaj': (id) => m().wczytajNotatke(id),
    'notatka.zapisz': (n) => m().zapisz(n),
    'notatka.usun': (id) => m().usun(id),
    'notatka.duplikuj': (id) => m().duplikuj(id),
    'notatka.zadanie': (id, nr, zrobione) => m().zadanie(id, nr, zrobione),
    'historia.lista': (id) => m().historia.lista(id),
    'historia.wczytaj': (id, czas) => m().historia.wczytaj(id, czas),
    'historia.przywroc': (id, czas) => m().przywrocWersje(id, czas),

    'foldery.zapisz': (f) => m().zapiszFoldery(f),
    'fiszki.zapisz': (f) => m().zapiszFiszki(f),
    'szablony.zapisz': (s) => m().zapiszSzablon(s),
    'szablony.usun': (id) => m().usunSzablon(id),
    'statystyki.dodaj': (n) => m().dodajSlowa(n),
    'ustawienia.zapisz': async (u) => {
      const przed = m().ustawienia;
      const po = await m().zapiszUstawienia(u);
      return { ...po, ...(await zastosuj(po, przed)) };
    },

    'zalacznik.dodaj': (z) => m().dodajZalacznik(z),
    'zalacznik.wybierz': wybierzZalaczniki,
    'zalacznik.otworz': otworzZalacznik,
    'zalacznik.zapiszJako': zapiszZalacznikJako,
    'zalacznik.json': (src) => m().jsonZalacznika(src),

    'sejf.zaloz': async (haslo) => {
      await m().zalozSejf(haslo);
      wyslij('sejf', m().sejf.stan);
      return true;
    },
    'sejf.otworz': async (haslo) => {
      const metas = await m().otworzSejf(haslo);
      if (!metas) return false;
      if (metas.length) wyslij('notatki', metas);
      wyslij('sejf', m().sejf.stan);
      return true;
    },
    'sejf.zamknij': zamknijSejf,
    'sejf.zmien': (stare, nowe) => m().zmienHaslo(stare, nowe),
    'sejf.wloz': (id) => m().wlozDoSejfu(id),
    'sejf.wyjmij': (id) => m().wyjmijZSejfu(id),

    'import.pliki': importuj,
    'eksport.zapisz': eksportuj,
    'eksport.wszystko': async () => {
      const sciezka = await zapiszDialog(`Kajet ${dzien()}`, 'zip', 'Archiwum zip');
      return sciezka && eksportWszystko(m(), sciezka);
    },
    'eksport.drukuj': (n) => drukuj(n ?? {}),

    'kopie.lista': () => stan.kopie.lista(),
    'kopie.zrob': () => stan.kopie.zrob(),
    'kopie.przywroc': (plik) => przywracanie(() => stan.kopie.przywroc(plik)),
    'kopie.zPliku': async () => {
      const { canceled, filePaths } = await otworzDialog({ title: 'Wybierz kopię zapasową Kajetu', properties: ['openFile'], filters: [{ name: 'Kopia Kajetu', extensions: ['zip'] }] });
      return canceled ? false : przywracanie(() => stan.kopie.przywrocZPliku(filePaths[0]));
    },

    'dane.zmienFolder': () => zmienFolder(przelaczMagazyn),
    'dane.pokaz': async () => {
      if (await shell.openPath(m().folder)) throw new BladKajet('Nie udało się otworzyć folderu.');
    },

    'okno.minimalizuj': () => stan.okno?.minimize(),
    'okno.maksymalizuj': () => (stan.okno?.isMaximized() ? stan.okno.unmaximize() : stan.okno?.maximize()),
    'okno.zamknij': () => stan.okno?.close(),
    'okno.motyw': ustawMotywOkna,
    otworzLink: async (url) => {
      const adres = bezpiecznyLink(url);
      if (!adres) throw new BladKajet('Ten adres nie wygląda na stronę ani e-mail.');
      await shell.openExternal(adres);
    },
  };

  ipcMain.handle('kajet', async (zdarzenie, nazwa, argumenty) => {
    const { sender, senderFrame } = zdarzenie;
    const nasza = senderFrame === sender.mainFrame && senderFrame?.url.startsWith(`${ADRES_UI}/`);
    const dostepne = !nasza ? {} : sender === stan.okno?.webContents ? WSZYSTKIE : sender === stan.szybka?.webContents ? TYLKO_SZYBKA : {};
    if (!Object.hasOwn(dostepne, nazwa)) return { ok: false, blad: 'Nieznane polecenie.' };
    ostatniaAktywnosc = Date.now();
    try {
      await stan.gotowe;
      return { ok: true, wynik: await dostepne[nazwa](...argumenty) };
    } catch (e) {
      if (!(e instanceof BladKajet)) zapiszBlad(nazwa, e);
      return { ok: false, blad: komunikat(e) };
    }
  });
}
