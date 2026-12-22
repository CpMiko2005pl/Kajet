// Szablony nowych notatek i notatki powitalne, w ProseMirror JSON.
import { nowyId, ustawienia } from './stan.js';
import { dzis, dodajDni, zIso, dataSlownie, DNI } from './daty.js';
import { skrotSlownie } from './okienka/skroty.js';

const doc = (...content) => ({ type: 'doc', content });
const tekst = x => (Array.isArray(x) ? x : [x]).filter(y => y !== '' && y !== null && y !== undefined).map(y => (typeof y === 'string' ? { type: 'text', text: y } : y));
const p = (...x) => { const content = x.flatMap(tekst); return content.length ? { type: 'paragraph', content } : { type: 'paragraph' }; };
const h = (level, x) => ({ type: 'heading', attrs: { level }, content: tekst(x) });
const z = (typ, t) => ({ type: 'text', text: t, marks: [{ type: typ }] });
const b = t => z('bold', t), kod = t => z('code', t), zakresl = t => ({ type: 'text', text: t, marks: [{ type: 'highlight', attrs: { color: '#ffe56b' } }] });
const blokowo = x => (x?.type && x.type !== 'text' && x.type !== 'termin' && x.type !== 'linkNotatki' ? x : p(x));
const lista = (...x) => ({ type: 'bulletList', content: x.map(y => ({ type: 'listItem', content: [blokowo(y)] })) });
const numery = (...x) => ({ type: 'orderedList', attrs: { start: 1 }, content: x.map(y => ({ type: 'listItem', content: [blokowo(y)] })) });
const zadania = (...x) => ({ type: 'taskList', content: (x.length ? x : ['']).map(y => ({ type: 'taskItem', attrs: { checked: false }, content: [p(y)] })) });
const ramka = (rodzaj, ...content) => ({ type: 'ramka', attrs: { rodzaj }, content });
const linia = () => ({ type: 'horizontalRule' });
const zwijane = (tytul, ...content) => ({ type: 'details', attrs: { open: false }, content: [{ type: 'detailsSummary', content: tekst(tytul) }, { type: 'detailsContent', content }] });
const wzor = latex => ({ type: 'blockMath', attrs: { latex } });
const termin = data => ({ type: 'termin', attrs: { data } });
const link = n => ({ type: 'linkNotatki', attrs: { id: n.id, tytul: n.tytul } });
const tabela = (naglowki, wiersze, szer = []) => {
  const komorka = (type, x, i) => ({ type, attrs: { colspan: 1, rowspan: 1, colwidth: szer[i] ? [szer[i]] : null }, content: [].concat(x?.type || typeof x === 'string' ? blokowo(x) : x) });
  return { type: 'table', content: [{ type: 'tableRow', content: naglowki.map((x, i) => komorka('tableHeader', x, i)) }, ...wiersze.map(w => ({ type: 'tableRow', content: w.map((x, i) => komorka('tableCell', x, i)) }))] };
};
const zWielkiej = s => s[0].toUpperCase() + s.slice(1);
const dzisSlownie = () => dataSlownie(dzis());
// w weekend plan dotyczy już następnego tygodnia
const poniedzialek = () => { const t = dzis(), d = zIso(t).getDay(); return dodajDni(t, d === 0 ? 1 : d === 6 ? 2 : 1 - d); };

