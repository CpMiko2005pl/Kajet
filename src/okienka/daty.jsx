import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { notatki, ustawienia, ustaw, zmien, toast } from '../stan.js';
import { Modal, Guzik, Wybor, Przelacznik, zamknijOkienko } from '../skladniki.jsx';
import { MIESIACE, MIESIACE_D, DNI, DNI_KR, iso, zIso, dzis, dodajDni, dataSlownie, godzina } from '../daty.js';

const TYDZIEN = [1, 2, 3, 4, 5, 6, 0];
const wMiesiacu = (data, o) => { const d = zIso(data), dzien = d.getDate(); d.setDate(1); d.setMonth(d.getMonth() + o); const ost = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate(); d.setDate(Math.min(dzien, ost)); return iso(d); };

/* kursor: dzień pod klawiaturą, wybrana: dzień zaznaczony */
export function Kalendarzyk({ kursor, ustawKursor, wybrana, wybierz }) {
  const siatka = useRef();
  const klaw = useRef(false);
  const d = zIso(kursor), pierwszy = new Date(d.getFullYear(), d.getMonth(), 1);
  const start = dodajDni(iso(pierwszy), -((pierwszy.getDay() + 6) % 7));
  const tygodnie = Array.from({ length: 6 }, (_, t) => Array.from({ length: 7 }, (_, i) => dodajDni(start, t * 7 + i)));
  useLayoutEffect(() => { if (klaw.current) { klaw.current = false; siatka.current.querySelector('[tabindex="0"]')?.focus(); } }, [kursor]);
  const klawisz = e => {
    const ruch = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7, Home: -((d.getDay() + 6) % 7), End: 6 - (d.getDay() + 6) % 7 }[e.key];
    const nowy = ruch !== undefined ? dodajDni(kursor, ruch) : e.key === 'PageUp' ? wMiesiacu(kursor, e.shiftKey ? -12 : -1) : e.key === 'PageDown' ? wMiesiacu(kursor, e.shiftKey ? 12 : 1) : null;
    if (!nowy) return;
    e.preventDefault(); e.stopPropagation();
    if (nowy !== kursor) { klaw.current = true; ustawKursor(nowy); }
  };
  return (
    <div class="kalendarzyk">
      <div class="kal-gora">
        <Guzik ikona="left" nazwa="Poprzedni miesiąc" onClick={() => ustawKursor(wMiesiacu(kursor, -1))} />
        <b aria-live="polite">{MIESIACE[d.getMonth()]} {d.getFullYear()}</b>
        <Guzik ikona="right" nazwa="Następny miesiąc" onClick={() => ustawKursor(wMiesiacu(kursor, 1))} />
      </div>
      <table role="grid" aria-label={`${MIESIACE[d.getMonth()]} ${d.getFullYear()}`} ref={siatka} onKeyDown={klawisz}>
        <thead><tr>{TYDZIEN.map(i => <th scope="col" key={i} abbr={DNI[i]}>{DNI_KR[i]}</th>)}</tr></thead>
        <tbody>
          {tygodnie.map(t => (
            <tr key={t[0]}>
              {t.map(x => {
                const z = zIso(x);
                return (
                  <td key={x} role="gridcell" aria-selected={x === wybrana}>
                    <button type="button" tabIndex={x === kursor ? 0 : -1} data-fokus={x === kursor ? true : undefined}
                      class={`${x === wybrana ? 'wybrany ' : ''}${x === dzis() ? 'dzis ' : ''}${z.getMonth() !== d.getMonth() ? 'obcy' : ''}`}
                      aria-label={`${DNI[z.getDay()]}, ${z.getDate()} ${MIESIACE_D[z.getMonth()]} ${z.getFullYear()}`} aria-current={x === dzis() ? 'date' : undefined}
                      onClick={() => wybierz(x)}>{z.getDate()}</button>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function Data({ o }) {
  const [kursor, ustawKursor] = useState(o.data || dzis());
  const wez = d => { zamknijOkienko(); o.zapisz(d); };
  return (
    <Modal tytul="Wybierz datę" klasa="okno-data">
      <div class="modal-srodek">
        <Kalendarzyk kursor={kursor} ustawKursor={ustawKursor} wybrana={o.data} wybierz={wez} />
        <div class="szybkie">
          {[['Dziś', 0], ['Jutro', 1], ['Za tydzień', 7]].map(([n, i]) => <button type="button" class="przycisk" key={n} onClick={() => wez(dodajDni(dzis(), i))}>{n}</button>)}
        </div>
      </div>
    </Modal>
  );
}

const W_DZIEN = ['w niedzielę', 'w poniedziałek', 'we wtorek', 'w środę', 'w czwartek', 'w piątek', 'w sobotę'];
const POWTARZAJ = [['', 'Jeden raz'], ['dzien', 'Codziennie'], ['tydzien', 'Co tydzień'], ['miesiac', 'Co miesiąc']];
const zGodzina = (data, czas) => { const d = zIso(data), [g, m] = czas.split(':').map(Number); d.setHours(g, m, 0, 0); return d.getTime(); };

export function Przypomnienie({ o }) {
  const n = notatki.value.get(o.id);
  const jest = n?.przypomnienie;
  const start = jest?.kiedy || zGodzina(dodajDni(dzis(), 1), '09:00');
  const [data, ustawDate] = useState(iso(new Date(start)));
  const [czas, ustawCzas] = useState(godzina(start));
  const [powt, ustawPowt] = useState(jest?.powtarzaj || '');
  const [bezTla] = useState(!ustawienia.value.tlo); // przełącznik zostaje na miejscu także po włączeniu
  if (!n) return null;
  const kiedy = /^\d\d:\d\d/.test(czas) ? zGodzina(data, czas) : NaN;
  const teraz = Date.now();
  const minelo = kiedy <= teraz;
  const godz = teraz + 36e5, okragla = Math.ceil(godz / 3e5) * 3e5;
  const szybkie = [
    ['Za godzinę', iso(new Date(okragla)), godzina(okragla)],
    zGodzina(dzis(), '18:30') > teraz && ['Dziś wieczorem', dzis(), '19:00'],
    ['Jutro rano', dodajDni(dzis(), 1), '08:00'],
    ['Za tydzień', dodajDni(dzis(), 7), '08:00'],
  ].filter(Boolean);
  const zapisz = async e => {
    e.preventDefault();
    if (!(kiedy > Date.now())) return;
    zamknijOkienko();
    if (await zmien(o.id, { przypomnienie: { kiedy, powtarzaj: powt, pokazane: 0 } })) toast(`Przypomnienie: ${dataSlownie(data)}, ${czas}`);
  };
  const usun = async () => { zamknijOkienko(); if (await zmien(o.id, { przypomnienie: null })) toast('Przypomnienie usunięte'); };
  const slownie = Number.isNaN(kiedy) ? 'Podaj godzinę.' : minelo ? 'Ta godzina już minęła. Wybierz późniejszą.'
    : `Przypomnę ${data === dzis() ? 'dziś' : data === dodajDni(dzis(), 1) ? 'jutro' : `${W_DZIEN[zIso(data).getDay()]}, ${dataSlownie(data)},`} o ${czas.replace(/^0/, '')}${{ dzien: ', a potem codziennie', tydzien: ', a potem co tydzień', miesiac: ', a potem co miesiąc' }[powt] || ''}.`;
  return (
    <Modal tytul="Przypomnienie" klasa="okno-przyp">
      <form onSubmit={zapisz}>
        <p class="modal-tekst przyp-tytul">{n.ikona && n.ikona + ' '}{n.tytul || 'Bez tytułu'}</p>
        <div class="przyp-uklad">
          <Kalendarzyk kursor={data} ustawKursor={ustawDate} wybrana={data} wybierz={ustawDate} />
          <div class="przyp-obok">
            <div class="szybkie pion">
              {szybkie.map(([nazwa, d, c]) => <button type="button" class={'przycisk' + (d === data && c === czas ? ' wl' : '')} key={nazwa} onClick={() => { ustawDate(d); ustawCzas(c); }}><span>{nazwa}</span><small>{c.replace(/^0/, '')}</small></button>)}
            </div>
            <label class="podpis-pola" for="przyp-czas">Godzina</label>
            <input id="przyp-czas" class="pole" type="time" required value={czas} onInput={e => ustawCzas(e.target.value)} />
          </div>
        </div>
        <Wybor nazwa="Powtarzanie" wartosc={powt} opcje={POWTARZAJ} zmien={ustawPowt} />
        <p class={minelo ? 'blad' : 'modal-tekst'} role="status">{slownie}</p>
        {bezTla && (
          <div class="uwaga">
            <p>Przypomnienie pojawi się tylko wtedy, gdy Kajet jest uruchomiony.</p>
            <Przelacznik nazwa="Działaj w tle" opis="Kajet uruchomi się razem z systemem i zostanie w zasobniku po zamknięciu okna." wl={ustawienia.value.tlo} zmien={w => ustaw(w ? { tlo: true, autostart: true } : { tlo: false, autostart: false })} />
          </div>
        )}
        <footer>
          {jest && <button type="button" class="przycisk na-lewo" onClick={usun}>Usuń przypomnienie</button>}
          <button type="button" class="przycisk" onClick={zamknijOkienko}>Anuluj</button>
          <button type="submit" class="przycisk glowny" disabled={!(kiedy > teraz)}>{jest ? 'Zapisz' : 'Ustaw'}</button>
        </footer>
      </form>
    </Modal>
  );
}
