import { useRef, useState } from 'preact/hooks';
import { signal } from '@preact/signals';
import {
  widok, foldery, tagi, aktywne, notatki, zadania, kartyFiszek, fiszki, ustawienia, ustaw, zapiszFoldery, dodajFolder, potomkowie, pokazMenu, nowaNotatka,
  okienko, szukane, zmien, toast, sejf, K, sprobuj, otwarta, zaznaczone, wasko,
} from './stan.js';
import { I } from './ikony.jsx';
import { Guzik, pytaj } from './skladniki.jsx';
import { dzis } from './daty.js';
import { wymagajSejfu, KOLORY_KARTEK } from './menu-notatki.js';

const rozwiniete = signal(new Set());
const tagiRozwiniete = signal(true);
const przelaczZbior = (s, id) => { const n = new Set(s.value); n.has(id) ? n.delete(id) : n.add(id); s.value = n; };

export const idz = w => { szukane.value = ''; zaznaczone.value = []; widok.value = w; };
const jestF = (rodzaj, id) => widok.value.typ === 'notatki' && widok.value.filtr?.rodzaj === rodzaj && widok.value.filtr?.id === id;

function Pozycja({ ikona, emoji, nazwa, liczba, wl, onClick, kolor, upusc, children, ...r }) {
  const [nad, ustawNad] = useState(false);
  const zdarzenia = upusc ? {
    onDragOver: e => { if ([...e.dataTransfer.types].includes('kajet/notatki') || (upusc.folder && [...e.dataTransfer.types].includes('kajet/folder'))) { e.preventDefault(); ustawNad(true); } },
    onDragLeave: () => ustawNad(false),
    onDrop: e => { ustawNad(false); const n = e.dataTransfer.getData('kajet/notatki'); const f = e.dataTransfer.getData('kajet/folder'); if (n) upusc.notatki(JSON.parse(n)); else if (f && upusc.folder) upusc.folder(f); },
  } : {};
  return (
    <div class={`bok-poz${wl ? ' wl' : ''}${nad ? ' nad' : ''}`} {...zdarzenia} {...r}>
      {children}
      <button type="button" class="bok-guzik" onClick={onClick} aria-current={wl ? 'page' : undefined} title={nazwa}>
        <span class="bok-ik" style={kolor ? { color: kolor } : null}>{emoji || <I n={ikona} s={17} />}</span>
        <span class="bok-nazwa">{nazwa}</span>
        {liczba > 0 && <small>{liczba}</small>}
      </button>
    </div>
  );
}

