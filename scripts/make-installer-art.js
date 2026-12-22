// Rysuje obrazki instalatora (uruchamianie: npm run installer-art).
//
// build/instalator/  jeden zestaw na każdą skalę ekranu (96 = 100%, 120 = 125%, 144 = 150%, 168 = 175%, 192 = 200%):
//   bok-<jezyk>-<skala>.bmp         strona powitalna i końcowa
//   bok-odinstaluj-<skala>.bmp      to samo w deinstalatorze, bez partnerów
//   naglowek-<skala>.bmp            nagłówek pozostałych stron
//   partner-<kto>-<skala>.bmp       karty na stronie „Partnerzy”
//   slajdy-<jezyk>-<skala>.avi      trzy slajdy na stronie kopiowania plików (3,5 s każdy, bez kompresji)
//   slajdy-zapas-<skala>.bmp        obrazek zastępczy, gdyby system nie odtworzył pliku AVI
// build/background.png, build/background@2x.png   tło okna dmg na macOS
//
// Rozmiary liczone są tak jak w Windows: z jednostek okna (DLU) i wymiarów czcionki przy danej skali,
// dlatego obrazek trafia na ekran piksel w piksel i nie jest rozciągany.
const { app, BrowserWindow } = require('electron');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'build', 'instalator');
const SKALE = { 96: [6, 13], 120: [8, 16], 144: [9, 20], 168: [11, 24], 192: [12, 25] };
const px = (skala, w, h) => [Math.round(w * SKALE[skala][0] / 4), Math.round(h * SKALE[skala][1] / 8)];
const SEKUNDY = 3.5;

const TYPY = { '.webp': 'image/webp', '.jpg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const url = rel => `data:${TYPY[path.extname(rel)]};base64,${fs.readFileSync(path.join(ROOT, rel)).toString('base64')}`;
const obraz = {
  ikona: url('build/icon-1024.png'),
  pz: url('build/partnerzy/pz-ikona.png'), pzEkran: url('build/partnerzy/pz-kategorie.png'),
  cs: url('build/partnerzy/cs-logo.svg'),
  tab: url('build/partnerzy/tabako-hero.webp'), tabLogo: url('build/partnerzy/tabako-logo.webp'), tabIkona: url('build/partnerzy/tabako-ikona.png'),
};
const czcionka = (nazwa, plik, waga) => ['latin', 'latin-ext'].map(z => `@font-face{font-family:${nazwa};font-weight:${waga};
  src:url(${url(`node_modules/${plik.replace('*', z)}`)});${z === 'latin' ? 'unicode-range:U+0000-00FF,U+2000-206F,U+2190-2193' : 'unicode-range:U+0100-02FF'}}`).join('');

const T = {
  pl: {
    haslo: 'Notatki, które<br>zostają u Ciebie', partnerzy: 'Partnerzy', reklama: 'Reklama',
    pz: ['Opisz remont lub budowę,<br>a fachowcy z okolicy<br>przyślą Ci oferty.', '63 usługi, dla zlecających za darmo'],
    cs: ['Polski portal o cyberbezpieczeństwie.', 'Aktualności, analizy i praktyczne poradniki'],
    tab: ['Gra akcji w kooperacji do 8 osób.<br>Ucieknijcie nocą z wieżowca,<br>zanim wejdzie SWAT.', 'Darmowy launcher na Windows'],
  },
  en: {
    haslo: 'Notes that stay<br>on your computer', partnerzy: 'Partners', reklama: 'Advertisement',
    pz: ['Describe a building job<br>and local tradespeople<br>send you offers.', '63 services, free for clients, in Polish'],
    cs: ['Polish cybersecurity portal.', 'News, analyses and practical guides'],
    tab: ['Co-op action game for up to 8 players.<br>Escape a skyscraper at night<br>before SWAT gets in.', 'Free Windows launcher'],
  },
};

// Sześciokąt z logo CyberScope jako wzór tła (rysunek własny, serwis ma tylko logo)
function plaster(kolor) {
  const r = 20, w = Math.sqrt(3) * r, h = 3 * r;
  const hex = (cx, cy) => `M${[0, 1, 2, 3, 4, 5].map(i => { const a = Math.PI / 6 + i * Math.PI / 3; return `${(cx + r * Math.cos(a)).toFixed(2)} ${(cy + r * Math.sin(a)).toFixed(2)}`; }).join('L')}Z`;
  const d = [[0, 0], [w, 0], [w / 2, h / 2], [0, h], [w, h]].map(([x, y]) => hex(x, y)).join('');
  return `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><path d="${d}" fill="none" stroke="${kolor}"/></svg>`)}")`;
}

