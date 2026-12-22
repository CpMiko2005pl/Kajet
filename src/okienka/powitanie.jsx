import { useRef, useState } from 'preact/hooks';
import logo from '../img/logo.svg';
import { ustawienia, ustaw, notatki, nowaNotatka, otworz, okienko } from '../stan.js';
import { Modal, Wybor } from '../skladniki.jsx';
import { startowe } from '../szablony.js';
import { Probka, PRZYKLAD, MOTYWY, WyborAkcentu, WyborPapieru } from './probka.jsx';

export const Logo = ({ s }) => <img src={'data:image/svg+xml,' + encodeURIComponent(logo)} width={s} height={s} alt="" draggable={false} />;

export default function Powitanie() {
  const u = ustawienia.value;
  const [imie, ustawImie] = useState(u.imie);
  const trwa = useRef(false);
  const koniec = async e => {
    e?.preventDefault();
    if (trwa.current) return;
    trwa.current = true;
    okienko.value = null;
    await ustaw({ imie: imie.trim(), powitany: true });
    if ([...notatki.value.values()].length) return;
    const nowe = startowe();
    // pierwsza powstaje na końcu, żeby była na górze listy
    for (const n of [...nowe].reverse()) await nowaNotatka({ ...n, folder: null, tagi: [], ulubiona: false }, false);
    otworz(nowe[0].id);
  };
  return (
    <Modal tytul="Witaj w Kajecie" klasa="okno-powitanie" zamknij={koniec} bezNaglowka>
      <div class="pow-belka" />
      <form onSubmit={koniec}>
        <div class="pow-lewa">
          <div class="pow-srodek">
            <Logo s={52} />
            <h1>Witaj w Kajecie</h1>
            <p class="modal-tekst">To zeszyt na lekcje, plany i pomysły. Wszystko, co napiszesz, zostaje na Twoim komputerze i zapisuje się samo.</p>
            <label class="podpis-pola" for="pow-imie">Jak masz na imię? <small>Możesz pominąć</small></label>
            <input id="pow-imie" class="pole" data-fokus value={imie} maxLength={40} autocomplete="off" onInput={e => ustawImie(e.target.value)} />
            <span class="podpis-pola">Motyw</span>
            <Wybor nazwa="Motyw" wartosc={u.motyw} opcje={MOTYWY} zmien={motyw => ustaw({ motyw })} />
            <span class="podpis-pola">Kolor</span>
            <WyborAkcentu wartosc={u.akcent} zmien={akcent => ustaw({ akcent })} />
            <span class="podpis-pola">Papier</span>
            <WyborPapieru wartosc={u.papier} zmien={papier => ustaw({ papier })} />
          </div>
          <div class="pow-dol">
            <button type="submit" class="przycisk glowny">Zaczynamy</button>
            <small>Wszystko zmienisz później w ustawieniach.</small>
          </div>
        </div>
        <Probka klasa="pow-probka" tytul={imie.trim() ? `Zeszyt: ${imie.trim()}` : 'Fotosynteza'} ikona="🌱" doc={PRZYKLAD} />
      </form>
    </Modal>
  );
}
