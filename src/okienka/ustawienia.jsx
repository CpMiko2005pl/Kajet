import { useEffect, useRef, useState } from 'preact/hooks';
import pz from '../img/partnerzy/pz.webp';
import tabako from '../img/partnerzy/tabako.webp';
import cyberscope from '../img/partnerzy/cyberscope.svg';
import { K, ustawienia, ustaw, sejf, info, notatki, otwarta, sprobuj, toast, okienko, zapiszTeraz } from '../stan.js';
import { I } from '../ikony.jsx';
import { Modal, Wybor, Przelacznik, pytaj } from '../skladniki.jsx';
import { dataSlownie, godzina, iso, ile } from '../daty.js';
import { rozmiar } from '../edytor/wezly.js';
import { CZCIONKI } from '../edytor/kartka.jsx';
import { importuj } from '../wymiana.js';
import { Probka, PRZYKLAD, MOTYWY, WyborAkcentu, WyborPapieru } from './probka.jsx';
import { SKROTY, czesciSkrotu, skrotSlownie, skrotZKlawiszy, zabieraLitere } from './skroty.js';
import { Logo } from './powitanie.jsx';

const REPO = 'https://github.com/CpMiko2005pl/Kajet';
const otworzLink = url => sprobuj(() => K.otworzLink(url), 'Nie udało się otworzyć strony');
const Pole = ({ nazwa, opis, children }) => <div class="ust-pole"><div><b>{nazwa}</b>{opis && <small>{opis}</small>}</div>{children}</div>;
const kiedyKopia = ms => `${dataSlownie(iso(new Date(ms)))}, ${godzina(ms)}`;
const Skrot = ({ s }) => <span class="klawisze">{czesciSkrotu(s).map((k, i) => <kbd key={i}>{k}</kbd>)}</span>;

/* ---------- wygląd ---------- */
function Wyglad() {
  const u = ustawienia.value;
  const [roz, ustawRoz] = useState(u.rozmiar);
  return (
    <div class="ust-wyglad">
      <Probka tytul="Fotosynteza" ikona="🌱" doc={PRZYKLAD} klasa="ust-probka" />
      <div>
        <Pole nazwa="Motyw"><Wybor nazwa="Motyw" wartosc={u.motyw} opcje={MOTYWY} zmien={motyw => ustaw({ motyw })} /></Pole>
        <Pole nazwa="Kolor"><WyborAkcentu wartosc={u.akcent} zmien={akcent => ustaw({ akcent })} /></Pole>
        <Pole nazwa="Papier" opis="Każda notatka może mieć też własny."><WyborPapieru wartosc={u.papier} zmien={papier => ustaw({ papier })} /></Pole>
        <Pole nazwa="Pismo">
          <div class="pisma" role="radiogroup" aria-label="Pismo">
            {Object.entries(CZCIONKI).map(([k, [nazwa, rodzina]]) => <button type="button" role="radio" aria-checked={k === u.czcionka} class={k === u.czcionka ? 'wl' : ''} key={k} onClick={() => ustaw({ czcionka: k })}><b style={{ fontFamily: rodzina }}>Zażółć</b>{nazwa}</button>)}
          </div>
        </Pole>
        <Pole nazwa="Wielkość tekstu">
          <div class="suwak"><input type="range" min={13} max={24} step={1} value={roz} aria-label="Wielkość tekstu" aria-valuetext={`${roz} pikseli`} onInput={e => { const r = +e.target.value; ustawRoz(r); ustawienia.value = { ...ustawienia.value, rozmiar: r }; }} onChange={e => ustaw({ rozmiar: +e.target.value })} /><output>{roz} px</output></div>
        </Pole>
        <Pole nazwa="Szerokość kartki"><Wybor nazwa="Szerokość kartki" wartosc={u.szerokosc} opcje={[['waska', 'Wąska'], ['srednia', 'Średnia'], ['szeroka', 'Szeroka']]} zmien={szerokosc => ustaw({ szerokosc })} /></Pole>
      </div>
    </div>
  );
}

