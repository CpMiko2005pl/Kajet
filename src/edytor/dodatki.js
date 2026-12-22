// Wtyczki edytora: znajdź i zamień, kolorowanie #tagów, uchwyt bloków na marginesie, przenoszenie bloków klawiaturą.
import { Extension } from '@tiptap/core';
import { Plugin, PluginKey, NodeSelection, TextSelection } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import { Fragment } from '@tiptap/pm/model';
import { svg } from '../ikony.jsx';
import { widok, szukane } from '../stan.js';

/* ---------- znajdź ---------- */
export const kluczSzukaj = new PluginKey('szukaj');
// Długość tekstu musi zostać ta sama, żeby pozycje się zgadzały, dlatego zamiana znak po znaku.
const plaski = s => [...s].map(z => { const p = z.normalize('NFD')[0].toLowerCase(); return (p === 'ł' ? 'l' : p).slice(0, 1).padEnd(z.length); }).join('');
function trafienia(doc, q, dokladnie) {
  const w = [];
  if (!q) return w;
  const f = dokladnie ? s => s : plaski;
  const igla = f(q);
  doc.descendants((n, pos) => {
    if (!n.isTextblock) return true;
    let t = '';
    n.forEach(d => { t += d.isText ? d.text : '\ufffc'.padEnd(d.nodeSize, '\ufffc'); });
    t = f(t);
    for (let i = t.indexOf(igla); i >= 0; i = t.indexOf(igla, i + igla.length)) w.push({ from: pos + 1 + i, to: pos + 1 + i + igla.length });
    return false;
  });
  return w;
}
export const Szukaj = Extension.create({
  name: 'szukaj',
  addProseMirrorPlugins() {
    return [new Plugin({
      key: kluczSzukaj,
      state: {
        init: () => ({ q: '', dokladnie: false, i: 0, w: [], deko: DecorationSet.empty }),
        apply(tr, s) {
          const m = tr.getMeta(kluczSzukaj);
          if (!m && (!tr.docChanged || !s.q)) return s;
          const n = { ...s, ...m };
          if (tr.docChanged || (m && ('q' in m || 'dokladnie' in m))) n.w = trafienia(tr.doc, n.q, n.dokladnie);
          n.i = n.w.length ? (n.i + n.w.length) % n.w.length : 0;
          n.deko = DecorationSet.create(tr.doc, n.w.map((x, i) => Decoration.inline(x.from, x.to, { class: i === n.i ? 'traf teraz' : 'traf' })));
          return n;
        },
      },
      props: { decorations: s => kluczSzukaj.getState(s).deko },
    })];
  },
});
export function szukajUstaw(editor, m, przewin = true) {
  editor.view.dispatch(editor.state.tr.setMeta(kluczSzukaj, m));
  if (przewin) editor.view.dom.querySelector('.traf.teraz')?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  return kluczSzukaj.getState(editor.state);
}
export function zamien(editor, na, wszystko) {
  const s = kluczSzukaj.getState(editor.state);
  if (!s.w.length) return s;
  const tr = editor.state.tr;
  for (const x of wszystko ? [...s.w].reverse() : [s.w[s.i]]) na ? tr.insertText(na, x.from, x.to) : tr.delete(x.from, x.to);
  editor.view.dispatch(tr);
  return szukajUstaw(editor, {});
}

