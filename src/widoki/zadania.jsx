import { signal, computed, useSignal } from '@preact/signals';
import { useEffect } from 'preact/hooks';
import { zadania, foldery, potomkowie } from '../stan.js';
import { norm } from '../../wspolne/doc.js';
import { Pusto } from '../skladniki.jsx';
import { I } from '../ikony.jsx';
import { zIso, dodajDni, dataSlownie, ile } from '../daty.js';
import { dzien, Zadanie, swiezoZrobione, kluczZadania, dodajZadanie, rozbierzZadanie } from './wspolne.jsx';

const NARAZ = 60; // długie grupy dokładamy po kawałku
const filtr = signal('');
const wFolderze = signal('');
const zrobioneWidac = signal(false);

const niepuste = computed(() => zadania.value.filter(z => z.tekst || z.termin));
const pasujace = computed(() => {
  const slowa = norm(filtr.value).split(/\s+/).filter(Boolean);
  const f = wFolderze.value;
  const wsrod = f && f !== '-' ? new Set(potomkowie(f)) : null;
  return niepuste.value.filter(z => {
    if (f === '-' && z.notatka.folder) return false;
    if (wsrod && !wsrod.has(z.notatka.folder)) return false;
    if (!slowa.length) return true;
    const t = norm(z.tekst + ' ' + z.notatka.tytul);
    return slowa.every(s => t.includes(s));
  });
});

const grupy = computed(() => {
  const t = dzien.value, jutro = dodajDni(t, 1), niedziela = dodajDni(t, (7 - zIso(t).getDay()) % 7);
  const g = { zalegle: [], dzis: [], jutro: [], tydzien: [], pozniej: [], bez: [], zrobione: [] };
  const swieze = swiezoZrobione.value;
  for (const z of pasujace.value) {
    if (z.zrobione && !swieze.has(kluczZadania(z))) g.zrobione.push(z);
    else if (!z.termin) g.bez.push(z);
    else if (z.termin < t) g.zalegle.push(z);
    else if (z.termin === t) g.dzis.push(z);
    else if (z.termin === jutro) g.jutro.push(z);
    else if (z.termin <= niedziela) g.tydzien.push(z);
    else g.pozniej.push(z);
  }
  const poTerminie = (a, b) => a.termin.localeCompare(b.termin);
  for (const k of ['zalegle', 'tydzien', 'pozniej']) g[k].sort(poTerminie);
  g.zrobione = g.zrobione.sort((a, b) => b.notatka.zmieniono - a.notatka.zmieniono).slice(0, 50);
  return g;
});
const NAZWY = [['zalegle', 'Zaległe'], ['dzis', 'Dziś'], ['jutro', 'Jutro'], ['tydzien', 'W tym tygodniu'], ['pozniej', 'Później'], ['bez', 'Bez terminu']];

const drzewoFolderow = computed(() => {
  const w = [];
  const dodaj = (rodzic, poziom) => {
    for (const f of foldery.value.filter(x => (x.rodzic || null) === rodzic).sort((a, b) => a.kolejnosc - b.kolejnosc)) {
      w.push([f.id, '\u2003'.repeat(poziom) + f.nazwa]);
      dodaj(f.id, poziom + 1);
    }
  };
  dodaj(null, 0);
  return w;
});

function Grupa({ lista }) {
  const widac = useSignal(NARAZ);
  return (
    <>
      <ul class="w-kartka">{lista.slice(0, widac.value).map(z => <Zadanie key={kluczZadania(z)} z={z} />)}</ul>
      {lista.length > widac.value && <button type="button" class="przycisk zd-wiecej" onClick={() => { widac.value += NARAZ; }}>Pokaż kolejne ({lista.length - widac.value})</button>}
    </>
  );
}

function Dodawanie() {
  const wpis = useSignal('');
  const { tekst, termin } = rozbierzZadanie(wpis.value);
  const dodaj = async e => {
    e.preventDefault();
    if (!tekst) return;
    const byl = wpis.value;
    wpis.value = '';
    if (!await dodajZadanie(tekst, termin?.data) && !wpis.value) wpis.value = byl;
  };
  return (
    <form class="zd-dodaj" onSubmit={dodaj}>
      <div><input class="pole" value={wpis.value} onInput={e => { wpis.value = e.target.value; }} placeholder="Oddać projekt @piątek" aria-label="Nowe zadanie" aria-describedby="zd-podp" />
        <button type="submit" class="przycisk glowny" disabled={!tekst}>Dodaj</button></div>
      <p id="zd-podp" aria-live="polite">{termin ? <><I n="calendar" s={14} />Termin: {dataSlownie(termin.data, true)}</> : 'Termin dopiszesz po znaku @, na przykład @jutro, @24.12 albo @za 3 dni.'}</p>
    </form>
  );
}

export default function Zadania() {
  useEffect(() => { swiezoZrobione.value = new Set(); }, []);
  const g = grupy.value;
  const otwarte = NAZWY.reduce((a, [k]) => a + g[k].filter(z => !z.zrobione).length, 0);
  const filtrowane = !!(filtr.value.trim() || wFolderze.value);
  return (
    <main class="widok">
      <div class="widok-gora">
        <div class="w-szukaj"><I n="search" s={16} /><input class="pole" type="search" value={filtr.value} onInput={e => { filtr.value = e.target.value; }} placeholder="Szukaj w zadaniach" aria-label="Szukaj w zadaniach" /></div>
        {foldery.value.length > 0 && (
          <select class="pole zd-folder" aria-label="Folder" value={wFolderze.value} onChange={e => { wFolderze.value = e.target.value; }}>
            <option value="">Wszystkie foldery</option>
            {drzewoFolderow.value.map(([id, n]) => <option key={id} value={id}>{n}</option>)}
            <option value="-">Bez folderu</option>
          </select>
        )}
      </div>
      <div class="widok-tresc">
        <div class="widok-srodek zd">
          <header class="w-naglowek">
            <h1>Zadania</h1>
            {niepuste.value.length > 0 && <p>{otwarte ? `${ile(otwarte, 'zadanie', 'zadania', 'zadań')} do zrobienia` : filtrowane ? 'Nic tu nie czeka' : 'Wszystko zrobione'}</p>}
          </header>
          <Dodawanie />
          {!niepuste.value.length && (
            <Pusto ikona="tasks" tytul="Tu zbiorą się zadania ze wszystkich notatek">
              Dodaj pierwsze powyżej albo wpisz w dowolnej notatce [ ] i spację.
            </Pusto>
          )}
          {filtrowane && !pasujace.value.length && niepuste.value.length > 0 && (
            <div class="w-nic"><p>Żadne zadanie nie pasuje do filtra.</p><button type="button" class="przycisk" onClick={() => { filtr.value = ''; wFolderze.value = ''; }}>Wyczyść filtr</button></div>
          )}
          {NAZWY.map(([k, n]) => g[k].length > 0 && (
            <section class="zd-grupa" key={k}>
              <h2 class={k === 'zalegle' ? 'zle' : ''}>{n} <span>{g[k].length}</span></h2>
              <Grupa lista={g[k]} />
            </section>
          ))}
          {g.zrobione.length > 0 && (
            <section class="zd-grupa">
              <h2><button type="button" aria-expanded={zrobioneWidac.value} onClick={() => { zrobioneWidac.value = !zrobioneWidac.value; }}>
                <I n={zrobioneWidac.value ? 'down' : 'right'} s={17} />Zrobione <span>{g.zrobione.length}</span>
              </button></h2>
              {zrobioneWidac.value && <Grupa lista={g.zrobione} />}
            </section>
          )}
        </div>
      </div>
    </main>
  );
}
