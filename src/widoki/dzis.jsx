import { computed, useSignal } from '@preact/signals';
import { useEffect } from 'preact/hooks';
import { aktywne, zadania, statystyki, ustawienia, nowaNotatka, otworzDziennik, otworz, toast } from '../stan.js';
import { I } from '../ikony.jsx';
import { iso, zIso, dodajDni, dataSlownie, terminSlownie, godzina, kiedy, ile, odmiana, MIESIACE } from '../daty.js';
import {
  dzien, nazwa, wielka, wyimek, IkonaNotatki, przypomnienia, POWTARZANIE, Zadanie, swiezoZrobione, kluczZadania, dodajZadanie, rozbierzZadanie,
} from './wspolne.jsx';

const TYGODNI = 16;

const naDzis = computed(() => {
  const t = dzien.value, swieze = swiezoZrobione.value;
  return zadania.value
    .filter(z => z.termin && z.termin <= t && (!z.zrobione || swieze.has(kluczZadania(z))))
    .sort((a, b) => a.termin.localeCompare(b.termin));
});
const ostatnie = computed(() => [...aktywne.value].sort((a, b) => b.zmieniono - a.zmieniono).slice(0, 6));
const nadchodzace = computed(() => { const teraz = Date.now(); return przypomnienia.value.filter(p => p.kiedy > teraz && dzien.value).slice(0, 5); });

// Ten sam dzień miesiąca: miesiąc temu i 1–5 lat temu. 31 marca nie ma odpowiednika w lutym, więc go pomijamy.
const tegoDnia = computed(() => {
  const d = zIso(dzien.value);
  const kiedys = new Map();
  const dodaj = (rok, mies, opis) => { const x = new Date(rok, mies, d.getDate()); if (x.getDate() === d.getDate()) kiedys.set(iso(x), opis); };
  dodaj(d.getFullYear(), d.getMonth() - 1, 'Miesiąc temu');
  for (let i = 1; i <= 5; i++) dodaj(d.getFullYear() - i, d.getMonth(), i === 1 ? 'Rok temu' : `${ile(i, 'rok', 'lata', 'lat')} temu`);
  return aktywne.value
    .map(n => ({ n, data: n.dziennik || iso(new Date(n.utworzono)) }))
    .filter(x => kiedys.has(x.data)).sort((a, b) => b.data.localeCompare(a.data)).slice(0, 5)
    .map(x => ({ ...x, opis: kiedys.get(x.data) }));
});

const pisanie = computed(() => {
  const t = dzien.value, s = statystyki.value, cel = ustawienia.value.cel || 0;
  const pon = dodajDni(t, -((zIso(t).getDay() + 6) % 7) - 7 * (TYGODNI - 1));
  const dni = [];
  for (let d = pon; d <= t; d = dodajDni(d, 1)) dni.push({ data: d, slowa: s[d] || 0 });
  const niezerowe = dni.filter(d => d.slowa > 0);
  const posortowane = niezerowe.map(d => d.slowa).sort((a, b) => a - b);
  const baza = cel || posortowane[Math.floor(posortowane.length * 0.8)] || 1;
  for (const d of dni) d.moc = d.slowa > 0 ? Math.min(4, Math.max(1, Math.ceil((d.slowa / baza) * 4))) : 0;
  let seria = 0;
  for (let d = s[t] > 0 ? t : dodajDni(t, -1); s[d] > 0; d = dodajDni(d, -1)) seria++;
  return { dni, niezerowe, seria, cel, dzisiaj: s[t] || 0, razem: niezerowe.reduce((a, d) => a + d.slowa, 0) };
});

const slow = n => ile(n, 'słowo', 'słowa', 'słów');

