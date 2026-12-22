// Zasobnik, skrót globalny, autostart, pisownia i motyw — wszystko, co ustawienia zmieniają w systemie.
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { Menu, Tray, app, globalShortcut, nativeImage, nativeTheme, session } from 'electron';
import { polecenie } from './menu.js';
import { pokazOkno, przelaczSzybka } from './okna.js';
import { IKONY, TEST, stan } from './stan.js';

function ustawZasobnik(wlaczony) {
  if (!wlaczony) {
    stan.zasobnik?.destroy();
    stan.zasobnik = null;
    return;
  }
  if (stan.zasobnik) return;
  const obraz =
    process.platform === 'win32'
      ? path.join(IKONY, 'icon.ico')
      : nativeImage.createFromPath(path.join(IKONY, 'icon.png')).resize({ width: 18, height: 18 });
  try {
    stan.zasobnik = new Tray(obraz);
  } catch (e) {
    console.error('Nie udało się dodać ikony w zasobniku:', e.name);
    return;
  }
  stan.zasobnik.setToolTip('Kajet');
  stan.zasobnik.setContextMenu(Menu.buildFromTemplate([
    { label: 'Pokaż Kajet', click: pokazOkno },
    { type: 'separator' },
    { label: 'Nowa notatka', click: () => polecenie('nowa') },
    { label: 'Szybka notatka', click: przelaczSzybka },
    { label: 'Dzisiejszy dziennik', click: () => polecenie('dziennik') },
    { type: 'separator' },
    { label: 'Zakończ', click: () => app.quit() },
  ]));
  if (process.platform !== 'darwin') stan.zasobnik.on('click', pokazOkno);
}

/** Zwraca false, gdy skrótu nie da się zająć (zły zapis albo używa go inny program). */
function ustawSkrot(skrot) {
  globalShortcut.unregisterAll();
  if (!skrot) return true;
  try {
    return globalShortcut.register(skrot, przelaczSzybka);
  } catch {
    return false;
  }
}

async function ustawAutostart(wlaczony) {
  if (!app.isPackaged) return;
  if (process.platform !== 'linux') {
    app.setLoginItemSettings({ openAtLogin: wlaczony, args: ['--ukryty'] });
    return;
  }
  // Na Linuksie Electron nie ma do tego funkcji; standardem jest plik .desktop.
  const plik = path.join(process.env.XDG_CONFIG_HOME || path.join(os.homedir(), '.config'), 'autostart', 'kajet.desktop');
  if (!wlaczony) return fs.rm(plik, { force: true });
  const program = (process.env.APPIMAGE || process.execPath).replace(/(["\\`$])/g, '\\$1').replace(/%/g, '%%');
  await fs.mkdir(path.dirname(plik), { recursive: true });
  await fs.writeFile(plik, `[Desktop Entry]\nType=Application\nName=Kajet\nExec="${program}" --ukryty\nX-GNOME-Autostart-enabled=true\n`);
}

function ustawPisownie(wlaczona) {
  const ses = session.defaultSession;
  ses.setSpellCheckerEnabled(wlaczona);
  if (process.platform === 'darwin' || !wlaczona) return; // Mac używa słowników systemowych
  const sa = ses.availableSpellCheckerLanguages;
  ses.setSpellCheckerLanguages(['pl', 'en-US'].filter((j) => sa.includes(j)));
}

/** Wprowadza ustawienia w życie. `przed` = poprzednie albo null przy starcie. */
export async function zastosuj(u, przed = null) {
  const zmiana = (pole) => !przed || przed[pole] !== u[pole];
  if (zmiana('motyw')) nativeTheme.themeSource = { jasny: 'light', ciemny: 'dark' }[u.motyw] ?? 'system';
  if (zmiana('pisownia')) ustawPisownie(u.pisownia);
  let skrotDziala = true;
  if (!TEST) {
    if (zmiana('tlo')) ustawZasobnik(u.tlo);
    if (zmiana('skrot')) skrotDziala = ustawSkrot(u.skrot);
    // Przy starcie nie ruszamy: użytkownik mógł wyłączyć autostart w systemie.
    if (przed && zmiana('autostart')) await ustawAutostart(u.autostart).catch((e) => console.error('Autostart:', e.code ?? e.name));
  }
  return { skrotDziala };
}
