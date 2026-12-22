// ProseMirror JSON → .docx. Ładowany dopiero przy eksporcie (import() w ipc), bo paczka docx jest ciężka.
import {
  AlignmentType, BorderStyle, Document, ExternalHyperlink, HeadingLevel, ImageRun, LevelFormat, Packer, Paragraph,
  ShadingType, Table, TableCell, TableRow, TextRun, UnderlineType, WidthType,
} from 'docx';
import { nazwaZalacznika } from '../wspolne/doc.js';

const NAGLOWKI = [HeadingLevel.HEADING_1, HeadingLevel.HEADING_2, HeadingLevel.HEADING_3, HeadingLevel.HEADING_4, HeadingLevel.HEADING_5, HeadingLevel.HEADING_6];
const WYROWNANIE = {
  left: AlignmentType.LEFT, center: AlignmentType.CENTER, right: AlignmentType.RIGHT, justify: AlignmentType.JUSTIFIED,
  lewo: AlignmentType.LEFT, srodek: AlignmentType.CENTER, prawo: AlignmentType.RIGHT,
};
const RAMKI = {
  info: ['Informacja', '3B6FB6', 'EAF1FA'],
  pomysl: ['Pomysł', '3D8B5F', 'E9F5EE'],
  uwaga: ['Uwaga', 'C2811B', 'FCF3E2'],
  wazne: ['Ważne', 'B8443C', 'FBECEA'],
  cytat: ['Cytat', '7A6F63', 'F4F1EC'],
};
const WCIECIE = 454; // 0,8 cm w twipach
const SZEROKOSC = 9070; // A4 minus marginesy 2,5 cm
const PX_NA_TWIP = 1 / 15;
const MONO = 'Consolas';

const dzieci = (w) => (Array.isArray(w?.content) ? w.content : []);

/** '#abc', '#aabbcc' albo 'rgb(…)' → 'AABBCC'; zmienne CSS i nazwy → null. */
export function kolorHex(k) {
  const s = String(k ?? '').trim();
  let m = /^#([0-9a-f]{3,8})$/i.exec(s);
  if (m && [3, 4].includes(m[1].length)) return [...m[1].slice(0, 3)].map((z) => z + z).join('').toUpperCase();
  if (m && [6, 8].includes(m[1].length)) return m[1].slice(0, 6).toUpperCase();
  m = /^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)/i.exec(s);
  return m ? m.slice(1, 4).map((n) => Math.min(255, Number(n)).toString(16).padStart(2, '0')).join('').toUpperCase() : null;
}

