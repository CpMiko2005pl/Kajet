import test from 'node:test';
import assert from 'node:assert/strict';
import { doMarkdown, norm, pochodne, przestawZadanie, tekstDoc, zalacznikiDoc } from '../wspolne/doc.js';
import { notatkaZTekstu } from '../wspolne/szybka.js';
import { doc, p, t, w } from './pomoc.js';

const md = (...c) => doMarkdown(doc(...c)).trimEnd();
const li = (...c) => w('listItem', {}, ...c);
const zad = (checked, ...c) => w('taskItem', { checked }, ...c);
const termin = (data) => ({ type: 'termin', attrs: { data } });

test('norm', () => {
  assert.equal(norm('Zażółć GĘŚLĄ Jaźń Łódź'), 'zazolc gesla jazn lodz');
  assert.equal(norm(null), '');
});

test('tagi: tylko na początku słowa, od litery, nie w kodzie', () => {
  const { tagiTekst } = pochodne(doc(
    '#praca i #Żółw, #2026 mail@x.pl#nie a#nie (#nie) #projekt/kajet_2-0! #praca',
    p(t('#kod', 'code'), ' ', t('x', 'code'), '#nie'),
    p('#po', t('gru', 'bold'), 'bione'),
    p('linia', { type: 'hardBreak' }, '#druga'),
    w('codeBlock', {}, t('#include <x>')),
    w('heading', { level: 1 }, t('#naglowek')),
  ));
  assert.deepEqual(tagiTekst, ['praca', 'Żółw', 'projekt/kajet_2-0', 'pogrubione', 'druga', 'naglowek']);
});

test('zadania: kolejność, terminy, zagnieżdżenie', () => {
  const d = doc(
    w('taskList', {},
      zad(false, p('Oddać ', t('raport', 'bold'), ' ', termin('2026-12-24')), w('taskList', {}, zad(true, p('szkic ', termin('2026-12-23'))))),
      zad(false, p('Bez terminu'), w('taskList', {}, zad(false, p('pod ', termin('2027-01-01')))))),
  );
  assert.deepEqual(pochodne(d).zadania, [
    { nr: 0, tekst: 'Oddać raport', zrobione: false, termin: '2026-12-24' },
    { nr: 1, tekst: 'szkic', zrobione: true, termin: '2026-12-23' },
    { nr: 2, tekst: 'Bez terminu', zrobione: false, termin: null },
    { nr: 3, tekst: 'pod', zrobione: false, termin: '2027-01-01' },
  ]);
  const po = przestawZadanie(d, 1, false);
  assert.deepEqual(pochodne(po).zadania.map((z) => z.zrobione), [false, false, false, false]);
  assert.equal(pochodne(d).zadania[1].zrobione, true, 'oryginał bez zmian');
  assert.equal(przestawZadanie(d, 99, true), d);
});

test('fiszki, linki, obraz, słowa', () => {
  const link = { type: 'linkNotatki', attrs: { id: 'n1', tytul: 'Inna' } };
  const x = pochodne(doc(
    'stolica Francji :: Paryż',
    w('bulletList', {}, li(p('H2O :: woda :: H₂O')), li(p('std::vector'))),
    p('pusta :: '),
    p('zob. ', link, ' ', link),
    w('obraz', { src: 'kajet://zal/a.png', podpis: 'Pies' }),
    w('obraz', { src: 'kajet://zal/b.png' }),
  ));
  assert.deepEqual(x.fiszki.map(({ przod, tyl }) => [przod, tyl]), [['stolica Francji', 'Paryż'], ['H2O', 'woda :: H₂O']]);
  assert.equal(x.fiszki[0].klucz, pochodne(doc('  stolica  Francji :: coś innego')).fiszki[0].klucz);
  assert.deepEqual([x.linki, x.obraz], [['n1'], 'kajet://zal/a.png']);
  assert.equal(pochodne(doc('Ala ma kota, 3,5 roku i czarno-białego psa.')).slowa, 8);
  for (const zle of [null, undefined, {}, { type: 'doc' }, { type: 'doc', content: [null, { type: 'x' }] }]) assert.equal(pochodne(zle).slowa, 0);
});

