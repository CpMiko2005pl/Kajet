import path from 'node:path';
import { BrowserWindow, app, nativeTheme, screen } from 'electron';
import { czytajJson, zapiszJson } from './pliki.js';
import { IKONY, PRELOAD, TEST, UI, stan, wyslij } from './stan.js';
import { menuKontekstowe } from './menu.js';

const WYSOKOSC_PASKA = 44;
const KOLORY = { jasny: { tlo: '#f6f7fb', tekst: '#586079' }, ciemny: { tlo: '#171a22', tekst: '#a9b0c4' } };
const mac = process.platform === 'darwin';

const plikOkna = () => path.join(app.getPath('userData'), 'okno.json');
let zapamietane = {};
let zapisOkna = Promise.resolve();

function zapamietaj(zmiany) {
  zapamietane = { ...zapamietane, ...zmiany };
  const teraz = zapamietane;
  zapisOkna = zapisOkna.then(() => zapiszJson(plikOkna(), teraz)).catch(() => {});
  return zapisOkna;
}

export const zapisaneOkno = () => zapisOkna;

/** Czy pasek okna leży na którymś z ekranów na tyle, żeby dało się je złapać myszą. */
export function naEkranie(r, ekrany) {
  return ekrany.some(({ workArea: e }) => {
    const szer = Math.min(r.x + r.width, e.x + e.width) - Math.max(r.x, e.x);
    return szer >= 120 && r.y >= e.y - 10 && r.y <= e.y + e.height - 60;
  });
}

const motyw = () => (nativeTheme.shouldUseDarkColors ? 'ciemny' : 'jasny');
const paski = ({ tlo, tekst }) => ({ color: tlo, symbolColor: tekst, height: WYSOKOSC_PASKA });

export const PREFERENCJE = { preload: PRELOAD, contextIsolation: true, sandbox: true, nodeIntegration: false, webviewTag: false };

export async function utworzOkno({ ukryte = false } = {}) {
  zapamietane = await czytajJson(plikOkna(), {}).catch(() => ({}));
  // Kolory z poprzedniego razu są dokładnie takie, jak ustawiło je okno, więc start nie mruga.
  const kolory = zapamietane.kolory?.[motyw()] ?? KOLORY[motyw()];
  const r = zapamietane.miejsce;
  const pasuje = r && [r.x, r.y, r.width, r.height].every(Number.isFinite) && naEkranie(r, screen.getAllDisplays());

  const okno = new BrowserWindow({
    width: 1280,
    height: 820,
    ...(pasuje ? r : {}),
    minWidth: 760,
    minHeight: 520,
    show: false,
    title: 'Kajet',
    backgroundColor: kolory.tlo,
    ...(mac
      ? { titleBarStyle: 'hiddenInset', trafficLightPosition: { x: 16, y: 15 } }
      : { titleBarStyle: 'hidden', titleBarOverlay: paski(kolory), icon: path.join(IKONY, process.platform === 'win32' ? 'icon.ico' : 'icon.png') }),
    webPreferences: { ...PREFERENCJE, spellcheck: true, ...(TEST ? { backgroundThrottling: false } : {}) },
  });
  stan.okno = okno;
  stan.oknoGotowe = false;

  okno.once('ready-to-show', () => {
    if (TEST) return;
    if (ukryte && stan.zasobnik) return;
    if (zapamietane.duze) okno.maximize();
    if (ukryte) okno.minimize();
    else okno.show();
  });

  let zegar;
  const zapiszMiejsce = () => {
    clearTimeout(zegar);
    zegar = setTimeout(() => {
      if (!okno.isDestroyed() && !okno.isMinimized() && okno.isVisible()) zapamietaj({ miejsce: okno.getNormalBounds(), duze: okno.isMaximized() });
    }, 400);
  };
  for (const z of ['resize', 'move', 'maximize', 'unmaximize']) okno.on(z, zapiszMiejsce);

  okno.on('close', (e) => {
    if (stan.konczenie) return;
    e.preventDefault();
    if (mac || stan.zasobnik) okno.hide();
    else app.quit(); // before-quit w main.js najpierw prosi okno o zapisanie zmian
  });
  // Wyłączanie Windows nie czeka na nas długo; prosimy okno o zapis, póki jeszcze można.
  okno.on('session-end', () => wyslij('zaraz-koniec'));
  okno.on('closed', () => {
    clearTimeout(zegar);
    stan.okno = null;
  });

  okno.webContents.on('context-menu', (_e, p) => menuKontekstowe(okno, p));
  okno.webContents.on('did-start-navigation', (e) => {
    if (e.isMainFrame && !e.isSameDocument) stan.oknoGotowe = false;
  });
  let wznowienia = 0;
  okno.webContents.on('render-process-gone', (_e, { reason }) => {
    if (stan.konczenie || reason === 'clean-exit' || wznowienia++ >= 3) return;
    console.error('Okno przestało działać:', reason);
    okno.reload();
  });
  if (!app.isPackaged) {
    okno.webContents.on('before-input-event', (_e, k) => {
      if (k.type === 'keyDown' && k.key === 'F12') okno.webContents.toggleDevTools();
    });
  }

  okno.loadFile(path.join(UI, 'index.html')).catch((e) => console.error('Nie wczytano interfejsu:', e.code ?? e.name));
  return okno;
}