function Folder({ f, g }) {
  const dzieci = foldery.value.filter(x => x.rodzic === f.id).sort((a, b) => a.kolejnosc - b.kolejnosc);
  const otw = rozwiniete.value.has(f.id);
  const ids = potomkowie(f.id);
  const zmienF = pola => zapiszFoldery(foldery.value.map(x => (x.id === f.id ? { ...x, ...pola } : x)));
  const menuF = e => pokazMenu(e, [
    { nazwa: 'Nowa notatka tutaj', ikona: 'notePen', fn: () => { idz({ typ: 'notatki', filtr: { rodzaj: 'folder', id: f.id } }); nowaNotatka({ folder: f.id }); } },
    { nazwa: 'Nowy podfolder…', ikona: 'folderPlus', fn: async () => { const n = await pytaj({ tytul: 'Nowy podfolder', pole: 'tekst', podpowiedz: 'Nazwa folderu', tak: 'Utwórz' }); if (n) { dodajFolder(f.id, n.trim()); rozwiniete.value = new Set([...rozwiniete.value, f.id]); } } },
    '-',
    { nazwa: 'Zmień nazwę…', ikona: 'pencil', fn: async () => { const n = await pytaj({ tytul: 'Zmień nazwę folderu', pole: 'tekst', wartosc: f.nazwa }); if (n) zmienF({ nazwa: n.trim() }); } },
    { nazwa: 'Ikona…', ikona: 'smile', fn: async () => { const n = await pytaj({ tytul: 'Ikona folderu', pole: 'tekst', wartosc: f.ikona, mozePuste: true, podpowiedz: 'Jedno emoji albo puste' }); if (n !== null) zmienF({ ikona: n.trim() ? [...new Intl.Segmenter('pl').segment(n.trim())][0].segment : '' }); } },
    { nazwa: 'Kolor', ikona: 'palette', pod: KOLORY_KARTEK.map(([nazwa, k]) => ({ nazwa, kolor: k || 'var(--linia)', zazn: (f.kolor || '') === k, fn: () => zmienF({ kolor: k }) })) },
    f.rodzic && { nazwa: 'Przenieś na główny poziom', ikona: 'up', fn: () => zmienF({ rodzic: null }) },
    '-',
    { nazwa: 'Usuń folder…', ikona: 'trash', zla: true, fn: async () => {
      const wSrodku = [...notatki.value.values()].filter(n => ids.includes(n.folder));
      if (!(await pytaj({ tytul: `Usunąć folder „${f.nazwa}”?`, tekst: wSrodku.length ? `Notatki ze środka (${wSrodku.length}) zostaną, tylko bez folderu.` : 'Folder jest pusty.', tak: 'Usuń folder', zla: true }))) return;
      await Promise.all(wSrodku.map(n => zmien(n.id, { folder: null })));
      zapiszFoldery(foldery.value.filter(x => !ids.includes(x.id)));
      if (ids.includes(widok.value.filtr?.id)) idz({ typ: 'notatki', filtr: { rodzaj: 'wszystkie' } });
    } },
  ]);
  return (
    <>
      <Pozycja ikona="folder" emoji={f.ikona} kolor={f.kolor} nazwa={f.nazwa} wl={jestF('folder', f.id)} style={{ '--g': g }} onContextMenu={menuF} draggable
        liczba={aktywne.value.filter(n => ids.includes(n.folder)).length}
        onDragStart={e => { e.dataTransfer.setData('kajet/folder', f.id); e.stopPropagation(); }}
        upusc={{ notatki: l => { l.forEach(id => zmien(id, { folder: f.id })); toast(`Przeniesiono do „${f.nazwa}”`); }, folder: id => { if (!potomkowie(id).includes(f.id)) { zapiszFoldery(foldery.value.map(x => (x.id === id ? { ...x, rodzic: f.id } : x))); rozwiniete.value = new Set([...rozwiniete.value, f.id]); } } }}
        onClick={() => idz({ typ: 'notatki', filtr: { rodzaj: 'folder', id: f.id } })}>
        {dzieci.length > 0 && <button type="button" class={'bok-strzalka' + (otw ? ' otw' : '')} aria-label={otw ? 'Zwiń' : 'Rozwiń'} aria-expanded={otw} onClick={() => przelaczZbior(rozwiniete, f.id)}><I n="right" s={13} /></button>}
      </Pozycja>
      {otw && dzieci.map(d => <Folder f={d} g={g + 1} key={d.id} />)}
    </>
  );
}

