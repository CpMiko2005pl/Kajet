import { signal, computed, useSignal, useSignalEffect } from '@preact/signals';
import { useEffect, useMemo, useRef } from 'preact/hooks';
import { aktywne, tagiNotatki, ciemny, ustawienia, widok, otwarta, otworz } from '../stan.js';
import { norm } from '../../wspolne/doc.js';
import { Guzik } from '../skladniki.jsx';
import { I } from '../ikony.jsx';
import { ile } from '../daty.js';
import { nazwa, IkonaNotatki } from './wspolne.jsx';

const zTagami = signal(false);
const samotne = signal(true);
const listaWl = signal(innerWidth >= 1000);
const szukane = signal('');
const miejsca = new Map(); // id → [x, y]; układ przetrwa wyjście z mapy

/* ---------- graf ---------- */
const graf = computed(() => {
  const nr = new Map();
  let wezly = aktywne.value.map(n => ({ id: n.id, n, nazwa: nazwa(n), sasiedzi: new Set() }));
  wezly.forEach(w => nr.set(w.id, w));
  const krawedzie = [];
  const polacz = (a, b, tag) => { if (a === b || a.sasiedzi.has(b)) return; a.sasiedzi.add(b); b.sasiedzi.add(a); krawedzie.push({ a, b, tag }); };
  for (const w of [...wezly]) {
    for (const id of w.n.linki || []) if (nr.has(id)) polacz(w, nr.get(id), false);
    if (!zTagami.value) continue;
    for (const t of tagiNotatki(w.n)) {
      const id = '#' + t;
      if (!nr.has(id)) { const nowy = { id, tag: t, nazwa: id, sasiedzi: new Set() }; nr.set(id, nowy); wezly.push(nowy); }
      polacz(w, nr.get(id), true);
    }
  }
  const bezPolaczen = wezly.filter(w => !w.sasiedzi.size).length;
  if (!samotne.value) wezly = wezly.filter(w => w.sasiedzi.size);
  wezly.forEach((w, i) => { w.i = i; w.r = w.tag ? 5 + Math.min(6, Math.sqrt(w.sasiedzi.size)) : 4.5 + Math.min(11, Math.sqrt(w.sasiedzi.size) * 2); });
  return { wezly, krawedzie, bezPolaczen, klucz: wezly.map(w => w.id).join() + '|' + krawedzie.map(k => k.a.i + '-' + k.b.i).join() };
});