const CSS = `
*{box-sizing:border-box;margin:0;padding:0}
body{overflow:hidden;font-family:Figtree;font-weight:500;-webkit-font-smoothing:antialiased;color:#fff}
#x{position:relative;overflow:hidden}
.pelne{position:absolute;inset:0}
h1,h2{font-family:Bricolage;font-weight:750;letter-spacing:-.01em}

.bok{background:#f6f4ee;color:#17205a}
.bok:before{content:"";position:absolute;inset:0;background:repeating-linear-gradient(transparent 0 15px,rgba(39,67,196,.13) 15px 16px)}
.bok:after{content:"";position:absolute;top:0;bottom:0;left:13px;width:1.6px;background:rgba(229,56,59,.6)}
.bok .gora{position:absolute;left:22px;right:8px;top:14px;z-index:1}
.bok .gora img{width:66px;height:66px;display:block;margin-left:-8px;filter:drop-shadow(0 4px 7px rgba(8,16,60,.3))}
.bok h1{font-size:32px;line-height:1;margin-top:5px;color:#1b2f94}
.bok p{font:400 16px/1.12 Patrick;margin-top:5px;color:#333c70}
.bok .dol{position:absolute;z-index:2;left:0;right:0;bottom:0;background:#17246f;padding:9px 8px 12px 14px;color:#fff}
.bok .dol b{display:block;font-size:10.5px;font-weight:600;color:#c3ccf3;margin-bottom:6px}
.bok .dol div{display:flex;align-items:center;gap:8px;font-size:12px;font-weight:650;line-height:1.05;height:24px;white-space:nowrap}
.bok .dol div+div{margin-top:5px}.mini{width:24px;height:24px;border-radius:6px;flex:none;object-fit:cover}
.csmini{background:#0b1220;display:grid;place-items:center}.csmini img{width:18px;height:18px}

.nagl{background:#fff}
.nagl img{position:absolute;right:8px;top:50%;height:42px;transform:translateY(-50%)}
.nagl h1{position:absolute;right:53px;top:50%;transform:translateY(-54%);color:#1b2f94;font-size:20px}

.pzt{background:linear-gradient(120deg,#16294f,#0b1a33)}
.pzt:after{content:"";position:absolute;inset:0;background:radial-gradient(circle at 78% 60%,rgba(46,168,122,.42),transparent 48%)}
.cst{background:#0a1326}
.cst:before{content:"";position:absolute;inset:0;background:${plaster('rgba(16,185,129,.30)')};-webkit-mask:radial-gradient(circle at 76% 50%,#000,transparent 62%)}
.tabt{background:#0c1030 url(${obraz.tab}) 50% 42%/cover}
.telefon{position:absolute;z-index:1;background:#24324f;border-radius:14px;padding:4px;box-shadow:0 8px 24px rgba(0,0,0,.4)}
.telefon img{display:block;width:100%;border-radius:10px}

.karta .telefon{width:76px;right:9px;top:9px;transform:rotate(4deg)}
.karta .znak{position:absolute;z-index:1;left:12px;top:50%;transform:translateY(-50%);width:42px;border-radius:10px}
.karta.cst:before{-webkit-mask:radial-gradient(circle at 50% 50%,#000 20%,rgba(0,0,0,.35))}
.karta .hex{position:absolute;left:50%;top:50%;width:62px;transform:translate(-50%,-50%);filter:drop-shadow(0 0 12px rgba(16,185,129,.55))}
.karta.tabt{background-size:150%;background-position:50% 30%}
.karta.tabt:before{content:"";position:absolute;inset:0;background:linear-gradient(transparent 20%,rgba(6,8,28,.86))}
.karta .tlogo{position:absolute;left:50%;bottom:6px;width:112px;transform:translateX(-50%)}

.slajd .tresc{position:absolute;z-index:2;left:22px;top:0;bottom:0;width:262px;display:flex;flex-direction:column;justify-content:center;padding-bottom:12px}
.slajd h2{font-size:27px;line-height:1.05}
.slajd h2 i{font-style:normal;color:#3ecb93}
.slajd .duzy{font-size:15px;line-height:1.32;margin-top:9px;font-weight:550}
.slajd .maly{font-size:12px;margin-top:9px;color:#b9c6dc}
.slajd .rekl{position:absolute;z-index:3;right:0;top:0;font-size:10px;font-weight:600;padding:7px 9px 5px;background:rgba(5,10,26,.72);border-bottom-left-radius:7px;color:#e6ebf6}
.slajd .kropki{position:absolute;z-index:3;left:22px;bottom:12px;display:flex;gap:5px}
.slajd .kropki s{width:6px;height:6px;border-radius:3px;background:rgba(255,255,255,.35)}
.slajd .kropki s.on{width:18px;background:#fff}
.slajd .telefon{width:128px;right:30px;top:20px;transform:rotate(5deg)}
.slajd .hexy{position:absolute;right:44px;top:50%;width:112px;transform:translateY(-50%);filter:drop-shadow(0 0 22px rgba(16,185,129,.5))}
.slajd.tabt{background-size:128%;background-position:left 58px top 26%;background-repeat:no-repeat}
.slajd.tabt:before{content:"";position:absolute;inset:0;background:linear-gradient(90deg,#0a0c28 13%,rgba(10,12,40,.92) 40%,rgba(10,12,40,.55) 56%,rgba(10,12,40,0) 70%)}
.slajd .tlogo{width:184px;margin-left:-21px}
.slajd.tabt .duzy{font-size:13.5px;margin-top:7px}.slajd.tabt .maly{margin-top:5px}

.zapas{display:grid;grid-template-columns:repeat(3,1fr)}
.zapas>div{position:relative;overflow:hidden}
.zapas em{position:absolute;z-index:3;right:0;top:0;font-style:normal;font-size:10px;font-weight:600;padding:7px 9px 5px;background:rgba(5,10,26,.8);border-bottom-left-radius:7px}
.zapas b{position:absolute;z-index:2;left:0;right:0;bottom:0;padding:8px 0 10px;text-align:center;font-size:12.5px;font-weight:650;background:rgba(6,10,28,.82)}
.zapas .telefon{width:112px;left:50%;margin-left:-56px;top:18px}
.zapas .hex{position:absolute;left:50%;top:42%;width:84px;transform:translate(-50%,-50%)}
.zapas .cst:before{-webkit-mask:none}
.zapas .tabt{background-size:300%;background-position:51% 40%}

.dmg{background:#f6f4ee;color:#17205a}
.dmg:before{content:"";position:absolute;inset:48px 0 0;background:repeating-linear-gradient(transparent 0 23px,rgba(39,67,196,.10) 23px 24px)}
.dmg:after{content:"";position:absolute;top:0;bottom:0;left:38px;width:1.5px;background:rgba(229,56,59,.45)}
.dmg h2{position:absolute;left:0;right:0;top:24px;text-align:center;font-size:24px}
.dmg svg{position:absolute;left:250px;top:128px;width:100px}
.dmg .pas{position:absolute;z-index:2;left:0;right:0;bottom:0;height:86px;background:#17246f;color:#fff;padding:9px 20px 0}
.dmg .pas>b{font-size:11px;font-weight:600;color:#c3ccf3}
.dmg .pas>div{display:grid;grid-template-columns:repeat(3,1fr);gap:14px;margin-top:7px}
.dmg .pas>div>div{display:flex;gap:9px;align-items:center;font-size:11px;line-height:1.2;color:#d5dcf8}
.dmg .pas strong{display:block;font-size:13px;color:#fff;white-space:nowrap}
.dmg .mini{width:36px;height:36px;border-radius:9px}.dmg .csmini img{width:26px;height:26px}
`;

