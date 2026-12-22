// Pasek formatowania nad kartką, pasek tabeli i dymek linku.
import { signal } from '@preact/signals';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { Guzik, pytaj } from '../skladniki.jsx';
import { I } from '../ikony.jsx';
import { K, pokazMenu, ustawienia, sprobuj } from '../stan.js';
import { BLOKI, wstawPliki, wstawRysunek, wstawWzor } from './podpowiedzi.jsx';
import { nagrywaj } from './nagrywanie.jsx';

// Rośnie przy każdej zmianie zaznaczenia; komponenty czytają stan prosto z edytora.
export const puls = signal(0);

export const KOLORY = [['Domyślny', ''], ['Szary', '#7a8296'], ['Czerwony', '#cf3f52'], ['Pomarańczowy', '#c2650d'], ['Zielony', '#1f8a62'], ['Niebieski', '#2f6fd6'], ['Fioletowy', '#8a4cc7'], ['Różowy', '#c2418c']];
export const ZAKRESLACZE = [['Żółty', '#ffe56b'], ['Zielony', '#b4efb0'], ['Niebieski', '#aee0ff'], ['Różowy', '#ffc2dd'], ['Pomarańczowy', '#ffd3a1'], ['Fioletowy', '#dcc8ff']];

const paleta = (lista, teraz, wybierz) => zamknij => (
  <div class="paleta-kolorow">{lista.map(([nazwa, k]) => (
    <button type="button" key={nazwa} title={nazwa} aria-label={nazwa} class={k === (teraz || '') ? 'wl' : ''} style={{ '--k': k || 'var(--tekst)' }} onClick={() => { zamknij(); wybierz(k); }} />
  ))}</div>
);

export async function edytujLink(editor) {
  const url = editor.getAttributes('link').href || '';
  const w = await pytaj({ tytul: url ? 'Zmień link' : 'Dodaj link', pole: 'tekst', wartosc: url, podpowiedz: 'https://…', mozePuste: !!url, tak: url ? 'Zmień' : 'Dodaj' });
  if (w === null || editor.isDestroyed) return;
  const c = editor.chain().focus().extendMarkRange('link');
  if (!w.trim()) return c.unsetLink().run();
  const href = /^(https?:|mailto:)/i.test(w.trim()) ? w.trim() : /^[^\s@]+@[^\s@]+\.\w+$/.test(w.trim()) ? 'mailto:' + w.trim() : 'https://' + w.trim().replace(/^\w+:(\/\/)?/, '');
  if (editor.state.selection.empty && !url) c.insertContent({ type: 'text', text: w.trim(), marks: [{ type: 'link', attrs: { href } }] }).run();
  else c.setLink({ href }).run();
}