/* ---------- fizyka: odpychanie Barnesa-Huta, sprężyny na połączeniach, lekkie ciążenie do środka ---------- */
function silnik(g) {
  const n = g.wezly.length;
  const x = new Float64Array(n), y = new Float64Array(n), vx = new Float64Array(n), vy = new Float64Array(n);
  let nowych = 0;
  g.wezly.forEach((w, i) => {
    const m = miejsca.get(w.id);
    if (m) { [x[i], y[i]] = m; return; }
    nowych++;
    // Nowa notatka zaczyna obok już ułożonego sąsiada, a bez niego na spirali.
    const s = [...w.sasiedzi].map(q => miejsca.get(q.id)).find(Boolean);
    const kat = i * 2.39996, d = s ? 30 : 16 * Math.sqrt(i + 0.5);
    x[i] = (s ? s[0] : 0) + d * Math.cos(kat); y[i] = (s ? s[1] : 0) + d * Math.sin(kat);
  });

  const ladunek = Float64Array.from(g.wezly, w => 90 + w.r * 12);
  let poj = Math.max(64, n * 4);
  let dz, lisc, masa, sx, sy;
  const przydziel = () => { dz = new Int32Array(poj * 4); lisc = new Int32Array(poj); masa = new Float64Array(poj); sx = new Float64Array(poj); sy = new Float64Array(poj); };
  przydziel();
  const stos = new Int32Array(512), boki = new Float64Array(512);

  function drzewo() {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let i = 0; i < n; i++) { if (x[i] < x0) x0 = x[i]; if (x[i] > x1) x1 = x[i]; if (y[i] < y0) y0 = y[i]; if (y[i] > y1) y1 = y[i]; }
    const bok = Math.max(x1 - x0, y1 - y0, 1) * 1.001;
    dz.fill(0); masa.fill(0); sx.fill(0); sy.fill(0); lisc.fill(-1);
    let ileW = 1;
    const dopisz = (w, p) => { masa[w] += ladunek[p]; sx[w] += x[p] * ladunek[p]; sy[w] += y[p] * ladunek[p]; };
    for (let p = 0; p < n; p++) {
      let w = 0, cx = x0 + bok / 2, cy = y0 + bok / 2, h = bok / 4;
      for (let gl = 0; ; gl++) {
        if (!masa[w]) { dopisz(w, p); lisc[w] = p; break; }
        const q = lisc[w];
        dopisz(w, p);
        if (gl > 22) { lisc[w] = -1; break; } // punkty w tym samym miejscu zostają razem
        if (ileW + 2 >= poj) return false;
        if (q >= 0) {
          const c = (x[q] > cx ? 1 : 0) + (y[q] > cy ? 2 : 0);
          const d = dz[w * 4 + c] = ileW++;
          dopisz(d, q); lisc[d] = q; lisc[w] = -1;
        }
        const c = (x[p] > cx ? 1 : 0) + (y[p] > cy ? 2 : 0);
        if (!dz[w * 4 + c]) dz[w * 4 + c] = ileW++;
        w = dz[w * 4 + c];
        cx += c & 1 ? h : -h; cy += c & 2 ? h : -h; h /= 2;
      }
    }
    return bok;
  }

  function odpychaj(alfa) {
    let bok;
    while (!(bok = drzewo())) { poj *= 2; przydziel(); }
    const D = dz, L = lisc, M = masa, SX = sx, SY = sy;
    for (let p = 0; p < n; p++) {
      const xp = x[p], yp = y[p];
      let s = 1, fx = 0, fy = 0;
      stos[0] = 0; boki[0] = bok;
      while (s) {
        const w = stos[--s], b = boki[s];
        if (L[w] === p) continue;
        const m = M[w], dx = SX[w] / m - xp, dy = SY[w] / m - yp;
        let d2 = dx * dx + dy * dy;
        const b4 = w * 4;
        if (b * b < d2 * 1.2 || !(D[b4] | D[b4 + 1] | D[b4 + 2] | D[b4 + 3])) {
          if (d2 < 100) d2 = Math.sqrt(100 * Math.max(d2, 0.01));
          const f = m / d2;
          fx += dx * f; fy += dy * f;
          continue;
        }
        for (let c = 0; c < 4; c++) if (D[b4 + c]) { stos[s] = D[b4 + c]; boki[s++] = b / 2; }
      }
      vx[p] -= fx * alfa; vy[p] -= fy * alfa;
    }
  }

  const kr = g.krawedzie.map(k => { const a = k.a.sasiedzi.size, b = k.b.sasiedzi.size; return { a: k.a.i, b: k.b.i, sila: 1 / Math.min(a, b), udzial: a / (a + b), dl: 56 + k.a.r + k.b.r }; });
  const s = {
    x, y, alfa: nowych ? (nowych < n / 2 ? 0.4 : 1) : 0, cel: 0, trzymany: -1, tx: 0, ty: 0,
    krok() {
      s.alfa += (s.cel - s.alfa) * 0.03;
      const al = s.alfa;
      odpychaj(al);
      for (const k of kr) {
        const dx = x[k.b] + vx[k.b] - x[k.a] - vx[k.a] || 0.01, dy = y[k.b] + vy[k.b] - y[k.a] - vy[k.a] || 0.01;
        const l = Math.sqrt(dx * dx + dy * dy), f = ((l - k.dl) / l) * al * k.sila;
        vx[k.b] -= dx * f * k.udzial; vy[k.b] -= dy * f * k.udzial;
        vx[k.a] += dx * f * (1 - k.udzial); vy[k.a] += dy * f * (1 - k.udzial);
      }
      for (let i = 0; i < n; i++) {
        vx[i] = (vx[i] - x[i] * 0.07 * al) * 0.6; vy[i] = (vy[i] - y[i] * 0.07 * al) * 0.6;
        if (i === s.trzymany) { x[i] = s.tx; y[i] = s.ty; vx[i] = vy[i] = 0; } else { x[i] += vx[i]; y[i] += vy[i]; }
      }
    },
    zapamietaj() { g.wezly.forEach((w, i) => miejsca.set(w.id, [x[i], y[i]])); },
  };
  return s;
}

