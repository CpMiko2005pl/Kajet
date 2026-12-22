// Podgląd kartki poza edytorem: te same klasy co w edytorze, treść z JSON-a, bez wstrzykiwania HTML-a z notatek.
import { useMemo } from 'preact/hooks';
import katex from 'katex';
import { ustawienia, AKCENTY, ciemny } from '../stan.js';
import { I } from '../ikony.jsx';
import { terminSlownie, roznica } from '../daty.js';
import { RAMKI } from '../edytor/wezly.js';
import { CZCIONKI, PAPIERY } from '../edytor/kartka.jsx';

const MARKI = {
  bold: x => <strong>{x}</strong>, italic: x => <em>{x}</em>, underline: x => <u>{x}</u>, strike: x => <s>{x}</s>, code: x => <code>{x}</code>,
  subscript: x => <sub>{x}</sub>, superscript: x => <sup>{x}</sup>, link: x => <a>{x}</a>,
  highlight: (x, a) => <mark style={a?.color ? { backgroundColor: a.color } : {}}>{x}</mark>, textStyle: (x, a) => <span style={{ color: a?.color || 'inherit' }}>{x}</span>,
};
const Wzorek = ({ l, blok }) => <span dangerouslySetInnerHTML={useMemo(() => ({ __html: katex.renderToString(l || '', { throwOnError: false, trust: false, displayMode: blok, output: 'html' }) }), [l])} />;
const wezly = l => (l || []).map((n, i) => <Wezel n={n} key={i} />);

function Wezel({ n }) {
  const d = n.content, a = n.attrs || {};
  switch (n.type) {
    case 'text': return (n.marks || []).reduceRight((x, m) => (MARKI[m.type] ? MARKI[m.type](x, m.attrs) : x), n.text);
    case 'paragraph': return <p>{d?.length ? wezly(d) : <br />}</p>;
    case 'heading': { const H = 'h' + a.level; return <H>{wezly(d)}</H>; }
    case 'bulletList': return <ul>{wezly(d)}</ul>;
    case 'orderedList': return <ol start={a.start || 1}>{wezly(d)}</ol>;
    case 'listItem': return <li>{wezly(d)}</li>;
    case 'taskList': return <ul data-type="taskList">{wezly(d)}</ul>;
    case 'taskItem': return <li data-checked={String(!!a.checked)}><label><input type="checkbox" checked={!!a.checked} tabIndex={-1} /></label><div>{wezly(d)}</div></li>;
    case 'blockquote': return <blockquote>{wezly(d)}</blockquote>;
    case 'codeBlock': return <div class="kod"><pre><code>{wezly(d)}</code></pre></div>;
    case 'horizontalRule': return <hr />;
    case 'hardBreak': return <br />;
    case 'table': return <div class="tableWrapper"><table><colgroup>{(d?.[0]?.content || []).map((k, i) => <col key={i} style={k.attrs?.colwidth ? { width: k.attrs.colwidth[0] + 'px' } : {}} />)}</colgroup><tbody>{wezly(d)}</tbody></table></div>;
    case 'tableRow': return <tr>{wezly(d)}</tr>;
    case 'tableHeader': return <th colSpan={a.colspan || 1} rowSpan={a.rowspan || 1}>{wezly(d)}</th>;
    case 'tableCell': return <td colSpan={a.colspan || 1} rowSpan={a.rowspan || 1}>{wezly(d)}</td>;
    case 'details': return <div data-type="details" class="is-open"><button type="button" tabIndex={-1} /><div>{wezly(d)}</div></div>;
    case 'detailsSummary': return <summary>{wezly(d)}</summary>;
    case 'detailsContent': return <div data-type="detailsContent">{wezly(d)}</div>;
    case 'ramka': return <div class="ramka" data-rodzaj={a.rodzaj}><span class="ramka-ik"><I n={(RAMKI[a.rodzaj] || RAMKI.info)[1]} /></span><div class="ramka-tresc">{wezly(d)}</div></div>;
    case 'inlineMath': return <Wzorek l={a.latex} />;
    case 'blockMath': return <div data-type="block-math"><Wzorek l={a.latex} blok /></div>;
    case 'linkNotatki': return <span class="link-notatki">{a.tytul}</span>;
    case 'termin': { const r = roznica(a.data); return <span class="termin" data-kiedy={r < 0 ? 'po' : r === 0 ? 'dzis' : 'potem'}><I n="calendar" s={13} />{terminSlownie(a.data)}</span>; }
    case 'obraz': return <figure class="obraz" data-wyr={a.wyr}><div class="obraz-ramka" style={{ width: (a.szer || 100) + '%' }}><img src={a.src} alt={a.podpis || ''} /></div></figure>;
    case 'plik': case 'nagranie': return <div class="plik"><span class="plik-nazwa">{a.nazwa}</span></div>;
    default: return <>{wezly(d)}</>;
  }
}

