// Rzeczy wspólne dla widoków: bieżący dzień, operacje na zadaniach w dokumentach i wiersz zadania.
import { signal, computed } from '@preact/signals';
import {
  K, notatki, otwarta, ustawienia, aktywne, przyjmij, nowaNotatka, otworz, sprobuj, ustaw, pokazMenu, toast, zapiszTeraz,
} from '../stan.js';
import { I } from '../ikony.jsx';
import { dzis, iso, dataSlownie, terminSlownie, roznica, zgadnijDaty } from '../daty.js';

/* ---------- dziś ---------- */
export const dzien = signal(dzis()); // zmienia się sam o północy
const sprawdzDzien = () => { dzien.value = dzis(); };
setInterval(sprawdzDzien, 30000);
addEventListener('focus', sprawdzDzien);

/* ---------- notatka w skrócie ---------- */
export const nazwa = n => n.tytul || 'Bez tytułu';
export const wielka = s => s[0].toUpperCase() + s.slice(1);
// Terminy w tekście są zapisane jako RRRR-MM-DD; w wyimku pokazujemy je po ludzku.
export const wyimek = (n, ile = 160) => (n.zamkniete ? '' : (n.tekst || '').slice(0, ile * 2).replace(/\$[^$\n]+\$/g, '').replace(/\b\d{4}-\d\d-\d\d\b/g, d => terminSlownie(d)).replace(/\s+/g, ' ').trim().slice(0, ile));
export const IkonaNotatki = ({ n, s = 16 }) => (
  <span class="w-ik-notatki" style={{ fontSize: s + 'px' }}>{n.zamkniete ? <I n="lock" s={s} /> : n.ikona ? n.ikona : <I n={n.dziennik ? 'notePen' : 'file'} s={s} />}</span>
);

/* ---------- przypomnienia ---------- */
export const przypomnienia = computed(() => aktywne.value
  .filter(n => n.przypomnienie?.kiedy)
  .map(n => ({ n, kiedy: n.przypomnienie.kiedy, powtarzaj: n.przypomnienie.powtarzaj, data: iso(new Date(n.przypomnienie.kiedy)) }))
  .sort((a, b) => a.kiedy - b.kiedy));
export const POWTARZANIE = { dzien: 'codziennie', tydzien: 'co tydzień', miesiac: 'co miesiąc' };

/* ---------- zmiany w dokumentach ---------- */
// Wczytaj → zmień → zapisz musi iść po kolei, inaczej dwie szybkie zmiany nadpiszą się nawzajem.
let ogon = Promise.resolve();
const poKolei = fn => { const w = ogon.then(fn); ogon = w.catch(() => {}); return w; };

async function zmienDoc(id, zmiana) {
  if (otwarta.value === id) await zapiszTeraz();
  const n = await K.notatka.wczytaj(id);
  const doc = structuredClone(n.doc);
  if (zmiana(doc) === false) return null;
  const meta = await K.notatka.zapisz({ id, doc });
  przyjmij(meta);
  return meta;
}

// Numeracja jak w pochodne(): kolejność taskItem w głąb dokumentu.
function znajdzZadanie(doc, nr) {
  let i = 0;
  const szukaj = w => {
    if (w.type === 'taskItem' && i++ === nr) return w;
    for (const d of w.content || []) { const t = szukaj(d); if (t) return t; }
    return null;
  };
  return szukaj(doc);
}
function znajdzTermin(zadanie) {
  for (const d of zadanie.content || []) {
    if (d.type === 'termin') return { rodzic: zadanie, termin: d };
    if (d.type === 'taskItem') continue;
    const t = znajdzTermin(d);
    if (t) return t;
  }
  return null;
}

export function zmienTermin(z, data) {
  if (z.termin === data) return undefined;
  return sprobuj(() => poKolei(async () => {
    const meta = await zmienDoc(z.notatka.id, doc => {
      const zadanie = znajdzZadanie(doc, z.nr);
      if (!zadanie) return false;
      const jest = znajdzTermin(zadanie);
      if (jest && data) jest.termin.attrs = { ...jest.termin.attrs, data };
      else if (jest) jest.rodzic.content = jest.rodzic.content.filter(d => d !== jest.termin);
      else if (data) {
        const akapit = (zadanie.content ||= []).find(d => d.type === 'paragraph');
        const wezly = [{ type: 'termin', attrs: { data } }];
        const spacja = akapit?.content?.length && !/\s$/.test(akapit.content.at(-1).text || '') ? [{ type: 'text', text: ' ' }] : [];
        if (akapit) akapit.content = [...(akapit.content || []), ...spacja, ...wezly];
        else zadanie.content.unshift({ type: 'paragraph', content: wezly });
      }
      return true;
    });
    if (!meta) toast('Tego zadania już nie ma w notatce');
    return meta;
  }), 'Nie zmieniono terminu');
}

const elementZadania = (tekst, data) => ({
  type: 'taskItem', attrs: { checked: false },
  content: [{ type: 'paragraph', content: [{ type: 'text', text: tekst + (data ? ' ' : '') }, ...(data ? [{ type: 'termin', attrs: { data } }] : [])] }],
});
const pusty = w => !w.content?.length || w.content.every(d => d.type === 'paragraph' && !d.content?.length);