export function Pasek({ editor, wiecej }) {
  puls.value;
  if (!editor || editor.isDestroyed) return <div class="pasek" />;
  const a = (n, at) => editor.isActive(n, at);
  const c = () => editor.chain().focus();
  const styl = a('heading', { level: 1 }) ? 'Nagłówek duży' : a('heading', { level: 2 }) ? 'Nagłówek średni' : a('heading') ? 'Nagłówek mały' : a('codeBlock') ? 'Kod' : 'Tekst';
  const trzymaj = e => e.preventDefault(); // klik w pasek nie zabiera kursora z tekstu
  const kolor = editor.getAttributes('textStyle').color;
  const ctrl = K.platforma === 'darwin' ? '⌘' : 'Ctrl+';
  return (
    <div class="pasek" role="toolbar" aria-label="Formatowanie" onMouseDown={trzymaj}>
      <button type="button" class="guzik pasek-styl" aria-haspopup="menu" onClick={e => pokazMenu(e, BLOKI.map(b => ({ nazwa: b.nazwa, ikona: b.ikona, skrot: b.skrot, zazn: b.nazwa === styl, fn: () => b.fn(c()).run() })), { przy: e.currentTarget })}>{styl}<I n="down" s={14} /></button>
      <i />
      <Guzik ikona="bold" nazwa={`Pogrubienie (${ctrl}B)`} wl={a('bold')} s={17} onClick={() => c().toggleBold().run()} />
      <Guzik ikona="italic" nazwa={`Kursywa (${ctrl}I)`} wl={a('italic')} s={17} onClick={() => c().toggleItalic().run()} />
      <Guzik ikona="underline" nazwa={`Podkreślenie (${ctrl}U)`} wl={a('underline')} s={17} onClick={() => c().toggleUnderline().run()} />
      <Guzik ikona="strike" nazwa={`Przekreślenie (${ctrl}Shift+S)`} wl={a('strike')} s={17} klasa="chowaj2" onClick={() => c().toggleStrike().run()} />
      <Guzik ikona="highlighter" nazwa="Zakreślacz" wl={a('highlight')} s={17} aria-haspopup="menu" onClick={e => pokazMenu(e, [
        { wlasne: paleta(ZAKRESLACZE, editor.getAttributes('highlight').color, k => c().setHighlight({ color: k }).run()) },
        { nazwa: 'Bez zakreślenia', ikona: 'clear', fn: () => c().unsetHighlight().run() }], { przy: e.currentTarget })} />
      <Guzik ikona="palette" nazwa="Kolor tekstu" s={17} style={kolor ? { color: kolor } : null} aria-haspopup="menu" onClick={e => pokazMenu(e, [{ wlasne: paleta(KOLORY, kolor, k => (k ? c().setColor(k) : c().unsetColor()).run()) }], { przy: e.currentTarget })} />
      <Guzik ikona="link" nazwa={`Link (${ctrl}Shift+K)`} wl={a('link')} s={17} onClick={() => edytujLink(editor)} />
      <i class="chowaj1" />
      <Guzik ikona="ul" nazwa="Lista" wl={a('bulletList')} s={17} klasa="chowaj1" onClick={() => c().toggleBulletList().run()} />
      <Guzik ikona="ol" nazwa="Lista numerowana" wl={a('orderedList')} s={17} klasa="chowaj1" onClick={() => c().toggleOrderedList().run()} />
      <Guzik ikona="tasks" nazwa="Zadania" wl={a('taskList')} s={17} onClick={() => c().toggleTaskList().run()} />
      <i class="chowaj2" />
      <Guzik ikona="image" nazwa="Wstaw obraz" s={17} klasa="chowaj2" onClick={() => wstawPliki(editor, 'obraz')} />
      <Guzik ikona="table" nazwa="Wstaw tabelę" s={17} klasa="chowaj2" onClick={() => c().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()} />
      <Guzik ikona="pencil" nazwa="Rysunek" s={17} klasa="chowaj2" onClick={() => wstawRysunek(editor)} />
      <Guzik ikona="mic" nazwa="Nagraj głos" s={17} klasa="chowaj2" onClick={() => nagrywaj(editor)} />
      <Guzik ikona="plus" nazwa="Wstaw i więcej" s={17} aria-haspopup="menu" onClick={e => pokazMenu(e, [
        { nazwa: 'Obraz', ikona: 'image', fn: () => wstawPliki(editor, 'obraz') },
        { nazwa: 'Plik', ikona: 'clip', fn: () => wstawPliki(editor, 'plik') },
        { nazwa: 'Rysunek', ikona: 'pencil', fn: () => wstawRysunek(editor) },
        { nazwa: 'Nagranie głosu', ikona: 'mic', fn: () => nagrywaj(editor) },
        { nazwa: 'Tabela', ikona: 'table', fn: () => c().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run() },
        { nazwa: 'Ramka', ikona: 'info', fn: () => c().ustawRamke('info').run() },
        { nazwa: 'Zwijana sekcja', ikona: 'toggle', fn: () => c().setDetails().run() },
        { nazwa: 'Kod', ikona: 'code', fn: () => c().toggleCodeBlock().run() },
        { nazwa: 'Wzór', ikona: 'sigma', fn: () => wstawWzor(editor, true) },
        { nazwa: 'Linia', ikona: 'minus', fn: () => c().setHorizontalRule().run() }, '-',
        { nazwa: 'Wyrównanie', ikona: 'alignLeft', pod: [['left', 'Do lewej', 'alignLeft'], ['center', 'Na środku', 'alignCenter'], ['right', 'Do prawej', 'alignRight']].map(([w, nazwa, ikona]) => ({ nazwa, ikona, zazn: a({ textAlign: w }), fn: () => c().setTextAlign(w).run() })) },
        { nazwa: 'Indeks górny', ikona: 'sup', zazn: a('superscript'), fn: () => c().toggleSuperscript().run() },
        { nazwa: 'Indeks dolny', ikona: 'sub', zazn: a('subscript'), fn: () => c().toggleSubscript().run() },
        { nazwa: 'Kod w tekście', ikona: 'code', zazn: a('code'), fn: () => c().toggleCode().run() },
        { nazwa: 'Wyczyść formatowanie', ikona: 'clear', fn: () => c().unsetAllMarks().clearNodes().run() },
      ], { przy: e.currentTarget })} />
      <span class="odstep" />
      <Guzik ikona="undo" nazwa={`Cofnij (${ctrl}Z)`} s={17} disabled={!editor.can().undo()} onClick={() => c().undo().run()} />
      <Guzik ikona="redo" nazwa={`Ponów (${ctrl}Y)`} s={17} disabled={!editor.can().redo()} onClick={() => c().redo().run()} />
      {wiecej}
    </div>
  );
}

