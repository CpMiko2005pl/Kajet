// Import (Markdown, HTML, tekst) i eksport (treść jako samodzielny HTML do pliku, PDF-a i druku).
import { Marked } from 'marked';
import katex from 'katex';
import { generateJSON, generateHTML } from '@tiptap/core';
import bricLatin from '@fontsource-variable/bricolage-grotesque/files/bricolage-grotesque-latin-wght-normal.woff2';
import bricExt from '@fontsource-variable/bricolage-grotesque/files/bricolage-grotesque-latin-ext-wght-normal.woff2';
import figLatin from '@fontsource-variable/figtree/files/figtree-latin-wght-normal.woff2';
import figExt from '@fontsource-variable/figtree/files/figtree-latin-ext-wght-normal.woff2';
import figLatinI from '@fontsource-variable/figtree/files/figtree-latin-wght-italic.woff2';
import figExtI from '@fontsource-variable/figtree/files/figtree-latin-ext-wght-italic.woff2';
import litLatin from '@fontsource-variable/literata/files/literata-latin-wght-normal.woff2';
import litExt from '@fontsource-variable/literata/files/literata-latin-ext-wght-normal.woff2';
import litLatinI from '@fontsource-variable/literata/files/literata-latin-wght-italic.woff2';
import litExtI from '@fontsource-variable/literata/files/literata-latin-ext-wght-italic.woff2';
import patLatin from '@fontsource/patrick-hand/files/patrick-hand-latin-400-normal.woff2';
import patExt from '@fontsource/patrick-hand/files/patrick-hand-latin-ext-400-normal.woff2';
import jetLatin from '@fontsource-variable/jetbrains-mono/files/jetbrains-mono-latin-wght-normal.woff2';
import jetExt from '@fontsource-variable/jetbrains-mono/files/jetbrains-mono-latin-ext-wght-normal.woff2';
import { rozszerzeniaTresci } from './edytor/rozszerzenia.js';
import { RAMKI, rozmiar } from './edytor/wezly.js';
import { K, aktywne, notatki, ustawienia, nowaNotatka, dodajFolder, sprobuj, toast, widok, szukane, folder } from './stan.js';
import { norm } from '../wspolne/doc.js';
import { zIso, MIESIACE_D, dataSlownie, dzis, ile } from './daty.js';