test('markdown: tekst i marki', () => {
  assert.equal(md(p('a ', t('b ', 'bold'), t('c', 'bold', 'italic'), ' d')), 'a **b *c*** d');
  assert.equal(md(p(t(' x ', 'italic'), 'y')), '*x* y');
  assert.equal(md(p(t('strona', { type: 'link', attrs: { href: 'https://x.pl/a b' } }), ' ', t('a`b', 'code'))), '[strona](<https://x.pl/a b>) ``a`b``');
  assert.equal(md(p(t('u', 'underline'), t('s', 'strike'), t('h', { type: 'highlight', attrs: { color: 'red' } }), t('2', 'superscript'), t('i', 'subscript'))), '<u>u</u>~~s~~==h==<sup>2</sup><sub>i</sub>');
  assert.equal(md('2 * 3 [x] _a_ snake_case <b> #tag'), '2 \\* 3 \\[x\\] \\_a\\_ snake_case \\<b> #tag');
  assert.deepEqual(['# x', '- x', '1. x', '> x', '+ x'].map((s) => md(s)), ['\\# x', '\\- x', '1\\. x', '\\> x', '\\+ x']);
  assert.equal(md(p('a', { type: 'hardBreak' }, 'b')), 'a  \nb');
  assert.equal(md(p({ type: 'linkNotatki', attrs: { id: 'x', tytul: 'Inna' } }, ' ', { type: 'inlineMath', attrs: { latex: 'x^2' } }, ' ', termin('2026-12-24'))), '[[Inna]] $x^2$ 📅 2026-12-24');
  assert.equal(doMarkdown(doc('x'), 'Tytuł'), '# Tytuł\n\nx\n');
});

test('markdown: bloki', () => {
  assert.equal(md(w('bulletList', {}, li(p('a'), w('orderedList', { start: 3 }, li(p('b')), li(p('c'), p('d')))), li(p('e')))), '- a\n  3. b\n  4. c\n\n     d\n- e');
  assert.equal(md(w('taskList', {}, zad(true, p('a'), w('taskList', {}, zad(false, p('b')))))), '- [x] a\n  - [ ] b');
  assert.equal(md(w('ramka', { rodzaj: 'uwaga' }, p('raz'), p('dwa'))), '> [!WARNING]\n> raz\n>\n> dwa');
  assert.equal(md(w('blockquote', {}, p('c'))), '> c');
  assert.equal(md(w('codeBlock', { language: 'js' }, t('a = `\n```'))), '````js\na = `\n```\n````');
  assert.equal(md(w('horizontalRule', {}), w('blockMath', { latex: 'E=mc^2' })), '---\n\n$$\nE=mc^2\n$$');
  const kom = (typ, ...c) => w(typ, {}, ...c);
  assert.equal(
    md(w('table', {}, w('tableRow', {}, kom('tableHeader', p('A|B')), kom('tableHeader', p('C'))), w('tableRow', {}, kom('tableCell', p('1'), p('2')), kom('tableCell', w('bulletList', {}, li(p('x')), li(p('y'))))))),
    '| A\\|B | C |\n| --- | --- |\n| 1<br>2 | - x<br>- y |',
  );
  assert.equal(md(w('details', {}, w('detailsSummary', {}, t('Więcej')), w('detailsContent', {}, p('ukryte')))), '<details>\n<summary>Więcej</summary>\n\nukryte\n\n</details>');
  assert.equal(md(w('obraz', { src: 'kajet://zal/a.png', podpis: 'Kot [1]' })), '![Kot \\[1\\]](kajet://zal/a.png)');
  assert.equal(md(w('nagranie', { src: 'kajet://zal/a.webm', nazwa: 'Wykład' }), w('plik', { src: 'kajet://zal/a.pdf', nazwa: 'a.pdf' })), '[Wykład](kajet://zal/a.webm)\n\n[a.pdf](kajet://zal/a.pdf)');
});

test('tekst z ozdobami i lista załączników', () => {
  const d = doc(w('taskList', {}, zad(true, p('a')), zad(false, p('b'))), w('orderedList', {}, li(p('c'), w('bulletList', {}, li(p('d')))), li(p('e'))));
  assert.equal(tekstDoc(d, { ozdoby: true }), '[x] a\n[ ] b\n1. c\n   - d\n2. e');
  assert.equal(tekstDoc(d), 'a\nb\nc\nd\ne');
  const z = zalacznikiDoc(doc(w('obraz', { src: 'kajet://zal/a.png', rysunek: 'a1.json', podpis: 'b.png' }), w('plik', { src: 'kajet://zal/c.pdf', nazwa: 'raport.pdf' }), w('obraz', { src: 'https://x.pl/d.png' })), 'gradient:3');
  assert.deepEqual([...z], ['a.png', 'a1.json', 'c.pdf']);
});

test('szybka notatka', () => {
  const { tytul, doc: d } = notatkaZTekstu('\n# Zakupy\n- [ ] mleko\n- [x] chleb\n- luzem\n\nzwykły tekst\r\n');
  assert.equal(tytul, 'Zakupy');
  assert.deepEqual(d.content.map((b) => b.type), ['taskList', 'bulletList', 'paragraph']);
  assert.deepEqual(pochodne(d).zadania.map((z) => [z.tekst, z.zrobione]), [['mleko', false], ['chleb', true]]);
  assert.deepEqual(notatkaZTekstu('').doc, { type: 'doc', content: [{ type: 'paragraph' }] });
});