export function Probka({ tytul, ikona, doc, klasa = '' }) {
  const u = ustawienia.value;
  return (
    <div class={'probka ' + klasa} inert aria-hidden="true">
      <article class={'kartka papier-' + u.papier} style={{ '--pismo': (CZCIONKI[u.czcionka] || CZCIONKI.figtree)[1] }} data-pismo={u.czcionka}>
        <div class="naglowek">{ikona && <div class="naglowek-ikona">{ikona}</div>}<div class="naglowek-tytul">{tytul}</div></div>
        <div class="host"><div class="tresc">{wezly(doc?.content)}</div></div>
      </article>
    </div>
  );
}

const t = (text, ...marks) => ({ type: 'text', text, ...(marks.length ? { marks: marks.map(type => ({ type })) } : {}) });
const p = (...content) => ({ type: 'paragraph', content });
export const PRZYKLAD = { type: 'doc', content: [
  p(t('Roślina składa '), { ...t('cukier z wody i dwutlenku węgla'), marks: [{ type: 'highlight', attrs: { color: '#ffe56b' } }] }, t(', a energię bierze ze światła.')),
  { type: 'taskList', content: [
    { type: 'taskItem', attrs: { checked: true }, content: [p(t('Przeczytać rozdział 4'))] },
    { type: 'taskItem', attrs: { checked: false }, content: [p(t('Narysować chloroplast'))] },
  ] },
  p(t('Chlorofil', 'bold'), t(' pochłania głównie czerwień i błękit, dlatego liść jest zielony.')),
] };

/* ---------- wspólne wybory wyglądu ---------- */
export const MOTYWY = [['system', 'Jak w systemie'], ['jasny', 'Jasny'], ['ciemny', 'Ciemny']];
const strzalki = (e, lista, wartosc, zmien) => {
  const o = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
  if (!o) return;
  e.preventDefault();
  const i = (lista.indexOf(wartosc) + o + lista.length) % lista.length;
  zmien(lista[i]);
  e.currentTarget.querySelectorAll('[role="radio"]')[i].focus();
};
export const WyborAkcentu = ({ wartosc, zmien }) => (
  <div class="akcenty" role="radiogroup" aria-label="Kolor akcentu" onKeyDown={e => strzalki(e, Object.keys(AKCENTY), wartosc, zmien)}>
    {Object.entries(AKCENTY).map(([k, [nazwa, j, c]]) => (
      <button type="button" role="radio" aria-checked={k === wartosc} tabIndex={k === wartosc ? 0 : -1} class={k === wartosc ? 'wl' : ''} key={k} onClick={() => zmien(k)}>
        <i style={{ background: ciemny.value ? c : j }}>{k === wartosc && <I n="check" s={13} />}</i>{nazwa}
      </button>
    ))}
  </div>
);
export const WyborPapieru = ({ wartosc, zmien }) => (
  <div class="papiery" role="radiogroup" aria-label="Papier" onKeyDown={e => strzalki(e, PAPIERY.map(x => x[0]), wartosc, zmien)}>
    {PAPIERY.map(([k, nazwa]) => (
      <button type="button" role="radio" aria-checked={k === wartosc} tabIndex={k === wartosc ? 0 : -1} class={k === wartosc ? 'wl' : ''} key={k} onClick={() => zmien(k)}><i class={'wycinek ' + k} />{nazwa}</button>
    ))}
  </div>
);
