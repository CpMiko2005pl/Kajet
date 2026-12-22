<p align="center"><img src="build/icon.png" width="112" alt="Ikona Kajetu"></p>
<h1 align="center">Kajet</h1>
<p align="center">Notatnik, w którym po prostu przyjemnie się pisze.<br>Darmowy, po polsku, z otwartym kodem. Działa na Windowsie, macOS i Linuksie.</p>
<p align="center"><a href="https://github.com/CpMiko2005pl/Kajet/releases/latest"><b>Pobierz najnowszą wersję</b></a></p>

![Kajet z otwartą notatką](docs/zrzuty/notatka.png)

Kajet to stare słowo na zeszyt. Aplikacja trzyma się tego pomysłu: kartka z czerwonym marginesem, papier gładki, w linie, kratkę albo kropki i okleiny zamiast okładek. Pod spodem jest porządny edytor i kilka narzędzi, które zwykle wymagają osobnych programów.

**Notatki zostają na Twoim komputerze.** Nie ma konta, chmury ani zbierania danych. Z internetu program pobiera tylko słowniki do sprawdzania pisowni (z serwera Google, na Windowsie i Linuksie), a pisownię można wyłączyć. Obrazki wklejone ze stron mogą wczytywać się ze swojego adresu.

## Co potrafi

**Pisanie**
- Znak `/` otwiera listę bloków: nagłówki, listy, zadania, tabele, ramki, zwijane sekcje, kod z kolorowaniem składni, wzory LaTeX.
- Zdjęcia, pliki, odręczne rysunki i nagrania głosu prosto w notatce.
- Bloki przeciągasz za uchwyt na marginesie albo przesuwasz `Alt+↑` i `Alt+↓`.
- Wklejony Markdown sam zamienia się w sformatowany tekst.
- Tryb skupienia (`F9`), cztery kroje pisma i sześć kolorów, jasny i ciemny wygląd.

**Porządek**
- Foldery z podfolderami, `#tagi` wpisywane w tekście, ulubione, przypięte, archiwum i kosz.
- `Ctrl+K` szuka we wszystkich notatkach, także bez polskich znaków.
- `[[` łączy notatki, a mapa pokazuje, co się z czym wiąże.
- Historia wersji każdej notatki poza sejfem.

**Codzienność**
- Wpisz `@jutro` albo `@piątek` przy zadaniu, a trafi na listę zadań i do kalendarza.
- Dziennik, przypomnienia i szybka notatka z dowolnego miejsca (`Ctrl+Alt+J`, gdy Kajet działa).
- Linia `pojęcie :: definicja` staje się fiszką, a powtórki planują się same.

**Bezpieczeństwo**
- Sejf na wybrane notatki: AES-256-GCM, klucz z hasła przez scrypt. Zapomnianego hasła nie da się odzyskać. Kopie zapasowe zrobione przed włożeniem notatki do sejfu nadal mają ją jawnie.
- Codzienna kopia zapasowa i przywracanie jednym kliknięciem.
- Eksport do PDF, Worda, Markdowna, HTML i zwykłego tekstu. Wszystkie notatki spoza sejfu wyeksportujesz naraz.

| Dziś | Kalendarz |
| --- | --- |
| ![Widok Dziś](docs/zrzuty/dzis.png) | ![Kalendarz](docs/zrzuty/kalendarz.png) |
| **Papier w linie** | **Ciemny wygląd** |
| ![Notatka na papierze w linie](docs/zrzuty/linie.png) | ![Ciemny wygląd](docs/zrzuty/ciemny-notatka.png) |

## Instalacja

Pliki są na stronie [najnowszego wydania](https://github.com/CpMiko2005pl/Kajet/releases/latest).

| System | Plik |
| --- | --- |
| Windows 10 i 11 (64-bit) | `Kajet-Setup-….exe` |
| macOS, Apple Silicon | `Kajet-…-mac-arm64.dmg` |
| macOS, Intel | `Kajet-…-mac-x64.dmg` |
| Debian, Ubuntu, Mint | `Kajet-…-linux-amd64.deb` |
| Inne Linuksy | `Kajet-…-linux-x86_64.AppImage` |

Pliki nie mają płatnego podpisu cyfrowego, więc system może ostrzec przy pierwszym uruchomieniu.

- **Windows:** „Więcej informacji”, potem „Uruchom mimo to”.
- **macOS:** Ustawienia systemowe → Prywatność i ochrona → „Otwórz mimo to”.
- **AppImage:** najpierw nadaj prawo uruchamiania: `chmod +x Kajet-*.AppImage`.

Sumy kontrolne wszystkich plików są w `SHA256SUMS.txt`.

## Gdzie są notatki

W zwykłym folderze na dysku, jedna notatka to jeden plik JSON. Położenie zobaczysz i zmienisz w Ustawieniach, w części „Kopie i dane”. Jeśli wskażesz folder synchronizowany przez OneDrive albo Dropbox, notatki będą na kilku komputerach, ale nie otwieraj Kajetu na dwóch naraz.

Odinstalowanie programu nie usuwa notatek.

## Dla programistów

Electron, Preact, TipTap i esbuild. Potrzebny jest Node 22.7 lub nowszy.

```bash
git clone https://github.com/CpMiko2005pl/Kajet.git
cd Kajet
npm install
npm start          # uruchom
npm test           # testy zapisu, sejfu, kopii i eksportu
npm run test:ui    # klikanie po aplikacji w prawdziwym oknie
npm run dist:win   # albo dist:linux, dist:mac
```

Budowa programu i format danych są opisane w [docs/ARCHITEKTURA.md](docs/ARCHITEKTURA.md). Błędy i pomysły zgłaszaj w [Issues](https://github.com/CpMiko2005pl/Kajet/issues), poprawki przez pull request.

## Partnerzy

Instalator dla Windows pokazuje trzy strony, które wspierają Kajet. W samych notatkach reklam nie ma.

- [ProZlecenie.pl](https://prozlecenie.pl/): opisujesz remont albo budowę, a fachowcy z okolicy zgłaszają się z ceną.
- [CyberScope.pl](https://cyberscope.pl/): portal o cyberbezpieczeństwie.
- [Escape from Tabako](https://tacticalops.fun/tabako/): gra w kooperacji, ucieczka z wieżowca przed SWAT.

## Licencja

Kod jest na licencji [MIT](LICENSE). Nazwy, logo i grafiki partnerów należą do ich właścicieli i nie są objęte tą licencją.

---

**In English:** Kajet is a free, open-source, local-first note-taking app for Windows, macOS and Linux: rich block editor, tasks with due dates, calendar, flashcards, note graph and an encrypted vault. The interface is in Polish.
