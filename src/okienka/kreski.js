// Kreski rysunku: jedna kreska = { t, k: kolor, g: grubość, p: [[x, y, nacisk], ...] } we współrzędnych kartki.
export const NARZEDZIA = new Set(['pioro', 'marker', 'linia', 'strzalka', 'prostokat', 'elipsa']);

const odl = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const srodek = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
export const szerokoscMarkera = g => g * 3 + 8;

/* Punkty z ręki → gęste próbki krzywej (kwadratowe Béziery przez środki odcinków). */
function probki(p) {
  if (p.length < 3) return p;
  const w = [p[0]];
  let od = p[0];
  for (let i = 1; i < p.length - 1; i++) {
    const c = p[i], kon = i === p.length - 2 ? p[i + 1] : srodek(c, p[i + 1]);
    const n = Math.max(2, Math.ceil((odl(od, c) + odl(c, kon)) / 3));
    for (let j = 1; j <= n; j++) {
      const t = j / n, u = 1 - t, a = u * u, b = 2 * u * t, d = t * t;
      w.push([a * od[0] + b * c[0] + d * kon[0], a * od[1] + b * c[1] + d * kon[1], a * od[2] + b * c[2] + d * kon[2]]);
    }
    od = kon;
  }
  return w;
}

/* Pióro to jeden wypełniony kształt: koła w próbkach połączone czworokątami, wszystkie w tę samą stronę,
   dzięki czemu wypełnienie „nonzero” nie zostawia dziur, a kreska nie ma szwów. */
function obrysPiora({ p, g }) {
  const d = new Path2D();
  const r = q => Math.max(0.35, g / 2 * (0.25 + 1.5 * q[2]));
  let o = null;
  for (const q of probki(p)) {
    const rq = r(q);
    d.moveTo(q[0] + rq, q[1]);
    d.arc(q[0], q[1], rq, 0, Math.PI * 2);
    if (o) {
      const l = odl(o, q);
      if (l > 0.01) {
        const nx = -(q[1] - o[1]) / l, ny = (q[0] - o[0]) / l, ro = r(o);
        d.moveTo(o[0] - nx * ro, o[1] - ny * ro);
        d.lineTo(q[0] - nx * rq, q[1] - ny * rq);
        d.lineTo(q[0] + nx * rq, q[1] + ny * rq);
        d.lineTo(o[0] + nx * ro, o[1] + ny * ro);
        d.closePath();
      }
    }
    o = q;
  }
  return d;
}

const grot = ({ p: [a, b], g }) => {
  const kat = Math.atan2(b[1] - a[1], b[0] - a[0]), l = Math.min(Math.max(12, g * 4), odl(a, b));
  return [0.5, -0.5].map(o => [b[0] - l * Math.cos(kat + o), b[1] - l * Math.sin(kat + o)]);
};

function sciezka(k) {
  if (k.t === 'pioro') return obrysPiora(k);
  const d = new Path2D(), [a] = k.p, b = k.p[k.p.length - 1];
  if (k.t === 'marker') {
    d.moveTo(a[0], a[1]);
    for (let i = 1; i < k.p.length - 1; i++) { const s = srodek(k.p[i], k.p[i + 1]); d.quadraticCurveTo(k.p[i][0], k.p[i][1], s[0], s[1]); }
    d.lineTo(b[0] + (k.p.length === 1 ? 0.01 : 0), b[1]);
  } else if (k.t === 'prostokat') d.rect(Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1]));
  else if (k.t === 'elipsa') d.ellipse((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, Math.abs(b[0] - a[0]) / 2, Math.abs(b[1] - a[1]) / 2, 0, 0, Math.PI * 2);
  else {
    d.moveTo(a[0], a[1]); d.lineTo(b[0], b[1]);
    if (k.t === 'strzalka') { const [l, r] = grot(k); d.moveTo(l[0], l[1]); d.lineTo(b[0], b[1]); d.lineTo(r[0], r[1]); }
  }
  return d;
}

const pamiec = new WeakMap();
export function rysujKreske(ctx, k, zywa = false) {
  let d = zywa ? null : pamiec.get(k);
  if (!d) { d = sciezka(k); if (!zywa) pamiec.set(k, d); }
  ctx.save();
  if (k.t === 'pioro') { ctx.fillStyle = k.k; ctx.fill(d); } else {
    ctx.strokeStyle = k.k; ctx.lineCap = ctx.lineJoin = 'round'; ctx.lineWidth = k.g;
    if (k.t === 'marker') { ctx.lineWidth = szerokoscMarkera(k.g); ctx.globalAlpha = 0.36; ctx.globalCompositeOperation = 'multiply'; }
    ctx.stroke(d);
  }
  ctx.restore();
}

