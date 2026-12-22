// ProseMirror JSON → Markdown (GFM + kilka znaczników HTML tam, gdzie Markdown nie ma swoich).

const RAMKI = { info: 'NOTE', pomysl: 'TIP', uwaga: 'WARNING', wazne: 'IMPORTANT', cytat: 'QUOTE' };

// Kolejność = od zewnętrznej do wewnętrznej; stała, żeby sąsiednie fragmenty mogły dzielić znaczniki.
const MARKI = {
  link: (a) => ['[', `](${cel(a?.href)})`],
  textStyle: (a) => (a?.color ? [`<span style="color: ${String(a.color).replace(/["<>]/g, '')}">`, '</span>'] : ['', '']),
  highlight: () => ['==', '=='],
  underline: () => ['<u>', '</u>'],
  bold: () => ['**', '**'],
  italic: () => ['*', '*'],
  strike: () => ['~~', '~~'],
  subscript: () => ['<sub>', '</sub>'],
  superscript: () => ['<sup>', '</sup>'],
};
const KOLEJNOSC = Object.keys(MARKI);

const dzieci = (wezel) => (Array.isArray(wezel?.content) ? wezel.content : []);

function cel(adres) {
  const a = String(adres ?? '').replace(/[\r\n]/g, '');
  return /[\s()<>]/.test(a) ? `<${a.replace(/[<>]/g, (z) => encodeURIComponent(z))}>` : a;
}

function ucieczka(tekst) {
  return tekst
    .replace(/[\\*`[\]]/g, '\\$&')
    .replace(/(?<![\p{L}\p{N}])_|_(?![\p{L}\p{N}])/gu, '\\_')
    .replace(/<(?=[A-Za-z/!?])/g, '\\<')
    .replace(/~~/g, '\\~\\~')
    .replace(/==/g, '\\=\\=');
}

// Znaki, które dopiero na początku linii zmieniają znaczenie (nagłówek, lista, cytat, linia).
const poczatekLinii = (s) =>
  s.replace(/^(\s*)(#{1,6}(?=\s|$)|[-+](?=\s|$)|>|-{3,}$|={3,}$)/gm, '$1\\$2').replace(/^(\s*\d+)([.)])(?=\s|$)/gm, '$1\\$2');

function kodLiniowy(tekst) {
  const najdluzszy = Math.max(0, ...(tekst.match(/`+/g) ?? []).map((g) => g.length));
  const plot = '`'.repeat(najdluzszy + 1);
  const odstep = /^`|`$/.test(tekst) ? ' ' : '';
  return plot + odstep + tekst + odstep + plot;
}

function liniowo(wezel, opcje) {
  let wynik = '';
  const otwarte = [];
  const taSama = (a, b) => a.type === b.type && JSON.stringify(a.attrs ?? null) === JSON.stringify(b.attrs ?? null);

  // „**tekst **” nie jest pogrubieniem, więc spacje z brzegów wychodzą poza znaczniki.
  const zamknijDo = (ile) => {
    if (otwarte.length <= ile) return;
    const ogon = wynik.match(/\s*$/)[0];
    wynik = wynik.slice(0, wynik.length - ogon.length);
    while (otwarte.length > ile) wynik += MARKI[otwarte.at(-1).type](otwarte.pop().attrs)[1];
    wynik += ogon;
  };

  const dopisz = (tresc, marki) => {
    const potrzebne = (marki ?? []).filter((m) => MARKI[m?.type]).sort((a, b) => KOLEJNOSC.indexOf(a.type) - KOLEJNOSC.indexOf(b.type));
    let wspolne = 0;
    while (wspolne < otwarte.length && wspolne < potrzebne.length && taSama(otwarte[wspolne], potrzebne[wspolne])) wspolne++;
    zamknijDo(wspolne);
    if (!tresc.trim()) {
      wynik += tresc;
      return;
    }
    const przed = tresc.match(/^\s*/)[0];
    if (wspolne < potrzebne.length) {
      wynik += przed;
      tresc = tresc.slice(przed.length);
    }
    for (const marka of potrzebne.slice(wspolne)) {
      wynik += MARKI[marka.type](marka.attrs)[0];
      otwarte.push(marka);
    }
    wynik += tresc;
  };

  for (const d of dzieci(wezel)) {
    const kod = d?.marks?.some((m) => m?.type === 'code');
    switch (d?.type) {
      case 'text':
        dopisz(kod ? kodLiniowy(d.text ?? '') : ucieczka(d.text ?? ''), d.marks);
        break;
      case 'hardBreak':
        dopisz(opcje.wKomorce ? '<br>' : '  \n', opcje.wKomorce ? d.marks : []);
        break;
      case 'inlineMath':
        dopisz(`$${d.attrs?.latex ?? ''}$`, d.marks);
        break;
      case 'linkNotatki':
        dopisz(`[[${String(d.attrs?.tytul ?? '').replace(/[[\]\r\n]/g, ' ').trim()}]]`, d.marks);
        break;
      case 'termin':
        dopisz(`📅 ${d.attrs?.data ?? ''}`, d.marks);
        break;
      default:
        if (d) dopisz(liniowo(d, opcje), d.marks);
    }
  }
  zamknijDo(0);
  return wynik.trim();
}