/* ---------- pisanie ---------- */
function Pisanie() {
  const u = ustawienia.value;
  const [cel, ustawCel] = useState(String(u.cel || ''));
  const [imie, ustawImie] = useState(u.imie);
  return (
    <>
      <Przelacznik nazwa="Sprawdzaj pisownię" opis="Błędy będą podkreślone podczas pisania." wl={u.pisownia} zmien={pisownia => ustaw({ pisownia })} />
      <Pole nazwa={<label for="ust-cel">Dzienny cel słów</label>} opis="Postęp zobaczysz w widoku Dziś. Puste pole wyłącza cel.">
        <input id="ust-cel" class="pole krotkie" type="number" min={0} max={100000} step={50} value={cel} placeholder="np. 300" onInput={e => ustawCel(e.target.value)}
          onChange={e => { const n = Math.min(100000, Math.max(0, Math.round(+e.target.value) || 0)); ustawCel(n ? String(n) : ''); ustaw({ cel: n }); }} />
      </Pole>
      <Pole nazwa={<label for="ust-imie">Imię</label>} opis="Tylko do powitania w widoku Dziś.">
        <input id="ust-imie" class="pole srednie" value={imie} maxLength={40} autocomplete="off" onInput={e => ustawImie(e.target.value)} onChange={e => ustaw({ imie: e.target.value.trim() })} />
      </Pole>
    </>
  );
}

/* ---------- działanie ---------- */
function NagrywanieSkrotu() {
  const skrot = ustawienia.value.skrot;
  const [slucha, ustawSlucha] = useState(false);
  const [blad, ustawBlad] = useState('');
  const klawisz = e => {
    if (!slucha) return;
    if (e.key === 'Tab') { ustawSlucha(false); return; }
    e.preventDefault(); e.stopPropagation();
    if (e.key === 'Escape') { ustawSlucha(false); ustawBlad(''); return; }
    const w = skrotZKlawiszy(e);
    if (!w) return;
    if (w.blad) return ustawBlad(w.blad);
    ustawBlad(''); ustawSlucha(false);
    ustaw({ skrot: w.skrot }).then(r => { if (r?.skrotDziala === false) ustawBlad('Tego skrótu używa już inny program. Wybierz inny.'); });
  };
  const litera = zabieraLitere(skrot);
  return (
    <Pole nazwa="Szybka notatka" opis="Skrót, który działa także w innych programach, gdy Kajet jest uruchomiony.">
      <div class="nagraj">
        <div>
          <button type="button" class={'przycisk' + (slucha ? ' slucha' : '')} aria-label={slucha ? 'Naciśnij nowy skrót, Esc anuluje' : `Skrót szybkiej notatki: ${skrotSlownie(skrot) || 'wyłączony'}. Zmień`} onKeyDown={klawisz} onBlur={() => ustawSlucha(false)} onClick={() => { ustawBlad(''); ustawSlucha(true); }}>
            {slucha ? 'Naciśnij klawisze…' : skrot ? <Skrot s={skrot} /> : 'Ustaw skrót'}
          </button>
          {skrot && !slucha && <button type="button" class="przycisk" onClick={() => { ustawBlad(''); ustaw({ skrot: '' }); }}>Wyłącz</button>}
        </div>
        <p class={blad ? 'blad' : 'ostrzezenie'} role="status">{blad || (litera ? `Ten skrót blokuje literę „${litera}” we wszystkich programach. Ustaw inny.` : '')}</p>
      </div>
    </Pole>
  );
}
function Dzialanie() {
  const u = ustawienia.value;
  const mac = K.platforma === 'darwin';
  return (
    <>
      <Przelacznik nazwa="Działaj w tle" opis={`Po zamknięciu okna Kajet zostaje ${mac ? 'na pasku menu' : 'w zasobniku systemowym'}, żeby pokazywać przypomnienia i szybką notatkę.`} wl={u.tlo} zmien={tlo => ustaw({ tlo })} />
      <Przelacznik nazwa="Uruchamiaj razem z systemem" opis={u.tlo ? 'Kajet wystartuje po zalogowaniu.' : 'Najlepiej działa razem z opcją „Działaj w tle”.'} wl={u.autostart} zmien={autostart => ustaw({ autostart })} />
      <NagrywanieSkrotu />
    </>
  );
}

