// Menu „/”, linki [[, tagi # i terminy @ — jedna lista podpowiedzi dla wszystkich.
import { Extension } from '@tiptap/core';
import { PluginKey } from '@tiptap/pm/state';
import { Suggestion } from '@tiptap/suggestion';
import { signal } from '@preact/signals';
import { useLayoutEffect, useRef } from 'preact/hooks';
import { I } from '../ikony.jsx';
import { aktywne, tagi, szukajW, nowaNotatka, otwarta, okienko, K, sprobuj } from '../stan.js';
import { norm } from '../../wspolne/doc.js';
import { zgadnijDaty, dataSlownie, dzis, godzina } from '../daty.js';
import { nagrywaj } from './nagrywanie.jsx';

export const podpowiedz = signal(null);

export async function wstawPliki(editor, rodzaj, pos) {
  const p = await sprobuj(() => K.zalacznik.wybierz(rodzaj), 'Nie udało się dodać pliku');
  if (p?.length) wstawZalaczniki(editor, p, pos);
}
const OBRAZ = /\.(png|jpe?g|gif|webp|avif|bmp|svg)$/i;
export function wstawZalaczniki(editor, pliki, pos) {
  const w = pliki.map(p => (OBRAZ.test(p.nazwa) ? { type: 'obraz', attrs: { src: p.src } } : { type: 'plik', attrs: { src: p.src, nazwa: p.nazwa, rozmiar: p.rozmiar } }));
  const c = editor.chain().focus();
  (typeof pos === 'number' ? c.insertContentAt(pos, w) : c.insertContent(w)).run();
}
export const wstawRysunek = editor => { okienko.value = { typ: 'rysunek', plik: null, zapisz: a => editor.chain().focus().insertContent({ type: 'obraz', attrs: a }).run() }; };
export const wstawWzor = (editor, blok) => { okienko.value = { typ: 'wzor', latex: '', blok, zapisz: l => (blok ? editor.chain().focus().insertBlockMath({ latex: l }).run() : editor.chain().focus().insertInlineMath({ latex: l }).run()) }; };

