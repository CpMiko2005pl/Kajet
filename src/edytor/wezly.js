import { Node, mergeAttributes } from '@tiptap/core';
import CodeBlockLowlight from '@tiptap/extension-code-block-lowlight';
import { common, createLowlight } from 'lowlight';
import { svg } from '../ikony.jsx';
import { K, notatki, otworz, sprobuj, pokazMenu, okienko } from '../stan.js';
import { terminSlownie, roznica, dzis, dodajDni } from '../daty.js';

const el = (tag, klasa, atr = {}) => {
  const e = document.createElement(tag);
  if (klasa) e.className = klasa;
  for (const [k, v] of Object.entries(atr)) if (k === 'html') e.innerHTML = v; else if (k in e && k !== 'list') e[k] = v; else e.setAttribute(k, v);
  return e;
};
const atrybuty = (editor, getPos, pola) => {
  const pos = getPos();
  if (typeof pos !== 'number') return;
  const n = editor.state.doc.nodeAt(pos);
  if (n) editor.view.dispatch(editor.state.tr.setNodeMarkup(pos, undefined, { ...n.attrs, ...pola }));
};
const usunWezel = (editor, getPos) => {
  const pos = getPos();
  const n = editor.state.doc.nodeAt(pos);
  editor.view.dispatch(editor.state.tr.delete(pos, pos + n.nodeSize));
  editor.view.focus();
};
const dane = (nazwa, domyslna = null, liczba = false) => ({
  default: domyslna,
  parseHTML: e => { const v = e.getAttribute('data-' + nazwa); return v === null ? domyslna : liczba ? Number(v) : v; },
  renderHTML: a => (a[nazwa] === null || a[nazwa] === undefined || a[nazwa] === '' ? {} : { ['data-' + nazwa]: a[nazwa] }),
});

/* ---------- ramka ---------- */
export const RAMKI = {
  info: ['Informacja', 'info'], pomysl: ['Pomysł', 'bulb'], uwaga: ['Uwaga', 'warn'], wazne: ['Ważne', 'alert'], cytat: ['Myśl', 'message'],
};
export const Ramka = Node.create({
  name: 'ramka', group: 'block', content: 'block+', defining: true,
  addAttributes: () => ({ rodzaj: dane('rodzaj', 'info') }),
  parseHTML: () => [{ tag: 'div[data-ramka]' }],
  renderHTML: ({ HTMLAttributes }) => ['div', mergeAttributes(HTMLAttributes, { 'data-ramka': '', class: 'ramka' }), 0],
  addCommands() {
    return { ustawRamke: (rodzaj = 'info') => ({ commands, editor }) => (editor.isActive('ramka') ? commands.updateAttributes('ramka', { rodzaj }) : commands.wrapIn('ramka', { rodzaj })) };
  },
  addKeyboardShortcuts() {
    return {
      // Enter w pustym ostatnim akapicie wychodzi z ramki
      Enter: ({ editor }) => {
        const { $from, empty } = editor.state.selection;
        if (!empty || $from.parent.content.size || $from.depth < 2) return false;
        const r = $from.node($from.depth - 1);
        if (r.type.name !== 'ramka' || $from.index($from.depth - 1) !== r.childCount - 1 || r.childCount < 2) return false;
        return editor.commands.lift('ramka');
      },
    };
  },
  addNodeView() {
    return ({ node, editor, getPos }) => {
      const dom = el('div', 'ramka');
      const g = el('button', 'ramka-ik', { type: 'button', contentEditable: 'false' });
      const contentDOM = el('div', 'ramka-tresc');
      const rysuj = n => { const [nazwa, ik] = RAMKI[n.attrs.rodzaj] || RAMKI.info; dom.dataset.rodzaj = n.attrs.rodzaj; g.innerHTML = svg(ik, 18); g.title = nazwa + ' (kliknij, żeby zmienić)'; g.setAttribute('aria-label', g.title); };
      rysuj(node);
      g.onclick = e => pokazMenu(e, Object.entries(RAMKI).map(([k, [nazwa, ikona]]) => ({ nazwa, ikona, fn: () => atrybuty(editor, getPos, { rodzaj: k }) })), { przy: g });
      dom.append(g, contentDOM);
      return { dom, contentDOM, update: n => { if (n.type.name !== 'ramka') return false; rysuj(n); return true; }, ignoreMutation: m => !contentDOM.contains(m.target) && m.type !== 'selection' };
    };
  },
});

