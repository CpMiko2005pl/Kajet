# Kajet — architektura

Aplikacja Electron 33. Trzy części:

| Folder | Co to jest | Buduje się do |
| --- | --- | --- |
| `main/` | proces główny (Node, CommonJS): pliki, szyfrowanie, kopie, eksport, przypomnienia, okna | `dist-app/main.js` |
| `preload.js` | most `window.kajet` (contextIsolation, sandbox) | `dist-app/preload.js` |
| `src/` | interfejs: Preact + sygnały, edytor TipTap 3 | `dist-app/ui/` |
| `wspolne/` | czysty JS używany po obu stronach (ESM, bez Node i DOM) | — |

`scripts/build.js` pakuje wszystko esbuildem, więc w paczce nie ma `node_modules`.
Teksty w interfejsie są po polsku, nazwy w kodzie też.

## Dane na dysku

Folder danych: `ustawienia.folderDanych` albo `<userData>/dane`. Zmienna `KAJET_DANE` podmienia
cały `userData` (testy). Wskaźnik na folder danych leży w `<userData>/miejsce.json`.

```
dane/
  notatki/<id>.json        jedna notatka = jeden plik (zapis atomowy: .tmp + rename)
  zalaczniki/<id>.<ext>    obrazy, nagrania, pliki, rysunki (.json obok .png)
  historia/<id>/<ms>.json  wersje notatki
  szablony/<id>.json       własne szablony
  biblioteka.json          { foldery: [...] }
  ustawienia.json          wygląd i zachowanie
  fiszki.json              { [klucz]: { pudelko, nastepna, ok, zle } }
  statystyki.json          { "2026-12-22": liczbaSlow }
  sejf.json                { sol, iv, klucz, tag, wersja } — opakowany klucz sejfu
  kopie/kajet-RRRR-MM-DD-GGMM.zip
```

### Notatka (plik)

```js
{
  id, tytul, ikona /* emoji lub '' */, okladka /* 'gradient:3' | 'kajet://zal/x.png' | '' */,
  folder /* id | null */, tagi: [], przypieta: false, ulubiona: false, kolor: '' ,
  papier: '' /* '' = z ustawień, gladki|linie|kratka|kropki */, czcionka: '' ,
  utworzono: ms, zmieniono: ms, usunieto: ms | null, archiwum: false,
  dziennik: null | 'RRRR-MM-DD',
  przypomnienie: null | { kiedy: ms, powtarzaj: ''|'dzien'|'tydzien'|'miesiac', pokazane: ms|0 },
  sejf: false,
  doc: { type: 'doc', content: [...] },          // ProseMirror JSON
  // gdy sejf === true: tytul = 'Notatka w sejfie', doc = null, tagi = [] oraz
  tajne: { iv, tag, dane }                        // base64, AES-256-GCM z JSON-a {tytul, ikona, okladka, tagi, doc, zalaczniki:{nazwa: base64}}
}
```

### Meta (to, co dostaje interfejs dla każdej notatki)

Wszystkie pola notatki poza `doc` i `tajne`, plus pochodne z `wspolne/doc.js → pochodne(doc)`:
`tekst`, `slowa`, `linki: [id]`, `tagiTekst: []`, `zadania: [{ nr, tekst, zrobione, termin }]`,
`fiszki: [{ klucz, przod, tyl }]`, `obraz` (src pierwszego obrazu). Dla sejfu zamkniętego: pochodne puste,
`zamkniete: true`. Po odblokowaniu pochodne i prawdziwy tytuł, `zamkniete: false`.

## `wspolne/doc.js` (ESM)

`pochodne(doc)`, `tekstDoc(doc)`, `doMarkdown(doc, tytul)`, `norm(s)` (małe litery, bez ogonków), `przestawZadanie(doc, nr, zrobione)`.

Węzły: standardowe TipTap (`paragraph, heading{level}, bulletList, orderedList, listItem, taskList, taskItem{checked},
blockquote, codeBlock{language}, horizontalRule, hardBreak, table/tableRow/tableHeader/tableCell, details/detailsSummary/detailsContent,
inlineMath{latex}, blockMath{latex}`) i własne:

- `ramka` { rodzaj: 'info'|'pomysl'|'uwaga'|'wazne'|'cytat' } — treść blokowa
- `obraz` { src, szer (1–100, %), wyr: 'lewo'|'srodek'|'prawo', podpis, rysunek /* nazwa .json z kreskami | null */ }
- `nagranie` { src, nazwa, czas }
- `plik` { src, nazwa, rozmiar }
- inline `linkNotatki` { id, tytul }
- inline `termin` { data: 'RRRR-MM-DD' }

