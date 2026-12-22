import { useEffect, useRef, useState } from 'preact/hooks';
import { K, sprobuj } from '../stan.js';
import { Modal, Guzik, Wybor, zamknijOkienko } from '../skladniki.jsx';
import { rysujKreske, granice, trafiona, wyrownaj, doPliku, zPliku, doPng } from './kreski.js';

const PUSTO = []; // ta sama tablica na starcie i jako zapisana: po niej poznajemy brak zmian
const NARZ = [['pioro', 'pen', 'Pióro', 'P'], ['marker', 'highlighter', 'Zakreślacz', 'Z'], ['linia', 'minus', 'Linia', 'L'], ['strzalka', 'arrowUR', 'Strzałka', 'S'],
  ['prostokat', 'square', 'Prostokąt', 'R'], ['elipsa', 'circle', 'Elipsa', 'E'], ['gumka', 'eraser', 'Gumka', 'G']];
const KOLORY = [['#1c2236', 'Atrament'], ['#2743c4', 'Niebieski'], ['#c0273f', 'Czerwony'], ['#14785a', 'Zielony'], ['#d9680f', 'Pomarańczowy'], ['#7a35a6', 'Fioletowy'], ['#e3b008', 'Żółty'], ['#6f778f', 'Szary']];
const GRUBOSCI = [[2, 'Cienka'], [4, 'Średnia'], [8, 'Gruba'], [16, 'Bardzo gruba']];
const KSZTALTY = ['linia', 'strzalka', 'prostokat', 'elipsa'];
const ogranicz = (x, a, b) => Math.min(b, Math.max(a, x));

