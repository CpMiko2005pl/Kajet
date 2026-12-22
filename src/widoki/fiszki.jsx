import { signal, computed } from '@preact/signals';
import { useEffect, useRef } from 'preact/hooks';
import katex from 'katex';
import { K, fiszki, kartyFiszek, tagiNotatki, otworz, nowaNotatka, sprobuj, okienko, menu } from '../stan.js';
import { I } from '../ikony.jsx';
import { dodajDni, roznica, dataSlownie, ile } from '../daty.js';
import { dzien, nazwa, IkonaNotatki } from './wspolne.jsx';

const ODSTEPY = [1, 2, 4, 8, 16]; // dni dla pudełek 1–5
const OCENY = [[1, 'Nie umiem'], [2, 'Prawie'], [3, 'Umiem']];

const odwrotnie = signal(false);
const sesja = signal(null); // { nazwa, kolejka, razem, odkryta, oceny: Map klucz → pierwsza ocena, karty: Map }

const czeka = k => { const s = fiszki.value[k.klucz]; return !s || s.nastepna <= dzien.value; };
const bezPowtorzen = karty => [...new Map(karty.map(k => [k.klucz, k])).values()]; // ta sama fiszka w dwóch notatkach to jedna karta

const talie = computed(() => {
  const m = new Map();
  for (const k of kartyFiszek.value) { if (!m.has(k.notatka.id)) m.set(k.notatka.id, { n: k.notatka, karty: [] }); m.get(k.notatka.id).karty.push(k); }
  return [...m.values()].map(t => ({ ...t, czeka: t.karty.filter(czeka).length }))
    .sort((a, b) => b.czeka - a.czeka || nazwa(a.n).localeCompare(nazwa(b.n), 'pl'));
});
const poTagach = computed(() => {
  const m = new Map();
  for (const t of talie.value) for (const tag of tagiNotatki(t.n)) m.set(tag, [...(m.get(tag) || []), ...t.karty]);
  return [...m].map(([tag, k]) => { const karty = bezPowtorzen(k); return { tag, karty, czeka: karty.filter(czeka).length }; })
    .sort((a, b) => a.tag.localeCompare(b.tag, 'pl'));
});
const wszystkie = computed(() => bezPowtorzen(kartyFiszek.value));
const doPowtorki = computed(() => wszystkie.value.filter(czeka));

function potasuj(l) {
  const w = [...l];
  for (let i = w.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [w[i], w[j]] = [w[j], w[i]]; }
  return w;
}
function zacznij(nazwaTalii, karty) {
  const naDzis = bezPowtorzen(karty).filter(czeka);
  const kolejka = potasuj(naDzis.length ? naDzis : bezPowtorzen(karty));
  if (kolejka.length) sesja.value = { nazwa: nazwaTalii, kolejka, razem: kolejka.length, odkryta: false, oceny: new Map(), karty: new Map(kolejka.map(k => [k.klucz, k])) };
}

// Co stanie się z kartą po danej ocenie. Karta poprawiana w tej samej sesji nie awansuje,
// a powtórka przed terminem nie przesuwa harmonogramu.
function plan(k, ocena) {
  const t = dzien.value, s = fiszki.value[k.klucz];
  const pudelko = Math.min(5, Math.max(1, s?.pudelko || 1));
  if (ocena === 1) return { pudelko: 1, nastepna: t };
  if (sesja.value.oceny.has(k.klucz)) return { pudelko: 1, nastepna: dodajDni(t, 1) };
  if (s && s.nastepna > t) return { pudelko, nastepna: s.nastepna };
  const nowe = ocena === 3 ? Math.min(5, pudelko + 1) : pudelko;
  return { pudelko: nowe, nastepna: dodajDni(t, ODSTEPY[nowe - 1]) };
}
function ocen(ocena) {
  const s = sesja.value;
  if (!s?.odkryta) return;
  const [k, ...reszta] = s.kolejka;
  const stare = fiszki.value[k.klucz];
  fiszki.value = { ...fiszki.value, [k.klucz]: { ...plan(k, ocena), ok: (stare?.ok || 0) + (ocena === 3), zle: (stare?.zle || 0) + (ocena === 1) } };
  if (ocena === 1) reszta.splice(Math.min(reszta.length, 5), 0, k);
  const oceny = new Map(s.oceny);
  if (!oceny.has(k.klucz)) oceny.set(k.klucz, ocena);
  sesja.value = { ...s, kolejka: reszta, odkryta: false, oceny };
  sprobuj(() => K.fiszki.zapisz(fiszki.value), 'Nie zapisano postępu');
}
const odkryj = () => { sesja.value = { ...sesja.value, odkryta: true }; };
const koniec = () => { sesja.value = null; };