export function Bok() {
  const z = ustawienia.value.bokZwiniety || wasko.value;
  const w = widok.value;
  const t = dzis();
  const naDzis = zadania.value.filter(x => !x.zrobione && x.termin && x.termin <= t).length;
  const doPowtorki = kartyFiszek.value.filter(k => { const f = fiszki.value[k.klucz]; return !f || f.nastepna <= t; }).length;
  const wKoszu = [...notatki.value.values()].filter(n => n.usunieto).length;
  const nowaZ = useRef();
  const glowne = [['dzis', 'sun', 'Dziś', 0], ['notatki', 'notes', 'Notatki', 0], ['zadania', 'checks', 'Zadania', naDzis], ['kalendarz', 'calendar', 'Kalendarz', 0], ['fiszki', 'layers', 'Fiszki', kartyFiszek.value.length ? doPowtorki : 0], ['mapa', 'mapa', 'Mapa', 0]];
  return (
    <nav class={'bok' + (z ? ' zwiniety' : '')} aria-label="Nawigacja">
      <div class="bok-gora">
        {!wasko.value && <Guzik ikona="panelLeft" nazwa={z ? 'Rozwiń pasek' : 'Zwiń pasek (Ctrl+\\)'} s={17} onClick={() => ustaw({ bokZwiniety: !z })} />}
      </div>
      <div class="bok-nowa" ref={nowaZ}>
        <button type="button" class="nowa" onClick={() => nowaNotatka()} title="Nowa notatka (Ctrl+N)"><I n="plus" s={18} /><span>Nowa notatka</span></button>
        <button type="button" class="nowa-strzalka" aria-label="Nowa z szablonu i inne" title="Nowa z szablonu" onClick={() => { okienko.value = { typ: 'szablony' }; }}><I n="files" s={16} /></button>
      </div>
      <button type="button" class="bok-szukaj" onClick={() => { okienko.value = { typ: 'paleta' }; }} title="Szukaj (Ctrl+K)"><I n="search" s={16} /><span>Szukaj wszędzie</span><kbd>Ctrl K</kbd></button>
      <div class="bok-lista">
        {glowne.map(([typ, ikona, nazwa, liczba]) => <Pozycja key={typ} ikona={ikona} nazwa={nazwa} liczba={liczba} wl={typ === 'notatki' ? jestF('wszystkie') : w.typ === typ} onClick={() => idz(typ === 'notatki' ? { typ, filtr: { rodzaj: 'wszystkie' } } : { typ })} />)}
        <div class="bok-odstep" />
        <Pozycja ikona="star" nazwa="Ulubione" wl={jestF('ulubione')} liczba={0} upusc={{ notatki: l => l.forEach(id => zmien(id, { ulubiona: true })) }} onClick={() => idz({ typ: 'notatki', filtr: { rodzaj: 'ulubione' } })} />
        <Pozycja ikona={sejf.value.otwarty ? 'unlock' : 'lock'} nazwa="Sejf" wl={jestF('sejf')} onClick={async () => { if (await wymagajSejfu()) idz({ typ: 'notatki', filtr: { rodzaj: 'sejf' } }); }}
          onContextMenu={e => sejf.value.otwarty && pokazMenu(e, [{ nazwa: 'Zamknij sejf', ikona: 'lock', fn: () => sprobuj(async () => { await K.sejf.zamknij(); sejf.value = { jest: true, otwarty: false }; if (notatki.value.get(otwarta.value)?.sejf) otwarta.value = null; }) }])} />
        <div class="bok-naglowek"><span>Foldery</span><Guzik ikona="plus" nazwa="Nowy folder" s={15} onClick={async () => { const n = await pytaj({ tytul: 'Nowy folder', pole: 'tekst', podpowiedz: 'Nazwa folderu', tak: 'Utwórz' }); if (n) dodajFolder(null, n.trim()); }} /></div>
        {foldery.value.filter(f => !f.rodzic).sort((a, b) => a.kolejnosc - b.kolejnosc).map(f => <Folder f={f} g={0} key={f.id} />)}
        {foldery.value.length > 0 && <Pozycja ikona="inbox" nazwa="Bez folderu" wl={jestF('bezfolderu')} upusc={{ notatki: l => l.forEach(id => zmien(id, { folder: null })) }} onClick={() => idz({ typ: 'notatki', filtr: { rodzaj: 'bezfolderu' } })} />}
        {tagi.value.length > 0 && (
          <>
            <div class="bok-naglowek"><button type="button" aria-expanded={tagiRozwiniete.value} onClick={() => { tagiRozwiniete.value = !tagiRozwiniete.value; }}>Tagi</button></div>
            {tagiRozwiniete.value && <div class="bok-tagi">{tagi.value.slice(0, 40).map(x => <button type="button" key={x.nazwa} class={jestF('tag', x.nazwa) ? 'wl' : ''} onClick={() => idz({ typ: 'notatki', filtr: { rodzaj: 'tag', id: x.nazwa } })}>#{x.nazwa}</button>)}</div>}
          </>
        )}
      </div>
      <div class="bok-dol">
        <Pozycja ikona="archive" nazwa="Archiwum" wl={jestF('archiwum')} upusc={{ notatki: l => l.forEach(id => zmien(id, { archiwum: true })) }} onClick={() => idz({ typ: 'notatki', filtr: { rodzaj: 'archiwum' } })} />
        <Pozycja ikona="trash" nazwa="Kosz" liczba={wKoszu} wl={jestF('kosz')} upusc={{ notatki: l => l.forEach(id => zmien(id, { usunieto: Date.now() })) }} onClick={() => idz({ typ: 'notatki', filtr: { rodzaj: 'kosz' } })} />
        <Pozycja ikona="settings" nazwa="Ustawienia" onClick={() => { okienko.value = { typ: 'ustawienia' }; }} />
      </div>
    </nav>
  );
}
