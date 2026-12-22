export const USTAWIENIA = {
  motyw: 'system',
  akcent: 'atrament',
  papier: 'gladki',
  czcionka: 'figtree',
  rozmiar: 17,
  szerokosc: 'srednia',
  widokListy: 'lista',
  sortowanie: 'zmieniono',
  imie: '',
  cel: 0,
  pisownia: true,
  tlo: false,
  autostart: false,
  skrot: 'CommandOrControl+Alt+J',
  sejfMinuty: 10,
  kopieIle: 14,
  panel: false,
  bokZwiniety: false,
  powitany: false,
};

/** Uzupełnia braki i odrzuca wartości o złym typie; nieznane klucze zostają. */
export function scalUstawienia(...warstwy) {
  const wynik = { ...USTAWIENIA };
  for (const warstwa of warstwy) {
    if (!warstwa || typeof warstwa !== 'object') continue;
    for (const [klucz, wartosc] of Object.entries(warstwa)) {
      if (klucz in USTAWIENIA && typeof wartosc !== typeof USTAWIENIA[klucz]) continue;
      if (typeof wartosc === 'number' && !Number.isFinite(wartosc)) continue;
      wynik[klucz] = wartosc;
    }
  }
  return wynik;
}

export const PUSTY_DOC = { type: 'doc', content: [{ type: 'paragraph' }] };

export const TYTUL_SEJFU = 'Notatka w sejfie';
