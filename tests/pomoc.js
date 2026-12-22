import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { Magazyn } from '../main/magazyn.js';

export const t = (text, ...marki) => ({ type: 'text', text, ...(marki.length ? { marks: marki.map((m) => (typeof m === 'string' ? { type: m } : m)) } : {}) });
export const p = (...content) => ({ type: 'paragraph', content: content.map((c) => (typeof c === 'string' ? t(c) : c)) });
export const w = (type, attrs, ...content) => ({ type, attrs, content });
export const doc = (...content) => ({ type: 'doc', content: content.map((c) => (typeof c === 'string' ? p(c) : c)) });

/** Zegar, który przesuwamy ręcznie. */
export function zegar(start = new Date(2026, 11, 22, 10, 0).getTime()) {
  const teraz = () => teraz.ms;
  teraz.ms = start;
  teraz.minelo = (minuty) => (teraz.ms += minuty * 60_000);
  return teraz;
}

export async function folderTestowy(test) {
  const folder = await fs.mkdtemp(path.join(os.tmpdir(), 'kajet-test-'));
  test.after(() => fs.rm(folder, { recursive: true, force: true, maxRetries: 5 }));
  return folder;
}

export async function nowyMagazyn(test, { teraz = zegar(), folder, sejf = { koszt: 2 ** 12 } } = {}) {
  const m = new Magazyn(folder ?? (await folderTestowy(test)), { teraz, sejf });
  await m.wczytaj();
  m.zegar = teraz;
  return m;
}

export async function wszystkiePliki(folder) {
  const wpisy = await fs.readdir(folder, { recursive: true, withFileTypes: true });
  return wpisy.filter((x) => x.isFile()).map((x) => path.join(x.parentPath, x.name));
}

/** Pliki, w których jest dany napis (jawnie albo w base64 z dowolnym przesunięciem). */
export async function gdzieJest(folder, napis) {
  const bajty = Buffer.from(napis);
  const wzory = [bajty, ...[0, 1, 2].map((n) => Buffer.from(Buffer.concat([Buffer.alloc(n), bajty]).toString('base64').slice(n ? 4 : 0, -4)))];
  const wynik = [];
  for (const plik of await wszystkiePliki(folder)) {
    const tresc = await fs.readFile(plik);
    if (wzory.some((wzor) => tresc.includes(wzor))) wynik.push(path.relative(folder, plik).replaceAll('\\', '/'));
  }
  return wynik;
}

// 1×1, czerwony
export const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/iZk9HQAAAABJRU5ErkJggg==', 'base64');
