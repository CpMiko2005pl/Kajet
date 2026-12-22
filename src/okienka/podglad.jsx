import { useEffect, useRef, useState } from 'preact/hooks';
import { K, sprobuj } from '../stan.js';
import { Modal, Guzik, zamknijOkienko } from '../skladniki.jsx';

const ogranicz = (x, a, b) => Math.min(b, Math.max(a, x));

export default function Podglad({ o }) {
  const [w, ustaw] = useState({ skala: 1, x: 0, y: 0 });
  const [brak, ustawBrak] = useState(false);
  const pole = useRef(), obraz = useRef(), ciag = useRef(null);
  // x, y: przesunięcie środka obrazu; nie dalej niż do krawędzi
  const przytnij = v => {
    const p = pole.current, i = obraz.current;
    const mx = Math.max(0, (i.offsetWidth * v.skala - p.clientWidth) / 2), my = Math.max(0, (i.offsetHeight * v.skala - p.clientHeight) / 2);
    return { skala: v.skala, x: ogranicz(v.x, -mx, mx), y: ogranicz(v.y, -my, my) };
  };
  const powieksz = (mnoz, cx = 0, cy = 0) => ustaw(v => {
    const skala = ogranicz(v.skala * mnoz, 1, 8), m = skala / v.skala;
    return przytnij({ skala, x: cx - (cx - v.x) * m, y: cy - (cy - v.y) * m });
  });
  const odSrodka = e => { const p = pole.current.getBoundingClientRect(); return [e.clientX - p.left - p.width / 2, e.clientY - p.top - p.height / 2]; };
  useEffect(() => {
    const el = pole.current;
    const kolo = e => { e.preventDefault(); powieksz(Math.exp(-ogranicz(e.deltaY, -120, 120) * 0.0025), ...odSrodka(e)); };
    const rozmiar = () => ustaw(przytnij);
    el.addEventListener('wheel', kolo, { passive: false });
    addEventListener('resize', rozmiar);
    return () => { el.removeEventListener('wheel', kolo); removeEventListener('resize', rozmiar); };
  }, []);
  const klawisz = e => {
    const krok = { ArrowLeft: [80, 0], ArrowRight: [-80, 0], ArrowUp: [0, 80], ArrowDown: [0, -80] }[e.key];
    if (e.key === '+' || e.key === '=') powieksz(1.4);
    else if (e.key === '-') powieksz(1 / 1.4);
    else if (e.key === '0') ustaw({ skala: 1, x: 0, y: 0 });
    else if (krok) ustaw(v => przytnij({ skala: v.skala, x: v.x + krok[0], y: v.y + krok[1] }));
    else return;
    e.preventDefault();
  };
  const plik = String(o.src || '').startsWith('kajet:');
  return (
    <Modal tytul={o.podpis || 'Podgląd obrazu'} klasa="okno-podglad" bezNaglowka>
      <div class="podglad-pole" ref={pole} tabIndex={0} data-fokus role="group" aria-label="Obraz. Plus i minus zmieniają powiększenie, strzałki przesuwają." onKeyDown={klawisz}
        onPointerDown={e => { if (e.button) return; if (e.target === pole.current && w.skala === 1) return zamknijOkienko(); ciag.current = { x: e.clientX, y: e.clientY }; e.currentTarget.setPointerCapture(e.pointerId); }}
        onPointerMove={e => { const c = ciag.current; if (!c) return; const dx = e.clientX - c.x, dy = e.clientY - c.y; ciag.current = { x: e.clientX, y: e.clientY }; ustaw(v => przytnij({ skala: v.skala, x: v.x + dx, y: v.y + dy })); }}
        onPointerUp={() => { ciag.current = null; }} onPointerCancel={() => { ciag.current = null; }}
        onDblClick={e => (w.skala > 1 ? ustaw({ skala: 1, x: 0, y: 0 }) : powieksz(2.5, ...odSrodka(e)))}>
        {brak ? <p>Nie znaleziono pliku obrazu.</p>
          : <img ref={obraz} src={o.src} alt={o.podpis || ''} draggable={false} onError={() => ustawBrak(true)} class={w.skala > 1 ? 'duzy' : ''} style={{ transform: `translate(${w.x}px, ${w.y}px) scale(${w.skala})` }} />}
      </div>
      <div class="podglad-pasek">
        <span class="podglad-podpis">{o.podpis}</span>
        <Guzik ikona="minus" nazwa="Pomniejsz" disabled={w.skala <= 1} onClick={() => powieksz(1 / 1.4)} />
        <span class="podglad-skala">{Math.round(w.skala * 100)}%</span>
        <Guzik ikona="plus" nazwa="Powiększ" disabled={brak || w.skala >= 8} onClick={() => powieksz(1.4)} />
        {plik && <Guzik ikona="download" nazwa="Zapisz obraz na dysku" onClick={() => sprobuj(() => K.zalacznik.zapiszJako(o.src, (o.podpis || 'obraz') + o.src.slice(o.src.lastIndexOf('.'))), 'Nie zapisano obrazu')} />}
        <Guzik ikona="x" nazwa="Zamknij (Esc)" onClick={zamknijOkienko} />
      </div>
    </Modal>
  );
}