/* ---------- obraz i rysunek ---------- */
export const Obraz = Node.create({
  name: 'obraz', group: 'block', atom: true, draggable: true,
  addAttributes: () => ({
    src: { default: '', parseHTML: e => e.getAttribute('src') || e.querySelector?.('img')?.getAttribute('src') || '', renderHTML: a => ({ src: a.src }) },
    szer: dane('szer', 100, true), wyr: dane('wyr', 'srodek'), podpis: dane('podpis', ''), rysunek: dane('rysunek'),
  }),
  parseHTML: () => [{ tag: 'figure[data-obraz]' }, { tag: 'img[src]' }],
  renderHTML: ({ HTMLAttributes: { src, ...a } }) => ['figure', mergeAttributes(a, { 'data-obraz': '', style: `width:${a['data-szer'] || 100}%` }),
    ['img', { src, alt: a['data-podpis'] || '' }], ...(a['data-podpis'] ? [['figcaption', {}, a['data-podpis']]] : [])],
  addNodeView() {
    return ({ node, editor, getPos }) => {
      let n = node;
      const dom = el('figure', 'obraz');
      const ramka = el('div', 'obraz-ramka');
      const img = el('img', '', { draggable: false });
      const podpis = el('input', 'obraz-podpis', { type: 'text', placeholder: 'Dodaj podpis', spellcheck: true });
      podpis.setAttribute('aria-label', 'Podpis obrazu');
      const pasek = el('div', 'obraz-pasek', { contentEditable: 'false' });
      const przycisk = (ik, nazwa, fn) => { const b = el('button', 'guzik', { type: 'button', title: nazwa, html: svg(ik, 16) }); b.setAttribute('aria-label', nazwa); b.onmousedown = e => e.preventDefault(); b.onclick = fn; return b; };
      const rysuj = () => {
        const { src, szer, wyr, rysunek } = n.attrs;
        if (img.getAttribute('src') !== src) img.src = src;
        img.alt = n.attrs.podpis || '';
        dom.dataset.wyr = wyr; dom.classList.toggle('rys', !!rysunek);
        ramka.style.width = szer + '%';
        if (document.activeElement !== podpis) podpis.value = n.attrs.podpis || '';
        dom.classList.toggle('ma-podpis', !!n.attrs.podpis);
        pasek.replaceChildren(
          przycisk('alignLeft', 'Do lewej', () => atrybuty(editor, getPos, { wyr: 'lewo' })),
          przycisk('alignCenter', 'Na środku', () => atrybuty(editor, getPos, { wyr: 'srodek' })),
          przycisk('alignRight', 'Do prawej', () => atrybuty(editor, getPos, { wyr: 'prawo' })),
          ...(rysunek ? [przycisk('pencil', 'Edytuj rysunek', edytuj)] : []),
          przycisk('maximize', 'Powiększ', () => { okienko.value = { typ: 'podglad', src: n.attrs.src, podpis: n.attrs.podpis }; }),
          ...(src.startsWith('kajet:') ? [przycisk('download', 'Zapisz obraz na dysku', () => sprobuj(() => K.zalacznik.zapiszJako(src, (n.attrs.podpis || 'obraz') + src.slice(src.lastIndexOf('.')))))] : []),
          przycisk('trash', 'Usuń', () => usunWezel(editor, getPos)),
        );
      };
      const edytuj = () => { okienko.value = { typ: 'rysunek', plik: n.attrs.rysunek, zapisz: a => atrybuty(editor, getPos, a) }; };
      img.ondblclick = () => (n.attrs.rysunek ? edytuj() : (okienko.value = { typ: 'podglad', src: n.attrs.src, podpis: n.attrs.podpis }));
      img.onerror = () => dom.classList.add('brak');
      img.onload = () => dom.classList.remove('brak');
      podpis.onchange = () => atrybuty(editor, getPos, { podpis: podpis.value });
      podpis.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); podpis.blur(); editor.commands.focus(getPos() + 1); } };
      for (const strona of ['l', 'p']) {
        const u = el('div', 'obraz-uchwyt ' + strona, { contentEditable: 'false' });
        u.onpointerdown = e => {
          e.preventDefault(); e.stopPropagation(); u.setPointerCapture(e.pointerId);
          const calosc = dom.getBoundingClientRect().width, start = ramka.getBoundingClientRect().width, x0 = e.clientX;
          const mnoznik = (n.attrs.wyr === 'srodek' ? 2 : 1) * (strona === 'p' ? 1 : -1);
          let s = n.attrs.szer;
          u.onpointermove = ev => { s = Math.round(Math.min(100, Math.max(12, (start + (ev.clientX - x0) * mnoznik) / calosc * 100))); ramka.style.width = s + '%'; };
          u.onpointerup = () => { u.onpointermove = u.onpointerup = null; atrybuty(editor, getPos, { szer: s }); };
        };
        ramka.append(u);
      }
      ramka.prepend(img, pasek);
      dom.append(ramka, podpis);
      rysuj();
      return {
        dom, update: x => { if (x.type.name !== 'obraz') return false; n = x; rysuj(); return true; },
        selectNode: () => dom.classList.add('zazn'), deselectNode: () => dom.classList.remove('zazn'),
        stopEvent: e => e.target === podpis || !!e.target.closest?.('.obraz-pasek, .obraz-uchwyt'), ignoreMutation: () => true,
      };
    };
  },
});

