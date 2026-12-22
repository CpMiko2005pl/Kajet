import { useEffect, useRef, useState } from 'preact/hooks';
import {
  lista, widok, szukane, otwarta, otworz, ustawienia, ustaw, folder, zaznaczone, pokazMenu, nowaNotatka, doKosza, usunNaZawsze, zmien, notatki, tagiNotatki, igla,
} from './stan.js';
import { norm } from '../wspolne/doc.js';
import { I } from './ikony.jsx';
import { Guzik, Pusto, pytaj } from './skladniki.jsx';
import { kiedy, ile, terminSlownie } from './daty.js';
import { menuNotatki, pozycjeFolderow } from './menu-notatki.js';

const NAZWY = { wszystkie: 'Notatki', ulubione: 'Ulubione', archiwum: 'Archiwum', kosz: 'Kosz', bezfolderu: 'Bez folderu', dziennik: 'Dziennik', sejf: 'Sejf' };
const PUSTO = {
  wszystkie: ['notes', 'Tu będą Twoje notatki', 'Zacznij od pierwszej: Ctrl+N.'], ulubione: ['star', 'Brak ulubionych', 'Gwiazdka przy notatce dodaje ją tutaj.'],
  archiwum: ['archive', 'Archiwum jest puste', 'Odkładaj tu notatki, których nie chcesz widzieć na co dzień.'], kosz: ['trash', 'Kosz jest pusty', 'Usunięte notatki czekają tutaj, aż opróżnisz kosz.'],
  sejf: ['lock', 'Sejf jest pusty', 'W menu notatki wybierz „Włóż do sejfu”.'], folder: ['folder', 'Pusty folder', 'Dodaj notatkę albo przeciągnij ją tutaj z listy.'],
  tag: ['hash', 'Brak notatek z tym tagiem', 'Wpisz #tag w treści notatki.'], bezfolderu: ['inbox', 'Wszystko poukładane', 'Każda notatka ma swój folder.'],
};

function Fragment_({ n, q }) {
  const ludzkie = s => s.replace(/\b\d{4}-\d\d-\d\d\b/g, d => terminSlownie(d));
  const t = n.zamkniete ? 'Zaszyfrowana. Otwórz sejf, żeby przeczytać.' : n.tekst || '';
  if (!q || n.zamkniete) return <p>{ludzkie(t.slice(0, 170)) || 'Pusta notatka'}</p>;
  const slowo = norm(q).split(/\s+/)[0];
  const i = igla(n).tekst.indexOf(slowo);
  if (i < 0) return <p>{ludzkie(t.slice(0, 170))}</p>;
  const od = Math.max(0, i - 40);
  return <p>{od > 0 && '…'}{t.slice(od, i)}<mark>{t.slice(i, i + slowo.length)}</mark>{t.slice(i + slowo.length, od + 160)}</p>;
}