export default function Rysunek({ o }) {
  const [narz, ustawNarz] = useState('pioro');
  const [kolor, ustawKolor] = useState(KOLORY[0][0]);
  const [grub, ustawGrub] = useState(4);
  const [papier, ustawPapier] = useState('gladki');
  const [stan, ustawStan] = useState(o.plik ? 'wczytuje' : 'gotowe');
  const [pytanie, ustawPytanie] = useState(false);
  const [, odswiez] = useState(0);
  const tlo = useRef(), zywo = useRef(), pole = useRef(), kolko = useRef();
  const s = useRef(null);
  s.current ||= { kreski: PUSTO, wstecz: [], naprzod: [], zapisane: PUSTO, skala: 1, dx: 0, dy: 0, zywa: null, spacja: false, byloPioro: false, klatka: 0 };
  const r = s.current;
  r.ust = { narz, kolor, grub, papier };
  const wymus = () => odswiez(n => n + 1);

  /* ---------- malowanie ---------- */
  const maluj = (wszystko = true) => {
    r.wszystko ||= wszystko;
    r.klatka ||= requestAnimationFrame(() => {
      r.klatka = 0;
      if (!tlo.current) return;
      const dpr = devicePixelRatio || 1;
      const uklad = c => { const x = c.getContext('2d'); x.setTransform(1, 0, 0, 1, 0, 0); return x; };
      if (r.wszystko) {
        r.wszystko = false;
        const c = tlo.current, x = uklad(c), W = c.width, H = c.height, k = dpr * r.skala;
        x.fillStyle = '#fff'; x.fillRect(0, 0, W, H);
        if (r.ust.papier === 'kratka') {
          const co = (r.skala < 0.45 ? 96 : 24) * k;
          x.strokeStyle = '#dbe1f2'; x.lineWidth = Math.max(1, Math.round(dpr)); x.beginPath();
          for (let i = (r.dx * dpr) % co; i < W; i += co) { x.moveTo(Math.round(i) + 0.5, 0); x.lineTo(Math.round(i) + 0.5, H); }
          for (let i = (r.dy * dpr) % co; i < H; i += co) { x.moveTo(0, Math.round(i) + 0.5); x.lineTo(W, Math.round(i) + 0.5); }
          x.stroke();
        }
        x.setTransform(k, 0, 0, k, r.dx * dpr, r.dy * dpr);
        for (const kr of r.kreski) rysujKreske(x, kr);
      }
      const x = uklad(zywo.current);
      x.clearRect(0, 0, zywo.current.width, zywo.current.height);
      if (r.zywa?.kr) { const k = dpr * r.skala; x.setTransform(k, 0, 0, k, r.dx * dpr, r.dy * dpr); rysujKreske(x, r.zywa.kr, true); }
    });
  };
  useEffect(() => { maluj(); }, [papier]);

  /* ---------- historia ---------- */
  const ustawKreski = nowe => { r.wstecz.push(r.kreski); r.naprzod = []; r.kreski = nowe; maluj(); wymus(); };
  const cofnij = (z, dokad) => { if (r.zywa || !z.length) return; dokad.push(r.kreski); r.kreski = z.pop(); maluj(); wymus(); };
  const zmienione = () => r.kreski !== r.zapisane;

  /* ---------- widok ---------- */
  const powieksz = (nowa, cx, cy) => {
    const p = pole.current.getBoundingClientRect();
    cx ??= p.width / 2; cy ??= p.height / 2;
    nowa = ogranicz(nowa, 0.1, 8);
    r.dx = cx - (cx - r.dx) * nowa / r.skala; r.dy = cy - (cy - r.dy) * nowa / r.skala; r.skala = nowa;
    maluj(); wymus();
  };
  const dopasuj = () => {
    const p = pole.current.getBoundingClientRect();
    if (!r.kreski.length) { r.skala = 1; r.dx = r.dy = 0; } else {
      const g = granice(r.kreski);
      r.skala = ogranicz(Math.min((p.width - 80) / g.w, (p.height - 80) / g.h), 0.1, 1);
      r.dx = (p.width - g.w * r.skala) / 2 - g.x * r.skala; r.dy = (p.height - g.h * r.skala) / 2 - g.y * r.skala;
    }
    maluj(); wymus();
  };

  useEffect(() => {
    const el = pole.current;
    const mierz = new ResizeObserver(() => {
      if (!tlo.current) return;
      const p = el.getBoundingClientRect(), dpr = devicePixelRatio || 1;
      for (const c of [tlo.current, zywo.current]) { c.width = Math.ceil(p.width * dpr); c.height = Math.ceil(p.height * dpr); }
      maluj();
    });
    mierz.observe(el);
    const kolo = e => {
      e.preventDefault();
      const p = el.getBoundingClientRect();
      if (e.ctrlKey || e.metaKey) powieksz(r.skala * Math.exp(-ogranicz(e.deltaY, -120, 120) * 0.0022), e.clientX - p.left, e.clientY - p.top);
      else if (!r.zywa) { r.dx -= e.shiftKey ? e.deltaY : e.deltaX; r.dy -= e.shiftKey ? 0 : e.deltaY; maluj(); }
    };
    el.addEventListener('wheel', kolo, { passive: false });
    if (o.plik) {
      sprobuj(() => K.zalacznik.json(o.plik), 'Nie udało się otworzyć rysunku').then(j => {
        if (!s.current || !tlo.current) return;
        if (!j) return zamknijOkienko(); // bez kresek zapis skasowałby stary rysunek
        r.kreski = r.zapisane = zPliku(j);
        ustawStan('gotowe'); dopasuj();
      });
    }
    return () => { mierz.disconnect(); el.removeEventListener('wheel', kolo); cancelAnimationFrame(r.klatka); };
  }, []);

  /* ---------- wskaźnik ---------- */
  const punkt = e => { const p = pole.current.getBoundingClientRect(); return [(e.clientX - p.left - r.dx) / r.skala, (e.clientY - p.top - r.dy) / r.skala]; };
  // Zdarzenia przychodzą raz na klatkę, więc szybki ruch sprawdzamy co kilka pikseli, inaczej przeskakuje kreski.
  const zmazuj = e => {
    const z = r.zywa, zapas = 9 / r.skala, zdarzenia = e.getCoalescedEvents?.() || [];
    let zostaja = r.kreski;
    for (const c of zdarzenia.length ? zdarzenia : [e]) {
      const b = punkt(c), a = z.q || b, n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / zapas));
      for (let i = 1; i <= n; i++) { const q = [a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n]; zostaja = zostaja.filter(k => !trafiona(k, q, zapas)); }
      z.q = b;
    }
    if (zostaja.length !== r.kreski.length) { r.kreski = zostaja; maluj(); }
  };
  const rusz = e => {
    if (kolko.current) { const p = pole.current.getBoundingClientRect(); kolko.current.style.translate = `${e.clientX - p.left - 9}px ${e.clientY - p.top - 9}px`; }
    const z = r.zywa;
    if (!z || e.pointerId !== z.id) return;
    if (z.rodzaj === 'przesun') { r.dx += e.clientX - z.x; r.dy += e.clientY - z.y; z.x = e.clientX; z.y = e.clientY; return maluj(); }
    if (z.rodzaj === 'gumka') return zmazuj(e);
    const kr = z.kr;
    if (KSZTALTY.includes(kr.t)) {
      const b = [...punkt(e), 0.5];
      kr.p[1] = e.shiftKey ? wyrownaj(kr.t, kr.p[0], b) : b;
      return maluj(false);
    }
    const zdarzenia = e.getCoalescedEvents?.() || [];
    for (const c of zdarzenia.length ? zdarzenia : [e]) {
      const q = punkt(c), o1 = kr.p[kr.p.length - 1];
      // lekkie wygładzenie drżenia ręki; ostatni punkt dociągamy przy puszczeniu
      const x = o1[0] + (q[0] - o1[0]) * 0.62, y = o1[1] + (q[1] - o1[1]) * 0.62;
      const droga = Math.hypot(x - o1[0], y - o1[1]);
      if (droga * r.skala < 0.8) continue;
      let sila;
      if (c.pointerType === 'pen' && c.pressure > 0) sila = o1[2] + (c.pressure - o1[2]) * 0.45;
      else { const v = droga * r.skala / Math.max(1, c.timeStamp - z.t); sila = o1[2] + (0.64 - Math.min(v, 2.4) / 2.4 * 0.36 - o1[2]) * 0.18; }
      z.t = c.timeStamp;
      kr.p.push([x, y, sila]);
    }
    maluj(false);
  };
  const zacznij = e => {
    if (r.zywa || stan !== 'gotowe') return;
    if (e.pointerType === 'pen') r.byloPioro = true;
    const przesun = e.button === 1 || (e.button === 0 && r.spacja) || (e.pointerType === 'touch' && r.byloPioro);
    if (!przesun && e.button !== 0 && e.button !== 5) return;
    e.preventDefault();
    pole.current.focus({ preventScroll: true });
    pole.current.setPointerCapture(e.pointerId);
    if (przesun) { r.zywa = { id: e.pointerId, rodzaj: 'przesun', x: e.clientX, y: e.clientY }; wymus(); return; }
    if (narz === 'gumka' || e.button === 5) { r.zywa = { id: e.pointerId, rodzaj: 'gumka', przed: r.kreski }; zmazuj(e); return; }
    const p = [...punkt(e), e.pointerType === 'pen' ? Math.max(0.1, e.pressure) : 0.42];
    r.zywa = { id: e.pointerId, rodzaj: 'kreska', t: e.timeStamp, kr: { t: narz, k: kolor, g: grub, p: KSZTALTY.includes(narz) ? [p, [...p]] : [p] } };
    maluj(false);
  };
  const skoncz = e => {
    const z = r.zywa;
    if (!z || e.pointerId !== z.id) return;
    r.zywa = null;
    if (z.rodzaj === 'gumka') {
      if (r.kreski !== z.przed) { const po = r.kreski; r.kreski = z.przed; ustawKreski(po); }
    } else if (z.rodzaj === 'kreska') {
      const kr = z.kr;
      if (KSZTALTY.includes(kr.t)) {
        const [a, b] = kr.p;
        if (Math.hypot(a[0] - b[0], a[1] - b[1]) * r.skala < 3) return maluj(false);
      } else if (e.type === 'pointerup' && kr.p.length > 1) { const o1 = kr.p[kr.p.length - 1]; kr.p.push([...punkt(e), o1[2] * 0.7]); }
      ustawKreski([...r.kreski, kr]);
    } else wymus();
  };

  /* ---------- zapis i wyjście ---------- */
  const zapisz = async () => {
    if (!r.kreski.length || stan !== 'gotowe') return;
    ustawPytanie(false); ustawStan('zapisuje');
    const a = await sprobuj(async () => {
      const png = await doPng(r.kreski);
      const obraz = await K.zalacznik.dodaj({ nazwa: 'rysunek.png', dane: png.dane });
      const plik = await K.zalacznik.dodaj({ nazwa: 'rysunek.json', dane: new TextEncoder().encode(JSON.stringify(doPliku(r.kreski))) });
      return { src: obraz.src, rysunek: plik.src, szer: ogranicz(Math.round(png.szer / 720 * 20) * 5, 25, 100) };
    }, 'Nie zapisano rysunku');
    if (!a) return ustawStan('gotowe');
    zamknijOkienko();
    o.zapisz(a);
  };
  const wyjdz = () => { if (pytanie) ustawPytanie(false); else if (zmienione() && stan === 'gotowe') ustawPytanie(true); else if (stan !== 'zapisuje') zamknijOkienko(); };

  useEffect(() => {
    const dol = e => {
      const wPolu = e.target.matches?.('input');
      const ctrl = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
      const zrob = f => { e.preventDefault(); e.stopPropagation(); f(); };
      if (pytanie) return;
      if (ctrl && !e.altKey) {
        if (k === 'z') zrob(() => (e.shiftKey ? cofnij(r.naprzod, r.wstecz) : cofnij(r.wstecz, r.naprzod)));
        else if (k === 'y') zrob(() => cofnij(r.naprzod, r.wstecz));
        else if (k === '0') zrob(dopasuj);
        else if (k === '=' || k === '+') zrob(() => powieksz(r.skala * 1.25));
        else if (k === '-') zrob(() => powieksz(r.skala / 1.25));
        else if (k === 'enter' || k === 's') zrob(zapisz);
        return;
      }
      if (wPolu || e.altKey) return;
      if (e.key === ' ' && document.activeElement === pole.current) return zrob(() => { if (!r.spacja) { r.spacja = true; wymus(); } });
      const n = NARZ.find(x => x[3].toLowerCase() === k);
      if (n) zrob(() => ustawNarz(n[0]));
    };
    const gora = e => { if (e.key === ' ' && r.spacja) { r.spacja = false; wymus(); } };
    addEventListener('keydown', dol, true); addEventListener('keyup', gora, true);
    return () => { removeEventListener('keydown', dol, true); removeEventListener('keyup', gora, true); };
  });

  const bezFokusu = e => { if (!e.target.closest('input')) e.preventDefault(); };
  const wlasny = !KOLORY.some(k => k[0] === kolor);
  return (
    <Modal tytul={o.plik ? 'Edytuj rysunek' : 'Nowy rysunek'} klasa="okno-rysunek" zamknij={wyjdz}>
      <div class="rys-pasek" onMouseDown={bezFokusu}>
        <div class="rys-grupa" role="group" aria-label="Narzędzia">
          {NARZ.map(([id, ik, nazwa, skrot]) => <Guzik key={id} ikona={ik} nazwa={`${nazwa} (${skrot})`} wl={narz === id} onClick={() => ustawNarz(id)} />)}
        </div>
        <div class="rys-grupa" role="group" aria-label="Kolor">
          {KOLORY.map(([k, nazwa]) => <button type="button" key={k} class={'rys-kolor' + (kolor === k ? ' wl' : '')} aria-label={nazwa} title={nazwa} aria-pressed={kolor === k} onClick={() => ustawKolor(k)}><i style={{ background: k }} /></button>)}
          <label class={'rys-kolor wlasny' + (wlasny ? ' wl' : '')} title="Własny kolor"><i style={wlasny ? { background: kolor } : {}} /><input type="color" aria-label="Własny kolor" value={kolor} onInput={e => ustawKolor(e.target.value)} /></label>
        </div>
        <div class="rys-grupa" role="group" aria-label="Grubość">
          {GRUBOSCI.map(([g, nazwa]) => <button type="button" key={g} class={'guzik' + (grub === g ? ' wl' : '')} aria-label={nazwa} title={nazwa} aria-pressed={grub === g} onClick={() => ustawGrub(g)}><i class="rys-grub" style={{ height: Math.min(g, 12) + 'px' }} /></button>)}
        </div>
        <div class="rys-grupa">
          <Guzik ikona="undo" nazwa="Cofnij (Ctrl+Z)" disabled={!r.wstecz.length} onClick={() => cofnij(r.wstecz, r.naprzod)} />
          <Guzik ikona="redo" nazwa="Ponów (Ctrl+Y)" disabled={!r.naprzod.length} onClick={() => cofnij(r.naprzod, r.wstecz)} />
          <Guzik ikona="trash" nazwa="Wyczyść wszystko" disabled={!r.kreski.length} onClick={() => ustawKreski([])} />
        </div>
      </div>
      <div class={'rys-pole' + (r.spacja || r.zywa?.rodzaj === 'przesun' ? ' reka' : narz === 'gumka' ? ' gumka' : '')} ref={pole} tabIndex={0} data-fokus role="img"
        aria-label="Kartka do rysowania. Rysuj myszą, piórkiem albo palcem." onPointerDown={zacznij} onPointerMove={rusz} onPointerUp={skoncz} onPointerCancel={skoncz} onContextMenu={e => e.preventDefault()}>
        <canvas ref={tlo} /><canvas ref={zywo} class="zywo" />
        {narz === 'gumka' && <i class="rys-kolko" ref={kolko} />}
        {stan === 'wczytuje' && <p class="rys-info">Wczytuję rysunek…</p>}
        {stan === 'gotowe' && !r.kreski.length && !r.zywa && <p class="rys-info">Rysuj tutaj. Kartkę przesuniesz, trzymając spację.</p>}
      </div>
      <footer class="rys-stopka" onMouseDown={bezFokusu}>
        <Wybor nazwa="Kartka pomocnicza, nie trafia do rysunku" wartosc={papier} opcje={[['gladki', 'Gładka'], ['kratka', 'Kratka']]} zmien={ustawPapier} />
        <span class="rys-zoom">
          <Guzik ikona="minus" nazwa="Pomniejsz (Ctrl i minus)" onClick={() => powieksz(r.skala / 1.25)} />
          <button type="button" class="guzik" title="Pokaż cały rysunek (Ctrl+0)" onClick={dopasuj}>{Math.round(r.skala * 100)}%</button>
          <Guzik ikona="plus" nazwa="Powiększ (Ctrl i plus)" onClick={() => powieksz(r.skala * 1.25)} />
        </span>
        <button type="button" class="przycisk" onClick={wyjdz}>Anuluj</button>
        <button type="button" class="przycisk glowny" disabled={!r.kreski.length || stan !== 'gotowe'} onClick={zapisz}>{stan === 'zapisuje' ? 'Zapisuję…' : o.plik ? 'Zapisz rysunek' : 'Wstaw do notatki'}</button>
      </footer>
      {pytanie && <Porzucic wroc={() => { ustawPytanie(false); pole.current?.focus(); }} zapisz={r.kreski.length ? zapisz : null} />}
    </Modal>
  );
}

