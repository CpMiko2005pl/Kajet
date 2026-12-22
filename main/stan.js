import path from 'node:path';
import { pathToFileURL } from 'node:url';

// W paczce wszystko leży obok dist-app/main.js.
export const PRELOAD = path.join(__dirname, 'preload.js');
export const UI = path.join(__dirname, 'ui');
export const IKONY = path.join(__dirname, 'ikony');
export const ADRES_UI = pathToFileURL(UI).href;

export const TEST = Boolean(process.env.KAJET_TEST);

/** Wspólny stan procesu głównego. */
export const stan = {
  magazyn: null,
  kopie: null,
  okno: null, // główne
  szybka: null, // okienko szybkiej notatki
  zasobnik: null,
  konczenie: false,
  gotowe: null, // Promise: notatki wczytane z dysku
  oknoGotowe: false, // okno wywołało start(), więc słucha zdarzeń
};

const czekajace = [];

/** Wysyła zdarzenie do okna. `otworz` i `polecenie` sprzed startu okna czekają na swoją kolej. */
export function wyslij(zdarzenie, dane) {
  if (!stan.oknoGotowe && ['otworz', 'polecenie'].includes(zdarzenie)) {
    czekajace.push([zdarzenie, dane]);
    return;
  }
  const { okno } = stan;
  if (okno && !okno.isDestroyed() && !okno.webContents.isCrashed()) okno.webContents.send(`kajet:${zdarzenie}`, dane);
}

export function oknoWystartowalo() {
  stan.oknoGotowe = true;
  // Najpierw odpowiedź na start(), dopiero potem zdarzenia.
  setTimeout(() => czekajace.splice(0).forEach(([z, d]) => wyslij(z, d)), 150);
}