export function Lista() {
  const l = lista.value, w = widok.value, f = w.filtr || { rodzaj: 'wszystkie' }, u = ustawienia.value, q = szukane.value;
  const pole = useRef(), box = useRef();
  const zazn = zaznaczone.value;
  // rysujemy tyle, ile widać, i dokładamy przy przewijaniu; inaczej każda litera w filtrze buduje setki wpisów
  const [ile0, ustawIle] = useState(60);
  useEffect(() => { ustawIle(60); if (box.current) box.current.scrollTop = 0; }, [widok.value, q]);
  const przewin = e => { const b = e.currentTarget; if (ile0 < l.length && b.scrollHeight - b.scrollTop - b.clientHeight < 900) ustawIle(ile0 + 60); };
  const nazwa = f.rodzaj === 'folder' ? folder(f.id)?.nazwa || 'Folder' : f.rodzaj === 'tag' ? '#' + f.id : NAZWY[f.rodzaj];
  useEffect(() => { box.current?.querySelector('.wl')?.scrollIntoView({ block: 'nearest' }); }, [otwarta.value]);
  const klik = (e, n) => {
    if (e.ctrlKey || e.metaKey) {
      const z = new Set(zazn.length ? zazn : otwarta.value ? [otwarta.value] : []);
      z.has(n.id) ? z.delete(n.id) : z.add(n.id);
      zaznaczone.value = [...z];
    } else if (e.shiftKey && otwarta.value) {
      const a = l.findIndex(x => x.id === otwarta.value), b = l.indexOf(n);
      zaznaczone.value = l.slice(Math.max(0, Math.min(a, b)), Math.max(a, b) + 1).map(x => x.id);
    } else otworz(n.id, { fraza: q });
  };
  const klawisz = e => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp' && e.key !== 'Delete') return;
    if (e.target.tagName === 'INPUT' && e.key === 'Delete') return;
    e.preventDefault();
    if (e.key === 'Delete') { if (otwarta.value && f.rodzaj !== 'kosz') doKosza(zazn.length ? zazn : otwarta.value); return; }
    const b = [...box.current.querySelectorAll('.wpis')];
    b[Math.max(0, Math.min(b.length - 1, b.indexOf(document.activeElement) + (e.key === 'ArrowDown' ? 1 : -1)))]?.focus();
  };
  const ciagnij = (e, n) => { const ids = zazn.includes(n.id) ? zazn : [n.id]; e.dataTransfer.setData('kajet/notatki', JSON.stringify(ids)); e.dataTransfer.effectAllowed = 'move'; };
  const menuL = (e, n) => {
    if (zazn.length < 2 || !zazn.includes(n.id)) return menuNotatki(e, n);
    return pokazMenu(e, [
      { nazwa: 'Przenieś do folderu', ikona: 'folderIn', pod: pozycjeFolderow(id => zazn.forEach(x => zmien(x, { folder: id }))) },
      { nazwa: 'Dodaj tag…', ikona: 'hash', fn: async () => { const t = (await pytaj({ tytul: 'Dodaj tag do zaznaczonych', pole: 'tekst', podpowiedz: 'nazwa' }))?.trim().replace(/^#/, '').replace(/\s+/g, '-'); if (t) zazn.forEach(x => { const m = notatki.value.get(x); if (!m.tagi.includes(t)) zmien(x, { tagi: [...m.tagi, t] }); }); } },
      '-', { nazwa: `Do kosza (${zazn.length})`, ikona: 'trash', zla: true, fn: () => doKosza(zazn) },
    ]);
  };
  const sort = [['zmieniono', 'Ostatnio zmienione'], ['utworzono', 'Najnowsze'], ['tytul', 'Alfabetycznie']];
  const pusto = PUSTO[f.rodzaj] || PUSTO.wszystkie;
  return (
    <section class="lista" aria-label="Lista notatek" onKeyDown={klawisz}>
      <header class="lista-gora"><h2 title={nazwa}>{nazwa}</h2>
        <Guzik ikona={u.widokListy === 'kafelki' ? 'rows' : 'grid'} nazwa={u.widokListy === 'kafelki' ? 'Pokaż jako listę' : 'Pokaż jako karty'} s={16} onClick={() => ustaw({ widokListy: u.widokListy === 'kafelki' ? 'lista' : 'kafelki' })} />
        <Guzik ikona="sort" nazwa="Kolejność" s={16} aria-haspopup="menu" onClick={e => pokazMenu(e, sort.map(([k, n]) => ({ nazwa: n, zazn: u.sortowanie === k, fn: () => ustaw({ sortowanie: k }) })), { przy: e.currentTarget })} />
      </header>
      <div class="lista-szukaj">
        <I n="search" s={15} />
        <input ref={pole} type="text" id="szukaj-listy" value={q} placeholder="Filtruj" aria-label={`Filtruj: ${nazwa}`} onInput={e => { szukane.value = e.target.value; }} onKeyDown={e => { if (e.key === 'Escape') { szukane.value = ''; } if (e.key === 'Enter' && l[0]) otworz(l[0].id, { fraza: q }); }} />
        {q ? <Guzik ikona="x" nazwa="Wyczyść" s={14} onClick={() => { szukane.value = ''; pole.current.focus(); }} /> : <small>{l.length || ''}</small>}
      </div>
      {f.rodzaj === 'kosz' && l.length > 0 && <button type="button" class="przycisk oproznij" onClick={async () => { if (await pytaj({ tytul: 'Opróżnić kosz?', tekst: `Usuniesz na zawsze: ${ile(l.length, 'notatkę', 'notatki', 'notatek')}. Tego nie da się cofnąć.`, tak: 'Opróżnij kosz', zla: true })) usunNaZawsze(l.map(n => n.id)); }}><I n="trash" s={15} />Opróżnij kosz</button>}
      <div class={'wpisy ' + u.widokListy} ref={box} onScroll={przewin}>
        {l.slice(0, ile0).map(n => (
          <button type="button" key={n.id} class={`wpis${n.id === otwarta.value ? ' wl' : ''}${zazn.includes(n.id) ? ' zazn' : ''}`} style={n.kolor ? { '--kolor': n.kolor } : null} data-kolor={n.kolor ? '' : undefined} draggable
            onClick={e => klik(e, n)} onContextMenu={e => menuL(e, n)} onDragStart={e => ciagnij(e, n)}>
            <span class="wpis-tytul">{n.zamkniete ? <I n="lock" s={15} /> : n.ikona && <span>{n.ikona}</span>}<b>{n.tytul || 'Bez tytułu'}</b>{n.przypieta && <I n="pin" s={13} klasa="wpis-pin" />}</span>
            <Fragment_ n={n} q={q} />
            {u.widokListy === 'kafelki' && n.obraz && !n.zamkniete && <img src={n.obraz} alt="" loading="lazy" />}
            <span class="wpis-dol"><small>{kiedy(n.zmieniono)}</small>{tagiNotatki(n).slice(0, 2).map(t => <small key={t} class="wpis-tag">#{t}</small>)}{n.zadania?.length > 0 && <small class="wpis-zad"><I n="tasks" s={12} />{n.zadania.filter(z => z.zrobione).length}/{n.zadania.length}</small>}{n.przypomnienie && <I n="bell" s={12} />}</span>
          </button>
        ))}
        {!l.length && (q ? <Pusto ikona="search" tytul="Nic nie pasuje">Sprawdź inne słowo albo poszukaj wszędzie: Ctrl+K.</Pusto> : (
          <Pusto ikona={pusto[0]} tytul={pusto[1]}>{pusto[2]}{!['kosz', 'archiwum', 'sejf'].includes(f.rodzaj) && <><br /><br /><button type="button" class="przycisk" onClick={() => nowaNotatka()}>Nowa notatka</button></>}</Pusto>
        ))}
      </div>
    </section>
  );
}
