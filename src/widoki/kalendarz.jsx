import { signal, computed, useSignal } from '@preact/signals';
import { useEffect, useLayoutEffect, useRef } from 'preact/hooks';
import { aktywne, zadania, otworz, otworzDziennik } from '../stan.js';
import { Guzik } from '../skladniki.jsx';
import { I } from '../ikony.jsx';
import { iso, zIso, dodajDni, dataSlownie, godzina, ile, odmiana, MIESIACE, DNI, DNI_KR } from '../daty.js';
import {
  dzien, nazwa, wielka, wyimek, IkonaNotatki, przypomnienia, POWTARZANIE, Zadanie, zmienTermin, kluczZadania, dodajZadanie, swiezoZrobione,
} from './wspolne.jsx';

const wybrany = signal(dzien.value);
const miesiac = signal(dzien.value.slice(0, 7));
const TYDZIEN = [1, 2, 3, 4, 5, 6, 0];
const W_KRATCE = 3;

const tygodnie = computed(() => {
  const m = miesiac.value;
  const pierwszy = m + '-01';
  let d = dodajDni(pierwszy, -((zIso(pierwszy).getDay() + 6) % 7));
  const w = [];
  do { w.push(Array.from({ length: 7 }, (_, i) => dodajDni(d, i))); d = dodajDni(d, 7); } while (d.slice(0, 7) === m);
  return w;
});

const poDniach = lista => { const m = new Map(); for (const [d, x] of lista) { if (!m.has(d)) m.set(d, []); m.get(d).push(x); } return m; };
const zadDnia = computed(() => { const m = poDniach(zadania.value.filter(z => z.termin).map(z => [z.termin, z])); for (const l of m.values()) l.sort((a, b) => a.zrobione - b.zrobione); return m; });
const przypDnia = computed(() => poDniach(przypomnienia.value.map(p => [p.data, p])));
const dziennikDnia = computed(() => new Map(aktywne.value.filter(n => n.dziennik).map(n => [n.dziennik, n])));
const notatkiDnia = computed(() => poDniach(aktywne.value.filter(n => !n.dziennik).flatMap(n => {
  const u = iso(new Date(n.utworzono)), z = iso(new Date(n.zmieniono));
  return u === z ? [[u, { n, nowa: true }]] : [[u, { n, nowa: true }], [z, { n, nowa: false }]];
})));

const pokazMiesiac = o => { const [r, m] = miesiac.value.split('-').map(Number); miesiac.value = iso(new Date(r, m - 1 + o, 1)).slice(0, 7); };
const wybierz = d => { wybrany.value = d; miesiac.value = d.slice(0, 7); };
function przesunMiesiac(d, o) {
  const x = zIso(d), dni = new Date(x.getFullYear(), x.getMonth() + o + 1, 0).getDate();
  return iso(new Date(x.getFullYear(), x.getMonth() + o, Math.min(x.getDate(), dni)));
}