const mini = { pz: `<img class="mini" src="${obraz.pz}">`, cs: `<span class="mini csmini"><img src="${obraz.cs}"></span>`, tab: `<img class="mini" src="${obraz.tabIkona}">` };
const telefon = `<div class="telefon"><img src="${obraz.pzEkran}"></div>`;

const bok = t => `<div class="pelne bok"><div class="gora"><img src="${obraz.ikona}"><h1>Kajet</h1><p>${t.haslo}</p></div>${t.partnerzy ? `
  <div class="dol"><b>${t.partnerzy}</b><div>${mini.pz}ProZlecenie.pl</div><div>${mini.cs}CyberScope.pl</div><div>${mini.tab}<span>Escape<br>from Tabako</span></div></div>` : ''}</div>`;
const naglowek = `<div class="pelne nagl"><h1>Kajet</h1><img src="${obraz.ikona}"></div>`;
const karta = {
  pz: `<div class="pelne karta pzt"><img class="znak" src="${obraz.pz}">${telefon}</div>`,
  cs: `<div class="pelne karta cst"><img class="hex" src="${obraz.cs}"></div>`,
  tab: `<div class="pelne karta tabt"><img class="tlogo" src="${obraz.tabLogo}"></div>`,
};
const slajdy = t => {
  const dodatki = i => `<div class="rekl">${t.reklama}</div><div class="kropki">${[0, 1, 2].map(n => `<s class="${n === i ? 'on' : ''}"></s>`).join('')}</div>`;
  const tekst = k => `<div class="duzy">${t[k][0]}</div><div class="maly">${t[k][1]}</div>`;
  return [
    `<div class="pelne slajd pzt"><div class="tresc"><h2>Pro<i>Zlecenie</i>.pl</h2>${tekst('pz')}</div>${telefon}${dodatki(0)}</div>`,
    `<div class="pelne slajd cst"><div class="tresc"><h2>Cyber<i>Scope</i>.pl</h2>${tekst('cs')}</div><img class="hexy" src="${obraz.cs}">${dodatki(1)}</div>`,
    `<div class="pelne slajd tabt"><div class="tresc"><img class="tlogo" src="${obraz.tabLogo}">${tekst('tab')}</div>${dodatki(2)}</div>`,
  ];
};
const zapas = `<div class="pelne zapas"><div class="pzt">${telefon}<b>ProZlecenie.pl</b></div><div class="cst"><img class="hex" src="${obraz.cs}"><b>CyberScope.pl</b></div><div class="tabt"><b>Escape from Tabako</b></div><em>Reklama / Ad</em></div>`;
const dmg = `<div class="pelne dmg"><h2>Przeciągnij Kajet do folderu Aplikacje</h2>
  <svg viewBox="0 0 100 40" fill="none" stroke="#2743c4" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"><path d="M6 24c22-9 48-11 80-5M70 6l18 13-15 15"/></svg>
  <div class="pas"><b>Partnerzy (reklama)</b><div><div>${mini.pz}<span><strong>ProZlecenie.pl</strong>fachowcy do remontu</span></div>
  <div>${mini.cs}<span><strong>CyberScope.pl</strong>cyberbezpieczeństwo</span></div><div>${mini.tab}<span><strong>Escape from Tabako</strong>gra akcji do 8 osób</span></div></div></div></div>`;