export const SZABLONY = [
  {
    id: 'wyklad', nazwa: 'Notatka z wykładu', opis: 'Temat, treść, pojęcia do nauki i rzeczy do sprawdzenia.', ikona: '🎓',
    tytul: () => `Wykład, ${dzisSlownie()}`,
    doc: () => doc(
      p(b('Przedmiot: ')), p(b('Prowadzi: ')),
      h(2, 'Najważniejsze'), lista(''),
      h(2, 'Notatki'), p(),
      h(2, 'Pojęcia'), p('Każda linia z dwoma dwukropkami zamieni się w fiszkę.'), p('pojęcie :: definicja'),
      h(2, 'Do sprawdzenia'), zadania('Czego nie rozumiem?', 'Co doczytać?'),
    ),
  },
  {
    id: 'cornell', nazwa: 'Metoda Cornella', opis: 'Hasła po lewej, notatki po prawej, na końcu podsumowanie.', ikona: '📐',
    tytul: () => `Temat, ${dzisSlownie()}`,
    doc: () => doc(
      tabela(['Hasła i pytania', 'Notatki'], [[[p(), p(), p()], [p(), p(), p()]], ['', ''], ['', '']], [200]),
      h(2, 'Podsumowanie'), p('Dwa lub trzy zdania własnymi słowami, najlepiej tego samego dnia.'), p(),
      zwijane('Jak z tego korzystać', numery('Na zajęciach pisz tylko w prawej kolumnie.', 'Po zajęciach dopisz po lewej hasła i pytania.', 'Zasłoń prawą kolumnę i odpowiedz na pytania z pamięci.')),
    ),
  },
  {
    id: 'spotkanie', nazwa: 'Spotkanie', opis: 'Uczestnicy, ustalenia i zadania z terminami.', ikona: '🤝',
    tytul: () => `Spotkanie, ${dzisSlownie()}`,
    doc: () => doc(
      p(b('Kiedy: '), termin(dzis())), p(b('Kto: ')), p(b('Cel: ')),
      h(2, 'Tematy'), numery(''),
      h(2, 'Ustalenia'), ramka('wazne', p()),
      h(2, 'Do zrobienia'), zadania(['Zadanie, osoba ', termin(dodajDni(dzis(), 7))]),
    ),
  },
  {
    id: 'zadania', nazwa: 'Lista zadań', opis: 'Prosta lista: na dziś, na później i czekające na innych.', ikona: '✅',
    tytul: () => `Do zrobienia, ${dzisSlownie()}`,
    doc: () => doc(h(2, 'Dziś'), zadania([termin(dzis()), ' ']), h(2, 'Później'), zadania(), h(2, 'Czekam na innych'), zadania()),
  },
  {
    id: 'projekt', nazwa: 'Projekt', opis: 'Cel, kamienie milowe, materiały i dziennik decyzji.', ikona: '🚀',
    tytul: () => 'Projekt: ',
    doc: () => doc(
      ramka('info', p(b('Cel: '), 'co ma być gotowe i po czym to poznam')),
      h(2, 'Etapy'), zadania(['Pierwszy etap ', termin(dodajDni(dzis(), 7))], ['Drugi etap ', termin(dodajDni(dzis(), 21))]),
      h(2, 'Najbliższe kroki'), zadania(),
      h(2, 'Materiały i linki'), lista(''),
      h(2, 'Decyzje'), tabela(['Data', 'Decyzja', 'Dlaczego'], [[p(termin(dzis())), '', ''], ['', '', '']], [130]),
    ),
  },
  {
    id: 'tydzien', nazwa: 'Plan tygodnia', opis: 'Siedem dni z datami i miejscem na trzy najważniejsze rzeczy.', ikona: '📅',
    tytul: () => `Tydzień od ${dataSlownie(poniedzialek())}`,
    doc: () => {
      const pon = poniedzialek();
      return doc(
        ramka('pomysl', p(b('Trzy najważniejsze rzeczy')), numery('', '', '')),
        ...Array.from({ length: 7 }, (_, i) => dodajDni(pon, i)).flatMap(d => [h(3, `${zWielkiej(DNI[zIso(d).getDay()])}, ${dataSlownie(d)}`), zadania()]),
        h(3, 'Na koniec tygodnia'), p('Co się udało, a co przechodzi dalej?'),
      );
    },
  },
  {
    id: 'dziennik', nazwa: 'Dziennik', opis: 'Kilka pytań, które pomagają zacząć pisać o dniu.', ikona: '📓',
    tytul: () => zWielkiej(dataSlownie(dzis(), true)),
    doc: () => doc(h(3, 'Co się dziś wydarzyło'), p(), h(3, 'Za co mogę podziękować'), lista(''), h(3, 'O czym myślę'), p(), h(3, 'Jutro'), zadania([termin(dodajDni(dzis(), 1)), ' '])),
  },
  {
    id: 'przepis', nazwa: 'Przepis', opis: 'Porcje i czas, składniki do odhaczenia, kroki po kolei.', ikona: '🍲',
    tytul: () => 'Przepis: ',
    doc: () => doc(
      tabela(['Porcje', 'Przygotowanie', 'Gotowanie'], [['4', '15 min', '30 min']]),
      h(2, 'Składniki'), zadania('', '', ''),
      h(2, 'Wykonanie'), numery('', ''),
      ramka('pomysl', p('Co następnym razem zrobić inaczej?')),
    ),
  },
  {
    id: 'ksiazka', nazwa: 'Książka', opis: 'O czym była, cytaty ze stronami i własne myśli.', ikona: '📖',
    tytul: () => 'Książka: ',
    doc: () => doc(
      p(b('Autor: ')), p(b('Zaczęta: '), termin(dzis())), p(b('Ocena: '), ' / 10'),
      h(2, 'O czym jest'), p(),
      h(2, 'Cytaty'), { type: 'blockquote', content: [p('Cytat (s. )')] },
      h(2, 'Co z niej biorę'), lista(''),
    ),
  },
  {
    id: 'fiszki', nazwa: 'Fiszki do nauki', opis: 'Linie z dwoma dwukropkami. Powtórki czekają w widoku Fiszki.', ikona: '🧠',
    tytul: () => 'Fiszki: ',
    doc: () => doc(
      ramka('info', p('Pisz po jednej fiszce w linii: przód, spacja, dwa dwukropki, spacja, tył. Usuń przykłady i dodaj swoje.')),
      p('stolica Portugalii :: Lizbona'), p('H₂O :: woda'), p('to borrow :: pożyczać od kogoś'),
    ),
  },
];

