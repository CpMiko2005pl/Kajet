import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { menu, toasty, zamknijToast, okienko } from './stan.js';
import { I } from './ikony.jsx';

export const Guzik = ({ ikona, nazwa, wl, klasa = '', s = 18, children, ...r }) => (
  <button type="button" class={`guzik ${wl ? 'wl ' : ''}${klasa}`} title={nazwa} aria-label={nazwa} aria-pressed={wl === undefined ? undefined : !!wl} {...r}>
    <I n={ikona} s={s} />{children}
  </button>
);

/* Menu: pozycja = { nazwa, ikona, fn, skrot, zla, zazn, pod: [...] } albo '-' albo { naglowek } albo { wlasne: () => jsx } */
function Pozycje({ pozycje, zamknij }) {
  const [pod, ustawPod] = useState(-1);
  return pozycje.map((p, i) => {
    if (p === '-') return <hr key={i} />;
    if (p.naglowek) return <div class="menu-naglowek" key={i}>{p.naglowek}</div>;
    if (p.wlasne) return <div key={i}>{p.wlasne(zamknij)}</div>;
    return (
      <div class="menu-poz" key={i} onMouseEnter={() => ustawPod(p.pod ? i : -1)}>
        <button type="button" role="menuitem" class={p.zla ? 'zla' : ''} disabled={p.nie}
          onClick={() => { if (p.pod) return ustawPod(pod === i ? -1 : i); zamknij(); p.fn(); }}>
          <span class="menu-ik">{p.emoji ? p.emoji : p.kolor ? <i class="kropka" style={{ background: p.kolor }} /> : p.ikona && <I n={p.ikona} s={16} />}</span>
          <span class="menu-nazwa">{p.nazwa}</span>
          {p.zazn && <I n="check" s={15} />}
          {p.skrot && <kbd>{p.skrot}</kbd>}
          {p.pod && <I n="right" s={14} />}
        </button>
        {p.pod && pod === i && <Podmenu pozycje={p.pod.filter(Boolean)} zamknij={zamknij} />}
      </div>
    );
  });
}
function Podmenu({ pozycje, zamknij }) {
  const el = useRef();
  useLayoutEffect(() => {
    const r = el.current.getBoundingClientRect();
    if (r.right > innerWidth - 8) el.current.classList.add('w-lewo');
    if (r.bottom > innerHeight - 8) el.current.style.top = innerHeight - 12 - r.bottom + 'px';
  }, []);
  return <div class="menu podmenu" role="menu" ref={el}><Pozycje pozycje={pozycje} zamknij={zamknij} /></div>;
}
export function Menu() {
  const m = menu.value;
  const el = useRef();
  const zamknij = () => { menu.value = null; };
  useLayoutEffect(() => {
    if (!m) return;
    const r = el.current.getBoundingClientRect();
    el.current.style.left = Math.max(8, Math.min(m.x, innerWidth - r.width - 8)) + 'px';
    el.current.style.top = Math.max(8, Math.min(m.y, innerHeight - r.height - 8)) + 'px';
    const przed = document.activeElement;
    if (!m.bezFokusu) el.current.querySelector('button:not(:disabled), input')?.focus({ preventScroll: true });
    return () => { if (document.activeElement === document.body) przed?.focus?.({ preventScroll: true }); };
  }, [m]);
  if (!m) return null;
  const klawisz = e => {
    if (e.key === 'Escape') { e.stopPropagation(); zamknij(); }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const b = [...el.current.querySelectorAll('button:not(:disabled)')];
      b[(b.indexOf(document.activeElement) + (e.key === 'ArrowDown' ? 1 : -1) + b.length) % b.length]?.focus();
    }
  };
  return (
    <div class="menu-tlo" onMouseDown={e => { if (e.target === e.currentTarget) zamknij(); }} onContextMenu={e => { e.preventDefault(); zamknij(); }}>
      <div class="menu" role="menu" ref={el} style={{ left: m.x, top: m.y }} onKeyDown={klawisz}><Pozycje pozycje={m.pozycje} zamknij={zamknij} /></div>
    </div>
  );
}

export const Toasty = () => (
  <div class="toasty" role="status" aria-live="polite">
    {toasty.value.map(t => (
      <div class="toast" key={t.id}>
        <span>{t.tekst}</span>
        {t.akcja && <button type="button" onClick={() => { zamknijToast(t.id); t.akcja.fn(); }}>{t.akcja.nazwa}</button>}
      </div>
    ))}
  </div>
);

export const zamknijOkienko = () => { okienko.value = null; };