Marki: `bold, italic, underline, strike, code, link{href}, highlight{color}, textStyle{color}, subscript, superscript`.

## `window.kajet` (preload)

Wszystko oprócz `na()` i `platforma` zwraca Promise. Błędy lecą jako wyjątek z polskim, zrozumiałym komunikatem.

```
platforma                                     'win32' | 'darwin' | 'linux'
start()                      → { notatki: Meta[], foldery, ustawienia, szablony, fiszki, statystyki, sejf: {jest, otwarty}, wersja, folderDanych, pierwszyRaz }
notatka.wczytaj(id)          → pełna notatka (odszyfrowana, jeśli sejf otwarty; inaczej wyjątek 'SEJF')
notatka.zapisz(notatka)      → Meta      // częściowa: { id, ...zmienione pola }; nowe id = nowa notatka; ustawia zmieniono, jeśli zmieniono doc/tytul
notatka.usun(id)             → true      // trwale: plik, historia, osierocone załączniki
notatka.duplikuj(id)         → Meta
notatka.zadanie(id, nr, zrobione) → Meta
historia.lista(id)           → [{ czas, slowa, tekst /* 200 znaków */ }]
historia.wczytaj(id, czas)   → doc
historia.przywroc(id, czas)  → Meta      // bieżący stan najpierw trafia do historii
foldery.zapisz(foldery) · ustawienia.zapisz(ustawienia) · fiszki.zapisz(obj) · szablony.zapisz(sz) · szablony.usun(id)
statystyki.dodaj(slowa)      → statystyki   // przyrost słów dziś
zalacznik.dodaj({ nazwa, dane: ArrayBuffer|Uint8Array }) → { src: 'kajet://zal/<plik>', nazwa, rozmiar }
zalacznik.wybierz('obraz'|'plik')        → [{ src, nazwa, rozmiar }]
zalacznik.otworz(src) · zalacznik.zapiszJako(src, nazwa) · zalacznik.json(src) → obiekt
sejf.zaloz(haslo) · sejf.otworz(haslo) → bool · sejf.zamknij() · sejf.zmien(stare, nowe) → bool
sejf.wloz(id) → Meta · sejf.wyjmij(id) → Meta
import.pliki()               → [{ nazwa, typ: 'md'|'html'|'txt', tresc }]   // okno wyboru, wiele plików
eksport.zapisz({ format: 'md'|'html'|'txt'|'pdf'|'docx', tytul, doc, html, css? }) → ścieżka | null
eksport.wszystko()           → ścieżka | null   // zip: Markdown w folderach + zalaczniki/
eksport.drukuj({ tytul, html })
kopie.lista() → [{ plik, czas, rozmiar }] · kopie.zrob() · kopie.przywroc(plik) · kopie.zPliku()
dane.zmienFolder() → ścieżka | null · dane.pokaz()
okno.minimalizuj() · okno.maksymalizuj() · okno.zamknij() · okno.motyw({ tlo, tekst })   // kolory przycisków paska (titleBarOverlay)
otworzLink(url)              // tylko http, https, mailto
szybka.zapisz(tekst) · szybka.zamknij()
na(zdarzenie, fn) → odpięcie
```

Zdarzenia: `notatki` (Meta[] dodane/zmienione poza oknem), `otworz` (id), `polecenie` ('nowa'|'dziennik'|'szukaj'),
`sejf` ({jest, otwarty}), `odswiez` (przeładuj wszystko, po przywróceniu kopii), `zaraz-koniec`
(okno ma zapisać niezapisane i wywołać `gotoweDoZamkniecia()`).

## Ustawienia (domyślne w `wspolne/domyslne.js`)

```js
{ motyw: 'system'|'jasny'|'ciemny', akcent: 'atrament', papier: 'gladki', czcionka: 'figtree', rozmiar: 17, szerokosc: 'srednia',
  widokListy: 'lista', sortowanie: 'zmieniono', imie: '', cel: 0, pisownia: true, tlo: false /* działaj w zasobniku */,
  autostart: false, skrot: 'CommandOrControl+Alt+J', sejfMinuty: 10, kopieIle: 14, panel: false, bokZwiniety: false, powitany: false }
```