export function dodajZadanie(tekst, data = null) {
  return sprobuj(() => poKolei(async () => {
    const n = notatki.value.get(ustawienia.value.notatkaZadan);
    const nowe = elementZadania(tekst, data);
    if (!n || n.usunieto || n.archiwum || n.zamkniete) {
      const meta = await nowaNotatka({
        tytul: 'Zadania', ikona: '✅', folder: null, tagi: [], ulubiona: false, doc: { type: 'doc', content: [{ type: 'taskList', content: [nowe] }] },
      }, false);
      if (meta) await ustaw({ notatkaZadan: meta.id });
      return meta;
    }
    return zmienDoc(n.id, doc => {
      const bloki = (doc.content ||= []);
      const lista = bloki.findLast(b => b.type === 'taskList');
      if (lista) {
        const ostatnie = lista.content?.at(-1);
        if (ostatnie && !ostatnie.attrs?.checked && pusty(ostatnie)) lista.content.pop();
        (lista.content ||= []).push(nowe);
      } else {
        if (bloki.length && bloki.at(-1).type === 'paragraph' && !bloki.at(-1).content?.length) bloki.pop();
        bloki.push({ type: 'taskList', content: [nowe] });
      }
    });
  }), 'Nie dodano zadania');
}

/** „Oddać projekt @piątek” → { tekst, termin: { nazwa, data } | null } */
export function rozbierzZadanie(wpis) {
  const m = wpis.match(/(?:^|\s)@([^@]*\S)\s*$/);
  const termin = m ? zgadnijDaty(m[1])[0] || null : null;
  return { tekst: (termin ? wpis.slice(0, m.index) : wpis).trim(), termin };
}

/* ---------- odhaczanie ---------- */
// Zadania odhaczone przed chwilą zostają na miejscu do wyjścia z widoku, żeby lista nie uciekała spod kursora.
export const swiezoZrobione = signal(new Set());
export const kluczZadania = z => z.notatka.id + ':' + z.nr;
const wToku = new Map();

export function przelaczZadanie(z, zrobione) {
  const { id } = z.notatka;
  const s = new Set(swiezoZrobione.value);
  if (zrobione) s.add(kluczZadania(z)); else s.delete(kluczZadania(z));
  swiezoZrobione.value = s;
  const wpisz = wart => { const n = notatki.value.get(id); if (n) przyjmij({ ...n, zadania: n.zadania.map(x => (x.nr === z.nr ? { ...x, zrobione: wart } : x)) }); };
  wpisz(zrobione);
  wToku.set(id, (wToku.get(id) || 0) + 1);
  return sprobuj(() => poKolei(async () => {
    let meta;
    try {
      if (otwarta.value === id) await zapiszTeraz();
      meta = await K.notatka.zadanie(id, z.nr, zrobione);
    } catch (e) { wpisz(!zrobione); throw e; } finally { wToku.set(id, wToku.get(id) - 1); }
    if (!wToku.get(id)) przyjmij(meta); // przy kilku kliknięciach naraz liczy się wynik ostatniego
  }), 'Nie zmieniono zadania');
}

/* ---------- wiersz zadania ---------- */
function WyborDaty({ z, zamknij }) {
  return (
    <form class="w-data" onSubmit={e => { e.preventDefault(); const d = e.target.data.value; if (d) { zamknij(); zmienTermin(z, d); } }}>
      <input class="pole" type="date" name="data" aria-label="Inna data" defaultValue={z.termin || dzien.value} />
      <button type="submit" class="przycisk">Ustaw</button>
    </form>
  );
}
export function menuTerminu(e, z) {
  pokazMenu(e, [
    ...zgadnijDaty('').map(d => ({ nazwa: d.nazwa, ikona: 'calendar', zazn: d.data === z.termin, fn: () => zmienTermin(z, d.data) })),
    '-',
    { wlasne: zamknij => <WyborDaty z={z} zamknij={zamknij} /> },
    z.termin && '-',
    z.termin && { nazwa: 'Usuń termin', ikona: 'x', fn: () => zmienTermin(z, null) },
  ], { przy: e.currentTarget });
}

export function Termin({ z }) {
  if (!z.termin) return <button type="button" class="w-termin brak" title="Dodaj termin" aria-label={`Dodaj termin: ${z.tekst}`} onClick={e => menuTerminu(e, z)}><I n="calendar" s={14} /></button>;
  const r = roznica(z.termin);
  return (
    <button type="button" class={'w-termin ' + (z.zrobione ? '' : r < 0 ? 'po' : r === 0 ? 'dzis' : '')} title={`${dataSlownie(z.termin, true)}. Kliknij, żeby zmienić`}
      aria-label={`Termin: ${dataSlownie(z.termin, true)}. Zmień`} onClick={e => menuTerminu(e, z)}>
      <I n="calendar" s={13} />{terminSlownie(z.termin)}
    </button>
  );
}

export const Zadanie = ({ z, zrodlo = true, ...r }) => (
  <li class={'w-zad' + (z.zrobione ? ' zrobione' : '')} {...r}>
    <label>
      <input type="checkbox" class="w-ptaszek" checked={z.zrobione} onChange={e => przelaczZadanie(z, e.target.checked)} />
      <span>{z.tekst || 'Zadanie bez treści'}</span>
    </label>
    <Termin z={z} />
    {zrodlo && <button type="button" class="w-zrodlo" title={`Otwórz notatkę: ${nazwa(z.notatka)}`} onClick={() => otworz(z.notatka.id)}>{nazwa(z.notatka)}</button>}
  </li>
);
