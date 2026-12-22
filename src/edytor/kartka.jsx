import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { signal } from '@preact/signals';
import { Editor } from '@tiptap/core';
import { NodeSelection } from '@tiptap/pm/state';
import { rozszerzeniaEdytora } from './rozszerzenia.js';
import { Pasek, Dymki, puls, KOLORY } from './pasek.jsx';
import { ListaPodpowiedzi, BLOKI, wstawZalaczniki, podpowiedz } from './podpowiedzi.jsx';
import { PasekNagrywania, dokonczNagranie } from './nagrywanie.jsx';
import { przesun, szukajUstaw, zamien } from './dodatki.js';
import { PanelBoczny } from './panel.jsx';
import { menuNotatki } from '../menu-notatki.js';
import { Guzik, pytaj, Pusto } from '../skladniki.jsx';
import { I } from '../ikony.jsx';
import {
  K, otwarta, notatki, ustawienia, ustaw, zmien, przyjmij, sprobuj, komunikat, toast, pokazMenu, swiezo, szukajPoOtwarciu, skupienie, okienko, menu, doZapisu,
  statystyki, folder, tagi, sejf, widok, szukane, wstecz, nowaNotatka, usunNaZawsze, zapiszTeraz,
} from '../stan.js';
import { kiedy, ile, godzina, terminSlownie, iso } from '../daty.js';
import { wygladaNaMarkdown, markdownNaHtml } from '../wymiana.js';

export const edytor = signal(null);      // bieżący Editor
export const wersja = signal(0);         // wzrost = wczytaj notatkę od nowa (po przywróceniu z historii)
const szukajka = signal(false);

export const CZCIONKI = { figtree: ['Zwykła', 'Figtree, sans-serif'], literata: ['Książkowa', 'Literata, Georgia, serif'], odreczna: ['Odręczna', "'Patrick Hand', cursive"], mono: ['Maszynowa', 'JetBrains, monospace'] };
export const PAPIERY = [['gladki', 'Gładki'], ['linie', 'Linie'], ['kratka', 'Kratka'], ['kropki', 'Kropki']];
export const OKLADKI = 8;
const EMOJI = '📓 📝 📚 📖 🎓 🧠 💡 ✏️ 🔖 📌 📅 ⏰ ✅ 🎯 🚀 ⭐ ❤️ 🔥 🌱 🌍 🏠 🛒 🍲 ☕ 🎂 🎁 ✈️ 🚗 🚲 ⚽ 🏋️ 🎮 🎬 🎵 🎨 📷 💻 ⚙️ 🔧 🔬 🧪 📐 🧮 💰 📈 💼 🤝 👥 👤 🐱 🐶 🌸 ☀️ 🌙 ❄️ 🔒 ❓ ❗ 🗺️ 🧩'.split(' ');