/* ==================== Markdown → HTML ==================== */
const html = s => String(s).replace(/[&<>"]/g, z => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[z]));
const od = wzor => src => { const i = src.search(wzor); return i < 0 ? undefined : i; };

const md = new Marked({
  gfm: true,
  extensions: [
    {
      name: 'wzorBlok', level: 'block', start: od(/^ {0,3}\$\$/m),
      tokenizer(src) { const m = /^ {0,3}\$\$[ \t]*\n?([\s\S]+?)\n?[ \t]*\$\$[ \t]*(?:\n+|$)/.exec(src); return m && !/\n\s*\n/.test(m[1]) ? { type: 'wzorBlok', raw: m[0], latex: m[1].trim() } : undefined; },
      renderer: t => `<div data-type="block-math" data-latex="${html(t.latex)}"></div>`,
    },
    {
      name: 'wzorTekst', level: 'inline', start: od(/\$/),
      tokenizer(src) { const m = /^\$\$([^$\n]+)\$\$(?!\$)/.exec(src) || /^\$(?![\s$])([^$\n]*[^$\s\\])\$(?![\d$])/.exec(src); return m ? { type: 'wzorTekst', raw: m[0], latex: m[1].trim() } : undefined; },
      renderer: t => `<span data-type="inline-math" data-latex="${html(t.latex)}"></span>`,
    },
    {
      name: 'wiki', level: 'inline', start: od(/!?\[\[/),
      tokenizer(src) { const m = /^(!?)\[\[([^[\]\n]+)\]\]/.exec(src); return m ? { type: 'wiki', raw: m[0], osadzone: !!m[1], tytul: m[2].split('|')[0].split('#')[0].trim() || m[2].trim(), calosc: m[2] } : undefined; },
      renderer: t => (t.osadzone && /\.\w{2,5}$/.test(t.tytul) ? html(`[obraz: ${t.tytul}]`) : `<span data-notatka="" data-tytul="${html(t.tytul)}">${html(t.calosc)}</span>`),
    },
    {
      name: 'zakreslenie', level: 'inline', start: od(/==/),
      tokenizer(src) { const m = /^==(?=[^\s=])([^\n]*?[^\s=])==(?!=)/.exec(src); return m ? { type: 'zakreslenie', raw: m[0], tokens: this.lexer.inlineTokens(m[1]) } : undefined; },
      renderer(t) { return `<mark>${this.parser.parseInline(t.tokens)}</mark>`; },
    },
    {
      name: 'termin', level: 'inline', start: od(/📅/u),
      tokenizer(src) { const m = /^📅\uFE0F?\s*(\d{4}-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\d|3[01]))(?!\d)/u.exec(src); return m ? { type: 'termin', raw: m[0], data: m[1] } : undefined; },
      renderer: t => `<span data-termin="${t.data}">${t.data}</span>`,
    },
  ],
});

/* ==================== czyszczenie i dopasowanie do naszych węzłów ==================== */
const ZBEDNE = 'script, style, iframe, frame, frameset, object, embed, applet, link, meta, base, template, noscript, svg, math, form > button, button, select, textarea, video, dialog, head, title, nav, canvas';
const ATRYBUTY = new Set(['href', 'src', 'alt', 'colspan', 'rowspan', 'colwidth', 'start', 'open', 'type', 'checked', 'data-type', 'data-latex', 'data-checked', 'data-color', 'data-ramka', 'data-rodzaj', 'data-notatka', 'data-id', 'data-tytul',
  'data-termin', 'data-obraz', 'data-szer', 'data-wyr', 'data-podpis', 'data-plik', 'data-nagranie', 'data-src', 'data-nazwa', 'data-rozmiar', 'data-czas']);
const CALLOUTY = {
  note: 'info', info: 'info', abstract: 'info', summary: 'info', todo: 'info', tip: 'pomysl', hint: 'pomysl', success: 'pomysl', check: 'pomysl', done: 'pomysl', example: 'pomysl', idea: 'pomysl',
  warning: 'uwaga', attention: 'uwaga', question: 'uwaga', help: 'uwaga', faq: 'uwaga', important: 'wazne', caution: 'wazne', danger: 'wazne', error: 'wazne', bug: 'wazne', failure: 'wazne', quote: 'cytat', cite: 'cytat',
};
const bezSteru = s => String(s || '').replace(/[\u0000-\u0020\u007f-\u009f]/g, '');
const ZAL = /^kajet:\/\/zal\/[\w-]+\.\w+$/;
const dobryLink = s => /^(https?:\/\/|mailto:)/i.test(bezSteru(s)) || ZAL.test(s);
const dobryObraz = s => /^https?:\/\//i.test(bezSteru(s)) || ZAL.test(s) || /^data:image\/(png|jpe?g|gif|webp|avif|bmp);base64,/i.test(s);
const nazwaZeSciezki = s => { let n = String(s).split(/[?#]/)[0].split(/[\\/]/).pop(); try { n = decodeURIComponent(n); } catch { /* zostaje jak jest */ } return n; };
const bezRozszerzenia = s => s.replace(/\.(md|markdown|html?|txt)$/i, '');
const rozwin = e => e.replaceWith(...e.childNodes);

function przygotuj(tresc) {
  // dokument z DOMParsera jest martwy: nic się w nim nie uruchamia ani nie pobiera
  const dok = new DOMParser().parseFromString(tresc, 'text/html');
  const b = dok.body;
  const nowy = (tag, atr = {}, ...dzieci) => { const e = dok.createElement(tag); for (const [k, v] of Object.entries(atr)) e.setAttribute(k, v); e.append(...dzieci); return e; };

  b.querySelectorAll(ZBEDNE).forEach(e => e.remove());
  for (const e of b.querySelectorAll('*')) {
    // z wyglądu zostaje tylko kolor tekstu i podkreślenia
    const kolor = e.tagName === 'SPAN' || e.tagName === 'FONT' ? e.style?.color || e.getAttribute('color') : '';
    const tlo = e.tagName === 'MARK' ? e.style?.backgroundColor : '';
    const wyr = /^(P|H[1-4])$/.test(e.tagName) && /^(center|right|justify)$/.test(e.style?.textAlign) ? e.style.textAlign : '';
    const jezyk = e.tagName === 'CODE' ? /(?:^|\s)(language-[\w+#-]+)/.exec(e.className)?.[1] : '';
    for (const a of [...e.attributes]) if (!ATRYBUTY.has(a.name)) e.removeAttribute(a.name);
    if (jezyk) e.className = jezyk;
    if (kolor) e.style.color = kolor;
    if (tlo) e.style.backgroundColor = tlo;
    if (wyr) e.style.textAlign = wyr;
    if (e.hasAttribute('data-src') && !ZAL.test(e.getAttribute('data-src'))) e.removeAttribute('data-src');
  }
  for (const a of b.querySelectorAll('a')) {
    const h = a.getAttribute('href');
    if (h && dobryLink(h)) continue;
    if (h && /\.(md|markdown|html?)([#?].*)?$/i.test(h) && !/^[a-z][\w+.-]*:/i.test(bezSteru(h))) a.replaceWith(nowy('span', { 'data-notatka': '', 'data-tytul': bezRozszerzenia(nazwaZeSciezki(h)), 'data-zapas': a.textContent }, a.textContent));
    else rozwin(a);
  }
  for (const f of b.querySelectorAll('figure:not([data-obraz])')) {
    const img = f.querySelector('img'), op = f.querySelector('figcaption');
    if (img && op) { img.setAttribute('alt', op.textContent.trim()); op.remove(); }
  }
  for (const i of b.querySelectorAll('img')) {
    const src = i.getAttribute('src') || '', alt = (i.getAttribute('alt') || '').trim();
    if (!dobryObraz(src)) { (i.closest('figure[data-obraz]') || i).replaceWith(nowy('span', { 'data-brak-obrazu': '' }, `[obraz: ${alt || nazwaZeSciezki(src) || 'bez nazwy'}]`)); continue; }
    if (alt && !/\.\w{3,4}$/.test(alt)) i.setAttribute('data-podpis', alt);
    // obraz to u nas osobny blok, więc wychodzi z akapitu, a puste resztki akapitu znikają
    const p = i.closest('p');
    if (!p) continue;
    const reszta = dok.createRange();
    reszta.setStart(p, 0); reszta.setEndBefore(i);
    const przed = nowy('p', {}, reszta.extractContents());
    if (przed.textContent.trim() || przed.querySelector('img, [data-latex]')) p.before(przed);
    p.before(i);
    if (!p.textContent.trim() && !p.querySelector('img, [data-latex]')) p.remove(); else if (p.firstChild.nodeName === 'BR') p.firstChild.remove();
  }
  for (const c of b.querySelectorAll('pre > code')) if (c.lastChild?.nodeType === 3) c.lastChild.data = c.lastChild.data.replace(/\n$/, '');
  for (const e of b.querySelectorAll('h5, h6')) e.replaceWith(nowy('h4', {}, ...e.childNodes));

  // > [!NOTE] → ramka (najgłębsze najpierw)
  for (const q of [...b.querySelectorAll('blockquote')].reverse()) {
    const p = q.firstElementChild;
    const w = p?.tagName === 'P' ? p.firstChild : null;
    const m = w?.nodeType === 3 && /^\s*\[!([\w-]+)\][+-]?[ \t]*([^\n]*)(\n?)/.exec(w.data);
    if (!m) continue;
    w.data = w.data.slice(m[0].length);
    if (m[2] && !m[3] && w.nextSibling) w.data = m[2] + w.data; // to nie tytuł, tylko początek zdania z dalszym formatowaniem
    else if (m[2].trim()) p.before(nowy('p', {}, nowy('strong', {}, m[2].trim())));
    if (w.nextSibling?.nodeName === 'BR' && !w.data.trim()) w.nextSibling.remove();
    if (!p.textContent.trim() && !p.querySelector('img, [data-latex]') && q.children.length > 1) p.remove();
    q.replaceWith(nowy('div', { 'data-ramka': '', 'data-rodzaj': CALLOUTY[m[1].toLowerCase()] || 'info' }, ...q.childNodes));
  }

  // listy z polami wyboru → lista zadań; zwykłe punkty z tej samej listy zostają zwykłe
  const pole = li => (li.tagName === 'LI' ? li.querySelector(':scope > input[type="checkbox"], :scope > p:first-child > input[type="checkbox"], :scope > label > input[type="checkbox"], :scope > p:first-child > label > input[type="checkbox"]') : null);
  for (const l of [...b.querySelectorAll('ul:not([data-type="taskList"]), ol')].reverse()) {
    const li = [...l.children];
    if (!li.some(pole)) continue;
    let biezaca = null;
    for (const x of li) {
      const c = pole(x), typ = c ? 'z' : 'p';
      if (biezaca?.typ !== typ) { biezaca = { typ, el: c ? nowy('ul', { 'data-type': 'taskList' }) : nowy(l.tagName) }; l.before(biezaca.el); }
      if (c) {
        x.setAttribute('data-type', 'taskItem'); x.setAttribute('data-checked', String(c.hasAttribute('checked')));
        const et = c.closest('label');
        c.remove();
        if (et && x.contains(et)) rozwin(et);
        x.replaceChildren(nowy('div', {}, ...x.childNodes));
      }
      biezaca.el.append(x);
    }
    l.remove();
  }
  b.querySelectorAll('input').forEach(e => e.remove());

  for (const d of b.querySelectorAll('details')) {
    const s = d.querySelector(':scope > summary') || nowy('summary', {}, 'Szczegóły');
    const gotowe = d.querySelector(':scope > div[data-type="detailsContent"]');
    if (!gotowe) { s.remove(); d.replaceChildren(s, nowy('div', { 'data-type': 'detailsContent' }, ...d.childNodes)); }
  }
  return b;
}

/* span[data-notatka] → link, jeśli wiadomo dokąd; inaczej zwykły tekst */
function polacz(b, znajdz) {
  for (const s of b.querySelectorAll('span[data-notatka]')) {
    const id = s.getAttribute('data-id'), tytul = s.getAttribute('data-tytul') || s.textContent;
    const cel = (id && notatki.value.has(id) && { id, tytul: notatki.value.get(id).tytul || tytul }) || znajdz(tytul);
    if (cel) { s.setAttribute('data-id', cel.id); s.setAttribute('data-tytul', cel.tytul); s.textContent = cel.tytul; } else if (s.hasAttribute('data-zapas')) rozwin(s); else s.replaceWith(id ? tytul : `[[${s.textContent}]]`);
  }
}
function wsrodNotatek() {
  const m = new Map();
  for (const n of [...aktywne.value].sort((a, b) => a.zmieniono - b.zmieniono)) if (n.tytul && !n.zamkniete) m.set(norm(n.tytul).trim(), { id: n.id, tytul: n.tytul });
  return t => m.get(norm(t).trim());
}
const zMarkdownu = tekst => md.parse(String(tekst).replace(/^\uFEFF/, ''), { async: false });

/** Markdown (np. wklejony) → bezpieczny HTML zrozumiały dla edytora. */
export function markdownNaHtml(tekst) {
  const b = przygotuj(zMarkdownu(tekst));
  polacz(b, wsrodNotatek());
  return b.innerHTML;
}

/** Czy zwykły tekst wygląda na Markdown? Ostrożnie: jeden „#” albo myślnik to za mało. */
export function wygladaNaMarkdown(tekst) {
  const t = String(tekst || '').replace(/\r/g, '');
  if (t.length < 4) return false;
  const linie = t.split('\n');
  const ileLinii = w => linie.filter(l => w.test(l)).length;
  if (/^ {0,3}(```|~~~)[^\n`]*\n[\s\S]*?\n {0,3}\1/m.test(t)) return true;
  if (/^\s*[-*+] \[[ xX]\] \S/m.test(t) || /^>\s*\[!\w+\]/m.test(t)) return true;
  if (/^\s*\|?.*\|.*\n\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)+\|?\s*$/m.test(t)) return true;
  const naglowki = ileLinii(/^#{1,6} \S/);
  let p = 0;
  if (/^#{2,6} \S/m.test(t)) p += 2; else if (naglowki === 1 && /^# \S/.test(t) && linie.length > 2) p += 2; else if (naglowki) p += 1;
  if (ileLinii(/^\s*[-*+] \S/) >= 2) p += 2;
  if (ileLinii(/^\s*\d{1,3}[.)] \S/) >= 2) p += 2;
  if (/!?\[[^\]\n]+\]\((https?:|mailto:)[^\s)]+\)/.test(t)) p += 2;
  if (/(^|[\s(])(\*\*|__)(?=\S)[^\n]*?\S\2(?=$|[\s.,;:!?)])/m.test(t)) p += 2;
  if (/(^|\s)`[^`\n]+`/.test(t)) p += 1;
  if (ileLinii(/^> \S/) >= 1) p += 1;
  if (/^\$\$/m.test(t)) p += 2;
  // kod źródłowy też miewa „# komentarz” i listy myślników
  if (/[;{}]\s*$/m.test(t) && ileLinii(/[;{}]\s*$/) > linie.length / 3) p -= 2;
  return p >= 2;
}

/* ==================== import ==================== */
function naglowekYaml(t) {
  const m = /^\uFEFF?---[ \t]*\n([\s\S]*?)\n(?:---|\.\.\.)[ \t]*(?:\n|$)/.exec(t);
  if (!m || !/^[\w-]+[ \t]*:/m.test(m[1])) return { reszta: t, dane: {} };
  const dane = {};
  let klucz = null;
  const czysty = s => s.trim().replace(/^(["'])(.*)\1$/, '$2');
  for (const l of m[1].split('\n')) {
    const k = /^([\w-]+)[ \t]*:[ \t]*(.*)$/.exec(l), el = /^\s*-\s+(.*)$/.exec(l);
    if (k) { klucz = k[1].toLowerCase(); const w = k[2].trim(); dane[klucz] = /^\[.*\]$/.test(w) ? w.slice(1, -1).split(',').map(czysty).filter(Boolean) : czysty(w); } else if (el && klucz) dane[klucz] = [].concat(dane[klucz] || [], czysty(el[1]));
  }
  return { reszta: t.slice(m[0].length), dane };
}
const naTagi = x => [...new Set((Array.isArray(x) ? x : String(x || '').split(/[,\s]+/)).map(s => String(s).trim().replace(/^#/, '').replace(/\s+/g, '-').replace(/[^\p{L}\p{N}_/-]/gu, '')).filter(s => /^\p{L}/u.test(s)))];

function wczytajPlik({ nazwa, typ, tresc }) {
  const zPliku = bezRozszerzenia(nazwaZeSciezki(nazwa));
  let t = String(tresc).replace(/\r\n?/g, '\n'), dane = {}, b, tytul = '';
  if (typ === 'txt') b = przygotuj(t.split('\n').map(l => (l.trim() ? `<p>${html(l)}</p>` : '')).join(''));
  else {
    if (typ === 'md') { ({ reszta: t, dane } = naglowekYaml(t)); t = zMarkdownu(t); } else tytul = new DOMParser().parseFromString(t, 'text/html').title.trim();
    b = przygotuj(t);
    const h1 = b.querySelector('h1');
    const zH1 = h1?.textContent.replace(/\s+/g, ' ').trim();
    if (typeof dane.title === 'string' && dane.title) tytul = dane.title; else if (zH1) tytul = zH1;
    if (h1 && (!zH1 || norm(zH1) === norm(tytul)) && !h1.closest('table, blockquote, details, [data-ramka]')) {
      const przed = document.createRange(); // w treści tytuł byłby drugi raz, ale tylko gdy naprawdę stoi na początku
      przed.setStart(b, 0); przed.setEndBefore(h1);
      if (!przed.toString().trim()) { const pudelko = h1.parentElement; h1.remove(); if (pudelko.tagName === 'HEADER' && !pudelko.textContent.trim()) pudelko.remove(); }
    }
  }
  return { b, tytul: (tytul || zPliku).slice(0, 300), zPliku, tagi: naTagi(dane.tags ?? dane.tagi), brakObrazow: b.querySelectorAll('[data-brak-obrazu]').length };
}

async function obrazyDoPlikow(doc) {
  const wezly = [];
  (function idz(n) { if (n.type === 'obraz' && n.attrs.src.startsWith('data:')) wezly.push(n); n.content?.forEach(idz); })(doc);
  const gotowe = new Map();
  for (const n of wezly) {
    const { src } = n.attrs;
    if (!gotowe.has(src)) {
      const [, roz, dane] = /^data:image\/([\w+.-]+);base64,(.*)$/s.exec(src) || [];
      gotowe.set(src, dane ? (await K.zalacznik.dodaj({ nazwa: 'obraz.' + roz.toLowerCase().replace('jpeg', 'jpg'), dane: Uint8Array.from(atob(dane.replace(/\s/g, '')), x => x.charCodeAt(0)) })).src : src);
    }
    n.attrs = { ...n.attrs, src: gotowe.get(src) };
  }
}

export async function importuj() {
  const pliki = await sprobuj(() => K.import.pliki(), 'Nie udało się wczytać plików');
  if (!pliki?.length) return [];
  const wczytane = [];
  for (const p of pliki) { const w = await sprobuj(() => wczytajPlik(p), `Nie udało się odczytać „${p.nazwa}”`); if (w) wczytane.push(w); }
  if (!wczytane.length) return [];

  const w = widok.value;
  const tutaj = w.typ === 'notatki' && w.filtr?.rodzaj === 'folder' && folder(w.filtr.id) ? w.filtr.id : null;
  const gdzie = wczytane.length > 1 ? dodajFolder(tutaj, `Import, ${dataSlownie(dzis())}`).id : tutaj;

  // Najpierw puste notatki: gdy powstanie treść, wszystkie linki mają już dokąd prowadzić.
  for (const x of wczytane) x.meta = await nowaNotatka({ tytul: x.tytul, tagi: x.tagi, folder: gdzie, ulubiona: false }, false);
  const nowe = wczytane.filter(x => x.meta);
  const mapa = new Map();
  for (const x of nowe) mapa.set(norm(x.zPliku).trim(), { id: x.meta.id, tytul: x.tytul });
  for (const x of nowe) mapa.set(norm(x.tytul).trim(), { id: x.meta.id, tytul: x.tytul });
  const stare = wsrodNotatek();
  const roz = rozszerzeniaTresci();
  const zle = [];
  for (const x of nowe) {
    const ok = await sprobuj(async () => {
      polacz(x.b, t => mapa.get(norm(t).trim()) || stare(t));
      const doc = generateJSON(x.b.innerHTML, roz);
      await obrazyDoPlikow(doc);
      const meta = await K.notatka.zapisz({ id: x.meta.id, doc });
      const m = new Map(notatki.value); m.set(meta.id, meta); notatki.value = m;
      return true;
    }, `Nie udało się wczytać treści „${x.tytul}”`);
    if (!ok) zle.push(x);
  }
  const udane = nowe.filter(x => !zle.includes(x));
  for (const x of zle) await sprobuj(async () => { await K.notatka.usun(x.meta.id); const m = new Map(notatki.value); m.delete(x.meta.id); notatki.value = m; });
  if (udane.length) {
    const brak = udane.reduce((s, x) => s + x.brakObrazow, 0);
    szukane.value = '';
    widok.value = { typ: 'notatki', filtr: gdzie ? { rodzaj: 'folder', id: gdzie } : { rodzaj: 'wszystkie' } };
    toast(`Zaimportowano ${ile(udane.length, 'notatkę', 'notatki', 'notatek')}.${brak ? ` Brakuje obrazów, które leżały obok plików: ${brak}.` : ''}`, null, brak ? 9000 : 5000);
  }
  return udane.map(x => x.meta.id);
}

/* ==================== eksport ==================== */
const PISMA = {
  figtree: ['Figtree', "'Segoe UI', system-ui, sans-serif", [[figLatin, figExt, 'normal', '300 900'], [figLatinI, figExtI, 'italic', '300 900']]],
  literata: ['Literata', 'Georgia, serif', [[litLatin, litExt, 'normal', '200 900'], [litLatinI, litExtI, 'italic', '200 900']]],
  odreczna: ['Patrick Hand', "'Segoe Print', cursive", [[patLatin, patExt, 'normal', '400']]],
  mono: ['JetBrains', 'Consolas, monospace', [[jetLatin, jetExt, 'normal', '100 800']]],
};
const kroj = (rodzina, pliki) => pliki.map(([a, b, styl, waga]) => [[b, 'U+0100-02FF, U+1E00-1EFF, U+20A0-20C0'], [a, 'U+0000-00FF, U+2000-206F, U+2190-2193, U+2212']]
  .map(([u, zakres]) => `@font-face { font-family: ${rodzina}; font-style: ${styl}; font-weight: ${waga}; src: url("${u}") format("woff2"); unicode-range: ${zakres}; }`).join('\n')).join('\n');

function styl(pismo) {
  const [rodzina, zapas, pliki] = PISMA[pismo] || PISMA.figtree;
  return `${kroj(`'${rodzina}'`, pliki)}
${kroj('Bricolage', [[bricLatin, bricExt, 'normal', '200 800']])}
:root { color-scheme: light; print-color-adjust: exact; -webkit-print-color-adjust: exact; }
* { box-sizing: border-box; }
body { max-width: 760px; margin: 0 auto; padding: 48px 24px 80px; color: #1c2236; background: #fff; font: ${pismo === 'odreczna' ? 18 : 16}px/1.6 '${rodzina}', ${zapas}; overflow-wrap: break-word; }
h1, h2, h3, h4 { font-family: Bricolage, 'Segoe UI', system-ui, sans-serif; line-height: 1.22; margin: 1.5em 0 .4em; letter-spacing: -.01em; }
h1 { font-size: 1.62em; } h2 { font-size: 1.34em; } h3 { font-size: 1.14em; } h4 { font-size: 1em; }
.tytul { font-size: 2.1em; margin: 0 0 .2em; font-weight: 750; } .tagi { color: #586079; margin: 0 0 1.4em; font-size: .9em; } .tytul:last-child { margin-bottom: .8em; }
p { margin: 0 0 .55em; } ul, ol { margin: 0 0 .6em; padding-left: 1.5em; } li > p, li > div > p { margin: 0; } li > ul, li > ol { margin: 0; }
a { color: #2743c4; } img { display: block; max-width: 100%; height: auto; border-radius: 6px; } figure { max-width: 100%; margin: 1em auto; }
figure img { width: 100%; } figure[data-wyr="lewo"] { margin-left: 0; } figure[data-wyr="prawo"] { margin-right: 0; } figcaption { margin-top: .4em; text-align: center; font-size: .88em; color: #586079; }
ul[data-type="taskList"] { list-style: none; padding-left: 0; } ul[data-type="taskList"] > li { display: flex; gap: .6em; } ul[data-type="taskList"] > li > div { flex: 1; min-width: 0; }
.pole { flex: none; width: 1em; height: 1em; margin-top: .3em; border: 1.5px solid #6f778f; border-radius: 3px; } .pole.tak { background: #2743c4 url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'%3E%3Cpath d='M3.5 8.5l3 3 6-7' fill='none' stroke='%23fff' stroke-width='2.2'/%3E%3C/svg%3E") center / contain; border-color: #2743c4; }
blockquote { margin: 0 0 .8em; padding-left: 1em; border-left: 3px solid #a9b4e2; color: #586079; }
.ramka { --rk: #2f6fd6; margin: .8em 0 1em; padding: .75em 1em; border-radius: 8px; background: color-mix(in srgb, var(--rk) 9%, #fff); border: 1px solid color-mix(in srgb, var(--rk) 26%, #fff); } .ramka > :last-child { margin-bottom: 0; } .ramka > .ramka-nazwa { margin: 0 0 .2em; font-size: .85em; font-weight: 700; color: color-mix(in srgb, var(--rk) 75%, #1c2236); }
.ramka[data-rodzaj="pomysl"] { --rk: #1f8a62; } .ramka[data-rodzaj="uwaga"] { --rk: #cf8a14; } .ramka[data-rodzaj="wazne"] { --rk: #cf3f52; } .ramka[data-rodzaj="cytat"] { --rk: #8a4cc7; }
pre { margin: .8em 0 1em; padding: .8em 1em; border-radius: 8px; background: #f2f3f7; white-space: pre-wrap; } code { font-family: ${pismo === 'mono' ? 'JetBrains, ' : ''}Consolas, Menlo, monospace; font-size: .88em; } :not(pre) > code { padding: .1em .35em; border-radius: 4px; background: #eef0f5; }
table { width: 100%; margin: .8em 0 1em; border-collapse: collapse; table-layout: fixed; } th, td { border: 1px solid #c5cad8; padding: .4em .65em; vertical-align: top; text-align: left; } th { background: #eef1fb; } td > :last-child, th > :last-child { margin-bottom: 0; }
mark { color: inherit; background: #fff0a3; border-radius: 2px; } hr { margin: 1.8em 0; border: 0; border-top: 1px solid #c5cad8; }
details { margin: .4em 0 .8em; } summary { font-weight: 650; } details > div { padding-left: 1.1em; }
.termin { white-space: nowrap; font-weight: 600; } .link-notatki { color: #2743c4; font-weight: 550; } .zalacznik { margin: .6em 0; padding: .55em .8em; border: 1px solid #c5cad8; border-radius: 8px; } audio { display: block; width: 100%; margin-top: .5em; }
math { font-size: 1.1em; } .wzor { margin: .9em 0; padding: .2em 0; text-align: center; overflow: auto hidden; }
@media print { body { font-size: ${pismo === 'odreczna' ? 13 : 11.5}pt; } .ramka, figure, .wzor, .zalacznik { break-inside: avoid; } .wzor { overflow: visible; } summary { list-style: none; } p { orphans: 2; widows: 2; } }
`;
}

const naCzas = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
function zbuduj(n, { dzwiek = false } = {}) {
  const dok = new DOMParser().parseFromString(generateHTML(n.doc || { type: 'doc', content: [{ type: 'paragraph' }] }, rozszerzeniaTresci()), 'text/html');
  const b = dok.body;
  const el = (tag, klasa, tekst) => { const e = dok.createElement(tag); if (klasa) e.className = klasa; if (tekst) e.textContent = tekst; return e; };
  for (const w of b.querySelectorAll('[data-type="inline-math"], [data-type="block-math"]')) {
    const blok = w.dataset.type === 'block-math';
    w.innerHTML = katex.renderToString(w.dataset.latex || '', { throwOnError: false, trust: false, maxSize: 20, maxExpand: 500, displayMode: blok, output: 'mathml' });
    if (blok) w.className = 'wzor';
  }
  for (const t of b.querySelectorAll('[data-termin]')) { const d = zIso(t.dataset.termin); t.textContent = `${d.getDate()} ${MIESIACE_D[d.getMonth()]} ${d.getFullYear()}`; }
  for (const l of b.querySelectorAll('[data-notatka]')) l.textContent = notatki.value.get(l.dataset.id)?.tytul || l.dataset.tytul || 'Notatka';
  for (const z of b.querySelectorAll('ul[data-type="taskList"] > li')) z.querySelector(':scope > label')?.replaceWith(el('span', 'pole' + (z.dataset.checked === 'true' ? ' tak' : '')));
  for (const r of b.querySelectorAll('.ramka')) if (r.dataset.rodzaj && r.dataset.rodzaj !== 'info') r.prepend(el('p', 'ramka-nazwa', RAMKI[r.dataset.rodzaj]?.[0]));
  for (const d of b.querySelectorAll('details')) d.setAttribute('open', '');
  for (const p of b.querySelectorAll('[data-plik], [data-nagranie]')) {
    const { src, nazwa, rozmiar: r, czas } = p.dataset, nagr = p.hasAttribute('data-nagranie');
    const z = el('div', 'zalacznik', nagr ? `Nagranie: ${nazwa || 'bez nazwy'}${+czas ? `, ${naCzas(+czas)}` : ''}` : `Załącznik: ${nazwa || 'plik'}${+r ? `, ${rozmiar(+r)}` : ''}`);
    if (nagr && dzwiek && src) { const a = el('audio'); a.setAttribute('controls', ''); a.setAttribute('src', src); z.append(a); }
    p.replaceWith(z);
  }
  // pusty akapit ma w edytorze wysokość wiersza
  for (const p of b.querySelectorAll('p:empty')) p.append(el('br'));
  const tytul = el('h1', 'tytul', `${n.ikona ? n.ikona + ' ' : ''}${n.tytul || 'Bez tytułu'}`);
  b.prepend(...[tytul, n.tagi?.length ? el('p', 'tagi', n.tagi.map(t => '#' + t).join('  ')) : null].filter(Boolean));
  return { html: b.innerHTML, css: styl(n.czcionka || ustawienia.value.czcionka) };
}

/** Pyta o miejsce i zapisuje notatkę jako md, html, txt, pdf albo docx. */
export async function eksportuj(id, format) {
  return sprobuj(async () => {
    const n = await K.notatka.wczytaj(id);
    const sciezka = await K.eksport.zapisz({ format, tytul: n.tytul || 'Bez tytułu', doc: n.doc, ...zbuduj(n, { dzwiek: format === 'html' }) });
    if (sciezka) toast(`Zapisano ${String(sciezka).split(/[\\/]/).pop()}.${n.sejf ? ' Ten plik nie jest zaszyfrowany.' : ''}`, null, 7000);
    return sciezka;
  }, 'Nie udało się zapisać pliku');
}

export async function drukuj(id) {
  return sprobuj(async () => {
    const n = await K.notatka.wczytaj(id);
    return K.eksport.drukuj({ tytul: n.tytul || 'Bez tytułu', ...zbuduj(n) });
  }, 'Nie udało się wydrukować');
}