const zaIle = data => { const r = roznica(data); return r <= 0 ? 'jeszcze dziś' : r === 1 ? 'jutro' : r < 30 ? `za ${ile(r, 'dzień', 'dni', 'dni')}` : dataSlownie(data); };

// $wzór$ w treści karty rysujemy tak samo jak w notatce.
const Tresc = ({ t }) => t.split(/(\$[^$\n]+\$)/).map((c, i) => (i % 2
  ? <span key={i} dangerouslySetInnerHTML={{ __html: katex.renderToString(c.slice(1, -1), { throwOnError: false }) }} />
  : c));

function Nauka() {
  const s = sesja.value;
  const k = s.kolejka[0];
  const karta = useRef();
  useEffect(() => { karta.current?.focus({ preventScroll: true }); }, [k, s.oceny]);
  useEffect(() => {
    const klawisz = e => {
      if (okienko.value || menu.value || e.ctrlKey || e.altKey || e.metaKey || e.target.closest?.('input, textarea, select')) return;
      if (e.key === 'Escape') { e.preventDefault(); return koniec(); }
      if (e.repeat) return;
      if (!sesja.value.odkryta && (e.key === ' ' || e.key === 'Enter') && !e.target.closest?.('button')) { e.preventDefault(); odkryj(); }
      else if (sesja.value.odkryta && ['1', '2', '3'].includes(e.key)) { e.preventDefault(); ocen(+e.key); }
    };
    addEventListener('keydown', klawisz);
    return () => removeEventListener('keydown', klawisz);
  }, []);
  const [pytanie, odpowiedz] = odwrotnie.value ? [k.tyl, k.przod] : [k.przod, k.tyl];
  const zostalo = new Set(s.kolejka.map(x => x.klucz)).size;
  return (
    <div class="fi-nauka">
      <div class="fi-postep">
        <span>{s.nazwa}</span><span>{s.oceny.has(k.klucz) ? 'Jeszcze raz' : `Zostało ${zostalo} z ${s.razem}`}</span>
        <progress class="w-postep" max={s.razem} value={s.razem - zostalo} aria-label="Postęp" />
      </div>
      <article class="fi-karta" tabIndex={-1} ref={karta} aria-live="polite">
        <div class="fi-pytanie"><Tresc t={pytanie} /></div>
        {s.odkryta && <div class="fi-odpowiedz"><Tresc t={odpowiedz} /></div>}
      </article>
      {s.odkryta ? (
        <div class="fi-oceny" role="group" aria-label="Jak poszło?">
          {OCENY.map(([o, n]) => (
            <button type="button" key={o} data-ocena={o} onClick={() => ocen(o)}><b>{n}</b><kbd>{o}</kbd><small>{zaIle(plan(k, o).nastepna)}</small></button>
          ))}
        </div>
      ) : <button type="button" class="przycisk glowny fi-pokaz" onClick={odkryj}>Pokaż odpowiedź<kbd>Spacja</kbd></button>}
      <button type="button" class="w-zrodlo fi-zrodlo" onClick={() => otworz(k.notatka.id)}>Z notatki: {nazwa(k.notatka)}</button>
    </div>
  );
}

function Podsumowanie() {
  const s = sesja.value;
  const naglowek = useRef();
  useEffect(() => { naglowek.current.focus(); }, []);
  const licz = o => [...s.oceny.values()].filter(x => x === o).length;
  const trudne = [...s.oceny].filter(([, o]) => o === 1).map(([kl]) => s.karty.get(kl));
  const umiem = licz(3);
  return (
    <div class="fi-koniec">
      <h1 tabIndex={-1} ref={naglowek}>Koniec powtórki</h1>
      <p>{umiem === s.razem ? 'Wszystko za pierwszym razem.' : 'Za pierwszym razem poszło tak:'}</p>
      <dl class="fi-wynik">{[[3, 'Umiem'], [2, 'Prawie'], [1, 'Nie umiem']].map(([o, n]) => <div key={o} data-ocena={o}><dt>{n}</dt><dd>{licz(o)}</dd></div>)}</dl>
      {trudne.length > 0 && (
        <section>
          <h2>Do przejrzenia</h2>
          <ul class="fi-trudne">{trudne.map(k => (
            <li key={k.klucz}><b><Tresc t={k.przod} /></b><span><Tresc t={k.tyl} /></span>
              <button type="button" class="w-zrodlo" onClick={() => otworz(k.notatka.id)}>{nazwa(k.notatka)}</button></li>
          ))}</ul>
        </section>
      )}
      <div class="fi-guziki">
        <button type="button" class="przycisk glowny" onClick={koniec}>Wróć do talii</button>
        {trudne.length > 0 && <button type="button" class="przycisk" onClick={() => zacznij(s.nazwa, trudne)}>Powtórz trudne</button>}
      </div>
    </div>
  );
}