function przyklej(el, r) {
  const h = el.offsetHeight, w = el.offsetWidth;
  el.style.left = Math.max(8, Math.min(r.left, innerWidth - w - 12)) + 'px';
  el.style.top = (r.top - h - 8 > 90 ? r.top - h - 8 : r.bottom + 8) + 'px';
}

export function Dymki({ editor }) {
  puls.value;
  const el = useRef();
  const [przewiniecie, odswiez] = useState(0);
  useEffect(() => { const f = () => odswiez(n => n + 1); addEventListener('scroll', f, true); addEventListener('resize', f); return () => { removeEventListener('scroll', f, true); removeEventListener('resize', f); }; }, []);
  const ma = editor && !editor.isDestroyed && editor.isFocused;
  const link = ma && editor.isActive('link') && editor.state.selection.empty;
  const tabela = ma && !link && editor.isActive('table');
  useLayoutEffect(() => {
    if (!el.current) return;
    const { view, state } = editor;
    if (link) { const p = view.coordsAtPos(state.selection.from); przyklej(el.current, p); } else {
      const t = view.domAtPos(state.selection.from).node;
      const tab = (t.nodeType === 1 ? t : t.parentElement)?.closest('table');
      if (tab) { const r = tab.getBoundingClientRect(); przyklej(el.current, { left: r.left, top: Math.max(r.top, 130), bottom: r.bottom }); }
    }
  });
  if (!link && !tabela) return null;
  const trzymaj = e => e.preventDefault();
  if (link) {
    const { href } = editor.getAttributes('link');
    return (
      <div class="dymek" ref={el} onMouseDown={trzymaj}>
        <button type="button" class="dymek-url" onClick={() => sprobuj(() => K.otworzLink(href), 'Nie udało się otworzyć linku')} title={href}>{href.replace(/^https?:\/\/(www\.)?|^mailto:/, '')}<I n="external" s={14} /></button>
        <Guzik ikona="pencil" nazwa="Zmień link" s={15} onClick={() => edytujLink(editor)} />
        <Guzik ikona="unlink" nazwa="Usuń link" s={15} onClick={() => editor.chain().focus().extendMarkRange('link').unsetLink().run()} />
      </div>
    );
  }
  const c = () => editor.chain().focus();
  return (
    <div class="dymek" ref={el} onMouseDown={trzymaj} role="toolbar" aria-label="Tabela">
      <Guzik ikona="rows2" nazwa="Dodaj wiersz poniżej" s={16} onClick={() => c().addRowAfter().run()}>Wiersz</Guzik>
      <Guzik ikona="cols" nazwa="Dodaj kolumnę po prawej" s={16} onClick={() => c().addColumnAfter().run()}>Kolumna</Guzik>
      <Guzik ikona="more" nazwa="Więcej o tabeli" s={16} onClick={e => pokazMenu(e, [
        { nazwa: 'Wiersz powyżej', ikona: 'up', fn: () => c().addRowBefore().run() },
        { nazwa: 'Kolumna po lewej', ikona: 'back', fn: () => c().addColumnBefore().run() },
        { nazwa: 'Wiersz nagłówka', ikona: 'h1', fn: () => c().toggleHeaderRow().run() },
        { nazwa: 'Kolumna nagłówka', ikona: 'h2', fn: () => c().toggleHeaderColumn().run() },
        { nazwa: 'Scal lub podziel komórki', ikona: 'table', fn: () => c().mergeOrSplit().run() }, '-',
        { nazwa: 'Usuń wiersz', ikona: 'trash', fn: () => c().deleteRow().run() },
        { nazwa: 'Usuń kolumnę', ikona: 'trash', fn: () => c().deleteColumn().run() },
        { nazwa: 'Usuń tabelę', ikona: 'trash', zla: true, fn: () => c().deleteTable().run() },
      ], { przy: e.currentTarget })} />
    </div>
  );
}