const wciecie = (tekst, znaki) => tekst.split('\n').map((l, i) => (i && l ? ' '.repeat(znaki) + l : l)).join('\n');
const cytuj = (tekst) => tekst.split('\n').map((l) => (l ? `> ${l}` : '>')).join('\n');

function lista(wezel, opcje) {
  return dzieci(wezel)
    .map((element, i) => {
      const znak = wezel.type === 'orderedList' ? `${(wezel.attrs?.start ?? 1) + i}. ` : '- ';
      const pole = wezel.type === 'taskList' ? `[${element.attrs?.checked ? 'x' : ' '}] ` : '';
      let tresc = '';
      dzieci(element).forEach((d, j) => {
        const b = blok(d, opcje);
        if (!b) return;
        const zagniezdzona = /List$/.test(d.type);
        tresc += (j === 0 ? '' : zagniezdzona ? '\n' : '\n\n') + b;
      });
      return znak + pole + wciecie(tresc, znak.length);
    })
    .join('\n');
}

function tabela(wezel, opcje) {
  const wiersze = dzieci(wezel).map((w) =>
    dzieci(w).flatMap((k) => {
      const tresc = dzieci(k)
        .map((d) => blok(d, { ...opcje, wKomorce: true }))
        .filter(Boolean)
        .join('<br>')
        .replace(/ *\n+/g, '<br>')
        .replace(/\|/g, '\\|');
      return [tresc, ...Array(Math.max(0, (k.attrs?.colspan ?? 1) - 1)).fill('')];
    }),
  );
  if (!wiersze.length) return '';
  const szer = Math.max(1, ...wiersze.map((w) => w.length));
  const linia = (w) => `| ${Array.from({ length: szer }, (_, i) => w[i] ?? '').join(' | ')} |`;
  return [linia(wiersze[0]), linia(Array(szer).fill('---')), ...wiersze.slice(1).map(linia)].join('\n');
}

const src = (wezel, opcje) => cel(opcje.src ? opcje.src(wezel.attrs?.src ?? '') : wezel.attrs?.src);
const podpis = (s) => ucieczka(String(s ?? '').replace(/\s+/g, ' '));

function blok(wezel, opcje) {
  switch (wezel?.type) {
    case 'paragraph':
      return poczatekLinii(liniowo(wezel, opcje));
    case 'heading':
      return `${'#'.repeat(Math.min(6, Math.max(1, wezel.attrs?.level ?? 1)))} ${liniowo(wezel, opcje).replace(/\s*\n\s*/g, ' ')}`;
    case 'bulletList':
    case 'orderedList':
    case 'taskList':
      return lista(wezel, opcje);
    case 'blockquote':
      return cytuj(bloki(wezel, opcje));
    case 'ramka':
      return cytuj(`[!${RAMKI[wezel.attrs?.rodzaj] ?? 'NOTE'}]\n${bloki(wezel, opcje)}`);
    case 'codeBlock': {
      const kod = dzieci(wezel).map((d) => d.text ?? '').join('');
      const plot = '`'.repeat(Math.max(3, ...(kod.match(/`+/g) ?? []).map((g) => g.length + 1)));
      return `${plot}${wezel.attrs?.language ?? ''}\n${kod}\n${plot}`;
    }
    case 'horizontalRule':
      return '---';
    case 'blockMath':
      return `$$\n${wezel.attrs?.latex ?? ''}\n$$`;
    case 'table':
      return tabela(wezel, opcje);
    case 'details': {
      const tytul = dzieci(wezel).find((d) => d?.type === 'detailsSummary');
      const reszta = dzieci(wezel).filter((d) => d?.type !== 'detailsSummary');
      return `<details>\n<summary>${liniowo(tytul, opcje)}</summary>\n\n${bloki({ content: reszta }, opcje)}\n\n</details>`;
    }
    case 'obraz':
      return `![${podpis(wezel.attrs?.podpis)}](${src(wezel, opcje)})`;
    case 'nagranie':
    case 'plik':
      return `[${podpis(wezel.attrs?.nazwa || (wezel.type === 'plik' ? 'plik' : 'nagranie'))}](${src(wezel, opcje)})`;
    case 'text':
      return ucieczka(wezel.text ?? '');
    default:
      return bloki(wezel, opcje);
  }
}

const bloki = (wezel, opcje) => dzieci(wezel).map((d) => blok(d, opcje)).filter(Boolean).join('\n\n');

/** `opcje.src(src)` pozwala podmienić adresy załączników (eksport do folderu). */
export function doMarkdown(doc, tytul = '', opcje = {}) {
  const naglowek = tytul ? `# ${ucieczka(String(tytul).replace(/\s+/g, ' '))}\n\n` : '';
  return `${naglowek}${bloki(doc, opcje)}`.trimEnd() + '\n';
}
