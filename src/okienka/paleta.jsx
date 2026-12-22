import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import {
  K, aktywne, foldery, tagi, szukajW, otworz, otwarta, notatki, okienko, nowaNotatka, otworzDziennik, ustaw, ciemny, sejf, sprobuj, toast, zapiszTeraz, folder, dodajFolder,
} from '../stan.js';
import { norm } from '../../wspolne/doc.js';
import { I } from '../ikony.jsx';
import { Modal, pytaj, zamknijOkienko } from '../skladniki.jsx';
import { kiedy } from '../daty.js';
import { idz } from '../bok.jsx';
import { wymagajSejfu } from '../menu-notatki.js';
import { importuj, eksportuj, drukuj } from '../wymiana.js';
import { SZABLONY } from '../szablony.js';

// Bez ogonków, ale tej samej długości co oryginał, żeby pozycje trafień się zgadzały.
const plaski = s => [...s].map(z => { const p = z.normalize('NFD')[0].toLowerCase(); return (p === 'ł' ? 'l' : p).slice(0, 1).padEnd(z.length); }).join('');

function Trafienie({ tekst, slowa }) {
  const p = plaski(tekst), zakresy = [];
  for (const s of slowa) for (let i = p.indexOf(s); i >= 0; i = p.indexOf(s, i + s.length)) zakresy.push([i, i + s.length]);
  zakresy.sort((a, b) => a[0] - b[0]);
  const w = [];
  let od = 0;
  for (const [a, b] of zakresy) { if (b <= od) continue; const x = Math.max(a, od); if (x > od) w.push(tekst.slice(od, x)); w.push(<mark key={x}>{tekst.slice(x, b)}</mark>); od = b; }
  w.push(tekst.slice(od));
  return <>{w}</>;
}
function fragment(tekst, slowa) {
  if (!tekst) return { tekst: '', fraza: '' };
  const t = tekst.replace(/\s/g, ' '), p = plaski(t);
  const calosc = slowa.join(' ');
  const fraza = p.includes(calosc) ? calosc : slowa.find(s => p.includes(s)) || '';
  const i = fraza ? p.indexOf(fraza) : 0;
  let a = Math.max(0, i - 36);
  if (a > 0) { const s = t.indexOf(' ', a); if (s >= 0 && s < i) a = s + 1; }
  return { tekst: (a > 0 ? '…' : '') + t.slice(a, a + 130) + (a + 130 < t.length ? '…' : ''), fraza: fraza && t.slice(i, i + fraza.length) };
}

