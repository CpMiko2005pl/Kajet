// Gdzie leżą dane i jak je przenieść. Wskaźnik: <userData>/miejsce.json → { folder }.
import fs from 'node:fs/promises';
import path from 'node:path';
import { BladKajet } from './bledy.js';
import { czytajJson, istnieje, spisFolderu, zapiszJson } from './pliki.js';
import { FOLDERY, PLIKI } from './podmiana.js';

const wskaznik = (userData) => path.join(userData, 'miejsce.json');
export const domyslnyFolder = (userData) => path.join(userData, 'dane');

/** → { folder, jest }; `jest: false`, gdy wskazany folder zniknął (np. odłączony dysk). */
export async function znajdzFolder(userData) {
  const { folder } = await czytajJson(wskaznik(userData), {});
  if (typeof folder !== 'string' || !path.isAbsolute(folder)) return { folder: domyslnyFolder(userData), jest: true };
  return { folder, jest: await istnieje(folder) };
}

export const zapamietajFolder = (userData, folder) => zapiszJson(wskaznik(userData), { folder });

const daneKajetu = async (folder) => (await istnieje(path.join(folder, 'biblioteka.json'))) || (await istnieje(path.join(folder, 'notatki')));

/**
 * Przygotowuje nowe miejsce: folder z danymi Kajetu bierzemy taki, jaki jest, do innego kopiujemy obecne dane.
 * Stary folder zostaje nietknięty.
 */
export async function przygotujMiejsce(obecny, wybrany) {
  if (await daneKajetu(wybrany)) return path.resolve(wybrany);
  const pusty = !(await spisFolderu(wybrany)).length;
  const cel = path.resolve(pusty ? wybrany : path.join(wybrany, 'Kajet'));
  if (cel === path.resolve(obecny) || (await daneKajetu(cel))) return cel;
  if ((cel + path.sep).startsWith(path.resolve(obecny) + path.sep)) throw new BladKajet('Wybierz folder poza obecnym folderem notatek.');
  if (await istnieje(cel) && (await spisFolderu(cel)).length) throw new BladKajet(`Folder „${cel}” nie jest pusty. Wybierz inny.`);
  await fs.mkdir(cel, { recursive: true });
  try {
    for (const n of [...FOLDERY, ...PLIKI, 'kopie']) {
      const zrodlo = path.join(obecny, n);
      if (await istnieje(zrodlo)) await fs.cp(zrodlo, path.join(cel, n), { recursive: true, preserveTimestamps: true });
    }
  } catch (e) {
    for (const n of [...FOLDERY, ...PLIKI, 'kopie']) await fs.rm(path.join(cel, n), { recursive: true, force: true }).catch(() => {});
    throw e;
  }
  return cel;
}