let niesione = null;
const uchwyt = z => ({
  draggable: true,
  onDragStart: e => { niesione = z; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', z.tekst); e.stopPropagation(); },
  onDragEnd: () => { niesione = null; },
});

function Kratka({ d, fokus }) {
  const nad = useSignal(false);
  const zad = zadDnia.value.get(d) || [], przyp = przypDnia.value.get(d) || [], wpis = dziennikDnia.value.get(d);
  const wpisy = [...przyp.map(p => ({ p })), ...zad.map(z => ({ z }))];
  const widoczne = wpisy.slice(0, W_KRATCE);
  const reszta = wpisy.length - widoczne.length;
  const zostalo = zad.filter(z => !z.zrobione).length;
  const opis = [
    dataSlownie(d, true), zad.length && ile(zad.length, 'zadanie', 'zadania', 'zadań'),
    przyp.length && ile(przyp.length, 'przypomnienie', 'przypomnienia', 'przypomnień'), wpis && 'jest wpis w dzienniku',
  ].filter(Boolean).join(', ');
  const wyb = wybrany.value === d;
  return (
    <div role="gridcell" data-dzien={d} tabIndex={fokus ? 0 : -1} aria-selected={wyb} aria-current={d === dzien.value ? 'date' : undefined} aria-label={opis}
      class={`kal-dzien${d.slice(0, 7) !== miesiac.value ? ' obcy' : ''}${d === dzien.value ? ' dzis' : ''}${wyb ? ' wybrany' : ''}${nad.value ? ' nad' : ''}`}
      onClick={() => wybierz(d)}
      onDragOver={e => { if (niesione) { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; nad.value = true; } }}
      onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget)) nad.value = false; }}
      onDrop={e => { e.preventDefault(); nad.value = false; if (niesione) { zmienTermin(niesione, d); niesione = null; } }}>
      <span class="kal-nr"><b>{+d.slice(8)}</b>{wpis && <I n="notePen" s={14} klasa="kal-wpis" />}</span>
      {widoczne.map(({ z, p }) => (p
        ? <span class="kal-poz przyp" key={'p' + p.n.id} title={`${godzina(p.kiedy)} ${nazwa(p.n)}`}><I n="bell" s={12} /><span>{nazwa(p.n)}</span></span>
        : <span class={'kal-poz' + (z.zrobione ? ' zrobione' : d < dzien.value ? ' po' : '')} key={kluczZadania(z)} title={z.tekst} {...uchwyt(z)}><span>{z.tekst}</span></span>))}
      {reszta > 0 && <span class="kal-reszta">+{reszta} więcej</span>}
      {wpisy.length > 0 && <span class="kal-skrot">{zostalo > 0 && <i class={d < dzien.value ? 'po' : ''}>{zostalo}</i>}{przyp.length > 0 && <I n="bell" s={12} />}</span>}
    </div>
  );
}

function Panel({ naglowek }) {
  const d = wybrany.value;
  const wpis = dziennikDnia.value.get(d);
  const zad = zadDnia.value.get(d) || [], przyp = przypDnia.value.get(d) || [], nots = notatkiDnia.value.get(d) || [];
  const nowe = useSignal('');
  const dodaj = async e => {
    e.preventDefault();
    const t = nowe.value.trim();
    if (!t) return;
    nowe.value = '';
    if (!await dodajZadanie(t, d) && !nowe.value) nowe.value = t;
  };
  return (
    <aside class="kal-panel" aria-label="Wybrany dzień">
      <h2 tabIndex={-1} ref={naglowek}>{wielka(dataSlownie(d, true))}</h2>
      <section>
        <h3>Dziennik</h3>
        {wpis ? (
          <button type="button" class="kal-dziennik" onClick={() => otworz(wpis.id)}>
            <span>{wpis.zamkniete ? 'Wpis jest w sejfie.' : wyimek(wpis, 180) || 'Strona jest, ale jeszcze pusta.'}</span><b>Otwórz wpis</b>
          </button>
        ) : <button type="button" class="przycisk" onClick={() => otworzDziennik(d)}><I n="notePen" s={16} />Napisz wpis</button>}
      </section>
      <section>
        <h3>Zadania</h3>
        {zad.length > 0 && <ul class="w-kartka ciasna">{zad.map(z => <Zadanie key={kluczZadania(z)} z={z} {...uchwyt(z)} />)}</ul>}
        <form class="kal-dodaj" onSubmit={dodaj}>
          <input class="pole" value={nowe.value} onInput={e => { nowe.value = e.target.value; }} placeholder="Dodaj zadanie na ten dzień" aria-label="Nowe zadanie na ten dzień" />
          <Guzik ikona="plus" nazwa="Dodaj zadanie" type="submit" />
        </form>
      </section>
      {przyp.length > 0 && (
        <section>
          <h3>{odmiana(przyp.length, 'Przypomnienie', 'Przypomnienia', 'Przypomnienia')}</h3>
          <ul class="w-lista">{przyp.map(p => (
            <li key={p.n.id}><button type="button" onClick={() => otworz(p.n.id)}><I n="bell" s={16} /><span><b>{nazwa(p.n)}</b><small>{godzina(p.kiedy)}{p.powtarzaj ? `, ${POWTARZANIE[p.powtarzaj]}` : ''}</small></span></button></li>
          ))}</ul>
        </section>
      )}
      {nots.length > 0 && (
        <section>
          <h3>Notatki z tego dnia</h3>
          <ul class="w-lista">{nots.slice(0, 12).map(({ n, nowa }) => (
            <li key={n.id}><button type="button" onClick={() => otworz(n.id)}><IkonaNotatki n={n} /><span><b>{nazwa(n)}</b><small>{nowa ? 'utworzona' : 'edytowana'}</small></span></button></li>
          ))}</ul>
          {nots.length > 12 && <p class="dz-podpis">i jeszcze {ile(nots.length - 12, 'notatka', 'notatki', 'notatek')}</p>}
        </section>
      )}
    </aside>
  );
}