/* ---------- rysowanie ---------- */
const KOLORY = {
  tlo: 'var(--lista)', kratka: 'color-mix(in oklab, var(--akcent) 9%, transparent)', linia: 'color-mix(in oklab, var(--tekst) 26%, var(--lista))',
  notatka: 'color-mix(in oklab, var(--akcent) 48%, var(--lista))', akcent: 'var(--akcent)', kartka: 'var(--kartka)', tekst: 'var(--tekst)', tekst2: 'var(--tekst2)',
};
function czytajKolory(el) {
  const p = el.appendChild(document.createElement('i'));
  const w = {};
  for (const [k, v] of Object.entries(KOLORY)) { p.style.color = v; w[k] = getComputedStyle(p).color; }
  p.remove();
  w.czcionka = `500 12px ${getComputedStyle(el).fontFamily}`;
  return w;
}

function mapaNaPlotnie(plotno, { najedz, kliknij }) {
  const c = plotno.getContext('2d');
  const spokojnie = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let g = null, s = null, klucz = '';
  let W = 0, H = 0, k = 1, tx = 0, ty = 0;
  let kol = czytajKolory(plotno.parentNode);
  let sam = true; // kadr sam dopasowuje się do układu, dopóki ktoś nie ruszy mapy
  let klatka = 0, cisza = 0, wyciszony = null, najechany = null, trafione = null;
  let kolejnosc = [];
  const szerokosci = new Map();

  const popros = () => { klatka ||= requestAnimationFrame(rysuj); };
  const naMape = (px, py) => [(px - tx) / k, (py - ty) / k];

  function kadr(ktore = g.wezly) {
    if (!ktore.length || !W) return null;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const w of ktore) { const x = s.x[w.i], y = s.y[w.i]; x0 = Math.min(x0, x - w.r); x1 = Math.max(x1, x + w.r); y0 = Math.min(y0, y - w.r); y1 = Math.max(y1, y + w.r); }
    const nk = Math.min(1.5, Math.max(0.08, Math.min((W - 110) / (x1 - x0 || 1), (H - 90) / (y1 - y0 || 1))));
    return [nk, W / 2 - ((x0 + x1) / 2) * nk, H / 2 - ((y0 + y1) / 2) * nk];
  }
  function dopasuj(ktore) { const n = kadr(ktore); if (n) [k, tx, ty] = n; }

  function kratka() {
    let krok = 26 * k;
    while (krok < 20) krok *= 2;
    while (krok > 40) krok /= 2;
    c.beginPath();
    for (let x = ((tx % krok) + krok) % krok; x < W; x += krok) { c.moveTo(Math.round(x) + 0.5, 0); c.lineTo(Math.round(x) + 0.5, H); }
    for (let y = ((ty % krok) + krok) % krok; y < H; y += krok) { c.moveTo(0, Math.round(y) + 0.5); c.lineTo(W, Math.round(y) + 0.5); }
    c.strokeStyle = kol.kratka; c.lineWidth = 1; c.stroke();
  }

  function rysuj() {
    klatka = 0;
    if (!s || !W) return;
    const rusza = s.alfa > 0.006 || s.cel > 0;
    if (rusza) {
      const t = performance.now();
      const odRazu = spokojnie && s.trzymany < 0;
      do s.krok(); while (s.alfa > 0.006 && performance.now() - t < (odRazu ? 30 : 5) && (odRazu || g.wezly.length < 400) && s.trzymany < 0);
      if (odRazu && s.alfa > 0.006) { popros(); return; } // przy ograniczonym ruchu pokazujemy od razu gotowy układ
      if (sam) dopasuj();
      if (s.alfa <= 0.006 && !s.cel) s.zapamietaj();
    }
    // Wyróżnienie: najechany węzeł z sąsiadami albo trafienia wyszukiwania; reszta przygasa.
    const jasne = najechany ? new Set([najechany, ...najechany.sasiedzi]) : trafione;
    if (jasne) wyciszony = jasne;
    const doc = jasne ? 1 : 0;
    cisza = spokojnie ? doc : cisza + (doc - cisza) * 0.3;
    if (Math.abs(doc - cisza) < 0.02) cisza = doc;
    if (!cisza) wyciszony = null;
    const tlem = 1 - cisza * 0.8;
    const jasny = w => !wyciszony || wyciszony.has(w);

    const dpr = devicePixelRatio || 1;
    if (plotno.width !== Math.round(W * dpr) || plotno.height !== Math.round(H * dpr)) { plotno.width = Math.round(W * dpr); plotno.height = Math.round(H * dpr); }
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.fillStyle = kol.tlo; c.fillRect(0, 0, W, H);
    kratka();

    const X = w => s.x[w.i] * k + tx, Y = w => s.y[w.i] * k + ty;
    const wyr = e => najechany && (e.a === najechany || e.b === najechany);
    for (const mocne of [false, true]) {
      c.beginPath();
      for (const e of g.krawedzie) { if (!!wyr(e) !== mocne) continue; c.moveTo(X(e.a), Y(e.a)); c.lineTo(X(e.b), Y(e.b)); }
      c.globalAlpha = mocne ? 1 : tlem; c.strokeStyle = mocne ? kol.akcent : kol.linia; c.lineWidth = mocne ? 1.6 : Math.min(1.3, 0.7 + k * 0.4); c.stroke();
    }

    const skala = Math.min(1.6, Math.max(0.35, k));
    const widac = (x, y) => x > -20 && y > -20 && x < W + 20 && y < H + 20;
    // Zwykłe notatki mają jeden wygląd, więc idą jedną ścieżką; osobno tylko tagi i wyróżnione.
    c.globalAlpha = tlem; c.beginPath();
    for (const w of g.wezly) {
      if (w.tag || (wyciszony && wyciszony.has(w))) continue;
      const x = X(w), y = Y(w), r = w.r * skala;
      if (widac(x, y)) { c.moveTo(x + r, y); c.arc(x, y, r, 0, 7); }
    }
    c.fillStyle = kol.notatka; c.fill(); c.strokeStyle = kol.tlo; c.lineWidth = 1.5; c.stroke();
    for (const w of g.wezly) {
      if (!w.tag && !(wyciszony && wyciszony.has(w))) continue;
      const x = X(w), y = Y(w), r = w.r * skala;
      if (!widac(x, y)) continue;
      const j = jasny(w);
      c.globalAlpha = j ? 1 : tlem;
      c.beginPath(); c.arc(x, y, r, 0, 7);
      if (w.tag) { c.fillStyle = kol.kartka; c.fill(); c.strokeStyle = wyciszony && j ? kol.akcent : kol.tekst2; c.lineWidth = 1.6; c.stroke(); } else {
        c.fillStyle = wyciszony && j && cisza > 0.5 ? kol.akcent : kol.notatka; c.fill();
        c.strokeStyle = kol.tlo; c.lineWidth = 1.5; c.stroke();
      }
      if (w === najechany) { c.beginPath(); c.arc(x, y, r + 4, 0, 7); c.strokeStyle = kol.akcent; c.lineWidth = 2; c.stroke(); }
    }

    // Podpisy od najważniejszych; ten, który by na coś nachodził, odpada.
    c.font = kol.czcionka;
    c.textAlign = 'center'; c.textBaseline = 'top'; c.lineJoin = 'round';
    const zajete = new Map();
    let zostalo = rusza && g.wezly.length > 400 ? 20 : Math.max(14, (W * H) / 9000); // w ruchu duża mapa podpisuje tylko najważniejsze
    if (g.wezly.length < 400) for (const w of wyciszony || g.wezly) zajete.set(Math.floor(X(w) / 20) * 10007 + Math.floor(Y(w) / 10), w);
    const najpierw = wyciszony ? [...(najechany ? [najechany] : []), ...[...wyciszony].filter(w => w !== najechany)].slice(0, 60) : [];
    const pierwsze = new Set(najpierw);
    for (const w of [...najpierw, ...kolejnosc]) {
      if (zostalo <= 0) break;
      const wazny = pierwsze.has(w);
      if (wazny && pierwsze.delete(w) === false) continue;
      if (!wazny && najpierw.length && wyciszony.has(w)) continue;
      const x = X(w), y = Y(w) + w.r * skala + 4;
      if (x < -60 || y < -20 || x > W + 60 || y > H) continue;
      const t = w.nazwa.length > 30 ? w.nazwa.slice(0, 28).trimEnd() + '…' : w.nazwa;
      if (!szerokosci.has(t)) szerokosci.set(t, c.measureText(t).width);
      const sz = szerokosci.get(t) / 2 + 4;
      const pola = [];
      let wolne = true;
      for (let a = Math.floor((x - sz) / 20); a <= (x + sz) / 20; a++) for (let b = Math.floor(y / 10); b <= (y + 14) / 10; b++) { const p = a * 10007 + b; pola.push(p); const z = zajete.get(p); if (z && z !== w) wolne = false; }
      if (!wolne && w !== najechany) continue;
      pola.forEach(p => zajete.set(p, 1));
      zostalo--;
      c.globalAlpha = jasny(w) ? 1 : 1 - cisza;
      c.strokeStyle = kol.tlo; c.lineWidth = 4; c.strokeText(t, x, y);
      c.fillStyle = w.tag ? kol.tekst2 : kol.tekst; c.fillText(t, x, y);
    }
    c.globalAlpha = 1;
    if (s.alfa > 0.006 || s.cel || cisza !== doc) popros();
  }

  function traf(px, py) {
    const skala = Math.min(1.6, Math.max(0.35, k));
    let naj = null, odl = Infinity;
    for (const w of g.wezly) { const d = Math.hypot(s.x[w.i] * k + tx - px, s.y[w.i] * k + ty - py) - w.r * skala; if (d < 6 && d < odl) { odl = d; naj = w; } }
    return naj;
  }
  function przybliz(px, py, ile_) {
    const nk = Math.min(4, Math.max(0.08, k * ile_));
    tx = px - ((px - tx) * nk) / k; ty = py - ((py - ty) * nk) / k; k = nk; sam = false; popros();
  }
  const wyroznij = w => { if (najechany !== w) { najechany = w; popros(); } };

  let chwyt = null;
  const miejsce = e => { const r = plotno.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  plotno.onpointerdown = e => {
    if (e.button) return;
    const [px, py] = miejsce(e);
    chwyt = { w: traf(px, py), px, py, x: px, y: py, ruszyl: false };
    plotno.setPointerCapture(e.pointerId);
  };
  plotno.onpointermove = e => {
    const [px, py] = miejsce(e);
    if (!chwyt) { const w = traf(px, py); plotno.style.cursor = w ? 'pointer' : 'grab'; if (w !== najechany) najedz(w); return; }
    if (!chwyt.ruszyl && Math.hypot(px - chwyt.x, py - chwyt.y) < 4) return;
    if (!chwyt.ruszyl) { chwyt.ruszyl = true; plotno.style.cursor = 'grabbing'; }
    sam = false;
    if (chwyt.w) { s.trzymany = chwyt.w.i; [s.tx, s.ty] = naMape(px, py); s.cel = 0.25; s.alfa = Math.max(s.alfa, 0.1); } else { tx += px - chwyt.px; ty += py - chwyt.py; }
    chwyt.px = px; chwyt.py = py;
    popros();
  };
  const pusc = e => {
    if (!chwyt) return;
    const { w, ruszyl } = chwyt;
    chwyt = null; s.trzymany = -1; s.cel = 0; plotno.style.cursor = 'grab'; popros();
    if (w && !ruszyl && e.type === 'pointerup') kliknij(w);
  };
  plotno.onpointerup = pusc;
  plotno.onpointercancel = pusc;
  plotno.onpointerleave = () => { if (!chwyt) najedz(null); };
  const kolko = e => { e.preventDefault(); const [px, py] = miejsce(e); przybliz(px, py, Math.exp(-e.deltaY * (e.deltaMode ? 16 : 1) * (e.ctrlKey ? 0.01 : 0.0016))); };
  plotno.addEventListener('wheel', kolko, { passive: false });

  const ro = new ResizeObserver(() => {
    const w = plotno.clientWidth, h = plotno.clientHeight;
    if (sam || !W) { W = w; H = h; if (s) dopasuj(); } else { tx += (w - W) / 2; ty += (h - H) / 2; W = w; H = h; }
    popros();
  });
  ro.observe(plotno);

  return {
    ustawGraf(nowy) {
      const po = id => nowy.wezly.find(w => w.id === id) || null;
      najechany = najechany && po(najechany.id);
      const ten = nowy.klucz === klucz;
      if (s) s.zapamietaj();
      g = nowy;
      wyciszony = null;
      kolejnosc = [...g.wezly].sort((a, b) => b.sasiedzi.size - a.sasiedzi.size);
      if (!ten || !s) { s = silnik(g); klucz = nowy.klucz; if (s.alfa > 0.5) sam = true; }
      if (W && sam) dopasuj();
      popros();
    },
    ustawTrafione(t) { trafione = t; popros(); },
    wyroznij, przekoloruj() { kol = czytajKolory(plotno.parentNode); szerokosci.clear(); popros(); },
    lupa: o => przybliz(W / 2, H / 2, o),
    dopasuj(ktore) { sam = !ktore; dopasuj(ktore); popros(); },
    sprzatnij() { s?.zapamietaj(); ro.disconnect(); cancelAnimationFrame(klatka); klatka = -1; plotno.removeEventListener('wheel', kolko); },
  };
}

