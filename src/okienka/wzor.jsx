import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import katex from 'katex';
import { Modal, zamknijOkienko } from '../skladniki.jsx';

// [podgląd na przycisku, nazwa, to co wstawiamy]; ¦ to miejsce kursora (albo zaznaczonego tekstu)
const GRUPY = [
  ['Budowa', [
    ['\\frac{a}{b}', 'Ułamek', '\\frac{¦}{}'], ['\\sqrt{x}', 'Pierwiastek', '\\sqrt{¦}'], ['\\sqrt[n]{x}', 'Pierwiastek n-tego stopnia', '\\sqrt[n]{¦}'],
    ['x^{n}', 'Potęga', '^{¦}'], ['x_{i}', 'Indeks dolny', '_{¦}'], ['(x)', 'Nawias dopasowany do wysokości', '\\left( ¦ \\right)'],
    ['\\vec{v}', 'Wektor', '\\vec{¦}'], ['\\begin{cases}a\\\\b\\end{cases}', 'Układ równań', '\\begin{cases} ¦ \\\\  \\end{cases}'],
    ['\\begin{bmatrix}a&b\\\\c&d\\end{bmatrix}', 'Macierz 2 na 2', '\\begin{bmatrix} ¦ &  \\\\  &  \\end{bmatrix}'],
  ]],
  ['Sumy i granice', [
    ['\\sum_{i}^{n}', 'Suma', '\\sum_{i=1}^{n} ¦'], ['\\prod_{i}^{n}', 'Iloczyn', '\\prod_{i=1}^{n} ¦'], ['\\int_{a}^{b}', 'Całka oznaczona', '\\int_{a}^{b} ¦ \\,dx'],
    ['\\int', 'Całka', '\\int ¦ \\,dx'], ['\\lim_{x\\to 0}', 'Granica', '\\lim_{x \\to ¦} '], ["f'(x)", 'Pochodna', "f'(¦)"], ['\\frac{\\partial f}{\\partial x}', 'Pochodna cząstkowa', '\\frac{\\partial ¦}{\\partial x}'],
  ]],
  ['Znaki', [
    ['\\cdot', 'Razy', '\\cdot ¦'], ['\\pm', 'Plus minus', '\\pm ¦'], ['\\leq', 'Mniejsze lub równe', '\\leq ¦'], ['\\geq', 'Większe lub równe', '\\geq ¦'], ['\\neq', 'Różne', '\\neq ¦'],
    ['\\approx', 'W przybliżeniu', '\\approx ¦'], ['\\to', 'Strzałka', '\\to ¦'], ['\\Rightarrow', 'Wynika', '\\Rightarrow ¦'], ['\\infty', 'Nieskończoność', '\\infty ¦'], ['\\in', 'Należy do', '\\in ¦'], ['^\\circ', 'Stopnie', '^\\circ ¦'],
  ]],
  ['Greckie', [
    ...[['alpha', 'Alfa'], ['beta', 'Beta'], ['gamma', 'Gamma'], ['delta', 'Delta'], ['Delta', 'Duża delta'], ['varepsilon', 'Epsilon'], ['theta', 'Theta'], ['lambda', 'Lambda'], ['mu', 'Mi'],
      ['pi', 'Pi'], ['rho', 'Ro'], ['sigma', 'Sigma'], ['Sigma', 'Duża sigma'], ['varphi', 'Fi'], ['omega', 'Omega'], ['Omega', 'Duża omega']].map(([l, n]) => ['\\' + l, n, '\\' + l + ' ¦']),
  ]],
];
const OPCJE = { throwOnError: false, trust: false, maxSize: 20, maxExpand: 500, errorColor: 'var(--tekst2)' };
const Wzorek = ({ l }) => <span aria-hidden="true" dangerouslySetInnerHTML={useMemo(() => ({ __html: katex.renderToString(l, { ...OPCJE, output: 'html' }) }), [l])} />;

