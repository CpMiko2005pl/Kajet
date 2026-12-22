// Przykładowe notatki do testów interfejsu i zrzutów ekranu. Zwraca kod uruchamiany w oknie aplikacji.
const t = (text, ...marks) => ({ type: 'text', text, ...(marks.length ? { marks: marks.map(m => (typeof m === 'string' ? { type: m } : m)) } : {}) });
const p = (...c) => ({ type: 'paragraph', ...(c.length ? { content: c.map(x => (typeof x === 'string' ? t(x) : x)) } : {}) });
const h = (level, s) => ({ type: 'heading', attrs: { level }, content: [t(s)] });
const li = (...c) => ({ type: 'listItem', content: c.map(x => (typeof x === 'string' ? p(x) : x)) });
const ul = (...c) => ({ type: 'bulletList', content: c.map(x => li(x)) });
const zad = (checked, ...c) => ({ type: 'taskItem', attrs: { checked }, content: [p(...c)] });
const lz = (...content) => ({ type: 'taskList', content });
const termin = data => ({ type: 'termin', attrs: { data } });
const link = (id, tytul) => ({ type: 'linkNotatki', attrs: { id, tytul } });
const ramka = (rodzaj, ...c) => ({ type: 'ramka', attrs: { rodzaj }, content: c.map(x => p(x)) });
const doc = (...content) => ({ type: 'doc', content });
const kom = (type, s) => ({ type, content: [p(s)] });
const tabela = (glowa, ...w) => ({ type: 'table', content: [{ type: 'tableRow', content: glowa.map(s => kom('tableHeader', s)) }, ...w.map(r => ({ type: 'tableRow', content: r.map(s => kom('tableCell', s)) }))] });