export function granice(kreski) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const k of kreski) {
    const z = k.t === 'marker' ? szerokoscMarkera(k.g) / 2 : k.g;
    for (const [x, y] of k.t === 'strzalka' ? [...k.p, ...grot(k)] : k.p) {
      x0 = Math.min(x0, x - z); y0 = Math.min(y0, y - z); x1 = Math.max(x1, x + z); y1 = Math.max(y1, y + z);
    }
  }
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

const doOdcinka = (q, a, b) => {
  const dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy;
  const t = l ? Math.max(0, Math.min(1, ((q[0] - a[0]) * dx + (q[1] - a[1]) * dy) / l)) : 0;
  return Math.hypot(q[0] - a[0] - t * dx, q[1] - a[1] - t * dy);
};
function zarys(k) {
  const [a] = k.p, b = k.p[k.p.length - 1];
  if (k.t === 'prostokat') return [a, [b[0], a[1]], b, [a[0], b[1]], a];
  if (k.t === 'elipsa') return Array.from({ length: 41 }, (_, i) => { const t = i / 20 * Math.PI; return [(a[0] + b[0]) / 2 + (b[0] - a[0]) / 2 * Math.cos(t), (a[1] + b[1]) / 2 + (b[1] - a[1]) / 2 * Math.sin(t)]; });
  return k.p;
}
export function trafiona(k, q, zapas) {
  const z = zarys(k), r = zapas + (k.t === 'marker' ? szerokoscMarkera(k.g) : k.g) / 2;
  if (z.length === 1) return odl(z[0], q) <= r;
  for (let i = 1; i < z.length; i++) if (doOdcinka(q, z[i - 1], z[i]) <= r) return true;
  return false;
}

/* Shift: linie co 45°, prostokąt → kwadrat, elipsa → koło */
export function wyrownaj(t, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  if (t === 'linia' || t === 'strzalka') {
    const kat = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * Math.PI / 4, l = Math.hypot(dx, dy);
    return [a[0] + l * Math.cos(kat), a[1] + l * Math.sin(kat), b[2]];
  }
  const l = Math.max(Math.abs(dx), Math.abs(dy));
  return [a[0] + l * Math.sign(dx || 1), a[1] + l * Math.sign(dy || 1), b[2]];
}

const z1 = x => Math.round(x * 10) / 10;
export const doPliku = kreski => ({ v: 1, kreski: kreski.map(k => ({ t: k.t, k: k.k, g: k.g, p: k.p.map(([x, y, c]) => [z1(x), z1(y), Math.round(c * 100) / 100]) })) });
export function zPliku(o) {
  const liczba = Number.isFinite;
  return (Array.isArray(o?.kreski) ? o.kreski : []).filter(k => NARZEDZIA.has(k?.t) && /^#[0-9a-f]{6}$/i.test(k.k) && liczba(k.g) && Array.isArray(k.p) && k.p.length)
    .map(k => ({ t: k.t, k: k.k, g: k.g, p: k.p.filter(q => liczba(q?.[0]) && liczba(q[1])).map(q => [q[0], q[1], liczba(q[2]) ? q[2] : 0.5]) }))
    .filter(k => k.p.length > (k.t === 'pioro' || k.t === 'marker' ? 0 : 1));
}

/* PNG na białym tle, przycięty do rysunku */
export async function doPng(kreski) {
  const g = granice(kreski), zapas = 24;
  const w = g.w + 2 * zapas, h = g.h + 2 * zapas;
  const skala = Math.min(2, 8000 / Math.max(w, h));
  const c = document.createElement('canvas');
  c.width = Math.ceil(w * skala); c.height = Math.ceil(h * skala);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
  ctx.scale(skala, skala); ctx.translate(zapas - g.x, zapas - g.y);
  for (const k of kreski) rysujKreske(ctx, k);
  const blob = await new Promise(ok => c.toBlob(ok, 'image/png'));
  if (!blob) throw new Error('nie udało się zamienić rysunku na obraz');
  return { dane: await blob.arrayBuffer(), szer: w };
}