/** Wymiary i format obrazu z nagłówka pliku; null, gdy Word takiego nie pokaże (webp, svg…). */
export function opisObrazu(b) {
  if (b.length > 24 && b.readUInt32BE(0) === 0x89504e47) return { type: 'png', w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
  if (b.length > 10 && b.toString('latin1', 0, 4) === 'GIF8') return { type: 'gif', w: b.readUInt16LE(6), h: b.readUInt16LE(8) };
  if (b.length > 26 && b.toString('latin1', 0, 2) === 'BM') return { type: 'bmp', w: b.readInt32LE(18), h: Math.abs(b.readInt32LE(22)) };
  if (b.length > 4 && b.readUInt16BE(0) === 0xffd8) {
    let obrocony = false;
    for (let i = 2; i + 9 < b.length; ) {
      if (b[i] !== 0xff) { i++; continue; }
      const znacznik = b[i + 1];
      if (znacznik === 0xff) { i++; continue; }
      if (znacznik === 0x01 || (znacznik >= 0xd0 && znacznik <= 0xd8)) { i += 2; continue; }
      if (znacznik >= 0xc0 && znacznik <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(znacznik)) {
        const [h, w] = [b.readUInt16BE(i + 5), b.readUInt16BE(i + 7)];
        return obrocony ? { type: 'jpg', w: h, h: w } : { type: 'jpg', w, h };
      }
      const dlugosc = b.readUInt16BE(i + 2);
      if (znacznik === 0xe1) obrocony ||= exifObrocony(b.subarray(i + 4, i + 2 + dlugosc));
      i += 2 + dlugosc;
    }
  }
  return null;
}

// Zdjęcia z telefonu bywają zapisane bokiem z dopiskiem EXIF „obróć”; Word go uwzględnia.
function exifObrocony(b) {
  try {
    if (b.toString('latin1', 0, 4) !== 'Exif') return false;
    const t = b.subarray(6);
    const le = t.toString('latin1', 0, 2) === 'II';
    const u16 = (i) => (le ? t.readUInt16LE(i) : t.readUInt16BE(i));
    const ifd = le ? t.readUInt32LE(4) : t.readUInt32BE(4);
    for (let i = 0; i < u16(ifd); i++) if (u16(ifd + 2 + i * 12) === 0x0112) return u16(ifd + 10 + i * 12) >= 5;
  } catch {
    // uszkodzony EXIF — trudno
  }
  return false;
}

// Word odrzuca plik ze znakami sterującymi w XML-u.
const czysty = (s) => String(s ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '');

/**
 * @param obraz (nazwa) → Promise<Buffer|null> z PNG/JPEG/GIF/BMP
 */
export async function zrobDocx({ tytul, doc }, { obraz }) {
  let listy = 0;

  function styl(marki, bazowy) {
    const s = { ...bazowy };
    for (const m of marki ?? []) {
      switch (m?.type) {
        case 'bold': s.bold = true; break;
        case 'italic': s.italics = true; break;
        case 'underline': s.underline = { type: UnderlineType.SINGLE }; break;
        case 'strike': s.strike = true; break;
        case 'subscript': s.subScript = true; break;
        case 'superscript': s.superScript = true; break;
        case 'code': Object.assign(s, { font: MONO, shading: { type: ShadingType.CLEAR, color: 'auto', fill: 'F1EFEB' } }); break;
        case 'highlight': s.shading = { type: ShadingType.CLEAR, color: 'auto', fill: kolorHex(m.attrs?.color) ?? 'FFF0A8' }; break;
        case 'textStyle': { const k = kolorHex(m.attrs?.color); if (k) s.color = k; break; }
        case 'link': Object.assign(s, { color: '2F5FA8', underline: { type: UnderlineType.SINGLE } }); break;
      }
    }
    return s;
  }

  function liniowo(wezel, bazowy = {}) {
    const wynik = [];
    for (const d of dzieci(wezel)) {
      const s = styl(d?.marks, bazowy);
      let kawalek;
      if (d?.type === 'text') kawalek = new TextRun({ ...s, text: czysty(d.text) });
      else if (d?.type === 'hardBreak') kawalek = new TextRun({ break: 1 });
      else if (d?.type === 'inlineMath') kawalek = new TextRun({ ...s, font: 'Cambria Math', text: czysty(d.attrs?.latex) });
      else if (d?.type === 'linkNotatki') kawalek = new TextRun({ ...s, color: '2F5FA8', text: czysty(d.attrs?.tytul) });
      else if (d?.type === 'termin') kawalek = new TextRun({ ...s, bold: true, text: czysty(d.attrs?.data) });
      else if (d) { wynik.push(...liniowo(d, s)); continue; }
      else continue;
      const href = d.marks?.find((m) => m?.type === 'link')?.attrs?.href;
      wynik.push(/^(https?:|mailto:)/i.test(href ?? '') ? new ExternalHyperlink({ link: href, children: [kawalek] }) : kawalek);
    }
    return wynik;
  }

  /** ctx: { wciecie (twipy), ramka (obramowanie z lewej), marker (początek pierwszego akapitu), numeracja, szer } */
  function akapit(children, ctx, opcje = {}) {
    const { marker, numeracja } = ctx;
    ctx.marker = null;
    ctx.numeracja = null;
    return new Paragraph({
      spacing: { after: ctx.wLiscie ? 60 : 140 },
      ...(ctx.ramka ? { border: { left: { style: BorderStyle.SINGLE, size: 18, space: 10, color: 'CFCAC0' } } } : {}),
      ...opcje,
      ...(numeracja ? { numbering: numeracja } : { indent: { left: ctx.wciecie, ...(marker ? { hanging: WCIECIE } : {}) } }),
      ...(marker ? { tabStops: [{ type: 'left', position: ctx.wciecie }] } : {}),
      children: [...(marker ? [new TextRun({ text: `${marker}\t` })] : []), ...children],
    });
  }

  async function lista(wezel, ctx) {
    const wynik = [];
    const poziom = ctx.poziom ?? 0;
    const nr = wezel.type === 'orderedList' ? ++listy : 0;
    for (const [i, element] of dzieci(wezel).entries()) {
      const wewnatrz = { ...ctx, wciecie: ctx.wciecie + WCIECIE, poziom: poziom + 1, wLiscie: true, marker: null, numeracja: null };
      if (wezel.type === 'taskList') wewnatrz.marker = element.attrs?.checked ? '☑' : '☐';
      // Listy zaczynające się od innej liczby niż 1 i listy w cytatach numerujemy zwykłym tekstem.
      else if (ctx.ramka || (wezel.attrs?.start ?? 1) !== 1) wewnatrz.marker = nr ? `${(wezel.attrs?.start ?? 1) + i}.` : '•';
      else wewnatrz.numeracja = { reference: nr ? 'numery' : 'punkty', level: Math.min(poziom, 8), ...(nr ? { instance: nr } : {}) };
      if (!dzieci(element).length) wynik.push(akapit([], wewnatrz));
      wynik.push(...(await bloki(element, wewnatrz)));
    }
    return wynik;
  }

  async function tabela(wezel, ctx) {
    const szer = ctx.szer - ctx.wciecie;
    const kolumn = Math.max(1, ...dzieci(wezel).map((w) => dzieci(w).reduce((s, k) => s + (k.attrs?.colspan ?? 1), 0)));
    const kolumna = Math.floor(szer / kolumn);
    const rows = [];
    for (const w of dzieci(wezel)) {
      const children = [];
      for (const k of dzieci(w)) {
        const naglowek = k.type === 'tableHeader';
        const ile = k.attrs?.colspan ?? 1;
        const tresc = await bloki(k, { wciecie: 0, szer: kolumna * ile - 200, bazowy: naglowek ? { bold: true } : {}, wLiscie: true });
        children.push(new TableCell({
          columnSpan: ile,
          rowSpan: k.attrs?.rowspan ?? 1,
          width: { size: kolumna * ile, type: WidthType.DXA },
          margins: { top: 60, bottom: 40, left: 100, right: 100 },
          ...(naglowek ? { shading: { type: ShadingType.CLEAR, color: 'auto', fill: 'F4F2EE' } } : {}),
          children: zAkapitemNaKoncu(tresc),
        }));
      }
      if (children.length) rows.push(new TableRow({ children, tableHeader: !rows.length && dzieci(w).every((k) => k.type === 'tableHeader') }));
    }
    if (!rows.length) return [];
    const kreska = { style: BorderStyle.SINGLE, size: 4, color: 'CFCAC0' };
    return [
      new Table({
        rows,
        width: { size: kolumna * kolumn, type: WidthType.DXA },
        columnWidths: Array(kolumn).fill(kolumna),
        indent: { size: ctx.wciecie, type: WidthType.DXA },
        borders: { top: kreska, bottom: kreska, left: kreska, right: kreska, insideHorizontal: kreska, insideVertical: kreska },
      }),
      new Paragraph({ spacing: { after: 60 }, children: [] }),
    ];
  }

  async function ramka(wezel, ctx) {
    const [nazwa, kolor, tlo] = RAMKI[wezel.attrs?.rodzaj] ?? RAMKI.info;
    const szer = ctx.szer - ctx.wciecie;
    const brak = { style: BorderStyle.NONE, size: 0, color: 'auto' };
    const tresc = [
      new Paragraph({ spacing: { after: 60 }, keepNext: true, children: [new TextRun({ text: nazwa, bold: true, color: kolor })] }),
      ...(await bloki(wezel, { wciecie: 0, szer: szer - 400 })),
    ];
    return [
      new Table({
        width: { size: szer, type: WidthType.DXA },
        columnWidths: [szer],
        indent: { size: ctx.wciecie, type: WidthType.DXA },
        rows: [new TableRow({
          children: [new TableCell({
            width: { size: szer, type: WidthType.DXA },
            margins: { top: 100, bottom: 60, left: 200, right: 200 },
            shading: { type: ShadingType.CLEAR, color: 'auto', fill: tlo },
            borders: { top: brak, bottom: brak, right: brak, left: { style: BorderStyle.SINGLE, size: 24, color: kolor } },
            children: zAkapitemNaKoncu(tresc),
          })],
        })],
      }),
      new Paragraph({ spacing: { after: 60 }, children: [] }),
    ];
  }

  async function obrazek(wezel, ctx) {
    const { src, szer = 100, wyr = 'srodek', podpis } = wezel.attrs ?? {};
    const nazwa = nazwaZalacznika(src);
    const dane = nazwa ? await obraz(nazwa).catch(() => null) : null;
    const opis = dane && opisObrazu(dane);
    const alignment = WYROWNANIE[wyr] ?? AlignmentType.CENTER;
    const wynik = [];
    if (opis?.w && opis.h) {
      const miejsce = (ctx.szer - ctx.wciecie) * PX_NA_TWIP;
      const width = Math.min(miejsce * (Math.min(100, Math.max(1, Number(szer) || 100)) / 100), opis.w * 2);
      // Bardzo wysokie obrazy zmniejszamy tak, żeby zmieściły się na stronie.
      const skala = Math.min(1, 850 / ((width * opis.h) / opis.w));
      wynik.push(akapit([new ImageRun({
        type: opis.type,
        data: dane,
        transformation: { width: Math.round(width * skala), height: Math.max(1, Math.round(((width * opis.h) / opis.w) * skala)) },
        altText: { name: nazwa, title: czysty(podpis), description: czysty(podpis) },
      })], ctx, { alignment, keepNext: Boolean(podpis) }));
    } else {
      wynik.push(akapit([new TextRun({ text: `[obraz${podpis ? '' : ' — nie udało się go wstawić'}]`, italics: true, color: '77736B' })], ctx, { alignment }));
    }
    if (podpis) wynik.push(akapit([new TextRun({ text: czysty(podpis), italics: true, size: 19, color: '77736B' })], ctx, { alignment }));
    return wynik;
  }

  async function blok(wezel, ctx) {
    const wyrownanie = WYROWNANIE[wezel?.attrs?.textAlign];
    const opcje = wyrownanie ? { alignment: wyrownanie } : {};
    switch (wezel?.type) {
      case 'paragraph':
        return [akapit(liniowo(wezel, ctx.bazowy), ctx, opcje)];
      case 'heading':
        return [akapit(liniowo(wezel, ctx.bazowy), ctx, { ...opcje, heading: NAGLOWKI[Math.min(6, Math.max(1, wezel.attrs?.level ?? 1)) - 1], spacing: { before: 240, after: 100 }, keepNext: true })];
      case 'bulletList':
      case 'orderedList':
      case 'taskList':
        return lista(wezel, ctx);
      case 'blockquote':
        return bloki(wezel, { ...ctx, wciecie: ctx.wciecie + 300, ramka: true, bazowy: { ...ctx.bazowy, color: '55524C' } });
      case 'ramka':
        return ramka(wezel, ctx);
      case 'codeBlock': {
        const kod = czysty(dzieci(wezel).map((d) => d.text ?? '').join('')).replace(/\t/g, '    ').split('\n');
        return [akapit(kod.map((text, i) => new TextRun({ text, font: MONO, size: 19, ...(i ? { break: 1 } : {}) })), ctx, {
          shading: { type: ShadingType.CLEAR, color: 'auto', fill: 'F4F2EE' },
        })];
      }
      case 'horizontalRule':
        return [new Paragraph({ spacing: { before: 120, after: 240 }, border: { bottom: { style: BorderStyle.SINGLE, size: 6, space: 1, color: 'CFCAC0' } }, children: [] })];
      case 'blockMath':
        return [akapit([new TextRun({ text: czysty(wezel.attrs?.latex), font: 'Cambria Math' })], ctx, { alignment: AlignmentType.CENTER })];
      case 'table':
        return tabela(wezel, ctx);
      case 'detailsSummary':
        return [akapit(liniowo(wezel, { ...ctx.bazowy, bold: true }), ctx, { keepNext: true })];
      case 'detailsContent':
        return bloki(wezel, { ...ctx, wciecie: ctx.wciecie + 300 });
      case 'obraz':
        return obrazek(wezel, ctx);
      case 'nagranie':
      case 'plik':
        return [akapit([new TextRun({ text: czysty(`${wezel.type === 'plik' ? '📎' : '🎙'} ${wezel.attrs?.nazwa ?? ''}`), color: '55524C' })], ctx)];
      default:
        return bloki(wezel, ctx);
    }
  }

  async function bloki(wezel, ctx) {
    const wynik = [];
    // Ten sam ctx dla całego elementu listy: znacznik należy tylko do pierwszego akapitu.
    for (const d of dzieci(wezel)) wynik.push(...(await blok(d, ctx)));
    return wynik;
  }

  const poziomy = (format, tekst) =>
    Array.from({ length: 9 }, (_, level) => ({
      level, format, text: tekst(level), alignment: AlignmentType.LEFT,
      style: { paragraph: { indent: { left: WCIECIE * (level + 1), hanging: WCIECIE } } },
    }));

  const children = [
    ...(tytul ? [new Paragraph({ heading: HeadingLevel.TITLE, spacing: { after: 240 }, children: [new TextRun(czysty(tytul))] })] : []),
    ...(await bloki(doc, { wciecie: 0, szer: SZEROKOSC })),
  ];

  return Packer.toBuffer(new Document({
    title: czysty(tytul),
    creator: 'Kajet',
    styles: {
      default: {
        document: { run: { font: 'Calibri', size: 23, language: { value: 'pl-PL' } }, paragraph: { spacing: { line: 288 } } },
        title: { run: { size: 44, bold: true, color: '22211F' } },
        ...Object.fromEntries([34, 29, 26, 24, 23, 23].map((size, i) => [`heading${i + 1}`, { run: { size, bold: true, color: '22211F' } }])),
      },
    },
    numbering: {
      config: [
        { reference: 'punkty', levels: poziomy(LevelFormat.BULLET, (l) => ['•', '◦', '▪'][l % 3]) },
        { reference: 'numery', levels: poziomy(LevelFormat.DECIMAL, (l) => `%${l + 1}.`) },
      ],
    },
    sections: [{ properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 1418, bottom: 1418, left: 1418, right: 1418 } } }, children: children.length ? children : [new Paragraph({ children: [] })] }],
  }));
}

/** Word wymaga, żeby komórka kończyła się akapitem, a nie tabelą. */
function zAkapitemNaKoncu(elementy) {
  return elementy.at(-1) instanceof Paragraph ? elementy : [...elementy, new Paragraph({ children: [] })];
}