export function pokazOkno() {
  const { okno } = stan;
  if (!okno || TEST) return;
  if (!okno.isVisible() && zapamietane.duze) okno.maximize();
  if (okno.isMinimized()) okno.restore();
  okno.show();
  okno.focus();
}

/** Kolory systemowych przycisków okna; okno woła to przy każdej zmianie motywu. */
export function ustawMotywOkna({ tlo, tekst } = {}) {
  const kolor = /^#[0-9a-f]{6}$/i;
  if (!stan.okno || !kolor.test(tlo) || !kolor.test(tekst)) return;
  if (!mac) stan.okno.setTitleBarOverlay(paski({ tlo, tekst }));
  stan.okno.setBackgroundColor(tlo);
  if (zapamietane.kolory?.[motyw()]?.tlo !== tlo) zapamietaj({ kolory: { ...zapamietane.kolory, [motyw()]: { tlo, tekst } } });
}

// --- Szybka notatka ---

export function przelaczSzybka() {
  if (stan.szybka?.isVisible()) return stan.szybka.hide();
  pokazSzybka();
}

export function pokazSzybka() {
  if (!stan.szybka) {
    const okno = new BrowserWindow({
      width: 460, height: 320, minWidth: 320, minHeight: 200, show: false, frame: false, resizable: true, maximizable: false,
      minimizable: false, fullscreenable: false, alwaysOnTop: true, skipTaskbar: true, title: 'Szybka notatka',
      backgroundColor: KOLORY[motyw()].tlo, webPreferences: { ...PREFERENCJE, spellcheck: true },
    });
    stan.szybka = okno;
    // Okienko tylko się chowa: niedokończony tekst czeka na następny raz.
    okno.on('close', (e) => {
      if (stan.konczenie) return;
      e.preventDefault();
      okno.hide();
    });
    okno.on('closed', () => (stan.szybka = null));
    okno.webContents.on('context-menu', (_e, p) => menuKontekstowe(okno, p));
    okno.loadFile(path.join(UI, 'szybka.html')).catch(() => {});
    okno.once('ready-to-show', () => pokazNadEkranem(okno));
  } else {
    pokazNadEkranem(stan.szybka);
  }
}

function pokazNadEkranem(okno) {
  if (TEST) return;
  const { workArea: e } = screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
  const { width, height } = okno.getBounds();
  okno.setPosition(Math.round(e.x + (e.width - width) / 2), Math.round(e.y + (e.height - height) / 3));
  okno.show();
  okno.focus();
}