/* ---------- sejf ---------- */
function FormularzHasla({ zmiana, gotowe }) {
  const [p, ustawP] = useState({ stare: '', nowe: '', drugie: '' });
  const [blad, ustawBlad] = useState('');
  const [trwa, ustawTrwa] = useState(false);
  const pole = (k, nazwa, autocomplete) => (
    <label class="haslo"><span>{nazwa}</span><input class="pole" type="password" autocomplete={autocomplete} value={p[k]} onInput={e => { const w = e.target.value; ustawP(x => ({ ...x, [k]: w })); ustawBlad(''); }} /></label>
  );
  const wyslij = async e => {
    e.preventDefault();
    if (p.nowe.length < 8) return ustawBlad('Hasło musi mieć co najmniej 8 znaków.');
    if (p.nowe !== p.drugie) return ustawBlad('Hasła się różnią.');
    ustawTrwa(true);
    const ok = await sprobuj(async () => (zmiana ? K.sejf.zmien(p.stare, p.nowe) : (await K.sejf.zaloz(p.nowe), true)), zmiana ? 'Nie zmieniono hasła' : 'Nie założono sejfu');
    ustawTrwa(false);
    if (ok === false) return ustawBlad('Obecne hasło jest inne.');
    if (ok) { if (!zmiana) sejf.value = { jest: true, otwarty: true }; toast(zmiana ? 'Hasło sejfu jest zmienione' : 'Sejf jest gotowy'); gotowe?.(); }
  };
  return (
    <form class="sejf-form" onSubmit={wyslij}>
      {zmiana && pole('stare', 'Obecne hasło', 'current-password')}
      {pole('nowe', zmiana ? 'Nowe hasło (co najmniej 8 znaków)' : 'Hasło (co najmniej 8 znaków)', 'new-password')}
      {pole('drugie', 'Powtórz hasło', 'new-password')}
      {blad && <p class="blad" role="alert">{blad}</p>}
      <div class="rzad">
        <button type="submit" class="przycisk glowny" disabled={trwa || !p.nowe || (zmiana && !p.stare)}>{trwa ? 'Chwila…' : zmiana ? 'Zmień hasło' : 'Załóż sejf'}</button>
        {zmiana && <button type="button" class="przycisk" onClick={gotowe}>Anuluj</button>}
      </div>
    </form>
  );
}
function Otwieranie() {
  const [h, ustawH] = useState('');
  const [blad, ustawBlad] = useState('');
  const otworz = async e => {
    e.preventDefault();
    const ok = await sprobuj(() => K.sejf.otworz(h), 'Nie udało się otworzyć sejfu');
    ustawH('');
    if (ok) sejf.value = { jest: true, otwarty: true }; else if (ok === false) ustawBlad('To nie jest właściwe hasło.');
  };
  return (
    <form class="sejf-form" onSubmit={otworz}>
      <label class="haslo"><span>Hasło sejfu</span><input class="pole" type="password" autocomplete="current-password" value={h} onInput={e => { ustawH(e.target.value); ustawBlad(''); }} /></label>
      {blad && <p class="blad" role="alert">{blad}</p>}
      <div class="rzad"><button type="submit" class="przycisk glowny" disabled={!h}>Otwórz sejf</button></div>
    </form>
  );
}
function Sejf() {
  const s = sejf.value;
  const [zmiana, ustawZmiane] = useState(false);
  const wSrodku = [...notatki.value.values()].filter(n => n.sejf && !n.usunieto).length;
  const zablokuj = () => sprobuj(async () => { await zapiszTeraz(); await K.sejf.zamknij(); sejf.value = { jest: true, otwarty: false }; if (notatki.value.get(otwarta.value)?.sejf) otwarta.value = null; }, 'Nie udało się zablokować sejfu');
  return (
    <>
      <p class="modal-tekst">Notatki w sejfie są szyfrowane hasłem. Do sejfu wkładasz je z menu notatki.</p>
      <div class="uwaga">
        <p><b>Zapomnianego hasła nie da się odzyskać.</b> Bez niego notatki z sejfu przepadną, więc zapisz je w bezpiecznym miejscu.</p>
        <p>Kopie zapasowe zrobione, zanim notatka trafiła do sejfu, mogą nadal zawierać ją w czytelnej postaci. Usuń stare kopie, jeśli to dla Ciebie ważne.</p>
      </div>
      {!s.jest && <FormularzHasla />}
      {s.jest && (
        <>
          <Pole nazwa={s.otwarty ? 'Sejf jest otwarty' : 'Sejf jest zablokowany'} opis={wSrodku ? `W środku: ${ile(wSrodku, 'notatka', 'notatki', 'notatek')}.` : 'Jest jeszcze pusty.'}>
            {s.otwarty && <button type="button" class="przycisk" onClick={zablokuj}><I n="lock" s={16} />Zablokuj teraz</button>}
          </Pole>
          {!s.otwarty && <Otwieranie />}
          <Pole nazwa="Blokuj automatycznie" opis="Po tylu minutach bez używania Kajetu.">
            <Wybor nazwa="Blokuj automatycznie po" wartosc={ustawienia.value.sejfMinuty} opcje={[[5, '5 min'], [10, '10 min'], [30, '30 min'], [60, '60 min'], [0, 'Nie blokuj']]} zmien={sejfMinuty => ustaw({ sejfMinuty })} />
          </Pole>
          {zmiana ? <FormularzHasla zmiana gotowe={() => ustawZmiane(false)} /> : <Pole nazwa="Hasło"><button type="button" class="przycisk" onClick={() => ustawZmiane(true)}>Zmień hasło</button></Pole>}
        </>
      )}
    </>
  );
}

