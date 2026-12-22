import fs from 'node:fs';
import path from 'node:path';
import { BrowserWindow, Notification, app, dialog, protocol, session, systemPreferences } from 'electron';
import { TYTUL_SEJFU } from '../wspolne/domyslne.js';
import { podlaczIpc, pilnujSejfu, poprosOZapis } from './ipc.js';
import { Kopie } from './kopie.js';
import { Magazyn } from './magazyn.js';
import { domyslnyFolder, zapamietajFolder, znajdzFolder } from './miejsce.js';
import { ustawMenuAplikacji } from './menu.js';
import { pokazOkno, pokazSzybka, utworzOkno, zapisaneOkno } from './okna.js';
import { odpowiedzZalacznik } from './protokol.js';
import { pilnujPrzypomnien } from './przypomnienia.js';
import { ADRES_UI, IKONY, TEST, stan, wyslij } from './stan.js';
import { zastosuj } from './system.js';

if (process.env.KAJET_DANE) {
  const folder = path.resolve(process.env.KAJET_DANE);
  fs.mkdirSync(folder, { recursive: true });
  app.setPath('userData', folder);
}
app.setAppUserModelId('fun.tacticalops.kajet');
app.enableSandbox();
protocol.registerSchemesAsPrivileged([
  { scheme: 'kajet', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, corsEnabled: true } },
]);
process.on('unhandledRejection', (e) => console.error('Nieobsłużony błąd:', e?.code ?? e?.name));

if (TEST || app.requestSingleInstanceLock()) uruchom();
else app.quit();

function uruchom() {
  app.on('second-instance', pokazOkno);
  app.on('activate', pokazOkno);
  app.on('window-all-closed', () => app.quit());
  // Chromium potrafi domykać się jeszcze kilkanaście sekund; w tym czasie Kajet ma się dać otworzyć na nowo.
  app.on('will-quit', () => app.releaseSingleInstanceLock());
  app.on('before-quit', (e) => {
    if (stan.konczenie) return;
    e.preventDefault();
    zakoncz();
  });
  // Żadna strona nie wychodzi poza swój plik, nie otwiera okien i nie osadza stron.
  app.on('web-contents-created', (_e, wc) => {
    wc.on('will-navigate', (e) => e.preventDefault());
    wc.on('will-frame-navigate', (e) => e.preventDefault());
    wc.on('will-attach-webview', (e) => e.preventDefault());
    wc.setWindowOpenHandler(() => ({ action: 'deny' }));
  });
  app.whenReady().then(start).catch((e) => {
    console.error(e);
    dialog.showErrorBox('Kajet nie mógł się uruchomić', `Nie udało się otworzyć folderu z notatkami (${e.code ?? e.name}). Sprawdź, czy dysk jest podłączony i czy jest na nim miejsce.`);
    app.exit(1);
  });
}

async function wybierzFolder() {
  const userData = app.getPath('userData');
  for (;;) {
    const { folder, jest } = await znajdzFolder(userData);
    if (jest) return folder;
    const { response } = await dialog.showMessageBox({
      type: 'warning',
      title: 'Kajet',
      message: 'Nie widzę folderu z notatkami',
      detail: `${folder}\n\nJeśli leży na dysku zewnętrznym, podłącz go i spróbuj ponownie.`,
      buttons: ['Spróbuj ponownie', 'Wskaż inny folder', 'Użyj folderu domyślnego', 'Zakończ'],
      cancelId: 3,
      noLink: true,
    });
    if (response === 1) {
      const { canceled, filePaths } = await dialog.showOpenDialog({ properties: ['openDirectory', 'createDirectory'] });
      if (!canceled) await zapamietajFolder(userData, filePaths[0]);
    } else if (response === 2) await zapamietajFolder(userData, domyslnyFolder(userData)).then(() => fs.mkdirSync(domyslnyFolder(userData), { recursive: true }));
    else if (response === 3) {
      stan.konczenie = true;
      app.exit(0);
      return new Promise(() => {});
    }
  }
}

function podlaczMagazyn(folder) {
  stan.magazyn = new Magazyn(folder);
  stan.kopie = new Kopie(stan.magazyn);
}

