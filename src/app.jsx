import 'katex/dist/katex.min.css';
import './style/podstawa.css';
import './style/uklad.css';
import './style/edytor.css';
import './style/widoki.css';
import './style/okienka.css';
import { render, Component } from 'preact';
import { useEffect } from 'preact/hooks';
import {
  K, gotowe, widok, skupienie, okienko, menu, otwarta, przyjmij, wczytajWszystko, zapiszTeraz, doZapisu, nowaNotatka, otworzDziennik, otworz, sejf, notatki,
  ustawienia, ustaw, wstecz, toast, komunikat, rozgrzej,
} from './stan.js';
import { Bok, idz } from './bok.jsx';
import { Lista } from './lista.jsx';
import { Notatka, przelaczSzukajke, edytor, wersja } from './edytor/kartka.jsx';
import { edytujLink } from './edytor/pasek.jsx';
import { drukuj } from './wymiana.js';
import { Menu, Toasty } from './skladniki.jsx';
import { Okienka } from './okienka/index.jsx';
import Dzis from './widoki/dzis.jsx';
import Zadania from './widoki/zadania.jsx';
import Kalendarz from './widoki/kalendarz.jsx';
import Fiszki from './widoki/fiszki.jsx';
import Mapa from './widoki/mapa.jsx';

const WIDOKI = { dzis: Dzis, zadania: Zadania, kalendarz: Kalendarz, fiszki: Fiszki, mapa: Mapa };

class Bezpiecznik extends Component {
  state = { blad: null };
  componentDidCatch(blad) { console.error(blad); this.setState({ blad }); }
  render({ children }, { blad }) {
    if (!blad) return children;
    return <main class="widok"><div class="widok-gora" /><div class="pusto"><h3>Ten widok się wysypał</h3><p>Notatki są bezpieczne na dysku. {komunikat(blad)}</p><button type="button" class="przycisk" onClick={() => this.setState({ blad: null })}>Spróbuj jeszcze raz</button></div></main>;
  }
}

function skroty(e) {
  const ctrl = e.ctrlKey || e.metaKey;
  const k = e.key.toLowerCase();
  if (e.key === 'Escape' && skupienie.value && !okienko.value && !menu.value && !e.defaultPrevented) { skupienie.value = false; return; }
  if (e.key === 'F9') { e.preventDefault(); if (otwarta.value && widok.value.typ === 'notatki') skupienie.value = !skupienie.value; return; }
  if (e.altKey && !ctrl && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { e.preventDefault(); wstecz(e.key === 'ArrowLeft' ? -1 : 1); return; }
  // AltGr (Ctrl+Alt) służy do polskich liter, więc nie może uruchamiać skrótów
  if (!ctrl || e.altKey || okienko.value) return;
  const zrob = f => { e.preventDefault(); e.stopPropagation(); f(); };
  if (k === 'k' && e.shiftKey) { if (edytor.value) zrob(() => edytujLink(edytor.value)); } else if (k === 'k' || k === 'p' && e.shiftKey) zrob(() => { okienko.value = { typ: 'paleta' }; });
  else if (k === 'n') zrob(() => (e.shiftKey ? (okienko.value = { typ: 'szablony' }) : nowaNotatka()));
  else if (k === 'd' && !e.shiftKey) zrob(() => otworzDziennik());
  else if (k === 'f' && e.shiftKey) zrob(() => { if (widok.value.typ !== 'notatki') idz({ typ: 'notatki', filtr: { rodzaj: 'wszystkie' } }); setTimeout(() => document.getElementById('szukaj-listy')?.focus(), 30); });
  else if (k === 'f' && edytor.value) zrob(przelaczSzukajke);
  else if (k === 'p' && otwarta.value) zrob(async () => { await zapiszTeraz(); drukuj(otwarta.value); });
  else if (k === 's' && !e.shiftKey) zrob(async () => { await zapiszTeraz(); toast('Zapisane. Kajet i tak zapisuje wszystko sam.', null, 2500); });
  else if (k === ',') zrob(() => { okienko.value = { typ: 'ustawienia' }; });
  else if (k === '\\') zrob(() => ustaw({ bokZwiniety: !ustawienia.value.bokZwiniety }));
  else if (/^[1-6]$/.test(k) && !e.shiftKey) zrob(() => { const t = ['dzis', 'notatki', 'zadania', 'kalendarz', 'fiszki', 'mapa'][k - 1]; idz(t === 'notatki' ? { typ: t, filtr: { rodzaj: 'wszystkie' } } : { typ: t }); });
}

function Aplikacja() {
  useEffect(() => {
    addEventListener('keydown', skroty, true);
    const odpiecia = [
      K.na('notatki', m => przyjmij(m)),
      K.na('otworz', id => { okienko.value = null; otworz(id); }),
      K.na('polecenie', p => { okienko.value = null; if (p === 'nowa') nowaNotatka(); if (p === 'dziennik') otworzDziennik(); if (p === 'szukaj') okienko.value = { typ: 'paleta' }; }),
      K.na('sejf', s => { sejf.value = s; if (!s.otwarty && notatki.value.get(otwarta.value)?.sejf) otwarta.value = null; }),
      K.na('odswiez', async () => { for (const f of doZapisu) f.porzuc?.(); otwarta.value = null; await wczytajWszystko(); wersja.value++; }),
      K.na('zaraz-koniec', async () => { try { await zapiszTeraz(); } finally { K.gotoweDoZamkniecia(); } }),
    ];
    return () => { removeEventListener('keydown', skroty, true); odpiecia.forEach(f => f?.()); };
  }, []);
  if (!gotowe.value) return null;
  const Widok = WIDOKI[widok.value.typ];
  const fokus = skupienie.value && widok.value.typ === 'notatki';
  return (
    <div class={`uklad${fokus ? ' skupienie' : ''}`}>
      {!fokus && <Bok />}
      {Widok ? <Bezpiecznik key={widok.value.typ}><Widok /></Bezpiecznik> : <>{!fokus && <Lista />}<Bezpiecznik key="n"><Notatka /></Bezpiecznik></>}
      <Okienka /><Menu /><Toasty />
    </div>
  );
}

wczytajWszystko().then(() => {
  setTimeout(rozgrzej, 800);
  if (!ustawienia.value.powitany) okienko.value = { typ: 'powitanie' };
}).catch(e => {
  document.getElementById('kajet').textContent = 'Kajet nie mógł wczytać notatek: ' + komunikat(e);
});
render(<Aplikacja />, document.getElementById('kajet'));
