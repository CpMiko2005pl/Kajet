import { useEffect, useState } from 'preact/hooks';
import { signal } from '@preact/signals';
import { TextSelection } from '@tiptap/pm/state';
import { K, aktywne, otworz, notatki, przyjmij, sprobuj, toast, zapiszTeraz } from '../stan.js';
import { puls } from './pasek.jsx';
import { I } from '../ikony.jsx';
import { kiedy, ile, dataSlownie, iso, godzina } from '../daty.js';
import { pytaj, Wybor } from '../skladniki.jsx';

const zakladka = signal('spis');

function Spis({ editor }) {
  puls.value;
  const w = [];
  if (editor && !editor.isDestroyed) editor.state.doc.descendants((n, pos) => { if (n.type.name === 'heading' && n.textContent.trim()) w.push({ pos, t: n.textContent, p: n.attrs.level }); return !n.isTextblock; });
  if (!w.length) return <p class="panel-pusto">Dodaj nagłówki, a tu pojawi się spis treści.</p>;
  const min = Math.min(...w.map(x => x.p));
  const kursor = editor.state.selection.from;
  const teraz = w.findLast(x => x.pos <= kursor);
  const idz = pos => { editor.view.dispatch(editor.state.tr.setSelection(TextSelection.near(editor.state.doc.resolve(pos + 1)))); editor.view.focus(); editor.view.nodeDOM(pos)?.scrollIntoView({ block: 'start', behavior: 'smooth' }); };
  return <nav class="spis" aria-label="Spis treści">{w.map(x => <button type="button" key={x.pos} class={x === teraz ? 'wl' : ''} style={{ paddingLeft: 10 + (x.p - min) * 14 + 'px' }} onClick={() => idz(x.pos)}>{x.t}</button>)}</nav>;
}

const Odsylacz = ({ n }) => <button type="button" class="odsylacz" onClick={() => otworz(n.id)}><span>{n.ikona || <I n="file" s={15} />}</span><span>{n.tytul || 'Bez tytułu'}</span></button>;
function Powiazania({ n }) {
  const do_ = aktywne.value.filter(x => x.id !== n.id && (x.linki || []).includes(n.id));
  const z = [...new Set(n.linki || [])].map(id => notatki.value.get(id)).filter(x => x && !x.usunieto);
  const nazwa = (n.tytul || '').trim().toLowerCase();
  const wzmianki = nazwa.length < 4 ? [] : aktywne.value.filter(x => x.id !== n.id && !do_.includes(x) && (x.tekst || '').toLowerCase().includes(nazwa)).slice(0, 8);
  if (!do_.length && !z.length && !wzmianki.length) return <p class="panel-pusto">Wpisz [[ i wybierz notatkę, żeby je połączyć. Powiązania zobaczysz z obu stron.</p>;
  return (
    <>
      {do_.length > 0 && <section><h4>Prowadzą tutaj</h4>{do_.map(x => <Odsylacz n={x} key={x.id} />)}</section>}
      {z.length > 0 && <section><h4>Linki z tej notatki</h4>{z.map(x => <Odsylacz n={x} key={x.id} />)}</section>}
      {wzmianki.length > 0 && <section><h4>Wspominają o niej bez linku</h4>{wzmianki.map(x => <Odsylacz n={x} key={x.id} />)}</section>}
    </>
  );
}

function Historia({ n, odswiezTresc }) {
  const [l, ustaw] = useState(null);
  useEffect(() => { sprobuj(() => K.historia.lista(n.id)).then(x => ustaw(x || [])); }, [n.id, n.zmieniono]);
  if (n.sejf) return <p class="panel-pusto">Notatki w sejfie nie mają historii, bo jej wersje musiałyby leżeć poza nim.</p>;
  if (!l) return null;
  if (!l.length) return <p class="panel-pusto">Kajet sam zapamiętuje wcześniejsze wersje. Pierwsza pojawi się po kilku zmianach.</p>;
  const przywroc = async x => {
    if (!(await pytaj({ tytul: 'Przywrócić tę wersję?', tekst: `Z ${dataSlownie(iso(new Date(x.czas)))}, ${godzina(x.czas)}. Obecna treść też trafi do historii, więc można do niej wrócić.`, tak: 'Przywróć' }))) return;
    await zapiszTeraz();
    const m = await sprobuj(() => K.historia.przywroc(n.id, x.czas), 'Nie przywrócono');
    if (m) { przyjmij(m); odswiezTresc(); toast('Przywrócono wcześniejszą wersję'); }
  };
  return l.map(x => (
    <button type="button" class="wersja" key={x.czas} onClick={() => przywroc(x)}>
      <b>{kiedy(x.czas)}</b><small>{ile(x.slowa, 'słowo', 'słowa', 'słów')}</small><span>{x.tekst || 'Pusta notatka'}</span>
    </button>
  ));
}

function Informacje({ n }) {
  const znaki = (n.tekst || '').length;
  const w = [['Utworzono', dataSlownie(iso(new Date(n.utworzono))) + ', ' + godzina(n.utworzono)], ['Zmieniono', kiedy(n.zmieniono)], ['Słowa', (n.slowa || 0).toLocaleString('pl')], ['Znaki', znaki.toLocaleString('pl')],
    ['Czas czytania', (n.slowa || 0) < 200 ? 'poniżej minuty' : 'około ' + Math.round(n.slowa / 200) + ' min'], ['Zadania', n.zadania?.length ? `${n.zadania.filter(z => z.zrobione).length} z ${n.zadania.length}` : 'brak'], ['Fiszki', n.fiszki?.length || 'brak']];
  return <dl class="dane">{w.map(([a, b]) => <div key={a}><dt>{a}</dt><dd>{b}</dd></div>)}</dl>;
}

export function PanelBoczny({ n, editor, odswiezTresc }) {
  const z = zakladka.value;
  return (
    <aside class="panel" aria-label="Szczegóły notatki">
      <Wybor nazwa="Panel" wartosc={z} zmien={x => { zakladka.value = x; }} opcje={[['spis', 'Spis'], ['linki', 'Linki'], ['historia', 'Historia'], ['dane', 'Dane']]} />
      <div class="panel-srodek">
        {z === 'spis' && <Spis editor={editor} />}
        {z === 'linki' && <Powiazania n={n} />}
        {z === 'historia' && <Historia n={n} odswiezTresc={odswiezTresc} />}
        {z === 'dane' && <Informacje n={n} />}
      </div>
    </aside>
  );
}
