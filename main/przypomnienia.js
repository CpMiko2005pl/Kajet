/** Następny termin po `teraz`. `dzienMies` trzyma np. 31., żeby po lutym nie zostać na 28. */
export function nastepnyTermin(kiedy, powtarzaj, teraz, dzienMies = new Date(kiedy).getDate()) {
  const start = new Date(kiedy);
  const przesun = (n) => {
    const d = new Date(start);
    if (powtarzaj === 'dzien') d.setDate(d.getDate() + n);
    else if (powtarzaj === 'tydzien') d.setDate(d.getDate() + 7 * n);
    else {
      d.setDate(1);
      d.setMonth(d.getMonth() + n);
      d.setDate(Math.min(dzienMies, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()));
    }
    return d.getTime();
  };
  if (!['dzien', 'tydzien', 'miesiac'].includes(powtarzaj)) return null;
  const dni = { dzien: 1, tydzien: 7, miesiac: 31 }[powtarzaj];
  let n = Math.max(1, Math.floor((teraz - kiedy) / (dni * 86_400_000)) - 1);
  while (przesun(n) <= teraz) n++;
  return przesun(n);
}

/** Metas, których przypomnienie już minęło, a nie było pokazane. */
export function zalegle(metas, teraz) {
  return [...metas]
    .filter((m) => m.przypomnienie && !m.usunieto && m.przypomnienie.kiedy <= teraz && m.przypomnienie.pokazane < m.przypomnienie.kiedy)
    .sort((a, b) => a.przypomnienie.kiedy - b.przypomnienie.kiedy);
}

export function poPokazaniu(p, teraz) {
  const dzien = p.dzien ?? new Date(p.kiedy).getDate();
  const nastepny = nastepnyTermin(p.kiedy, p.powtarzaj, teraz, dzien);
  if (!nastepny) return { ...p, pokazane: teraz };
  return { ...p, kiedy: nastepny, pokazane: teraz, ...(p.powtarzaj === 'miesiac' ? { dzien } : {}) };
}

/**
 * Sprawdza przypomnienia co 20 s. `pokaz(meta)` wyświetla powiadomienie, `zmienione(meta)` odświeża okno.
 * Treść notatek z sejfu nie trafia do powiadomień, bo system trzyma je w swojej historii.
 */
export function pilnujPrzypomnien({ magazyn, pokaz, zmienione, co = 20_000 }) {
  const pokazane = new Set();
  let trwa = false;

  const sprawdz = async () => {
    if (trwa) return;
    trwa = true;
    try {
      const teraz = Date.now();
      for (const meta of zalegle(magazyn().metas.values(), teraz)) {
        const klucz = `${meta.id}:${meta.przypomnienie.kiedy}`;
        // Gdy zapis się nie uda (np. pełny dysk), nie dzwonimy co 20 sekund o tym samym.
        if (!pokazane.has(klucz)) pokaz(meta);
        pokazane.add(klucz);
        zmienione(await magazyn().zapisz({ id: meta.id, przypomnienie: poPokazaniu(meta.przypomnienie, teraz) }));
      }
    } catch (e) {
      console.error('Przypomnienia:', e.code ?? e.name);
    } finally {
      trwa = false;
    }
  };

  const zegar = setInterval(sprawdz, co);
  sprawdz();
  return () => clearInterval(zegar);
}