module.exports = dzis => {
  const d = n => { const x = new Date(dzis + 'T12:00'); x.setDate(x.getDate() + n); return x.toLocaleDateString('sv'); };
  const foldery = [
    { id: 'f-studia', nazwa: 'Studia', rodzic: null, ikona: '🎓', kolor: '', kolejnosc: 0 }, { id: 'f-bazy', nazwa: 'Bazy danych', rodzic: 'f-studia', ikona: '', kolor: '', kolejnosc: 0 },
    { id: 'f-graf', nazwa: 'Grafika', rodzic: 'f-studia', ikona: '', kolor: '', kolejnosc: 1 }, { id: 'f-dom', nazwa: 'Dom', rodzic: null, ikona: '🏠', kolor: '', kolejnosc: 1 }, { id: 'f-pom', nazwa: 'Pomysły', rodzic: null, ikona: '💡', kolor: '', kolejnosc: 2 },
  ];
  const notatki = [
    { id: 'n-indeksy', tytul: 'Indeksy i plany zapytań', ikona: '📘', folder: 'f-bazy', tagi: ['egzamin'], okladka: 'gradient:1', przypieta: true, doc: doc(
      p('Indeks to osobna struktura, która pozwala bazie znaleźć wiersze ', t('bez czytania całej tabeli', 'bold'), '. Najczęściej jest to ', t('B-drzewo', { type: 'highlight', attrs: { color: '#ffe56b' } }), ', o którym więcej jest w ', link('n-drzewa', 'B-drzewa'), '.'),
      h(2, 'Kiedy indeks pomaga'), ul('gdy filtrujemy po kolumnie w WHERE', 'gdy łączymy tabele przez JOIN', 'gdy sortujemy po tej samej kolumnie'),
      ramka('uwaga', 'Każdy indeks spowalnia zapis, bo przy INSERT i UPDATE baza musi go też zaktualizować.'),
      h(2, 'Jak to sprawdzić'), { type: 'codeBlock', attrs: { language: 'sql' }, content: [t("EXPLAIN ANALYZE\nSELECT nazwisko, ocena FROM studenci\nWHERE grupa = 'PS3' ORDER BY nazwisko;")] },
      p('Szacowany koszt wyszukania w drzewie o ', t('n', 'italic'), ' kluczach:'), { type: 'blockMath', attrs: { latex: 'T(n) = O(\\log_b n), \\quad b \\ge 2' } },
      tabela(['Rodzaj', 'Do czego', 'Przykład'], ['B-drzewo', 'zakresy i sortowanie', 'data, nazwisko'], ['Hash', 'tylko równość', 'numer indeksu'], ['GIN', 'szukanie w tekście', 'treść notatki']),
      h(2, 'Do zrobienia'), lz(zad(true, 'Przeczytać rozdział 7'), zad(false, 'Zrobić zadania 4 i 5 ', termin(d(1))), zad(false, 'Oddać sprawozdanie ', termin(d(4)))), p('Do powtórki przed kolokwium #bazy #sql')) },
    { id: 'n-drzewa', tytul: 'B-drzewa', ikona: '🌱', folder: 'f-bazy', tagi: ['egzamin'], doc: doc(p('Fiszki do nauki, każda linia to jedna karta:'), ul('B-drzewo :: zrównoważone drzewo, w którym węzeł ma wiele kluczy', 'Stopień drzewa :: najmniejsza liczba dzieci węzła wewnętrznego', 'Wysokość :: rośnie logarytmicznie z liczbą kluczy', 'Podział węzła :: gdy brakuje miejsca, środkowy klucz idzie do rodzica'), p('Wróć do: ', link('n-indeksy', 'Indeksy i plany zapytań'))) },
    { id: 'n-norm', tytul: 'Normalizacja w trzech krokach', ikona: '', folder: 'f-bazy', kolor: '#3d7fe0', doc: doc(p('1NF, 2NF i 3NF na przykładzie wypożyczalni rowerów. #bazy'), { type: 'orderedList', content: [li('Jedna wartość w jednej komórce'), li('Wszystko zależy od całego klucza'), li('Nic nie zależy od kolumny, która nie jest kluczem')] }, p('Zobacz też ', link('n-indeksy', 'Indeksy i plany zapytań'))) },
    { id: 'n-bezier', tytul: 'Krzywe Béziera', ikona: '✏️', folder: 'f-graf', doc: doc(p('Algorytm de Casteljau dzieli odcinki w stosunku t i powtarza to, aż zostanie jeden punkt.'), { type: 'blockMath', attrs: { latex: 'B(t) = \\sum_{i=0}^{n} \\binom{n}{i} (1-t)^{n-i} t^i P_i' } }, p('Punkt kontrolny :: punkt, który przyciąga krzywą, ale zwykle na niej nie leży'), p('#grafika')) },
    { id: 'n-zakupy', tytul: 'Zakupy na święta', ikona: '🛒', folder: 'f-dom', ulubiona: true, doc: doc(lz(zad(true, 'Barszcz i uszka'), zad(false, 'Karp ', termin(d(1))), zad(false, 'Mak, miód i bakalie ', termin(d(0))), zad(false, 'Papier do pakowania')), p('Reszta jest w notatce ', link('n-pierniki', 'Pierniki babci'))) },
    { id: 'n-pierniki', tytul: 'Pierniki babci', ikona: '🍪', folder: 'f-dom', okladka: 'gradient:5', papier: 'linie', czcionka: 'odreczna', doc: doc(h(2, 'Składniki'), ul('pół kilo mąki', '200 g miodu', 'łyżka przyprawy do piernika', '2 jajka i 100 g masła'), h(2, 'Jak zrobić'), p('Miód z masłem podgrzać i ostudzić. Zagnieść z resztą, zostawić na noc w lodówce.'), p('Piec 8 minut w 180 stopniach. Są miękkie, twardnieją dopiero potem.')) },
    { id: 'n-projekt', tytul: 'Aplikacja do podlewania roślin', ikona: '🪴', folder: 'f-pom', doc: doc(p('Telefon przypomina, którą roślinę podlać i ile. #projekt'), ramka('pomysl', 'Zdjęcie rośliny zamiast nazwy, wtedy nie trzeba pamiętać gatunku.'), lz(zad(false, 'Narysować pierwszy ekran ', termin(d(-2))), zad(false, 'Zapytać Olę o listę roślin'))) },
    { id: 'n-ksiazki', tytul: 'Książki na ferie', ikona: '📚', folder: null, kolor: '#9560d0', doc: doc(ul('Solaris', 'Lód', 'Bieguni'), p('#czytanie')) },
    { id: 'n-dzien', tytul: 'Dziennik', ikona: '📓', folder: null, dziennik: d(-1), doc: doc(p('Dobry dzień. Skończyłem sprawozdanie z grafiki i pierwszy raz od tygodnia poszedłem spać przed północą.')) },
  ];
  return { foldery, notatki };
};