/* ---------- widok ---------- */
const kliknij = w => { if (w.tag) widok.value = { typ: 'notatki', filtr: { rodzaj: 'tag', id: w.tag } }; else otworz(w.id); };

export default function Mapa() {
  const plotno = useRef(), silnikMapy = useRef();
  const najechany = useSignal(null);
  const g = graf.value;
  const fraza = norm(szukane.value.trim());
  const trafione = useMemo(() => (fraza ? new Set(g.wezly.filter(w => norm(w.nazwa).includes(fraza))) : null), [g, fraza]);
  const wPanelu = useMemo(() => (trafione ? [...trafione] : g.wezly.filter(w => w.sasiedzi.size))
    .sort((a, b) => b.sasiedzi.size - a.sasiedzi.size || a.nazwa.localeCompare(b.nazwa, 'pl')).slice(0, 40), [g, trafione]);
  const jest = aktywne.value.length > 0;

  useEffect(() => {
    if (!jest) return undefined;
    const m = silnikMapy.current = mapaNaPlotnie(plotno.current, { najedz: w => { najechany.value = w; }, kliknij });
    // Pierwszy rysunek mógł użyć czcionki zastępczej.
    document.fonts.ready.then(() => { if (silnikMapy.current === m) m.przekoloruj(); });
    return () => { m.sprzatnij(); silnikMapy.current = null; };
  }, [jest]);
  useEffect(() => { silnikMapy.current?.ustawGraf(g); }, [g, jest]);
  useEffect(() => { silnikMapy.current?.ustawTrafione(trafione); }, [trafione, jest]);
  useSignalEffect(() => { silnikMapy.current?.wyroznij(najechany.value); });
  useSignalEffect(() => { ciemny.value; ustawienia.value.akcent; requestAnimationFrame(() => silnikMapy.current?.przekoloruj()); });

  const notatek = g.wezly.filter(w => !w.tag).length;
  return (
    <main class="widok">
      <div class="widok-gora">
        <h1 class="w-ukryte">Mapa notatek</h1>
        {jest && <><div class="w-szukaj"><I n="search" s={16} /><input class="pole" type="search" value={szukane.value} onInput={e => { szukane.value = e.target.value; }}
          onKeyDown={e => { if (e.key === 'Enter' && trafione?.size) silnikMapy.current?.dopasuj([...trafione]); }} placeholder="Znajdź na mapie" aria-label="Znajdź na mapie" /></div>
        <Guzik ikona="hash" nazwa="Pokaż tagi" wl={zTagami.value} onClick={() => { zTagami.value = !zTagami.value; }} />
        <Guzik ikona="unlink" nazwa="Pokaż notatki bez połączeń" wl={samotne.value} onClick={() => { samotne.value = !samotne.value; }} />
        <Guzik ikona="ul" nazwa="Lista połączeń" wl={listaWl.value} onClick={() => { listaWl.value = !listaWl.value; }} /></>}
      </div>
      <div class="widok-tresc mp-tresc">
        <div class="widok-srodek mp">
          {!jest ? (
            <div class="w-srodkiem"><h2>Mapa rysuje się sama</h2><p>Napisz kilka notatek i połącz je, wpisując [[ oraz tytuł. Tu zobaczysz, co się z czym łączy.</p></div>
          ) : (
            <>
              <div class="mp-plotno">
                <canvas ref={plotno} role="img" aria-label={`Mapa: ${ile(notatek, 'notatka', 'notatki', 'notatek')}, ${ile(g.krawedzie.length, 'połączenie', 'połączenia', 'połączeń')}. To samo w formie listy otwiera przycisk „Lista połączeń”.`} />
                {!g.krawedzie.length && <p class="mp-rada">{g.wezly.length ? 'Notatki nie są jeszcze połączone. W treści wpisz [[ i wybierz inną notatkę.' : 'Żadna notatka nie ma połączeń. Wpisz w treści [[ i wybierz inną notatkę.'}</p>}
                {trafione && !trafione.size && <p class="mp-rada" role="status">Nic na mapie nie pasuje do „{szukane.value.trim()}”.</p>}
                <div class="mp-lupa">
                  <Guzik ikona="plus" nazwa="Przybliż" onClick={() => silnikMapy.current?.lupa(1.35)} />
                  <Guzik ikona="minus" nazwa="Oddal" onClick={() => silnikMapy.current?.lupa(1 / 1.35)} />
                  <Guzik ikona="maximize" nazwa="Pokaż całą mapę" onClick={() => silnikMapy.current?.dopasuj()} />
                </div>
              </div>
              {listaWl.value && (
                <aside class="mp-panel" aria-label="Lista połączeń">
                  <h2>{trafione ? 'Znalezione' : 'Najwięcej połączeń'}</h2>
                  {wPanelu.length ? (
                    <ul class="w-lista">{wPanelu.map(w => (
                      <li key={w.id}><button type="button" class={w.id === otwarta.value ? 'ostatnia' : ''} onClick={() => kliknij(w)}
                        onMouseEnter={() => { najechany.value = w; }} onMouseLeave={() => { najechany.value = null; }} onFocus={() => { najechany.value = w; }} onBlur={() => { najechany.value = null; }}>
                        {w.tag ? <I n="hash" s={16} /> : <IkonaNotatki n={w.n} />}
                        <span><b>{w.tag || w.nazwa}</b><small>{w.sasiedzi.size ? ile(w.sasiedzi.size, 'połączenie', 'połączenia', 'połączeń') : 'bez połączeń'}</small></span>
                      </button></li>
                    ))}</ul>
                  ) : <p>{trafione ? 'Nic nie pasuje.' : 'Jeszcze żadna notatka nie prowadzi do innej.'}</p>}
                  {!trafione && g.bezPolaczen > 0 && <p>{ile(g.bezPolaczen, 'notatka', 'notatki', 'notatek')} bez połączeń</p>}
                </aside>
              )}
            </>
          )}
        </div>
      </div>
    </main>
  );
}