/* ---------- nagranie ---------- */
const czas = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
export const Nagranie = Node.create({
  name: 'nagranie', group: 'block', atom: true, draggable: true,
  addAttributes: () => ({ src: dane('src', ''), nazwa: dane('nazwa', 'Nagranie'), czas: dane('czas', 0, true) }),
  parseHTML: () => [{ tag: 'div[data-nagranie]' }],
  renderHTML: ({ node, HTMLAttributes }) => ['div', mergeAttributes(HTMLAttributes, { 'data-nagranie': '', class: 'plik' }), `🎙 ${node.attrs.nazwa} (${czas(node.attrs.czas)})`],
  addNodeView() {
    return ({ node }) => {
      const dom = el('div', 'nagranie', { contentEditable: 'false' });
      const audio = new Audio(); audio.preload = 'none'; audio.src = node.attrs.src;
      const g = el('button', 'nagranie-graj', { type: 'button', html: svg('play', 18) }); g.setAttribute('aria-label', 'Odtwórz');
      const opis = el('span', 'nagranie-nazwa', { textContent: node.attrs.nazwa });
      const suwak = el('input', '', { type: 'range', min: 0, max: 1000, value: 0 }); suwak.setAttribute('aria-label', 'Pozycja nagrania');
      const t = el('span', 'nagranie-czas', { textContent: czas(node.attrs.czas) });
      const calosc = () => (Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : node.attrs.czas || 1);
      g.onclick = () => (audio.paused ? audio.play().catch(() => { opis.textContent = 'Nie znaleziono pliku nagrania'; }) : audio.pause());
      audio.onplay = audio.onpause = () => { g.innerHTML = svg(audio.paused ? 'play' : 'pause', 18); g.setAttribute('aria-label', audio.paused ? 'Odtwórz' : 'Pauza'); };
      audio.ontimeupdate = () => { suwak.value = audio.currentTime / calosc() * 1000; t.textContent = czas(audio.currentTime) + ' / ' + czas(calosc()); };
      suwak.oninput = () => { audio.currentTime = suwak.value / 1000 * calosc(); };
      dom.append(g, opis, suwak, t);
      return { dom, stopEvent: e => e.type !== 'dragstart' && !!e.target.closest?.('button, input'), ignoreMutation: () => true, destroy: () => { audio.pause(); audio.removeAttribute('src'); audio.load(); } };
    };
  },
});

