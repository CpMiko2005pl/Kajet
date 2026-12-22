import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { domyslnyFolder, przygotujMiejsce, zapamietajFolder, znajdzFolder } from '../main/miejsce.js';
import { doc, folderTestowy, nowyMagazyn } from './pomoc.js';

test('wskaźnik na folder danych', async (x) => {
  const ud = await folderTestowy(x);
  assert.deepEqual(await znajdzFolder(ud), { folder: domyslnyFolder(ud), jest: true });
  await zapamietajFolder(ud, path.join(ud, 'odłączony'));
  assert.deepEqual(await znajdzFolder(ud), { folder: path.join(ud, 'odłączony'), jest: false });
  await fs.writeFile(path.join(ud, 'miejsce.json'), '{zepsute');
  assert.deepEqual(await znajdzFolder(ud), { folder: domyslnyFolder(ud), jest: true });
});

test('przenoszenie danych: kopiuje, nie kasuje starego i nie wchodzi na cudze pliki', async (x) => {
  const m = await nowyMagazyn(x);
  await m.zapisz({ id: 'a1', tytul: 'Moja', doc: doc('x') });
  await fs.writeFile(m.sciezka('cudzy.txt'), 'nie ruszać');
  const obok = await folderTestowy(x);

  const pusty = path.join(obok, 'pusty');
  await fs.mkdir(pusty);
  assert.equal(await przygotujMiejsce(m.folder, pusty), pusty);
  const d = await nowyMagazyn(x, { folder: pusty });
  assert.equal(d.metas.get('a1').tytul, 'Moja');
  assert.equal((await fs.readdir(pusty)).includes('cudzy.txt'), false);
  assert.ok(await fs.stat(m.sciezka('notatki', 'a1.json')), 'stary folder zostaje');

  // Folder z innymi plikami → podfolder; folder z danymi Kajetu → bierzemy, jaki jest.
  assert.equal(await przygotujMiejsce(m.folder, obok), path.join(obok, 'Kajet'));
  await d.zapisz({ id: 'inna', tytul: 'Inna' });
  assert.equal(await przygotujMiejsce(m.folder, pusty), pusty);
  assert.ok(await fs.stat(path.join(pusty, 'notatki', 'inna.json')));
  await assert.rejects(przygotujMiejsce(m.folder, m.sciezka('kopie')), /poza obecnym/);
});