function Aktywnosc() {
  const { dni, niezerowe, seria, cel, dzisiaj, razem } = pisanie.value;
  const pod = useSignal(null);
  const podsumowanie = `${slow(razem)} w ${ile(niezerowe.length, 'dzień', 'dni', 'dni')}`;
  const opis = pod.value ? `${wielka(dataSlownie(pod.value.data))}: ${pod.value.slowa ? slow(pod.value.slowa) : 'bez pisania'}` : podsumowanie;
  const rekord = niezerowe.reduce((a, d) => (d.slowa > (a?.slowa || 0) ? d : a), null);
  const miesiace = [];
  for (let i = 0; i < dni.length; i += 7) {
    const m = zIso(dni[i].data).getMonth();
    if (!i || m !== zIso(dni[i - 7].data).getMonth()) miesiace.push({ kol: i / 7 + 1, m });
  }
  // Pierwszy podpis bywa tuż przed następnym i nachodziłby na niego.
  if (miesiace[1]?.kol - miesiace[0]?.kol < 3) miesiace.shift();
  return (
    <section class="dz-sekcja">
      <h2>Pisanie</h2>
      {cel > 0 && (
        <div class="dz-cel">
          <p>{dzisiaj >= cel ? `Cel na dziś osiągnięty: ${slow(dzisiaj)}` : `Dziś ${dzisiaj.toLocaleString('pl')} z ${slow(cel)}`}</p>
          <progress class="w-postep" max={cel} value={Math.min(dzisiaj, cel)} aria-label="Dzienny cel" />
        </div>
      )}
      <div class="dz-mapa" role="img" onMouseLeave={() => { pod.value = null; }}
        aria-label={`Ostatnie ${TYGODNI} tygodni: ${podsumowanie}.${rekord ? ` Najwięcej ${dataSlownie(rekord.data)}: ${slow(rekord.slowa)}.` : ''}`}>
        {miesiace.map(x => <span class="dz-mies" key={x.kol} style={{ gridColumn: `${x.kol} / span 3` }}>{MIESIACE[x.m].slice(0, 3)}</span>)}
        {dni.map((d, i) => (
          <i key={d.data} data-moc={d.moc} style={{ gridColumn: Math.floor(i / 7) + 1, gridRow: (i % 7) + 2 }} onMouseEnter={() => { pod.value = d; }} />
        ))}
      </div>
      <p class="dz-podpis">{opis}</p>
      {seria > 1 && <p class="dz-seria"><I n="flame" s={16} />Piszesz {ile(seria, 'dzień', 'dni', 'dni')} z rzędu</p>}
    </section>
  );
}

function SzybkaNotatka() {
  const wpis = useSignal('');
  const zapisz = async e => {
    e.preventDefault();
    const t = wpis.value.trim();
    if (!t) return;
    wpis.value = '';
    // Dłuższa myśl idzie w całości do treści, a tytuł jest jej początkiem.
    const dluga = t.length > 80;
    const m = await nowaNotatka({
      tytul: dluga ? t.slice(0, 60).replace(/\s+\S*$/, '') + '…' : t, folder: null, tagi: [],
      ...(dluga ? { doc: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: t }] }] } } : {}),
    }, false);
    if (m) toast('Notatka zapisana', { nazwa: 'Otwórz', fn: () => otworz(m.id) });
    else wpis.value = t;
  };
  return (
    <form class="dz-szybka" onSubmit={zapisz}>
      <I n="pen" s={17} />
      <input class="pole" value={wpis.value} onInput={e => { wpis.value = e.target.value; }} placeholder="Zapisz myśl i naciśnij Enter" aria-label="Szybka notatka" />
    </form>
  );
}

const Karta = ({ n }) => (
  <li>
    <button type="button" class="dz-karta" onClick={() => otworz(n.id)}>
      <span class="dz-karta-tytul"><IkonaNotatki n={n} /><b>{nazwa(n)}</b></span>
      <span class="dz-karta-tekst">{n.zamkniete ? 'Treść jest zaszyfrowana.' : wyimek(n) || 'Jeszcze pusta.'}</span>
      <span class="dz-karta-czas">{kiedy(n.zmieniono)}</span>
    </button>
  </li>
);