const WIDOKI = [['dzis', 'sun', 'Dziś'], ['notatki', 'notes', 'Notatki'], ['zadania', 'checks', 'Zadania'], ['kalendarz', 'calendar', 'Kalendarz'], ['fiszki', 'layers', 'Fiszki'], ['mapa', 'mapa', 'Mapa']];
function polecenia() {
  const n = notatki.value.get(otwarta.value);
  const moge = n && !n.zamkniete && !n.usunieto;
  const okno = (typ, d = {}) => () => { okienko.value = { typ, ...d }; };
  const zEksportem = f => async () => { await zapiszTeraz(); eksportuj(n.id, f); };
  return [
    { nazwa: 'Nowa notatka', ikona: 'plus', skrot: 'Ctrl+N', glowne: true, slowa: 'dodaj utworz', fn: () => nowaNotatka() },
    { nazwa: 'Nowa notatka z szablonu', ikona: 'files', skrot: 'Ctrl+Shift+N', glowne: true, slowa: 'wzor lekcja spotkanie', fn: okno('szablony') },
    { nazwa: 'Dzisiejszy dziennik', ikona: 'notePen', skrot: 'Ctrl+D', glowne: true, slowa: 'pamietnik dzis', fn: () => otworzDziennik() },
    ...WIDOKI.map(([typ, ikona, nazwa], i) => ({ nazwa: `Przejdź do: ${nazwa}`, ikona, skrot: `Ctrl+${i + 1}`, slowa: 'widok otworz', fn: () => idz(typ === 'notatki' ? { typ, filtr: { rodzaj: 'wszystkie' } } : { typ }) })),
    n && !n.usunieto && { nazwa: 'Przypomnienie o tej notatce', ikona: 'bell', slowa: 'alarm powiadomienie', fn: okno('przypomnienie', { id: n.id }) },
    moge && { nazwa: 'Zapisz tę notatkę jako PDF', ikona: 'download', slowa: 'eksport pobierz', fn: zEksportem('pdf') },
    moge && { nazwa: 'Zapisz tę notatkę jako dokument Word', ikona: 'download', slowa: 'eksport docx', fn: zEksportem('docx') },
    moge && { nazwa: 'Zapisz tę notatkę jako Markdown', ikona: 'download', slowa: 'eksport md', fn: zEksportem('md') },
    moge && { nazwa: 'Drukuj tę notatkę', ikona: 'printer', skrot: 'Ctrl+P', slowa: 'wydruk', fn: async () => { await zapiszTeraz(); drukuj(n.id); } },
    { nazwa: 'Nowy folder', ikona: 'folderPlus', slowa: 'dodaj katalog', fn: async () => { const f = await pytaj({ tytul: 'Nowy folder', pole: 'tekst', podpowiedz: 'Nazwa folderu', tak: 'Utwórz' }); if (f) idz({ typ: 'notatki', filtr: { rodzaj: 'folder', id: dodajFolder(null, f.trim()).id } }); } },
    { nazwa: ciemny.value ? 'Włącz jasny motyw' : 'Włącz ciemny motyw', ikona: ciemny.value ? 'sun' : 'moon', glowne: true, slowa: 'wyglad noc dzien', fn: () => ustaw({ motyw: ciemny.value ? 'jasny' : 'ciemny' }) },
    sejf.value.otwarty
      ? { nazwa: 'Zablokuj sejf', ikona: 'lock', slowa: 'zamknij haslo', fn: () => sprobuj(async () => { await K.sejf.zamknij(); sejf.value = { jest: true, otwarty: false }; if (notatki.value.get(otwarta.value)?.sejf) otwarta.value = null; toast('Sejf jest zablokowany'); }) }
      : { nazwa: sejf.value.jest ? 'Otwórz sejf' : 'Załóż sejf', ikona: 'unlock', slowa: 'odblokuj haslo szyfrowanie', fn: async () => { if (await wymagajSejfu()) idz({ typ: 'notatki', filtr: { rodzaj: 'sejf' } }); } },
    { nazwa: 'Importuj notatki', ikona: 'upload', slowa: 'markdown html txt wczytaj obsidian notion', fn: () => importuj() },
    { nazwa: 'Zrób kopię zapasową', ikona: 'drive', slowa: 'backup zip', fn: () => sprobuj(async () => { await zapiszTeraz(); await K.kopie.zrob(); toast('Kopia zapasowa jest gotowa'); }, 'Nie udało się zrobić kopii') },
    { nazwa: 'Ustawienia', ikona: 'settings', skrot: 'Ctrl+,', glowne: true, slowa: 'opcje preferencje', fn: okno('ustawienia') },
    { nazwa: 'Skróty klawiszowe', ikona: 'keyboard', slowa: 'klawiatura pomoc', fn: okno('ustawienia', { zakladka: 'skroty' }) },
  ].filter(Boolean);
}
const pasujePolecenie = (p, slowa) => { const n = norm(p.nazwa + ' ' + (p.slowa || '')).split(/[\s:]+/); return slowa.every(s => n.some(x => x.startsWith(s))); };