function NaglowekNotatki({ n, tytul, zmienTytul, editor }) {
  const pole = useRef();
  useLayoutEffect(() => { const t = pole.current; t.style.height = '0'; t.style.height = t.scrollHeight + 'px'; }, [tytul]);
  useEffect(() => {
    const t = pole.current;
    const o = new ResizeObserver(() => { t.style.height = '0'; t.style.height = t.scrollHeight + 'px'; });
    o.observe(t.parentElement);
    if (swiezo.value === n.id && !n.tytul) t.focus();
    return () => o.disconnect();
  }, []);
  const f = folder(n.folder);
  const wybierzIkone = e => pokazMenu(e, [
    { wlasne: zamknij => <div class="emoji">{EMOJI.map(x => <button type="button" key={x} aria-label={x} onClick={() => { zamknij(); zmien(n.id, { ikona: x }); }}>{x}</button>)}</div> },
    { nazwa: 'Wpisz własną…', ikona: 'smile', fn: async () => { const w = await pytaj({ tytul: 'Ikona notatki', pole: 'tekst', podpowiedz: 'Jedno emoji (Win + . otwiera listę)' }); if (w) zmien(n.id, { ikona: [...new Intl.Segmenter('pl').segment(w.trim())][0].segment }); } },
    n.ikona && { nazwa: 'Usuń ikonę', ikona: 'trash', fn: () => zmien(n.id, { ikona: '' }) },
  ], { przy: e.currentTarget });
  const wybierzOkladke = e => pokazMenu(e, [
    { wlasne: zamknij => <div class="okladki">{Array.from({ length: OKLADKI }, (_, i) => <button type="button" key={i} class={`okladka-${i + 1}`} aria-label={`Okładka ${i + 1}`} onClick={() => { zamknij(); zmien(n.id, { okladka: 'gradient:' + (i + 1) }); }} />)}</div> },
    { nazwa: 'Własne zdjęcie…', ikona: 'image', fn: async () => { const p = await sprobuj(() => K.zalacznik.wybierz('obraz')); if (p?.[0]) zmien(n.id, { okladka: p[0].src }); } },
    n.okladka && { nazwa: 'Usuń okładkę', ikona: 'trash', fn: () => zmien(n.id, { okladka: '' }) },
  ], { przy: e.currentTarget });
  const dodajTag = async e => {
    e.preventDefault();
    const inp = e.target.elements.tag;
    const t = inp.value.trim().replace(/^#/, '').replace(/\s+/g, '-');
    if (t && !n.tagi.includes(t)) await zmien(n.id, { tagi: [...n.tagi, t] });
    inp.value = '';
  };
  const dalej = e => {
    if (e.key === 'Enter' || (e.key === 'ArrowDown' && pole.current.selectionStart === tytul.length)) {
      e.preventDefault();
      // focus() z TipTapa czeka na klatkę, a szybko pisane litery wpadłyby jeszcze do tytułu
      editor?.commands.setTextSelection(1); editor?.view.focus();
    }
  };
  return (
    <>
      {n.okladka && (
        <div class={'okladka ' + (n.okladka.startsWith('gradient:') ? 'okladka-' + n.okladka.slice(9) : '')} style={n.okladka.startsWith('kajet:') ? { backgroundImage: `url("${encodeURI(n.okladka)}")` } : null}>
          <button type="button" class="przycisk" onClick={wybierzOkladke}>Zmień okładkę</button>
        </div>
      )}
      <div class="naglowek">
        <div class="naglowek-dodaj">
          {!n.ikona && <button type="button" class="guzik" onClick={wybierzIkone}><I n="smile" s={16} />Dodaj ikonę</button>}
          {!n.okladka && <button type="button" class="guzik" onClick={wybierzOkladke}><I n="imagePlus" s={16} />Dodaj okładkę</button>}
        </div>
        {n.ikona && <button type="button" class="naglowek-ikona" onClick={wybierzIkone} aria-label="Zmień ikonę">{n.ikona}</button>}
        <textarea ref={pole} class="naglowek-tytul" rows={1} value={tytul} placeholder="Tytuł" aria-label="Tytuł notatki" onKeyDown={dalej} onInput={e => zmienTytul(e.target.value.replace(/\n/g, ' '))} spellcheck={ustawienia.value.pisownia} />
        <div class="naglowek-meta">
          <button type="button" class="meta" onClick={e => menuNotatki(e, n, { tylko: 'folder', przy: e.currentTarget })}><I n={n.sejf ? 'lock' : 'folder'} s={14} />{f ? f.nazwa : 'Bez folderu'}</button>
          {n.przypomnienie && <button type="button" class="meta" onClick={() => { okienko.value = { typ: 'przypomnienie', id: n.id }; }}><I n="bell" s={14} />{terminSlownie(iso(new Date(n.przypomnienie.kiedy)))}, {godzina(n.przypomnienie.kiedy)}</button>}
          {n.tagi.map(t => (
            <span class="meta tag" key={t}>
              <button type="button" onClick={() => { szukane.value = ''; widok.value = { typ: 'notatki', filtr: { rodzaj: 'tag', id: t } }; }}>#{t}</button>
              <button type="button" class="tag-x" aria-label={`Usuń tag ${t}`} onClick={() => zmien(n.id, { tagi: n.tagi.filter(x => x !== t) })}><I n="x" s={12} /></button>
            </span>
          ))}
          <form onSubmit={dodajTag}><input name="tag" class="meta tag-pole" placeholder="+ tag" aria-label="Dodaj tag" list="lista-tagow" onBlur={dodajTag2 => dodajTag2.target.value && dodajTag2.target.form.requestSubmit()} /></form>
          <datalist id="lista-tagow">{tagi.value.map(t => <option value={t.nazwa} key={t.nazwa} />)}</datalist>
        </div>
      </div>
    </>
  );
}

function Szukajka({ editor }) {
  const [q, ustawQ] = useState(szukajPoOtwarciu.peek() || '');
  const [na, ustawNa] = useState('');
  const [z, ustawZ] = useState(false);
  const [s, ustawS] = useState({ w: [], i: 0 });
  const pole = useRef();
  // layoutEffect: zwykły efekt czeka na klatkę, a litery wpisane od razu po Ctrl+F lądowałyby w notatce
  useLayoutEffect(() => { pole.current.focus(); pole.current.select(); return () => { if (!editor.isDestroyed) szukajUstaw(editor, { q: '' }, false); }; }, []);
  useEffect(() => { ustawS(szukajUstaw(editor, { q, i: 0 })); }, [q]);
  const idz = o => ustawS(szukajUstaw(editor, { i: s.i + o }));
  const klawisz = e => { if (e.key === 'Enter') { e.preventDefault(); idz(e.shiftKey ? -1 : 1); } if (e.key === 'Escape') { e.stopPropagation(); szukajka.value = false; szukajPoOtwarciu.value = ''; editor.commands.focus(); } };
  return (
    <div class="szukajka" role="search" onKeyDown={klawisz}>
      <div>
        <Guzik ikona={z ? 'down' : 'right'} nazwa="Zamień" s={15} onClick={() => ustawZ(!z)} />
        <input ref={pole} class="pole" placeholder="Znajdź w notatce" aria-label="Znajdź w notatce" value={q} onInput={e => ustawQ(e.target.value)} />
        <small>{q ? (s.w.length ? `${s.i + 1} z ${s.w.length}` : 'brak') : ''}</small>
        <Guzik ikona="up" nazwa="Poprzednie (Shift+Enter)" s={16} disabled={!s.w.length} onClick={() => idz(-1)} />
        <Guzik ikona="arrowDown" nazwa="Następne (Enter)" s={16} disabled={!s.w.length} onClick={() => idz(1)} />
        <Guzik ikona="x" nazwa="Zamknij" s={16} onClick={() => { szukajka.value = false; szukajPoOtwarciu.value = ''; }} />
      </div>
      {z && (
        <div>
          <input class="pole" placeholder="Zamień na" aria-label="Zamień na" value={na} onInput={e => ustawNa(e.target.value)} />
          <button type="button" class="przycisk" disabled={!s.w.length} onClick={() => ustawS(zamien(editor, na, false))}>Zamień</button>
          <button type="button" class="przycisk" disabled={!s.w.length} onClick={() => { const ileT = s.w.length; ustawS(zamien(editor, na, true)); toast(`Zamieniono: ${ileT}`); }}>Wszystkie</button>
        </div>
      )}
    </div>
  );
}

const menuBloku = (e, przy) => {
  const ed = edytor.value;
  const s = ed.state.selection;
  if (!(s instanceof NodeSelection)) return;
  const { from, node } = s;
  const wTekscie = () => ed.chain().focus().setTextSelection(from + 1);
  const tekstowy = !node.isAtom && !['table', 'details', 'codeBlock'].includes(node.type.name);
  const wewnatrz = ['listItem', 'taskItem'].includes(node.type.name) ? 2 : 1;
  const koloruj = k => { const c = ed.chain().focus().setTextSelection({ from: from + 1, to: from + node.nodeSize - 1 }); (k ? c.setColor(k) : c.unsetColor()).setTextSelection(from + wewnatrz).run(); };
  pokazMenu(e, [
    tekstowy && { nazwa: 'Zmień na', ikona: 'type', pod: BLOKI.map(b => ({ nazwa: b.nazwa, ikona: b.ikona, fn: () => b.fn(ed.chain().focus().setTextSelection(from + wewnatrz)).run() })) },
    tekstowy && { nazwa: 'Kolor tekstu', ikona: 'palette', pod: KOLORY.map(([nazwa, k]) => ({ nazwa, kolor: k || 'var(--tekst)', fn: () => koloruj(k) })) },
    { nazwa: 'Duplikuj', ikona: 'copy', fn: () => ed.chain().insertContentAt(from + node.nodeSize, node.toJSON()).focus().run() },
    { nazwa: 'Przenieś wyżej', ikona: 'up', skrot: 'Alt+↑', fn: () => { przesun(ed.view, -1); ed.view.focus(); } },
    { nazwa: 'Przenieś niżej', ikona: 'arrowDown', skrot: 'Alt+↓', fn: () => { przesun(ed.view, 1); ed.view.focus(); } }, '-',
    { nazwa: 'Usuń', ikona: 'trash', zla: true, fn: () => ed.chain().deleteRange({ from, to: from + node.nodeSize }).focus().run() },
  ], { przy });
};

async function dodajZalaczniki(editor, pliki, pos) {
  const w = [];
  for (const p of pliki) {
    if (p.size > 200 * 1048576) { toast(`Plik „${p.name}” jest za duży (limit to 200 MB)`); continue; }
    const z = await sprobuj(async () => K.zalacznik.dodaj({ nazwa: p.name || 'obraz.png', dane: await p.arrayBuffer() }), 'Nie dodano pliku');
    if (z) w.push(z);
  }
  if (w.length && !editor.isDestroyed) wstawZalaczniki(editor, w, pos);
}

// Obrazki wklejone jako data: przenosimy do plików, żeby notatki nie puchły.
async function wyciagnijObrazy(editor) {
  const ile0 = [];
  editor.state.doc.descendants(n => { if (n.type.name === 'obraz' && n.attrs.src.startsWith('data:image/')) ile0.push(n.attrs.src); });
  for (const src of new Set(ile0)) {
    const m = src.match(/^data:image\/([\w+.-]+);base64,(.*)$/s);
    if (!m) continue;
    const z = await sprobuj(() => K.zalacznik.dodaj({ nazwa: 'obraz.' + m[1].replace('svg+xml', 'svg').replace('jpeg', 'jpg'), dane: Uint8Array.from(atob(m[2]), x => x.charCodeAt(0)) }));
    if (!z || editor.isDestroyed) return;
    const tr = editor.state.tr;
    editor.state.doc.descendants((n, pos) => { if (n.type.name === 'obraz' && n.attrs.src === src) tr.setNodeMarkup(pos, undefined, { ...n.attrs, src: z.src }); });
    editor.view.dispatch(tr);
  }
}

function Tresc({ n, startowa }) {
  const host = useRef(), przewijanie = useRef();
  const [ed, ustawEd] = useState(null);
  const [tytul, ustawTytul] = useState(startowa.tytul || '');
  const [stanZapisu, ustawStan] = useState('');
  const brudne = useRef({}), zegar = useRef(), wTrakcie = useRef(Promise.resolve()), slowa = useRef(n.slowa || 0);
  const wKoszu = !!n.usunieto;

  const zapisz = () => {
    clearTimeout(zegar.current);
    wTrakcie.current = wTrakcie.current.then(async () => {
      const b = brudne.current;
      if (!Object.keys(b).length) return;
      brudne.current = {};
      const pola = { id: n.id, ...('tytul' in b ? { tytul: b.tytul } : {}), ...(b.doc ? { doc: b.doc() } : {}) };
      try {
        const m = await K.notatka.zapisz(pola);
        przyjmij(m); ustawStan('');
        const przyrost = (m.slowa || 0) - slowa.current;
        slowa.current = m.slowa || 0;
        if (przyrost > 0 && b.doc && !m.sejf) K.statystyki.dodaj(przyrost).then(s => { statystyki.value = s; }).catch(() => {});
      } catch (e) {
        brudne.current = { ...b, ...brudne.current };
        ustawStan('blad');
        if (!String(komunikat(e)).includes('SEJF')) toast('Nie zapisano notatki: ' + komunikat(e), { nazwa: 'Spróbuj ponownie', fn: zapisz }, 10000);
      }
    });
    return wTrakcie.current;
  };
  // po przywróceniu kopii to, co czeka na zapis, jest już nieaktualne i nadpisałoby przywróconą notatkę
  zapisz.porzuc = () => { clearTimeout(zegar.current); brudne.current = {}; };
  const odKiedy = useRef(0);
  const zaplanuj = pola => {
    if (!Object.keys(brudne.current).length) odKiedy.current = Date.now();
    brudne.current = { ...brudne.current, ...pola }; ustawStan('pisze'); clearTimeout(zegar.current);
    // przy ciągłym pisaniu zapis i tak idzie co 4 sekundy
    zegar.current = setTimeout(zapisz, Math.max(0, Math.min(700, odKiedy.current + 4000 - Date.now())));
  };

  useEffect(() => {
    const r = rozszerzeniaEdytora({ menuBloku });
    let e;
    try {
      e = new Editor({
        element: host.current, extensions: r.lista, content: startowa.doc, editable: !wKoszu, enableContentCheck: false,
        editorProps: {
          attributes: { class: 'tresc', spellcheck: String(ustawienia.value.pisownia), 'aria-label': 'Treść notatki', role: 'textbox', 'aria-multiline': 'true' },
          handlePaste: (view, ev) => {
            const d = ev.clipboardData;
            const pliki = [...d.files];
            if (pliki.length && !d.types.includes('text/html')) { dodajZalaczniki(e, pliki); return true; }
            const t = d.getData('text/plain');
            if (!d.types.includes('text/html') && t && !e.isActive('codeBlock') && wygladaNaMarkdown(t)) { e.chain().focus().insertContent(markdownNaHtml(t)).run(); return true; }
            return false;
          },
          handleDrop: (view, ev, _s, przeniesienie) => {
            if (przeniesienie || !ev.dataTransfer?.files.length) return false;
            ev.preventDefault();
            dodajZalaczniki(e, [...ev.dataTransfer.files], view.posAtCoords({ left: ev.clientX, top: ev.clientY })?.pos);
            return true;
          },
          handleClick: (view, _pos, ev) => {
            const a = ev.target.closest?.('a[href]');
            if (a && (ev.ctrlKey || ev.metaKey)) { K.otworzLink(a.getAttribute('href')).catch(() => {}); return true; }
            return false;
          },
        },
        onUpdate: ({ editor: x, transaction }) => {
          if (!transaction.docChanged) return;
          zaplanuj({ doc: () => x.getJSON() });
          if (transaction.getMeta('paste') || transaction.getMeta('uiEvent') === 'paste') setTimeout(() => wyciagnijObrazy(x), 0);
        },
        onTransaction: () => { puls.value++; }, onFocus: () => { puls.value++; }, onBlur: () => { puls.value++; },
      });
    } catch (blad) { console.error(blad); toast('Nie udało się otworzyć treści notatki: ' + komunikat(blad), null, 10000); return undefined; }
    r.podlacz(e);
    ustawEd(e); edytor.value = e;
    // TipTap ustawia kursor dopiero w następnej klatce. Gdyby w tym czasie otworzyło się okienko (np. hasło sejfu),
    // litery z niego trafiłyby do notatki, więc przy otwartym okienku edytor nigdy nie zabiera kursora.
    const skup = e.view.focus.bind(e.view);
    e.view.focus = () => { if (!okienko.peek() && !menu.peek()) skup(); };
    if (swiezo.peek() !== n.id && !wKoszu && !szukajPoOtwarciu.peek()) { e.commands.setTextSelection(1); e.view.focus(); }
    szukajka.value = !!szukajPoOtwarciu.peek();
    doZapisu.add(zapisz);
    return () => {
      // zapisz() bierze doc przez getJSON, więc trzeba go policzyć zanim edytor zniknie
      if (brudne.current.doc) { const j = e.getJSON(); brudne.current.doc = () => j; }
      dokonczNagranie(e);
      // zostaje w doZapisu aż do końca zapisu, żeby zapiszTeraz() z innego widoku na niego poczekało
      zapisz().finally(() => doZapisu.delete(zapisz));
      podpowiedz.value = null;
      if (edytor.value === e) edytor.value = null;
      e.destroy();
    };
  }, []);

  useEffect(() => { ed?.setEditable(!wKoszu); }, [ed, wKoszu]);
  useEffect(() => { ed?.view.dom.setAttribute('spellcheck', String(ustawienia.value.pisownia)); }, [ed, ustawienia.value.pisownia]);

  const u = ustawienia.value;
  const papier = n.papier || u.papier;
  const podKartka = e => { if (e.target === e.currentTarget && ed && !wKoszu) { const k = ed.state.doc.lastChild; if (k && !(k.type.name === 'paragraph' && !k.content.size)) ed.chain().insertContentAt(ed.state.doc.content.size, { type: 'paragraph' }).focus('end').run(); else ed.commands.focus('end'); } };
  return (
    <>
      <GoraNotatki n={n} editor={ed} stanZapisu={stanZapisu} />
      {!wKoszu && <Pasek editor={ed} />}
      {wKoszu && (
        <div class="w-koszu"><I n="trash" s={16} /><span>Ta notatka leży w koszu.</span>
          <button type="button" class="przycisk" onClick={() => zmien(n.id, { usunieto: null })}>Przywróć</button>
          <button type="button" class="przycisk" onClick={async () => { if (await pytaj({ tytul: 'Usunąć na zawsze?', tekst: 'Notatki i jej załączników nie da się potem odzyskać.', tak: 'Usuń na zawsze', zla: true })) usunNaZawsze([n.id]); }}>Usuń na zawsze</button>
        </div>
      )}
      {szukajka.value && ed && <Szukajka editor={ed} key={szukajPoOtwarciu.value} />}
      <div class="notatka-dol">
        <div class="kartka-przewijanie" ref={przewijanie} onMouseDown={podKartka}>
          <article class={`kartka papier-${papier}`} style={{ '--pismo': (CZCIONKI[n.czcionka || u.czcionka] || CZCIONKI.figtree)[1] }} data-pismo={n.czcionka || u.czcionka}>
            <NaglowekNotatki n={n} tytul={tytul} editor={ed} zmienTytul={t => { ustawTytul(t); zaplanuj({ tytul: t }); }} />
            <div ref={host} class="host" />
          </article>
        </div>
        {u.panel && !skupienie.value && <PanelBoczny n={n} editor={ed} odswiezTresc={() => { wersja.value++; }} />}
      </div>
      {ed && <Dymki editor={ed} />}
      <ListaPodpowiedzi />
    </>
  );
}

function GoraNotatki({ n, editor, stanZapisu }) {
  const u = ustawienia.value;
  return (
    <div class="notatka-gora">
      {skupienie.value ? <Guzik ikona="minimize" nazwa="Wyjdź ze skupienia (Esc)" onClick={() => { skupienie.value = false; }} /> : (
        <>
          <Guzik ikona="back" nazwa="Poprzednia notatka (Alt+←)" s={17} onClick={() => wstecz(-1)} />
          <Guzik ikona="forward" nazwa="Następna notatka (Alt+→)" s={17} onClick={() => wstecz(1)} />
        </>
      )}
      <span class="notatka-stan" aria-live="off">{stanZapisu === 'pisze' ? 'Zapisuję…' : stanZapisu === 'blad' ? 'Niezapisane!' : 'Zapisano ' + kiedy(n.zmieniono)}<span class="chowaj2"> · {ile(n.slowa || 0, 'słowo', 'słowa', 'słów')}</span></span>
      <span class="odstep" />
      <Guzik ikona="star" nazwa={n.ulubiona ? 'Usuń z ulubionych' : 'Dodaj do ulubionych'} wl={n.ulubiona} s={17} onClick={() => zmien(n.id, { ulubiona: !n.ulubiona })} />
      <Guzik ikona="search" nazwa="Znajdź w notatce (Ctrl+F)" s={17} onClick={() => { szukajka.value = !szukajka.value; }} />
      <Guzik ikona="maximize" nazwa="Skupienie (F9)" s={17} onClick={() => { skupienie.value = !skupienie.value; }} />
      <Guzik ikona="panelRight" nazwa="Spis treści, powiązania i historia" wl={u.panel} s={17} onClick={() => ustaw({ panel: !u.panel })} />
      <Guzik ikona="more" nazwa="Więcej" s={17} aria-haspopup="menu" onClick={e => menuNotatki(e, n, { przy: e.currentTarget, pelne: true })} />
    </div>
  );
}

function Zamknieta({ n }) {
  const [h, ustawH] = useState('');
  const [blad, ustawBlad] = useState('');
  const [czeka, ustawCzeka] = useState(false);
  const otworzSejf = async e => {
    e.preventDefault();
    if (czeka) return;
    ustawCzeka(true);
    const ok = await sprobuj(() => K.sejf.otworz(h), 'Nie udało się otworzyć sejfu');
    ustawCzeka(false);
    if (ok) { sejf.value = { jest: true, otwarty: true }; wersja.value++; } else if (ok === false) { ustawBlad('To nie jest właściwe hasło.'); ustawH(''); }
  };
  return (
    <>
      <div class="notatka-gora" />
      <form class="zamknieta" onSubmit={otworzSejf}>
        <span class="pusto-ik"><I n="lock" s={30} /></span>
        <h2>Ta notatka jest w sejfie</h2>
        <p>Wpisz hasło sejfu, żeby ją przeczytać.</p>
        <input class="pole" type="password" autoFocus value={h} placeholder="Hasło sejfu" aria-label="Hasło sejfu" onInput={e => { ustawH(e.target.value); ustawBlad(''); }} />
        {blad && <p class="blad" role="alert">{blad}</p>}
        <button type="submit" class="przycisk glowny" disabled={!h || czeka}>{czeka ? 'Otwieram…' : 'Otwórz sejf'}</button>
      </form>
    </>
  );
}

export function Notatka() {
  const id = otwarta.value;
  const n = id && notatki.value.get(id);
  const [wczytana, ustaw2] = useState(null);
  const zamkniete = !!n?.zamkniete;
  const v = wersja.value;
  useEffect(() => {
    let aktualne = true;
    if (!id || zamkniete) { ustaw2(null); return undefined; }
    zapiszTeraz().then(() => K.notatka.wczytaj(id)).then(p => { if (aktualne) ustaw2({ klucz: id + ':' + v, p }); })
      .catch(e => { if (aktualne && !komunikat(e).includes('SEJF')) toast('Nie udało się otworzyć notatki: ' + komunikat(e), null, 8000); });
    return () => { aktualne = false; };
  }, [id, zamkniete, v]);
  let srodek;
  if (!n) {
    srodek = (
      <>
        <div class="notatka-gora" />
        <Pusto ikona="notePen" tytul="Wybierz notatkę albo zacznij nową">
          <button type="button" class="przycisk glowny" onClick={() => nowaNotatka()}><I n="plus" s={17} />Nowa notatka</button>
        </Pusto>
      </>
    );
  } else if (n.uszkodzona) {
    srodek = <><div class="notatka-gora" /><Pusto ikona="warn" tytul="Tej notatki nie da się odszyfrować">Jej plik jest uszkodzony albo pochodzi z innego sejfu. Spróbuj przywrócić kopię zapasową w Ustawieniach, w części „Kopie i dane”.</Pusto></>;
  } else if (n.zamkniete) srodek = <Zamknieta n={n} key={id} />;
  else if (!wczytana || !wczytana.klucz.startsWith(id + ':')) srodek = <div class="notatka-gora" />;
  else srodek = <Tresc n={n} startowa={wczytana.p} key={wczytana.klucz} />;
  return <main class="notatka">{srodek}<PasekNagrywania /></main>;
}
export const przelaczSzukajke = () => { szukajPoOtwarciu.value = ''; szukajka.value = true; };
