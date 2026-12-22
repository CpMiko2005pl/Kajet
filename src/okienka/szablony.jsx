import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { K, szablony, nowaNotatka, sprobuj, okienko } from '../stan.js';
import { I } from '../ikony.jsx';
import { Modal, Guzik, pytaj, zamknijOkienko } from '../skladniki.jsx';
import { SZABLONY } from '../szablony.js';
import { Probka } from './probka.jsx';

export default function Szablony({ o }) {
  const wlasne = szablony.value;
  const wszystkie = [...wlasne.map(s => ({ ...s, wlasny: true })), ...SZABLONY];
  const [id, ustawId] = useState(o.wybrany || wszystkie[0].id);
  const lista = useRef();
  const i = Math.max(0, wszystkie.findIndex(s => s.id === id));
  const s = wszystkie[i];
  const gotowy = useMemo(() => (s.wlasny ? { tytul: s.tytul || '', doc: s.doc } : { tytul: s.tytul(), doc: s.doc() }), [s.id]);
  useEffect(() => { lista.current.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' }); }, [id]);
  const uzyj = () => { zamknijOkienko(); nowaNotatka({ tytul: gotowy.tytul, ikona: s.ikona || '', doc: gotowy.doc }); };
  const usun = async () => {
    const ok = await pytaj({ tytul: `Usunąć szablon „${s.nazwa}”?`, tekst: 'Notatki utworzone z tego szablonu zostaną.', tak: 'Usuń szablon', zla: true });
    if (ok && (await sprobuj(async () => { await K.szablony.usun(s.id); return true; }, 'Nie usunięto szablonu'))) szablony.value = szablony.value.filter(x => x.id !== s.id);
    okienko.value = { typ: 'szablony', wybrany: ok ? undefined : s.id };
  };
  const klawisz = e => {
    const n = wszystkie.length;
    const j = { ArrowDown: (i + 1) % n, ArrowUp: (i - 1 + n) % n, Home: 0, End: n - 1 }[e.key];
    if (j !== undefined) { e.preventDefault(); ustawId(wszystkie[j].id); } else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); uzyj(); }
  };
  const grupa = (nazwa, l) => l.length > 0 && (
    <div role="group" aria-label={nazwa}>
      <div class="menu-naglowek" aria-hidden="true">{nazwa}</div>
      {l.map(x => (
        <div role="option" id={'szablon-' + x.id} key={x.id} aria-selected={x.id === s.id} class={'szablon' + (x.id === s.id ? ' wl' : '')} onClick={() => ustawId(x.id)} onDblClick={uzyj}>
          <span class="menu-ik">{x.ikona || <I n="files" s={17} />}</span><span>{x.nazwa}</span>
        </div>
      ))}
    </div>
  );
  return (
    <Modal tytul="Nowa notatka z szablonu" klasa="okno-szablony">
      <div class="szablony-uklad">
        <div class="szablony-lista" role="listbox" aria-label="Szablony" tabIndex={0} data-fokus aria-activedescendant={'szablon-' + s.id} ref={lista} onKeyDown={klawisz}>
          {grupa('Twoje szablony', wszystkie.filter(x => x.wlasny))}
          {grupa('Gotowe', SZABLONY)}
        </div>
        <div class="szablony-podglad">
          <Probka tytul={gotowy.tytul} ikona={s.ikona} doc={gotowy.doc} />
        </div>
      </div>
      <footer class="stopka">
        <p>{s.opis || (s.wlasny ? 'Twój szablon.' : '')}{!wlasne.length && ' Własny szablon zapiszesz z menu dowolnej notatki.'}</p>
        {s.wlasny && <Guzik ikona="trash" nazwa="Usuń szablon" onClick={usun} />}
        <button type="button" class="przycisk" onClick={zamknijOkienko}>Anuluj</button>
        <button type="button" class="przycisk glowny" onClick={uzyj}>Utwórz notatkę</button>
      </footer>
    </Modal>
  );
}
