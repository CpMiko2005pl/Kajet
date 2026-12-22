const { contextBridge, ipcRenderer } = require('electron');

// Błąd wraca jako dane, bo Electron dokleja do wyjątków z invoke angielski przedrostek.
const wywolaj = (nazwa) => async (...argumenty) => {
  const odp = await ipcRenderer.invoke('kajet', nazwa, argumenty);
  if (odp.ok) return odp.wynik;
  throw new Error(odp.blad);
};

const grupa = (nazwa, ...metody) => Object.fromEntries(metody.map((m) => [m, wywolaj(`${nazwa}.${m}`)]));

const ZDARZENIA = new Set(['notatki', 'otworz', 'polecenie', 'sejf', 'odswiez', 'zaraz-koniec']);

contextBridge.exposeInMainWorld('kajet', {
  platforma: process.platform,
  start: wywolaj('start'),
  notatka: grupa('notatka', 'wczytaj', 'zapisz', 'usun', 'duplikuj', 'zadanie'),
  historia: grupa('historia', 'lista', 'wczytaj', 'przywroc'),
  foldery: grupa('foldery', 'zapisz'),
  ustawienia: grupa('ustawienia', 'zapisz'),
  fiszki: grupa('fiszki', 'zapisz'),
  szablony: grupa('szablony', 'zapisz', 'usun'),
  statystyki: grupa('statystyki', 'dodaj'),
  zalacznik: grupa('zalacznik', 'dodaj', 'wybierz', 'otworz', 'zapiszJako', 'json'),
  sejf: grupa('sejf', 'zaloz', 'otworz', 'zamknij', 'zmien', 'wloz', 'wyjmij'),
  import: grupa('import', 'pliki'),
  eksport: grupa('eksport', 'zapisz', 'wszystko', 'drukuj'),
  kopie: grupa('kopie', 'lista', 'zrob', 'przywroc', 'zPliku'),
  dane: grupa('dane', 'zmienFolder', 'pokaz'),
  okno: grupa('okno', 'minimalizuj', 'maksymalizuj', 'zamknij', 'motyw'),
  szybka: grupa('szybka', 'zapisz', 'zamknij'),
  otworzLink: wywolaj('otworzLink'),
  gotoweDoZamkniecia: wywolaj('gotoweDoZamkniecia'),
  na(zdarzenie, fn) {
    if (!ZDARZENIA.has(zdarzenie) || typeof fn !== 'function') return () => {};
    const sluchacz = (_e, dane) => fn(dane);
    ipcRenderer.on(`kajet:${zdarzenie}`, sluchacz);
    return () => ipcRenderer.removeListener(`kajet:${zdarzenie}`, sluchacz);
  },
});