/* ---------- plik ---------- */
export const rozmiar = b => (b > 1e6 ? (b / 1048576).toFixed(1).replace('.', ',') + ' MB' : Math.max(1, Math.round(b / 1024)) + ' kB');
export const Plik = Node.create({
  name: 'plik', group: 'block', atom: true, draggable: true,
  addAttributes: () => ({ src: dane('src', ''), nazwa: dane('nazwa', 'plik'), rozmiar: dane('rozmiar', 0, true) }),
  parseHTML: () => [{ tag: 'div[data-plik]' }],
  renderHTML: ({ node, HTMLAttributes }) => ['div', mergeAttributes(HTMLAttributes, { 'data-plik': '', class: 'plik' }), `📎 ${node.attrs.nazwa} (${rozmiar(node.attrs.rozmiar)})`],
  addNodeView() {
    return ({ node }) => {
      const { src, nazwa, rozmiar: r } = node.attrs;
      const dom = el('div', 'plik', { contentEditable: 'false', title: 'Kliknij dwa razy, żeby otworzyć' });
      const g = (ik, n, fn) => { const b = el('button', 'guzik', { type: 'button', title: n, html: svg(ik, 16) }); b.setAttribute('aria-label', n); b.onclick = fn; return b; };
      const otw = () => sprobuj(() => K.zalacznik.otworz(src), 'Nie udało się otworzyć pliku');
      dom.append(el('span', 'plik-typ', { textContent: (nazwa.split('.').pop() || '').slice(0, 4).toUpperCase() }),
        el('span', 'plik-nazwa', { textContent: nazwa }), el('span', 'plik-rozmiar', { textContent: rozmiar(r) }),
        g('external', 'Otwórz', otw), g('download', 'Zapisz jako', () => sprobuj(() => K.zalacznik.zapiszJako(src, nazwa))));
      dom.ondblclick = otw;
      return { dom, stopEvent: e => !!e.target.closest?.('button'), ignoreMutation: () => true };
    };
  },
});

/* ---------- link do notatki ---------- */
export const LinkNotatki = Node.create({
  name: 'linkNotatki', group: 'inline', inline: true, atom: true,
  addAttributes: () => ({ id: dane('id', ''), tytul: dane('tytul', '') }),
  parseHTML: () => [{ tag: 'span[data-notatka]' }],
  renderHTML: ({ node, HTMLAttributes }) => ['span', mergeAttributes(HTMLAttributes, { 'data-notatka': '', class: 'link-notatki' }), node.attrs.tytul || 'Notatka'],
  renderText: ({ node }) => `[[${node.attrs.tytul}]]`,
  addNodeView() {
    return ({ node }) => {
      const dom = el('span', 'link-notatki');
      const rysuj = () => { const n = notatki.value.get(node.attrs.id); dom.textContent = (n?.ikona ? n.ikona + ' ' : '') + (n ? n.tytul || 'Bez tytułu' : node.attrs.tytul || 'Notatka'); dom.classList.toggle('brak', !n || !!n.usunieto); dom.title = n ? 'Otwórz notatkę' : 'Tej notatki już nie ma'; };
      const odepnij = notatki.subscribe(rysuj);
      dom.onclick = e => { e.preventDefault(); otworz(node.attrs.id); };
      return { dom, destroy: odepnij, ignoreMutation: () => true };
    };
  },
});