/* ---------- #tagi ---------- */
const TAG = /(^|\s)(#\p{L}[\p{L}\p{N}_\-/]*)/gu;
function dekoracjeTagow(doc) {
  const d = [];
  doc.descendants((n, pos, rodzic) => {
    if (n.type.name === 'codeBlock') return false;
    if (n.isText && !n.marks.some(m => m.type.name === 'code') && n.text.includes('#')) {
      for (const m of n.text.matchAll(TAG)) {
        const od = pos + m.index + m[1].length;
        // „a” + pogrubione „#b” to jeden wyraz, a nie tag
        if (!m[1] && m.index === 0 && od > 0 && rodzic) { const $p = doc.resolve(pos); if ($p.nodeBefore?.isText && !/\s$/.test($p.nodeBefore.text)) continue; }
        d.push(Decoration.inline(od, od + m[2].length, { class: 'tag-w-tekscie', 'data-tag': m[2].slice(1) }));
      }
    }
    return true;
  });
  return DecorationSet.create(doc, d);
}
export const Tagi = Extension.create({
  name: 'tagi',
  addProseMirrorPlugins() {
    const key = new PluginKey('tagi');
    return [new Plugin({
      key,
      state: { init: (_, s) => dekoracjeTagow(s.doc), apply: (tr, s) => (tr.docChanged ? dekoracjeTagow(tr.doc) : s) },
      props: {
        decorations: s => key.getState(s),
        handleClick(_, __, e) {
          const t = e.target.closest?.('[data-tag]');
          if (!t || !(e.ctrlKey || e.metaKey)) return false;
          szukane.value = ''; widok.value = { typ: 'notatki', filtr: { rodzaj: 'tag', id: t.dataset.tag } };
          return true;
        },
      },
    })];
  },
});

/* ---------- przenoszenie bloków ---------- */
function blokKursora($p) {
  for (let d = $p.depth; d > 0; d--) if (['listItem', 'taskItem'].includes($p.node(d).type.name)) return d;
  return 1;
}
export function przesun(view, kier) {
  const { state } = view;
  const s = state.selection;
  const $f = s.$from;
  let pos, rodzic, i;
  if (s instanceof NodeSelection && $f.depth === 0) { pos = s.from; rodzic = state.doc; i = $f.index(0); } else {
    if (!$f.depth) return false;
    const d = blokKursora($f);
    pos = $f.before(d); rodzic = $f.node(d - 1); i = $f.index(d - 1);
  }
  const j = i + kier;
  if (j < 0 || j >= rodzic.childCount) return true;
  const ten = rodzic.child(i), tamten = rodzic.child(j);
  const od = kier < 0 ? pos - tamten.nodeSize : pos;
  const tr = state.tr.replaceWith(od, od + ten.nodeSize + tamten.nodeSize, Fragment.fromArray(kier < 0 ? [ten, tamten] : [tamten, ten]));
  const nowa = kier < 0 ? od : pos + tamten.nodeSize;
  if (s instanceof NodeSelection) tr.setSelection(NodeSelection.create(tr.doc, nowa));
  else { const p = x => Math.min(nowa + (x - pos), tr.doc.content.size); tr.setSelection(TextSelection.between(tr.doc.resolve(p(s.anchor)), tr.doc.resolve(p(s.head)))); }
  view.dispatch(tr.scrollIntoView());
  return true;
}
export const Przenoszenie = Extension.create({
  name: 'przenoszenie',
  addKeyboardShortcuts: () => ({ 'Alt-ArrowUp': ({ editor }) => przesun(editor.view, -1), 'Alt-ArrowDown': ({ editor }) => przesun(editor.view, 1) }),
});

/* ---------- uchwyt na marginesie ---------- */
const LISTY = ['bulletList', 'orderedList', 'taskList'];
function blokPrzy(view, y) {
  let rodzic = view.state.doc, start = 0, wynik = null;
  for (;;) {
    const poz = [];
    rodzic.forEach((n, o) => poz.push([start + o, n]));
    let lo = 0, hi = poz.length - 1, traf = null;
    while (lo <= hi) {
      const s = (lo + hi) >> 1;
      const dom = view.nodeDOM(poz[s][0]);
      if (!dom?.getBoundingClientRect) return wynik;
      const r = dom.getBoundingClientRect();
      if (y < r.top - 3) hi = s - 1; else if (y > r.bottom + 3) lo = s + 1; else { traf = { pos: poz[s][0], node: poz[s][1], dom, r }; break; }
    }
    if (!traf) return wynik;
    wynik = traf;
    if (!LISTY.includes(traf.node.type.name)) return wynik;
    rodzic = traf.node; start = traf.pos + 1;
  }
}
export const Uchwyt = Extension.create({
  name: 'uchwyt',
  addOptions: () => ({ menu: () => {} }),
  addProseMirrorPlugins() {
    const { menu } = this.options;
    const { editor } = this;
    return [new Plugin({
      view(view) {
        const host = view.dom.closest('.kartka');
        if (!host) return {};
        const box = document.createElement('div');
        box.className = 'uchwyt';
        const plus = document.createElement('button');
        const lap = document.createElement('button');
        plus.type = lap.type = 'button';
        plus.innerHTML = svg('plus', 16); plus.title = 'Wstaw blok poniżej'; plus.setAttribute('aria-label', plus.title);
        lap.innerHTML = svg('grip', 16); lap.title = 'Przeciągnij, żeby przenieść. Kliknij po więcej.'; lap.setAttribute('aria-label', 'Blok: przenieś lub zmień'); lap.draggable = true;
        plus.tabIndex = lap.tabIndex = -1;
        box.append(plus, lap); host.append(box);
        let teraz = null;
        const schowaj = () => { box.classList.remove('widac'); teraz = null; };
        const rusz = e => {
          if (!editor.isEditable || e.buttons) return;
          if (box.contains(e.target)) return;
          const b = blokPrzy(view, e.clientY);
          if (!b) return schowaj();
          if (teraz?.pos === b.pos && teraz.dom === b.dom) return;
          teraz = b;
          const h = host.getBoundingClientRect();
          const styl = getComputedStyle(b.dom);
          const lh = parseFloat(styl.lineHeight) || 26;
          const gora = b.r.top - h.top + (parseFloat(styl.paddingTop) || 0) + Math.min(lh, b.r.height) / 2 - 13;
          box.style.top = gora + 'px';
          box.classList.add('widac');
        };
        const zaznacz = () => { const tr = view.state.tr.setSelection(NodeSelection.create(view.state.doc, teraz.pos)); view.dispatch(tr); };
        plus.onmousedown = e => e.preventDefault();
        plus.onclick = () => {
          if (!teraz) return;
          const { node, pos } = teraz;
          const wLiscie = ['listItem', 'taskItem'].includes(node.type.name);
          const za = pos + node.nodeSize;
          if (wLiscie) editor.chain().focus().insertContentAt(za, { type: node.type.name, content: [{ type: 'paragraph' }] }).setTextSelection(za + 2).run();
          else editor.chain().focus().insertContentAt(za, { type: 'paragraph', content: [{ type: 'text', text: '/' }] }).setTextSelection(za + 2).run();
          schowaj();
        };
        lap.onclick = e => { if (teraz) { zaznacz(); view.focus(); menu(e, lap, teraz.pos); } };
        lap.ondragstart = e => {
          if (!teraz) return;
          zaznacz();
          const s = view.state.selection;
          e.dataTransfer.effectAllowed = 'move';
          e.dataTransfer.setData('text/plain', teraz.node.textContent);
          e.dataTransfer.setDragImage(teraz.dom, 0, 0);
          view.dragging = { slice: s.content(), move: true };
          document.body.classList.add('przeciaganie');
        };
        lap.ondragend = () => { view.dragging = null; document.body.classList.remove('przeciaganie'); schowaj(); };
        host.addEventListener('mousemove', rusz);
        host.addEventListener('mouseleave', schowaj);
        return { update: (v, p) => { if (!p.doc.eq(v.state.doc)) schowaj(); }, destroy: () => { host.removeEventListener('mousemove', rusz); host.removeEventListener('mouseleave', schowaj); box.remove(); } };
      },
    })];
  },
});