/** Trzy połączone notatki na start. Pierwsza jest tą, którą warto od razu otworzyć. */
export function startowe() {
  const start = { id: nowyId(), tytul: 'Zacznij tutaj', ikona: '👋' };
  const lekcja = { id: nowyId(), tytul: 'Fotosynteza (przykład z lekcji)', ikona: '🌱' };
  const wyjazd = { id: nowyId(), tytul: 'Weekend w górach (przykład planu)', ikona: '🏔️' };
  const t = dzis();
  const skrot = ustawienia.value.skrot;
  start.doc = doc(
    p('To zwykła notatka. Możesz w niej pisać, odhaczać zadania i na końcu ją usunąć.'),
    h(2, 'Wypróbuj po kolei'),
    zadania(
      ['Kliknij pod tą listą i wpisz ', kod('/'), '. Otworzy się lista bloków: nagłówki, tabele, rysunki, wzory i inne.'],
      ['Wpisz ', kod('[['), ', żeby połączyć notatki. Tak powstał ten link: ', link(lekcja)],
      ['Wpisz ', kod('@'), ' i wybierz dzień. Zadanie z terminem trafi do widoku Zadania i do kalendarza: ', termin(t)],
      ['Dopisz gdzieś ', kod('#tag'), '. Tagi zbierają się w pasku po lewej. Tu jest jeden: #start'],
      ['Naciśnij ', b(skrotSlownie('CommandOrControl+K')), ' i wpisz kawałek słowa. Znajdziesz notatki, foldery i polecenia.'],
      ...(skrot ? [['Naciśnij ', b(skrotSlownie(skrot)), ' w innym programie, gdy Kajet jest włączony. Pokaże się małe okno na szybką notatkę.']] : []),
    ),
    ramka('info', p(b('Gdzie są moje notatki?')), p('Tylko na tym komputerze, w zwykłym folderze. Znajdziesz go w ustawieniach, w zakładce Kopie i dane. Tam też zrobisz kopię zapasową.')),
    zwijane('Notatki, których nikt nie powinien przeczytać', p('W ustawieniach, w zakładce Sejf, ustawisz hasło. Potem z menu notatki wybierz „Włóż do sejfu”. Jej treść będzie zaszyfrowana. Hasła nie da się odzyskać, więc zapisz je w pewnym miejscu.')),
    p('Drugi przykład to plan wyjazdu: ', link(wyjazd)), p(),
  );
  lekcja.doc = doc(
    p('Biologia, notatka z lekcji. Wróć do: ', link(start), ' #biologia'),
    h(2, 'Na czym polega'),
    p('Roślina z wody i dwutlenku węgla składa ', zakresl('glukozę'), ', a tlen oddaje do powietrza. Energii dostarcza światło.'),
    wzor('6\\,CO_2 + 6\\,H_2O \\xrightarrow{\\text{światło}} C_6H_{12}O_6 + 6\\,O_2'),
    tabela(['Etap', 'Gdzie', 'Co powstaje'], [['Faza jasna', 'tylakoidy', 'ATP, NADPH i tlen'], ['Faza ciemna', 'stroma', 'cukier']]),
    h(2, 'Do zapamiętania'),
    p('Linie z dwoma dwukropkami to fiszki. Powtórzysz je w widoku Fiszki.'),
    p('chlorofil :: zielony barwnik, który pochłania światło'), p('gdzie zachodzi faza jasna? :: w tylakoidach chloroplastu'), p('co jest potrzebne do fotosyntezy? :: woda, dwutlenek węgla i światło'),
    zadania(['Powtórzyć przed kartkówką ', termin(dodajDni(t, 3))]),
  );
  wyjazd.doc = doc(
    p('Zadania z datami zobaczysz też w kalendarzu i w widoku Zadania. #wyjazdy'),
    h(2, 'Przed wyjazdem'),
    zadania(['Zarezerwować nocleg ', termin(dodajDni(t, 1))], ['Kupić bilety na pociąg ', termin(dodajDni(t, 4))], ['Sprawdzić prognozę i warunki na szlaku ', termin(dodajDni(t, 9))], 'Pożyczyć raczki'),
    h(2, 'Plan'),
    tabela(['Dzień', 'Trasa', 'Uwagi'], [['Sobota', 'dojazd i krótki spacer', 'zakupy na miejscu'], ['Niedziela', 'dłuższa wycieczka', 'wyjść przed ósmą']], [120]),
    ramka('uwaga', p('Zimą szybko robi się ciemno. Czołówka do plecaka.')),
    p('Jak zrobić taką tabelę, przeczytasz tu: ', link(start)),
  );
  const { imie } = ustawienia.value;
  if (imie) start.doc.content.unshift(p(`Cześć, ${imie}!`));
  return [start, lekcja, wyjazd];
}