export default function Paleta() {
  const [q, ustawQ] = useState('');
  const [i, ustawI] = useState(0);
  const lista = useRef();
  const zKlawiatury = useRef(false);
  const slowa = norm(q).split(/\s+/).filter(Boolean);
  const notatka = n => {
    const f = folder(n.folder);
    const zTekstu = slowa.length > 0 && !slowa.every(s => norm(n.tytul || '').includes(s));
    const fr = fragment(n.tekst, slowa);
    return { klucz: 'n' + n.id, ikona: n.sejf ? 'lock' : 'file', emoji: n.zamkniete ? '' : n.ikona, nazwa: n.tytul || 'Bez tytułu', opis: slowa.length ? fr.tekst : '', koniec: f?.nazwa || kiedy(n.zmieniono), fn: () => otworz(n.id, { fraza: zTekstu ? fr.fraza : '' }) };
  };
  const grupy = useMemo(() => {
    const pol = polecenia().map(p => ({ ...p, klucz: 'p' + p.nazwa }));
    const w = [];
    if (!slowa.length) {
      w.push(['Ostatnio zmieniane', [...aktywne.value].sort((a, b) => b.zmieniono - a.zmieniono).slice(0, 6).map(notatka)]);
      w.push(['Polecenia', pol.filter(p => p.glowne)]);
    } else {
      w.push(['Notatki', szukajW(aktywne.value, q).slice(0, 8).map(notatka)]);
      const tag = slowa.map(s => s.replace(/^#/, ''));
      w.push(['Foldery', foldery.value.filter(f => slowa.every(s => norm(f.nazwa).includes(s))).slice(0, 4).map(f => ({ klucz: 'f' + f.id, ikona: 'folder', emoji: f.ikona, nazwa: f.nazwa, fn: () => idz({ typ: 'notatki', filtr: { rodzaj: 'folder', id: f.id } }) }))]);
      w.push(['Tagi', tagi.value.filter(t => tag.every(s => s && norm(t.nazwa).includes(s))).slice(0, 4).map(t => ({ klucz: 't' + t.nazwa, ikona: 'hash', nazwa: t.nazwa, koniec: String(t.liczba), fn: () => idz({ typ: 'notatki', filtr: { rodzaj: 'tag', id: t.nazwa } }) }))]);
      w.push(['Polecenia', pol.filter(p => pasujePolecenie(p, slowa)).slice(0, 5)]);
      w.push(['Szablony', SZABLONY.filter(s => slowa.every(x => norm(s.nazwa).split(/\s+/).some(y => y.startsWith(x)))).slice(0, 2).map(s => ({ klucz: 's' + s.id, ikona: 'files', nazwa: `Nowa z szablonu: ${s.nazwa}`, fn: () => nowaNotatka({ tytul: s.tytul(), ikona: s.ikona, doc: s.doc() }) }))]);
      w.push(['Nowa', [{ klucz: 'nowa', ikona: 'plus', nazwa: `Utwórz notatkę „${q.trim()}”`, bezTrafien: true, fn: () => nowaNotatka({ tytul: q.trim() }) }]]);
    }
    return w.filter(g => g[1].length);
  }, [q, aktywne.value, foldery.value]);
  const plasko = grupy.flatMap(g => g[1]);
  const teraz = Math.min(i, plasko.length - 1);
  useEffect(() => { if (zKlawiatury.current) { zKlawiatury.current = false; lista.current.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' }); } }, [teraz]);
  const uruchom = p => { if (!p) return; zamknijOkienko(); p.fn(); };
  const klawisz = e => {
    const n = plasko.length;
    const nowe = { ArrowDown: (teraz + 1) % n, ArrowUp: (teraz - 1 + n) % n, PageDown: Math.min(n - 1, teraz + 6), PageUp: Math.max(0, teraz - 6) }[e.key];
    if (nowe !== undefined) { e.preventDefault(); zKlawiatury.current = true; ustawI(nowe); } else if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); uruchom(plasko[teraz]); }
  };
  let nr = -1;
  return (
    <Modal tytul="Szukaj notatek i poleceń" klasa="okno-paleta" bezNaglowka>
      <div class="paleta-pole">
        <I n="search" s={19} />
        <input data-fokus type="text" role="combobox" aria-expanded="true" aria-controls="paleta-lista" aria-autocomplete="list" aria-activedescendant={'paleta-' + teraz} aria-label="Szukaj notatek i poleceń"
          placeholder="Szukaj notatek, folderów, tagów i poleceń" autocomplete="off" spellcheck={false} value={q} onInput={e => { ustawQ(e.target.value); ustawI(0); lista.current.scrollTop = 0; }} onKeyDown={klawisz} />
        <kbd>Esc</kbd>
      </div>
      <div class="paleta-lista" id="paleta-lista" role="listbox" aria-label="Wyniki" ref={lista}>
        {grupy.map(([nazwa, pozycje]) => (
          <div role="group" aria-label={nazwa} key={nazwa}>
            {nazwa !== 'Nowa' && <div class="menu-naglowek" aria-hidden="true">{nazwa}</div>}
            {pozycje.map(p => {
              const k = ++nr;
              return (
                <div role="option" id={'paleta-' + k} aria-selected={k === teraz} class={'paleta-poz' + (k === teraz ? ' wl' : '')} key={p.klucz} onMouseMove={() => { if (k !== teraz) ustawI(k); }} onMouseDown={e => e.preventDefault()} onClick={() => uruchom(p)}>
                  <span class="menu-ik">{p.emoji || <I n={p.ikona} s={17} />}</span>
                  <span class="paleta-tekst"><b>{p.bezTrafien ? p.nazwa : <Trafienie tekst={p.nazwa} slowa={slowa} />}</b>{p.opis && <small><Trafienie tekst={p.opis} slowa={slowa} /></small>}</span>
                  {p.koniec && <small class="paleta-koniec">{p.koniec}</small>}
                  {p.skrot && <kbd>{K.platforma === 'darwin' ? p.skrot.replace('Ctrl', '⌘') : p.skrot}</kbd>}
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </Modal>
  );
}