export const BLOKI = [
  { nazwa: 'Tekst', ikona: 'type', slowa: 'akapit zwykly', fn: c => c.setParagraph() },
  { nazwa: 'Nagłówek duży', ikona: 'h1', slowa: 'h1 tytul', skrot: '#', fn: c => c.setHeading({ level: 1 }) },
  { nazwa: 'Nagłówek średni', ikona: 'h2', slowa: 'h2', skrot: '##', fn: c => c.setHeading({ level: 2 }) },
  { nazwa: 'Nagłówek mały', ikona: 'h3', slowa: 'h3', skrot: '###', fn: c => c.setHeading({ level: 3 }) },
  { nazwa: 'Lista', ikona: 'ul', slowa: 'punktowana kropki', skrot: '-', fn: c => c.toggleBulletList() },
  { nazwa: 'Lista numerowana', ikona: 'ol', slowa: 'liczby numery', skrot: '1.', fn: c => c.toggleOrderedList() },
  { nazwa: 'Zadania', ikona: 'tasks', slowa: 'todo checkbox lista do zrobienia', skrot: '[ ]', fn: c => c.toggleTaskList() },
  { nazwa: 'Cytat', ikona: 'quote', slowa: 'blockquote', skrot: '>', fn: c => c.toggleBlockquote() },
];
const WSTAW = [
  ...BLOKI,
  { nazwa: 'Ramka', ikona: 'info', slowa: 'callout uwaga info wazne', fn: c => c.ustawRamke('info') },
  { nazwa: 'Ramka: pomysł', ikona: 'bulb', slowa: 'callout wskazowka', fn: c => c.ustawRamke('pomysl') },
  { nazwa: 'Ramka: uwaga', ikona: 'warn', slowa: 'callout ostrzezenie', fn: c => c.ustawRamke('uwaga') },
  { nazwa: 'Zwijana sekcja', ikona: 'toggle', slowa: 'details toggle rozwijana spoiler', fn: c => c.setDetails() },
  { nazwa: 'Tabela', ikona: 'table', slowa: 'table', fn: c => c.insertTable({ rows: 3, cols: 3, withHeaderRow: true }) },
  { nazwa: 'Linia', ikona: 'minus', slowa: 'kreska oddziel separator', skrot: '---', fn: c => c.setHorizontalRule() },
  { nazwa: 'Obraz', ikona: 'image', slowa: 'zdjecie grafika foto', po: e => wstawPliki(e, 'obraz') },
  { nazwa: 'Rysunek', ikona: 'pencil', slowa: 'szkic odreczny rysuj', po: wstawRysunek },
  { nazwa: 'Nagranie głosu', ikona: 'mic', slowa: 'audio dzwiek mikrofon dyktafon', po: nagrywaj },
  { nazwa: 'Plik', ikona: 'clip', slowa: 'zalacznik pdf', po: e => wstawPliki(e, 'plik') },
  { nazwa: 'Kod', ikona: 'code', slowa: 'code program', skrot: '```', fn: c => c.setCodeBlock() },
  { nazwa: 'Wzór', ikona: 'sigma', slowa: 'matematyka latex math rownanie', po: e => wstawWzor(e, true) },
  { nazwa: 'Wzór w tekście', ikona: 'sigma', slowa: 'matematyka latex inline', skrot: '$$', po: e => wstawWzor(e, false) },
  { nazwa: 'Link do notatki', ikona: 'link', slowa: 'polacz powiazanie', skrot: '[[', fn: c => c.insertContent('[[') },
  { nazwa: 'Termin', ikona: 'calendar', slowa: 'data deadline kalendarz', skrot: '@', fn: c => c.insertContent('@') },
  { nazwa: 'Dzisiejsza data', ikona: 'clock', slowa: 'data dzis', fn: c => c.insertContent(dataSlownie(dzis(), true)) },
  { nazwa: 'Godzina', ikona: 'clock', slowa: 'czas teraz', fn: c => c.insertContent(godzina(Date.now())) },
  { nazwa: 'Fiszka', ikona: 'layers', slowa: 'karta nauka pytanie', skrot: '::', fn: c => c.insertContent('pojęcie :: definicja') },
];

const render = (rodzaj, moze = () => true) => () => {
  const pokaz = p => { podpowiedz.value = p.items.length && moze(p) ? { rodzaj, items: p.items, i: 0, rect: p.clientRect?.(), wybierz: x => p.command(x) } : null; };
  return {
    onStart: pokaz, onUpdate: pokaz, onExit: () => { podpowiedz.value = null; },
    onKeyDown: ({ event }) => {
      const s = podpowiedz.value;
      if (!s) return false;
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') { podpowiedz.value = { ...s, klaw: true, i: (s.i + (event.key === 'ArrowDown' ? 1 : -1) + s.items.length) % s.items.length }; return true; }
      if (event.key === 'Enter' || event.key === 'Tab') { s.wybierz(s.items[s.i]); return true; }
      if (event.key === 'Escape') { event.stopPropagation(); podpowiedz.value = null; return true; }
      return false;
    },
  };
};
const niewKodzie = ({ state, range }) => { const $p = state.doc.resolve(range.from); return !$p.parent.type.spec.code && !$p.marks().some(m => m.type.name === 'code'); };