function PierwszaStrona() {
  const wpis = useSignal('');
  const dodaj = async e => {
    e.preventDefault();
    const { tekst, termin } = rozbierzZadanie(wpis.value);
    if (tekst && await dodajZadanie(tekst, termin?.data || dzien.value)) wpis.value = '';
  };
  return (
    <section class="dz-pierwsza">
      <h2>Pierwsza strona czeka</h2>
      <ol>
        <li><p>Zacznij od czegokolwiek: planu dnia, listy zakupów, notatek z lekcji.</p>
          <button type="button" class="przycisk glowny" onClick={() => nowaNotatka()}><I n="plus" s={16} />Nowa notatka</button></li>
        <li><p>Prowadź dziennik. Każdy dzień dostaje swoją stronę i miejsce w kalendarzu.</p>
          <button type="button" class="przycisk" onClick={() => otworzDziennik()}><I n="notePen" s={16} />Napisz o dzisiejszym dniu</button></li>
        <li><p>Dodaj zadanie na dziś. Pojawi się tutaj z kratką do odhaczenia.</p>
          <form onSubmit={dodaj}>
            <input class="pole" value={wpis.value} onInput={e => { wpis.value = e.target.value; }} placeholder="Na przykład: podlać kwiaty" aria-label="Zadanie na dziś" />
            <button type="submit" class="przycisk">Dodaj</button>
          </form></li>
      </ol>
    </section>
  );
}

export default function Dzis() {
  useEffect(() => { swiezoZrobione.value = new Set(); }, []);
  const imie = ustawienia.value.imie.trim();
  const h = new Date().getHours();
  const data = wielka(dataSlownie(dzien.value, true));
  const puste = !aktywne.value.length;
  const aktywnosc = pisanie.value.niezerowe.length > 0 || (pisanie.value.cel > 0 && !puste);
  const bok = aktywnosc || nadchodzace.value.length > 0 || tegoDnia.value.length > 0;
  const zostalo = naDzis.value.filter(z => !z.zrobione).length;
  return (
    <main class="widok">
      <div class="widok-gora" />
      <div class="widok-tresc">
        <div class="widok-srodek dz">
          <header class="dz-powitanie">
            <h1>{h >= 5 && h < 18 ? 'Dzień dobry' : 'Dobry wieczór'}{imie && `, ${imie}`}</h1>
            <p>{data}</p>
          </header>
          {puste ? <PierwszaStrona /> : (
            <>
              <div class="dz-start">
                <SzybkaNotatka />
                <button type="button" class="przycisk glowny" onClick={() => nowaNotatka()}><I n="plus" s={16} />Nowa notatka</button>
                <button type="button" class="przycisk" onClick={() => otworzDziennik()}><I n="notePen" s={16} />Dziennik</button>
              </div>
              <div class={'dz-kolumny' + (bok ? ' z-bokiem' : '')}>
                <div>
                  {naDzis.value.length > 0 && (
                    <section class="dz-sekcja">
                      <h2>Do zrobienia</h2>
                      <ul class="w-kartka">{naDzis.value.map(z => <Zadanie key={kluczZadania(z)} z={z} />)}</ul>
                      {!zostalo && <p class="dz-podpis" role="status">Na dziś to wszystko.</p>}
                    </section>
                  )}
                  <section class="dz-sekcja">
                    <h2>Ostatnio edytowane</h2>
                    <ul class="dz-karty">{ostatnie.value.map(n => <Karta key={n.id} n={n} />)}</ul>
                  </section>
                </div>
                {bok && (
                  <div class="dz-bok">
                    {aktywnosc && <Aktywnosc />}
                    {nadchodzace.value.length > 0 && (
                      <section class="dz-sekcja">
                        <h2>{odmiana(nadchodzace.value.length, 'Przypomnienie', 'Przypomnienia', 'Przypomnienia')}</h2>
                        <ul class="w-lista">
                          {nadchodzace.value.map(p => (
                            <li key={p.n.id}><button type="button" onClick={() => otworz(p.n.id)}>
                              <I n="bell" s={16} /><span><b>{nazwa(p.n)}</b><small>{wielka(terminSlownie(p.data))}, {godzina(p.kiedy)}{p.powtarzaj ? `, ${POWTARZANIE[p.powtarzaj]}` : ''}</small></span>
                            </button></li>
                          ))}
                        </ul>
                      </section>
                    )}
                    {tegoDnia.value.length > 0 && (
                      <section class="dz-sekcja">
                        <h2>Tego dnia</h2>
                        <ul class="w-lista">
                          {tegoDnia.value.map(x => (
                            <li key={x.n.id}><button type="button" onClick={() => otworz(x.n.id)}>
                              <IkonaNotatki n={x.n} /><span><b>{nazwa(x.n)}</b><small>{x.opis}</small></span>
                            </button></li>
                          ))}
                        </ul>
                      </section>
                    )}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </main>
  );
}