/* ---------- kopie i dane ---------- */
// pytaj() zajmuje miejsce tego okna, więc po odpowiedzi wracamy na tę samą zakładkę
const zapytaj = async opis => { const w = await pytaj(opis); okienko.value = { typ: 'ustawienia', zakladka: 'kopie' }; return w; };
function Kopie() {
  const [lista, ustawListe] = useState(null);
  const [trwa, ustawTrwa] = useState('');
  const [wiecej, ustawWiecej] = useState(false);
  const odswiez = async () => { const l = await sprobuj(() => K.kopie.lista(), 'Nie udało się odczytać kopii'); ustawListe(l || []); };
  useEffect(() => { odswiez(); }, []);
  const zrob = (co, fn, blad) => async () => { ustawTrwa(co); await sprobuj(fn, blad); ustawTrwa(''); };
  const zrobKopie = zrob('kopia', async () => { await zapiszTeraz(); await K.kopie.zrob(); await odswiez(); toast('Kopia zapasowa jest gotowa'); }, 'Nie udało się zrobić kopii');
  const OSTRZ = 'Obecne notatki zostaną zastąpione tymi z kopii. Zanim to się stanie, Kajet zapisze kopię obecnego stanu.';
  const przywroc = async k => {
    if (!(await zapytaj({ tytul: 'Przywrócić tę kopię?', tekst: `Kopia: ${kiedyKopia(k.czas)}. ${OSTRZ}`, tak: 'Przywróć' }))) return;
    if (await sprobuj(async () => { await zapiszTeraz(); await K.kopie.przywroc(k.plik); return true; }, 'Nie udało się przywrócić kopii')) { okienko.value = null; toast('Notatki z kopii są przywrócone'); }
  };
  const zPliku = async () => {
    if (!(await zapytaj({ tytul: 'Przywrócić z pliku?', tekst: OSTRZ, tak: 'Wybierz plik' }))) return;
    if (await sprobuj(async () => { await zapiszTeraz(); return K.kopie.zPliku(); }, 'Nie udało się przywrócić kopii')) { okienko.value = null; toast('Notatki z kopii są przywrócone'); }
  };
  const zmienFolder = zrob('folder', async () => { await zapiszTeraz(); const f = await K.dane.zmienFolder(); if (f) { info.value = { ...info.value, folderDanych: f }; toast('Folder z notatkami jest zmieniony'); odswiez(); } }, 'Nie udało się zmienić folderu');
  const wszystko = zrob('zip', async () => { await zapiszTeraz(); const f = await K.eksport.wszystko(); if (f) toast(`Zapisano ${String(f).split(/[\\/]/).pop()}`); }, 'Nie udało się zapisać notatek');
  const widoczne = wiecej ? lista : lista?.slice(0, 4);
  return (
    <>
      <Pole nazwa="Kopie zapasowe" opis="Kajet robi jedną kopię dziennie. Starsze ponad limit usuwa sam.">
        <button type="button" class="przycisk" disabled={!!trwa} onClick={zrobKopie}><I n="drive" s={16} />{trwa === 'kopia' ? 'Robię kopię…' : 'Zrób kopię teraz'}</button>
      </Pole>
      <div class="kopie">
        {lista === null && <p class="modal-tekst">Wczytuję…</p>}
        {lista?.length === 0 && <p class="modal-tekst">Nie ma jeszcze żadnej kopii.</p>}
        {widoczne?.map(k => <div class="kopia" key={k.plik}><span>{kiedyKopia(k.czas)}</span><small>{rozmiar(k.rozmiar)}</small><button type="button" class="przycisk" aria-label={`Przywróć kopię: ${kiedyKopia(k.czas)}`} onClick={() => przywroc(k)}>Przywróć</button></div>)}
        <div class="rzad">
          {lista?.length > 4 && <button type="button" class="przycisk" aria-expanded={wiecej} onClick={() => ustawWiecej(!wiecej)}>{wiecej ? 'Pokaż mniej' : `Pokaż wszystkie (${lista.length})`}</button>}
          <button type="button" class="przycisk" onClick={zPliku}>Przywróć z pliku…</button>
        </div>
      </div>
      <Pole nazwa="Ile kopii trzymać"><Wybor nazwa="Ile kopii trzymać" wartosc={ustawienia.value.kopieIle} opcje={[[7, '7'], [14, '14'], [30, '30'], [60, '60']]} zmien={kopieIle => ustaw({ kopieIle })} /></Pole>
      <div class="ust-folder">
        <b>Folder z notatkami</b>
        <code>{info.value.folderDanych}</code>
        <small>Folder w OneDrive albo Dropboksie pozwala mieć te same notatki na kilku komputerach. Nie otwieraj jednak Kajetu na dwóch naraz, bo zmiany mogą się pomieszać.</small>
        <div class="rzad">
          <button type="button" class="przycisk" onClick={() => sprobuj(() => K.dane.pokaz(), 'Nie udało się otworzyć folderu')}><I n="folder" s={16} />Pokaż folder</button>
          <button type="button" class="przycisk" disabled={!!trwa} onClick={zmienFolder}>Zmień folder…</button>
        </div>
      </div>
      <Pole nazwa="Zapisz wszystkie notatki" opis="Jeden plik zip z notatkami w Markdownie i załącznikami. Notatki z sejfu są pominięte.">
        <button type="button" class="przycisk" disabled={!!trwa} onClick={wszystko}><I n="download" s={16} />{trwa === 'zip' ? 'Zapisuję…' : 'Zapisz zip'}</button>
      </Pole>
      <Pole nazwa="Wczytaj notatki" opis="Pliki Markdown, HTML i zwykły tekst, także kilka naraz.">
        <button type="button" class="przycisk" onClick={async () => { const l = await importuj(); if (l.length) okienko.value = null; }}><I n="upload" s={16} />Importuj…</button>
      </Pole>
    </>
  );
}