export const Podpowiedzi = Extension.create({
  name: 'podpowiedzi',
  addProseMirrorPlugins() {
    const editor = this.editor;
    return [
      Suggestion({
        editor, char: '/', pluginKey: new PluginKey('p-blok'), allow: niewKodzie, render: render('blok'),
        items: ({ query }) => { const q = norm(query); return q ? WSTAW.filter(b => norm(b.nazwa).includes(q) || b.slowa.split(' ').some(s => s.startsWith(q))).slice(0, 10) : WSTAW; },
        command: ({ editor: e, range, props }) => { const c = e.chain().focus().deleteRange(range); if (props.fn) props.fn(c).run(); else { c.run(); props.po(e); } },
      }),
      Suggestion({
        editor, char: '[[', allowSpaces: true, allowedPrefixes: null, pluginKey: new PluginKey('p-notatka'), allow: niewKodzie, render: render('notatka'),
        items: ({ query }) => {
          const l = aktywne.value.filter(n => n.id !== otwarta.value && !n.zamkniete);
          const w = (query ? szukajW(l, query).filter(n => norm(n.tytul || '').includes(norm(query).split(/\s+/)[0])) : l.sort((a, b) => b.zmieniono - a.zmieniono)).slice(0, 8)
            .map(n => ({ id: n.id, nazwa: n.tytul || 'Bez tytułu', ikona: 'file', emoji: n.ikona }));
          if (query.trim() && !w.some(x => norm(x.nazwa) === norm(query))) w.push({ nowa: query.trim(), nazwa: `Utwórz „${query.trim()}”`, ikona: 'plus' });
          return w;
        },
        command: async ({ editor: e, range, props }) => {
          e.chain().focus().deleteRange(range).run();
          let { id, nazwa } = props;
          if (props.nowa) { const n = await nowaNotatka({ tytul: props.nowa, folder: null, tagi: [] }, false); if (!n) return; id = n.id; nazwa = props.nowa; }
          if (!e.isDestroyed) e.chain().focus().insertContent([{ type: 'linkNotatki', attrs: { id, tytul: nazwa } }, { type: 'text', text: ' ' }]).run();
        },
      }),
      Suggestion({
        editor, char: '#', pluginKey: new PluginKey('p-tag'), allow: niewKodzie, render: render('tag', p => p.query.length > 0),
        items: ({ query }) => { const q = norm(query); return tagi.value.filter(t => norm(t.nazwa).startsWith(q) && t.nazwa !== query).slice(0, 7).map(t => ({ ...t, ikona: 'hash' })); },
        command: ({ editor: e, range, props }) => e.chain().focus().insertContentAt(range, `#${props.nazwa} `).run(),
      }),
      Suggestion({
        editor, char: '@', allowSpaces: true, pluginKey: new PluginKey('p-termin'), allow: niewKodzie, render: render('termin'),
        items: ({ query }) => zgadnijDaty(query).slice(0, 6).map(d => ({ ...d, ikona: 'calendar', opis: dataSlownie(d.data, true) })),
        command: ({ editor: e, range, props }) => e.chain().focus().insertContentAt(range, [{ type: 'termin', attrs: { data: props.data } }, { type: 'text', text: ' ' }]).run(),
      }),
    ];
  },
});

export function ListaPodpowiedzi() {
  const s = podpowiedz.value;
  const el = useRef();
  useLayoutEffect(() => {
    if (!s?.rect) return;
    const b = el.current, h = b.offsetHeight;
    const podKursorem = s.rect.bottom + 6 + h < innerHeight - 8;
    b.style.left = Math.min(s.rect.left, innerWidth - b.offsetWidth - 12) + 'px';
    b.style.top = Math.max(8, podKursorem ? s.rect.bottom + 6 : s.rect.top - h - 6) + 'px';
    if (s.klaw) b.querySelector('.wl')?.scrollIntoView({ block: 'nearest' });
  }, [s]);
  if (!s?.rect) return null;
  return (
    <div class="menu podpowiedzi" role="listbox" ref={el}>
      {s.items.map((x, i) => (
        <button type="button" role="option" aria-selected={i === s.i} class={i === s.i ? 'wl' : ''} key={x.nazwa + i}
          onMouseDown={e => { e.preventDefault(); s.wybierz(x); }} onMouseMove={() => { if (s.i !== i) podpowiedz.value = { ...s, i, klaw: false }; }}>
          <span class="menu-ik">{x.emoji || <I n={x.ikona} s={17} />}</span>
          <span class="menu-nazwa">{x.nazwa}{x.opis && <small>{x.opis}</small>}</span>
          {x.skrot && <kbd>{x.skrot}</kbd>}
          {x.liczba && <small>{x.liczba}</small>}
        </button>
      ))}
    </div>
  );
}