export function Modal({ tytul, klasa = '', children, zamknij = zamknijOkienko, bezNaglowka }) {
  const el = useRef();
  useLayoutEffect(() => { // od razu, bo inaczej pierwsze litery hasła mogłyby trafić do notatki pod spodem
    const przed = document.activeElement;
    (el.current.querySelector('[data-fokus]') || el.current.querySelector('input, textarea, button:not(.zamknij)') || el.current).focus();
    return () => przed?.isConnected && przed.focus?.({ preventScroll: true });
  }, []);
  const klawisz = e => {
    if (e.key === 'Escape') { e.stopPropagation(); zamknij(); }
    if (e.key === 'Tab') {
      const f = [...el.current.querySelectorAll('button, input, textarea, select, a[href], [tabindex="0"]')].filter(x => !x.disabled && x.offsetParent);
      const p = f[0], o = f[f.length - 1];
      if (e.shiftKey && document.activeElement === p) { e.preventDefault(); o.focus(); } else if (!e.shiftKey && document.activeElement === o) { e.preventDefault(); p.focus(); }
    }
  };
  return (
    <div class="modal-tlo" onMouseDown={e => { if (e.target === e.currentTarget) zamknij(); }}>
      <div class={'modal ' + klasa} role="dialog" aria-modal="true" aria-label={tytul} tabIndex={-1} ref={el} onKeyDown={klawisz}>
        {!bezNaglowka && <header><h2>{tytul}</h2><Guzik ikona="x" nazwa="Zamknij" klasa="zamknij" onClick={zamknij} /></header>}
        {children}
      </div>
    </div>
  );
}

/* Pytania zamiast alert/confirm/prompt: await pytaj({...}) → tekst | true | null */
export const pytaj = opis => new Promise(ok => { okienko.value = { typ: 'pytanie', ...opis, ok }; });

export function Pytanie({ o }) {
  const [tekst, ustaw] = useState(o.wartosc || '');
  const [drugi, ustawDrugi] = useState('');
  const [blad, ustawBlad] = useState('');
  const [czeka, ustawCzeka] = useState(false); // sprawdzenie hasła celowo trwa, na słabszym komputerze kilka sekund
  const koniec = w => { zamknijOkienko(); o.ok(w); };
  const wyslij = async e => {
    e.preventDefault();
    if (czeka) return;
    if (o.pole) {
      if (!tekst.trim() && !o.mozePuste) return;
      if (o.powtorz && tekst !== drugi) return ustawBlad('Hasła się różnią.');
      if (o.min && tekst.length < o.min) return ustawBlad(`Hasło musi mieć co najmniej ${o.min} znaków.`);
      if (o.sprawdz) {
        ustawCzeka(true);
        let b;
        try { b = await o.sprawdz(tekst); } catch (e2) { b = e2.message; }
        ustawCzeka(false);
        if (b) return ustawBlad(b);
      }
    }
    koniec(o.pole ? tekst : true);
  };
  const typ = o.pole === 'haslo' ? 'password' : 'text';
  return (
    <Modal tytul={o.tytul} klasa="maly" zamknij={() => koniec(null)}>
      <form onSubmit={wyslij}>
        {o.tekst && <p class="modal-tekst">{o.tekst}</p>}
        {o.pole && <input class="pole" type={typ} data-fokus value={tekst} placeholder={o.podpowiedz} aria-label={o.podpowiedz || o.tytul} onInput={e => { ustaw(e.target.value); ustawBlad(''); }} />}
        {o.powtorz && <input class="pole" type={typ} value={drugi} placeholder="Powtórz hasło" aria-label="Powtórz hasło" onInput={e => { ustawDrugi(e.target.value); ustawBlad(''); }} />}
        {blad && <p class="blad" role="alert">{blad}</p>}
        <footer>
          <button type="button" class="przycisk" onClick={() => koniec(null)}>Anuluj</button>
          <button type="submit" class={'przycisk ' + (o.zla ? 'zly' : 'glowny')} data-fokus={o.pole ? undefined : true} disabled={czeka}>{czeka ? 'Chwila…' : o.tak || 'Zapisz'}</button>
        </footer>
      </form>
    </Modal>
  );
}

export const Przelacznik = ({ wl, zmien, nazwa, opis, id }) => (
  <label class="wiersz-ust">
    <span><b>{nazwa}</b>{opis && <small>{opis}</small>}</span>
    <input type="checkbox" class="przelacznik" id={id} checked={wl} onChange={e => zmien(e.target.checked)} />
  </label>
);
export const Wybor = ({ wartosc, opcje, zmien, nazwa }) => (
  <div class="wybor" role="radiogroup" aria-label={nazwa}>
    {opcje.map(([w, n]) => <button type="button" role="radio" aria-checked={w === wartosc} class={w === wartosc ? 'wl' : ''} key={w} onClick={() => zmien(w)}>{n}</button>)}
  </div>
);

export const Pusto = ({ ikona, tytul, children }) => (
  <div class="pusto"><span class="pusto-ik"><I n={ikona} s={30} /></span><h3>{tytul}</h3><p>{children}</p></div>
);