export default function Wzor({ o }) {
  const [latex, ustaw] = useState(o.latex || '');
  const [grupa, ustawGrupe] = useState(0);
  const pole = useRef(), podglad = useRef();
  const blad = useMemo(() => {
    try { katex.renderToString(latex, { ...OPCJE, throwOnError: true, strict: false }); return ''; } catch (e) {
      return Number.isFinite(e.position) && e.position < latex.length ? `Sprawdź okolice miejsca: ${latex.slice(Math.max(0, e.position), e.position + 12)}` : 'Wzór jest jeszcze niedokończony.';
    }
  }, [latex]);
  // w trakcie pisania zostaje ostatni poprawny wygląd, a nie czerwony kod
  useLayoutEffect(() => { if (!blad || !podglad.current.firstChild) katex.render(latex, podglad.current, { ...OPCJE, displayMode: !!o.blok }); }, [latex]);
  useEffect(() => { const p = pole.current; p.setSelectionRange(p.value.length, p.value.length); }, []);

  const wstaw = wzor => {
    const p = pole.current;
    p.focus();
    const zazn = p.value.slice(p.selectionStart, p.selectionEnd);
    const od = p.selectionStart, [przed, po] = wzor.split('¦');
    // \cdot x, ale nie \cdotx
    const odstep = /\\[a-zA-Z]+$/.test(p.value.slice(0, od)) && /^[a-zA-Z]/.test(przed) ? ' ' : '';
    const calosc = odstep + przed + zazn + po;
    // execCommand zostawia działające Ctrl+Z w polu
    if (!document.execCommand('insertText', false, calosc)) p.setRangeText(calosc, od, p.selectionEnd, 'end');
    const start = od + odstep.length + przed.length;
    let kursor = start + zazn.length;
    if (zazn) { const puste = po.indexOf('{}'); kursor += puste >= 0 ? puste + 1 : po.length; }
    p.setSelectionRange(kursor, kursor);
    ustaw(p.value);
  };
  const zapisz = e => { e?.preventDefault(); const l = latex.trim(); if (!l && !o.latex) return; zamknijOkienko(); o.zapisz(l); };
  const [, przyciski] = GRUPY[grupa];
  return (
    <Modal tytul={o.blok ? 'Wzór' : 'Wzór w tekście'} klasa="okno-wzor">
      <form onSubmit={zapisz}>
        <div class="wzor-podglad" aria-live="polite">
          <div ref={podglad} class={blad ? 'stary' : ''} hidden={!latex.trim()} />
          {!latex.trim() && <p>Tu zobaczysz gotowy wzór.</p>}
        </div>
        <label class="podpis-pola" for="latex">Zapis LaTeX</label>
        <textarea id="latex" class="pole wzor-pole" data-fokus rows={o.blok ? 3 : 2} spellcheck={false} ref={pole} value={latex} placeholder="na przykład E = mc^2" aria-describedby="wzor-blad"
          onInput={e => ustaw(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey || (!o.blok && !e.shiftKey))) zapisz(e); }} />
        <p id="wzor-blad" class="wzor-blad" role="status">{latex.trim() ? blad : ''}</p>
        <div class="wybor" role="tablist" aria-label="Gotowe elementy">
          {GRUPY.map(([n], i) => <button type="button" role="tab" id={'wzor-z' + i} aria-controls="wzor-elementy" aria-selected={i === grupa} class={i === grupa ? 'wl' : ''} key={n} onClick={() => ustawGrupe(i)}>{n}</button>)}
        </div>
        <div class="wzor-elementy" id="wzor-elementy" role="tabpanel" aria-labelledby={'wzor-z' + grupa}>
          {przyciski.map(([p, nazwa, w]) => <button type="button" key={nazwa} title={nazwa} aria-label={nazwa} onMouseDown={e => e.preventDefault()} onClick={() => wstaw(w)}><Wzorek l={p} /></button>)}
        </div>
        <footer>
          <small class="wzor-klaw">{o.blok ? 'Ctrl+Enter zapisuje wzór.' : 'Enter zapisuje wzór.'}</small>
          <button type="button" class="przycisk" onClick={zamknijOkienko}>Anuluj</button>
          <button type="submit" class={'przycisk ' + (!latex.trim() && o.latex ? 'zly' : 'glowny')} disabled={!latex.trim() && !o.latex}>{!latex.trim() && o.latex ? 'Usuń wzór' : o.latex ? 'Zapisz' : 'Wstaw'}</button>
        </footer>
      </form>
    </Modal>
  );
}