// ---------- formaty plików ----------
function wiersze(w, h, bgra) { // piksele BGR od dołu, wiersze dopełnione do 4 bajtów
  const row = Math.ceil(w * 3 / 4) * 4, b = Buffer.alloc(row * h);
  for (let y = 0; y < h; y++) for (let x = 0, o = y * row, i = (h - 1 - y) * w * 4; x < w; x++, i += 4) { b[o++] = bgra[i]; b[o++] = bgra[i + 1]; b[o++] = bgra[i + 2]; }
  return b;
}
function naglowekDib(w, h, rozmiar) {
  const b = Buffer.alloc(40);
  b.writeUInt32LE(40, 0); b.writeInt32LE(w, 4); b.writeInt32LE(h, 8); b.writeUInt16LE(1, 12); b.writeUInt16LE(24, 14); b.writeUInt32LE(rozmiar, 20);
  return b;
}
function bmp({ w, h, bgra }) {
  const dane = wiersze(w, h, bgra), b = Buffer.alloc(14);
  b.write('BM', 0); b.writeUInt32LE(54 + dane.length, 2); b.writeUInt32LE(54, 10);
  return Buffer.concat([b, naglowekDib(w, h, dane.length), dane]);
}
const kawalek = (id, dane) => { const g = Buffer.alloc(8); g.write(id, 0, 'latin1'); g.writeUInt32LE(dane.length, 4); return Buffer.concat([g, dane, Buffer.alloc(dane.length & 1)]); };
const lista = (id, typ, ...czesci) => kawalek(id, Buffer.concat([Buffer.from(typ, 'latin1'), ...czesci]));
function avi(klatki) { // AVI bez kompresji, jedna klatka na slajd
  const { w, h } = klatki[0], dane = klatki.map(k => wiersze(w, h, k.bgra)), n = dane.length, rozmiar = dane[0].length;
  const avih = Buffer.alloc(56);
  [SEKUNDY * 1e6, Math.ceil(rozmiar / SEKUNDY), 0, 0x10, n, 0, 1, rozmiar, w, h].forEach((v, i) => avih.writeUInt32LE(v, i * 4)); // 0x10 = AVIF_HASINDEX
  const strh = Buffer.alloc(56);
  strh.write('vids', 0); strh.write('DIB ', 4);
  strh.writeUInt32LE(SEKUNDY * 1000, 20); strh.writeUInt32LE(1000, 24); strh.writeUInt32LE(n, 32); strh.writeUInt32LE(rozmiar, 36); strh.writeInt32LE(-1, 40);
  strh.writeUInt16LE(w, 52); strh.writeUInt16LE(h, 54);
  const idx = Buffer.alloc(16 * n);
  dane.forEach((_, i) => { idx.write('00db', i * 16); idx.writeUInt32LE(0x10, i * 16 + 4); idx.writeUInt32LE(4 + i * (rozmiar + 8), i * 16 + 8); idx.writeUInt32LE(rozmiar, i * 16 + 12); });
  return lista('RIFF', 'AVI ',
    lista('LIST', 'hdrl', kawalek('avih', avih), lista('LIST', 'strl', kawalek('strh', strh), kawalek('strf', naglowekDib(w, h, rozmiar)))),
    lista('LIST', 'movi', ...dane.map(d => kawalek('00db', d))), kawalek('idx1', idx));
}