const PRZYKLAD = ['mitochondrium :: wytwarza energię dla komórki', 'der Hund :: pies', '1410 :: bitwa pod Grunwaldem'];
const zPrzykladem = () => nowaNotatka({
  tytul: 'Moje fiszki', doc: { type: 'doc', content: PRZYKLAD.map(t => ({ type: 'paragraph', content: [{ type: 'text', text: t }] })) },
});
const Instrukcja = () => (
  <section class="fi-instrukcja">
    <h2>Fiszki piszesz w zwykłych notatkach</h2>
    <p>W osobnej linii wpisz pojęcie, dwa dwukropki ze spacjami po bokach i definicję:</p>
    <div class="fi-wzor">{PRZYKLAD.map(p => { const [a, b] = p.split(' :: '); return <p key={p}>{a} <b>::</b> {b}</p>; })}</div>
    <p>Każda taka linia staje się kartą, a notatka talią. Karty, które umiesz, wracają coraz rzadziej: po 2, 4, 8 i 16 dniach.</p>
    <button type="button" class="przycisk glowny" onClick={zPrzykladem}><I n="plus" s={16} />Utwórz notatkę z przykładem</button>
  </section>
);

function Talie() {
  const naDzis = doPowtorki.value.length;
  const najblizsza = !naDzis && wszystkie.value.map(k => fiszki.value[k.klucz].nastepna).sort()[0];
  return (
    <>
      <header class="w-naglowek fi-gora">
        <div><h1>Fiszki</h1>
          <p>{naDzis ? `${ile(naDzis, 'fiszka czeka', 'fiszki czekają', 'fiszek czeka')} na powtórkę` : `Na dziś wszystko powtórzone. Następne karty: ${zaIle(najblizsza)}.`}</p></div>
        <button type="button" class={'przycisk ' + (naDzis ? 'glowny' : '')} onClick={() => zacznij('Wszystkie fiszki', wszystkie.value)}><I n="layers" s={16} />{naDzis ? 'Ucz się wszystkich' : 'Powtórz mimo to'}</button>
      </header>
      <section>
        <h2>Talie</h2>
        <ul class="fi-talie">{talie.value.map(t => (
          <li key={t.n.id}>
            <button type="button" class="fi-talia" title="Otwórz notatkę" onClick={() => otworz(t.n.id)}><IkonaNotatki n={t.n} s={18} /><b>{nazwa(t.n)}</b></button>
            <span>{ile(t.karty.length, 'fiszka', 'fiszki', 'fiszek')}</span>
            <span class={t.czeka ? 'fi-czeka' : ''}>{t.czeka ? `${t.czeka} do powtórki` : 'powtórzone'}</span>
            <button type="button" class="przycisk w-niski" aria-label={`${t.czeka ? 'Ucz się' : 'Powtórz'}: ${nazwa(t.n)}`} onClick={() => zacznij(nazwa(t.n), t.karty)}>{t.czeka ? 'Ucz się' : 'Powtórz'}</button>
          </li>
        ))}</ul>
      </section>
      {poTagach.value.length > 0 && (
        <section>
          <h2>Według tagów</h2>
          <ul class="fi-tagi">{poTagach.value.map(t => (
            <li key={t.tag}><button type="button" class="przycisk" onClick={() => zacznij('#' + t.tag, t.karty)}>#{t.tag}<small>{t.czeka ? `${t.czeka} z ${t.karty.length} do powtórki` : ile(t.karty.length, 'fiszka', 'fiszki', 'fiszek')}</small></button></li>
          ))}</ul>
        </section>
      )}
    </>
  );
}

export default function Fiszki() {
  const s = sesja.value;
  const uczy = s && s.kolejka.length > 0;
  return (
    <main class="widok">
      <div class="widok-gora">
        {wszystkie.value.length > 0 && !(s && !uczy) && (
          <label class="fi-odwrotnie" title="Najpierw definicja, potem pojęcie"><input type="checkbox" class="przelacznik" checked={odwrotnie.value} onChange={e => { odwrotnie.value = e.target.checked; }} />Sprawdź odwrotnie</label>
        )}
        {uczy && <button type="button" class="przycisk w-niski" onClick={koniec}>Zakończ<kbd>Esc</kbd></button>}
      </div>
      <div class="widok-tresc">
        <div class="widok-srodek fi">
          {uczy ? <Nauka /> : s ? <Podsumowanie /> : wszystkie.value.length ? <Talie /> : <><header class="w-naglowek"><h1>Fiszki</h1></header><Instrukcja /></>}
        </div>
      </div>
    </main>
  );
}
