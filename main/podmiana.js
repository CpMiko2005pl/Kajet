import fs from 'node:fs/promises';
import path from 'node:path';
import { czytajJson, istnieje, przenies, usunFolder, zapiszPlik } from './pliki.js';

/** Wszystko, co Kajet trzyma w folderze danych, poza kopiami. Tylko tego dotykają kopie i przywracanie. */
export const FOLDERY = ['notatki', 'zalaczniki', 'historia', 'szablony', 'uszkodzone'];
export const PLIKI = ['biblioteka.json', 'ustawienia.json', 'fiszki.json', 'statystyki.json', 'sejf.json'];
const ZAWARTOSC = [...FOLDERY, ...PLIKI];

export const NOWE = '.przywracanie';
const STARE = '.poprzednie';
const SPIS = 'spis.json';
const GOTOWE = 'gotowe';

/**
 * Wstawia zawartość `<folder>/.przywracanie` w miejsce obecnych danych. Stare dane leżą w `.poprzednie`,
 * dopóki całość się nie uda, więc przerwanie w dowolnym momencie da się cofnąć przy następnym starcie.
 */
export async function podmien(folder) {
  const nowe = path.join(folder, NOWE);
  const stare = path.join(folder, STARE);
  await fs.mkdir(stare);
  const obecne = [];
  for (const n of ZAWARTOSC) if (await istnieje(path.join(folder, n))) obecne.push(n);
  await zapiszPlik(path.join(stare, SPIS), JSON.stringify(obecne));
  try {
    for (const n of obecne) await przenies(path.join(folder, n), path.join(stare, n));
    for (const n of ZAWARTOSC) {
      if (await istnieje(path.join(nowe, n))) await przenies(path.join(nowe, n), path.join(folder, n));
    }
    await zapiszPlik(path.join(stare, GOTOWE), '');
  } catch (e) {
    await dokoncz(folder);
    throw e;
  }
  await dokoncz(folder);
}

/** Sprząta po podmianie: udanej — kasuje stare dane, przerwanej — przywraca je. Bezpieczne przy każdym starcie. */
export async function dokoncz(folder) {
  const stare = path.join(folder, STARE);
  if (await istnieje(stare)) {
    if (!(await istnieje(path.join(stare, GOTOWE)))) {
      const spis = await czytajJson(path.join(stare, SPIS), null, null, Array.isArray);
      for (const n of spis ? ZAWARTOSC : []) {
        const docelowo = path.join(folder, n);
        if (await istnieje(path.join(stare, n))) {
          await usunFolder(docelowo);
          await przenies(path.join(stare, n), docelowo);
        } else if (!spis.includes(n)) {
          await usunFolder(docelowo);
        }
      }
    }
    await usunFolder(stare);
  }
  await usunFolder(path.join(folder, NOWE));
}