function uprawnienia() {
  const nasze = (wc) => wc && wc === stan.okno?.webContents && wc.getURL().startsWith(`${ADRES_UI}/`);
  session.defaultSession.setPermissionRequestHandler(async (wc, co, odp, szczegoly) => {
    if (!nasze(wc)) return odp(false);
    if (co === 'clipboard-sanitized-write') return odp(true);
    if (co !== 'media' || !szczegoly.mediaTypes?.length || szczegoly.mediaTypes.some((t) => t !== 'audio')) return odp(false);
    odp(process.platform === 'darwin' ? await systemPreferences.askForMediaAccess('microphone') : true);
  });
  session.defaultSession.setPermissionCheckHandler((wc, co, _skad, szczegoly) =>
    Boolean(nasze(wc)) && (co === 'clipboard-sanitized-write' || (co === 'media' && szczegoly.mediaType !== 'video')));
}

const powiadomienia = new Set(); // bez tego GC kasuje je razem z obsługą kliknięcia

function pokazPrzypomnienie(meta) {
  if (TEST || !Notification.isSupported()) return;
  const n = new Notification({
    title: meta.sejf ? TYTUL_SEJFU : meta.tytul || 'Przypomnienie',
    body: meta.sejf ? 'Masz przypomnienie. Otwórz sejf, żeby zobaczyć notatkę.' : meta.tekst.replace(/\s+/g, ' ').slice(0, 160) || 'Przypomnienie z Kajetu',
    ...(process.platform === 'darwin' ? {} : { icon: path.join(IKONY, 'icon.png') }),
  });
  powiadomienia.add(n);
  n.on('click', () => {
    pokazOkno();
    wyslij('otworz', meta.id);
    powiadomienia.delete(n);
  });
  n.show();
}

async function start() {
  podlaczMagazyn(await wybierzFolder());
  const ustawienia = await stan.magazyn.wczytajUstawienia();
  protocol.handle('kajet', (zadanie) => odpowiedzZalacznik(stan.magazyn, zadanie));
  uprawnienia();
  ustawMenuAplikacji();
  await zastosuj(ustawienia);

  // Notatki czytamy równolegle z otwieraniem okna; IPC czeka na `gotowe`.
  stan.gotowe = stan.magazyn.wczytaj();
  podlaczIpc({
    przelaczMagazyn: async (folder) => {
      podlaczMagazyn(folder);
      await stan.magazyn.wczytaj();
    },
  });
  const okno = await utworzOkno({ ukryte: process.argv.includes('--ukryty') });
  const wczytane = new Promise((ok) => okno.webContents.once('did-finish-load', ok));

  await stan.gotowe;
  pilnujSejfu();
  if (!TEST) {
    pilnujPrzypomnien({ magazyn: () => stan.magazyn, pokaz: pokazPrzypomnienie, zmienione: (meta) => wyslij('notatki', [meta]) });
    const kopia = () => stan.kopie.dzienna().catch((e) => console.error('Kopia dzienna:', e.code ?? e.name));
    setTimeout(kopia, 20_000);
    setInterval(kopia, 60 * 60_000);
  } else if (!app.isPackaged) {
    await wczytane;
    const modul = require(path.resolve(process.env.KAJET_TEST));
    await (modul.default ?? modul)({ app, BrowserWindow, okno, pokazSzybka });
  }
}

let trwaZamykanie = false;

async function zakoncz() {
  if (trwaZamykanie) return;
  trwaZamykanie = true;
  try {
    if (stan.magazyn) {
      await poprosOZapis();
      // Zapis w toku kończymy, ale zawieszony dysk sieciowy nie może trzymać programu w nieskończoność.
      await Promise.race([stan.magazyn.oproznij().then(() => stan.magazyn.zamknijSejf()), new Promise((ok) => setTimeout(ok, 10_000))]);
    }
    await zapisaneOkno();
  } catch (e) {
    console.error('Zamykanie:', e.code ?? e.name);
  }
  stan.konczenie = true;
  stan.zasobnik?.destroy();
  app.quit();
}