export default function Kalendarz() {
  const siatka = useRef(), naglowek = useRef(), przenies = useRef(false);
  const [rok, m] = miesiac.value.split('-').map(Number);
  const nazwaMies = `${wielka(MIESIACE[m - 1])} ${rok}`;
  const widoczny = tygodnie.value.flat();
  const cel = widoczny.includes(wybrany.value) ? wybrany.value : miesiac.value + '-01';

  useEffect(() => { swiezoZrobione.value = new Set(); }, []);
  useLayoutEffect(() => {
    if (przenies.current) siatka.current.querySelector(`[data-dzien="${wybrany.value}"]`)?.focus();
    przenies.current = false;
  });

  const klawisz = e => {
    if (e.ctrlKey || e.altKey || e.metaKey) return;
    const d = e.target.dataset.dzien;
    if (!d) return;
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); wybierz(d); naglowek.current?.focus(); return; }
    const dt = (zIso(d).getDay() + 6) % 7;
    const nowy = {
      ArrowLeft: () => dodajDni(d, -1), ArrowRight: () => dodajDni(d, 1), ArrowUp: () => dodajDni(d, -7), ArrowDown: () => dodajDni(d, 7),
      Home: () => dodajDni(d, -dt), End: () => dodajDni(d, 6 - dt), PageUp: () => przesunMiesiac(d, -1), PageDown: () => przesunMiesiac(d, 1),
    }[e.key]?.();
    if (!nowy) return;
    e.preventDefault();
    przenies.current = true;
    wybierz(nowy);
  };

  return (
    <main class="widok">
      <div class="widok-gora">
        <Guzik ikona="left" nazwa="Poprzedni miesiąc" onClick={() => pokazMiesiac(-1)} />
        <button type="button" class="przycisk w-niski" onClick={() => wybierz(dzien.value)}>Dziś</button>
        <Guzik ikona="right" nazwa="Następny miesiąc" onClick={() => pokazMiesiac(1)} />
      </div>
      <div class="widok-tresc kal-tresc">
        <div class="widok-srodek kal">
          <div class="kal-lewo">
            <h1 aria-live="polite">{nazwaMies}</h1>
            <div class="kal-siatka" role="grid" aria-label={nazwaMies} ref={siatka} onKeyDown={klawisz} style={{ '--tyg': tygodnie.value.length }}>
              <div role="row" class="kal-rzad">{TYDZIEN.map(i => <span role="columnheader" aria-label={DNI[i]} key={i}>{DNI_KR[i]}</span>)}</div>
              {tygodnie.value.map(t => <div role="row" class="kal-rzad" key={t[0]}>{t.map(d => <Kratka key={d} d={d} fokus={d === cel} />)}</div>)}
            </div>
          </div>
          <Panel key={wybrany.value} naglowek={naglowek} />
        </div>
      </div>
    </main>
  );
}