// ---------- rysowanie ----------
app.disableHardwareAcceleration();
app.commandLine.appendSwitch('force-device-scale-factor', '1');
app.whenReady().then(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const { nativeImage } = require('electron');
  const win = new BrowserWindow({ show: false, width: 1200, height: 900, webPreferences: { offscreen: true } });
  await win.loadURL('data:text/html;charset=utf-8,<!doctype html><body></body>');
  await win.webContents.executeJavaScript(`(async () => {
    const s = document.createElement('style'); s.textContent = ${JSON.stringify(
    czcionka('Figtree', '@fontsource-variable/figtree/files/figtree-*-wght-normal.woff2', '300 900')
    + czcionka('Bricolage', '@fontsource-variable/bricolage-grotesque/files/bricolage-grotesque-*-wght-normal.woff2', '200 800')
    + czcionka('Patrick', '@fontsource/patrick-hand/files/patrick-hand-*-400-normal.woff2', '400') + CSS)};
    document.head.append(s); document.body.innerHTML = '<div id="x"></div>';
    await Promise.all([...document.fonts].map(f => f.load())); return true; })()`);
  const cdp = win.webContents.debugger;
  cdp.attach('1.3');
  const zrzut = async (html, w, h, zoom) => {
    await cdp.sendCommand('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false });
    await win.webContents.executeJavaScript(`(async () => { const x = document.getElementById('x');
      x.style.cssText = 'width:${w / zoom}px;height:${h / zoom}px;zoom:${zoom}'; x.innerHTML = ${JSON.stringify(html)};
      await Promise.all([...x.querySelectorAll('img')].map(i => i.decode()));
      await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); return true; })()`);
    const { data } = await cdp.sendCommand('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width: w, height: h, scale: 1 } });
    const png = Buffer.from(data, 'base64'), img = nativeImage.createFromBuffer(png), r = img.getSize();
    if (r.width !== w || r.height !== h) throw new Error(`Zły rozmiar obrazka: ${r.width}x${r.height}, miało być ${w}x${h}`);
    return { w, h, png, bgra: img.toBitmap() };
  };
  const zapisz = (nazwa, dane) => fs.writeFileSync(path.join(OUT, nazwa), dane);

  for (const skala of Object.keys(SKALE)) {
    const rys = async (html, dlu, szer) => { const [w, h] = px(skala, ...dlu); return zrzut(html, w, h, w / szer); };
    for (const j of ['pl', 'en']) {
      zapisz(`bok-${j}-${skala}.bmp`, bmp(await rys(bok(T[j]), [109, 193], 164)));
      const klatki = [];
      for (const s of slajdy(T[j])) klatki.push(await rys(s, [300, 122], 450));
      zapisz(`slajdy-${j}-${skala}.avi`, avi(klatki));
    }
    zapisz(`bok-odinstaluj-${skala}.bmp`, bmp(await rys(bok({ haslo: T.pl.haslo }), [109, 193], 164)));
    zapisz(`naglowek-${skala}.bmp`, bmp(await rys(naglowek, [100, 35], 150)));
    zapisz(`slajdy-zapas-${skala}.bmp`, bmp(await rys(zapas, [300, 122], 450)));
    for (const k of ['pz', 'cs', 'tab']) zapisz(`partner-${k}-${skala}.bmp`, bmp(await rys(karta[k], [96, 54], 144)));
  }
  fs.writeFileSync(path.join(ROOT, 'build', 'background.png'), (await zrzut(dmg, 600, 400, 1)).png);
  fs.writeFileSync(path.join(ROOT, 'build', 'background@2x.png'), (await zrzut(dmg, 1200, 800, 2)).png);
  console.log('obrazki instalatora gotowe');
  app.exit(0);
}).catch(e => { console.error(e); app.exit(1); });