function Porzucic({ wroc, zapisz }) {
  const el = useRef();
  useEffect(() => { el.current.querySelector('.glowny').focus(); }, []);
  const klawisz = e => {
    if (e.key !== 'Tab') return;
    e.preventDefault(); e.stopPropagation();
    const b = [...el.current.querySelectorAll('button')];
    b[(b.indexOf(document.activeElement) + (e.shiftKey ? -1 : 1) + b.length) % b.length].focus();
  };
  return (
    <div class="rys-pytanie">
      <div class="modal maly" role="alertdialog" aria-modal="true" aria-label="Zostawić rysunek bez zapisu?" ref={el} onKeyDown={klawisz}>
        <header><h2>Zostawić rysunek bez zapisu?</h2></header>
        <div class="modal-srodek">
          <p class="modal-tekst">Zmiany od ostatniego zapisu przepadną.</p>
          <footer>
            <button type="button" class="przycisk" onClick={zamknijOkienko}>Porzuć zmiany</button>
            <button type="button" class={'przycisk' + (zapisz ? '' : ' glowny')} onClick={wroc}>Rysuj dalej</button>
            {zapisz && <button type="button" class="przycisk glowny" onClick={zapisz}>Zapisz</button>}
          </footer>
        </div>
      </div>
    </div>
  );
}