/* ---------- termin ---------- */
export const Termin = Node.create({
  name: 'termin', group: 'inline', inline: true, atom: true,
  addAttributes: () => ({ data: { default: dzis(), parseHTML: e => e.getAttribute('data-termin'), renderHTML: a => ({ 'data-termin': a.data }) } }),
  parseHTML: () => [{ tag: 'span[data-termin]' }],
  renderHTML: ({ node, HTMLAttributes }) => ['span', mergeAttributes(HTMLAttributes, { class: 'termin' }), node.attrs.data],
  renderText: ({ node }) => node.attrs.data,
  addNodeView() {
    return ({ node, editor, getPos }) => {
      let n = node;
      const dom = el('span', 'termin');
      const rysuj = () => { const r = roznica(n.attrs.data); dom.innerHTML = svg('calendar', 13); dom.append(terminSlownie(n.attrs.data)); dom.dataset.kiedy = r < 0 ? 'po' : r === 0 ? 'dzis' : 'potem'; dom.title = n.attrs.data; };
      dom.onclick = e => pokazMenu(e, [
        { nazwa: 'Dziś', ikona: 'sun', fn: () => atrybuty(editor, getPos, { data: dzis() }) },
        { nazwa: 'Jutro', ikona: 'forward', fn: () => atrybuty(editor, getPos, { data: dodajDni(dzis(), 1) }) },
        { nazwa: 'Za tydzień', ikona: 'calendar', fn: () => atrybuty(editor, getPos, { data: dodajDni(dzis(), 7) }) },
        { nazwa: 'Wybierz datę…', ikona: 'clock', fn: () => { okienko.value = { typ: 'data', data: n.attrs.data, zapisz: d => atrybuty(editor, getPos, { data: d }) }; } },
        '-', { nazwa: 'Usuń termin', ikona: 'trash', zla: true, fn: () => usunWezel(editor, getPos) },
      ], { przy: dom });
      rysuj();
      return { dom, update: x => { if (x.type.name !== 'termin') return false; n = x; rysuj(); return true; }, ignoreMutation: () => true };
    };
  },
});

/* ---------- kod ---------- */
const lowlight = createLowlight(common);
const JEZYKI = [['', 'Zwykły tekst'], ['bash', 'Bash'], ['c', 'C'], ['cpp', 'C++'], ['csharp', 'C#'], ['css', 'CSS'], ['go', 'Go'], ['java', 'Java'], ['javascript', 'JavaScript'],
  ['json', 'JSON'], ['kotlin', 'Kotlin'], ['markdown', 'Markdown'], ['php', 'PHP'], ['python', 'Python'], ['ruby', 'Ruby'], ['rust', 'Rust'], ['sql', 'SQL'], ['swift', 'Swift'],
  ['typescript', 'TypeScript'], ['xml', 'HTML / XML'], ['yaml', 'YAML']];
export const Kod = CodeBlockLowlight.extend({
  addNodeView() {
    return ({ node, editor, getPos }) => {
      const dom = el('div', 'kod');
      const gora = el('div', 'kod-gora', { contentEditable: 'false' });
      const wybor = el('select'); wybor.setAttribute('aria-label', 'Język kodu');
      for (const [w, t] of JEZYKI) wybor.add(new Option(t, w));
      const ustaw = l => { if (l && ![...wybor.options].some(o => o.value === l)) wybor.add(new Option(l, l)); wybor.value = l || ''; };
      ustaw(node.attrs.language);
      wybor.onchange = () => atrybuty(editor, getPos, { language: wybor.value || null });
      const kopiuj = el('button', 'guzik', { type: 'button', title: 'Kopiuj kod', html: svg('copy', 15) }); kopiuj.setAttribute('aria-label', 'Kopiuj kod');
      kopiuj.onclick = async () => { await navigator.clipboard.writeText(contentDOM.textContent); kopiuj.innerHTML = svg('check', 15); setTimeout(() => { kopiuj.innerHTML = svg('copy', 15); }, 1200); };
      const pre = el('pre', '', { spellcheck: false });
      const contentDOM = el('code');
      pre.append(contentDOM); gora.append(wybor, kopiuj); dom.append(gora, pre);
      return { dom, contentDOM, update: n => { if (n.type.name !== 'codeBlock') return false; ustaw(n.attrs.language); return true; }, stopEvent: e => gora.contains(e.target), ignoreMutation: m => !contentDOM.contains(m.target) && m.type !== 'selection' };
    };
  },
}).configure({ lowlight, defaultLanguage: null, enableTabIndentation: true, tabSize: 2 });