/* ---------- skróty, o programie ---------- */
const Skroty = () => (
  <div class="skroty">
    {SKROTY.map(([nazwa, l]) => (
      <section key={nazwa}><h3>{nazwa}</h3><dl>{l.map(([s, opis]) => <div key={s + opis}><dt>{/^[/[@#:]/.test(s) ? <span class="klawisze"><kbd>{s}</kbd></span> : <Skrot s={s} />}</dt><dd>{opis}</dd></div>)}</dl></section>
    ))}
    {ustawienia.value.skrot && <p class="modal-tekst">Szybka notatka z dowolnego programu: <Skrot s={ustawienia.value.skrot} /></p>}
  </div>
);
const OProgramie = () => (
  <>
    <div class="o-gora">
      <Logo s={64} />
      <div><h3>Kajet {info.value.wersja}</h3><p>Darmowy notatnik o otwartym kodzie, na licencji MIT.</p>
        <button type="button" class="odnosnik" onClick={() => otworzLink(REPO)}>Kod i nowe wersje na GitHubie<I n="external" s={14} /></button></div>
    </div>
    <h3 class="o-partnerzy">Partnerzy</h3>
    <div class="partnerzy">
      {[
        ['https://prozlecenie.pl', 'ProZlecenie.pl', 'Fachowcy z okolicy sami zgłaszają się z ceną', <img src={pz} alt="" />],
        ['https://cyberscope.pl', 'CyberScope.pl', 'Portal o cyberbezpieczeństwie', <span class="cs"><img src={'data:image/svg+xml,' + encodeURIComponent(cyberscope)} alt="" /></span>],
        ['https://tacticalops.fun/tabako/', 'Escape from Tabako', 'Kooperacyjna ucieczka z wieżowca przed SWAT', <img src={tabako} alt="" />],
      ].map(([url, nazwa, opis, obraz]) => (
        <button type="button" class="partner" key={url} onClick={() => otworzLink(url)} aria-label={`${nazwa}. ${opis}. Otwiera przeglądarkę.`}>
          {obraz}<b>{nazwa}<I n="external" s={13} /></b><small>{opis}</small>
        </button>
      ))}
    </div>
  </>
);

const ZAKLADKI = [['wyglad', 'palette', 'Wygląd', Wyglad], ['pisanie', 'pen', 'Pisanie', Pisanie], ['dzialanie', 'toggle', 'Działanie', Dzialanie], ['sejf', 'lock', 'Sejf', Sejf], ['kopie', 'drive', 'Kopie i dane', Kopie], ['skroty', 'keyboard', 'Skróty', Skroty], ['o', 'info', 'O programie', OProgramie]];

export default function Ustawienia({ o }) {
  const [id, ustawId] = useState(ZAKLADKI.some(z => z[0] === o.zakladka) ? o.zakladka : 'wyglad');
  const tresc = useRef();
  const i = ZAKLADKI.findIndex(z => z[0] === id);
  const Tresc = ZAKLADKI[i][3];
  useEffect(() => { tresc.current.scrollTop = 0; }, [id]);
  const klawisz = e => {
    const n = ZAKLADKI.length;
    const j = { ArrowDown: (i + 1) % n, ArrowUp: (i - 1 + n) % n, Home: 0, End: n - 1 }[e.key];
    if (j === undefined) return;
    e.preventDefault(); ustawId(ZAKLADKI[j][0]);
    e.currentTarget.querySelectorAll('[role="tab"]')[j].focus();
  };
  return (
    <Modal tytul="Ustawienia" klasa="okno-ustawienia">
      <div class="ust-uklad">
        <div class="ust-zakladki" role="tablist" aria-orientation="vertical" aria-label="Działy ustawień" onKeyDown={klawisz}>
          {ZAKLADKI.map(([k, ik, nazwa]) => <button type="button" role="tab" id={'ust-z-' + k} aria-controls="ust-tresc" aria-selected={k === id} tabIndex={k === id ? 0 : -1} data-fokus={k === id ? true : undefined} class={k === id ? 'wl' : ''} key={k} onClick={() => ustawId(k)}><I n={ik} s={17} />{nazwa}</button>)}
        </div>
        <div class="ust-tresc" id="ust-tresc" role="tabpanel" aria-labelledby={'ust-z-' + id} ref={tresc}><Tresc key={id} /></div>
      </div>
    </Modal>
  );
}
