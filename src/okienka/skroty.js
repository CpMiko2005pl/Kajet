// Skróty pokazywane w ustawieniach. Obsługa: app.jsx (skroty), edytor/dodatki.js i TipTap.
import { K } from '../stan.js';

const mac = K.platforma === 'darwin';
const NAZWY = mac ? { CommandOrControl: '⌘', Command: '⌘', Control: '⌃', Alt: '⌥', Shift: '⇧', Super: '⌘' } : { CommandOrControl: 'Ctrl', Control: 'Ctrl', Command: 'Win', Super: 'Win' };
const KLAWISZE = { Space: 'Spacja', Up: '↑', Down: '↓', Left: '←', Right: '→', Plus: '+' };
export const czesciSkrotu = s => (s || '').split('+').filter(Boolean).map(k => NAZWY[k] || KLAWISZE[k] || k);
export const skrotSlownie = s => czesciSkrotu(s).join(mac ? ' ' : '+');

const C = 'CommandOrControl+';
export const SKROTY = [
  ['Wszędzie w Kajecie', [
    [C + 'N', 'Nowa notatka'], [C + 'Shift+N', 'Nowa notatka z szablonu'], [C + 'D', 'Dzisiejszy dziennik'], [C + 'K', 'Szukaj notatek i poleceń'], [C + 'Shift+F', 'Szukaj na liście notatek'],
    [C + '1', 'Widok Dziś; dalej do 6: Notatki, Zadania, Kalendarz, Fiszki, Mapa'], ['Alt+Left', 'Poprzednio otwarta notatka'], ['Alt+Right', 'Następna notatka'], [C + '\\', 'Zwiń lub rozwiń pasek boczny'], [C + ',', 'Ustawienia'],
  ]],
  ['W notatce', [
    ['/', 'Lista bloków do wstawienia'], ['[[', 'Link do innej notatki'], ['@', 'Termin'], ['#', 'Tag'], ['::', 'Fiszka: pytanie :: odpowiedź'],
    [C + 'F', 'Znajdź i zamień'], ['Alt+Up', 'Przenieś blok wyżej'], ['Alt+Down', 'Przenieś blok niżej'], ['F9', 'Tryb skupienia'], [C + 'P', 'Drukuj'],
  ]],
  ['Formatowanie', [
    [C + 'B', 'Pogrubienie'], [C + 'I', 'Kursywa'], [C + 'U', 'Podkreślenie'], [C + 'Shift+S', 'Przekreślenie'], [C + 'E', 'Kod w tekście'], [C + 'Shift+H', 'Zakreślenie'], [C + 'Shift+K', 'Link do strony'],
    [C + 'Shift+7', 'Lista numerowana'], [C + 'Shift+8', 'Lista punktowana'], [C + 'Shift+9', 'Lista zadań'], [C + 'Shift+B', 'Cytat'], [C + 'Z', 'Cofnij'], [C + 'Y', 'Ponów'],
  ]],
];

/* ---------- nagrywanie skrótu ---------- */
// AltGr to w Windowsie Ctrl+Alt, więc globalny Ctrl+Alt+N zabrałby literę „ń” we wszystkich programach.
const LITERY = { A: 'ą', C: 'ć', E: 'ę', L: 'ł', N: 'ń', O: 'ó', S: 'ś', X: 'ź', Z: 'ż', U: '€' };
export function zabieraLitere(skrot) {
  if (K.platforma !== 'win32') return '';
  const cz = (skrot || '').split('+');
  return cz.includes('Alt') && (cz.includes('CommandOrControl') || cz.includes('Control')) ? LITERY[cz[cz.length - 1]] || '' : '';
}
const KODY = { Space: 'Space', ArrowUp: 'Up', ArrowDown: 'Down', ArrowLeft: 'Left', ArrowRight: 'Right', Home: 'Home', End: 'End', PageUp: 'PageUp', PageDown: 'PageDown', Insert: 'Insert', Backquote: '`', Minus: '-', Equal: '=', Comma: ',', Period: '.', Slash: '/', Semicolon: ';', Backslash: '\\' };
/* Zdarzenie klawiatury → { skrot } | { blad } | null (same modyfikatory). Liczy się e.code, bo e.key z AltGr daje „ń”. */
export function skrotZKlawiszy(e) {
  if (/^(Control|Shift|Alt|Meta|OS)/.test(e.code) || !e.code) return null;
  const klawisz = /^Key[A-Z]$/.test(e.code) ? e.code[3] : /^Digit\d$/.test(e.code) ? e.code[5] : /^F([1-9]|1\d|2[0-4])$/.test(e.code) ? e.code : KODY[e.code];
  if (!klawisz) return { blad: 'Tego klawisza nie da się użyć w skrócie.' };
  const m = [];
  if (mac ? e.metaKey : e.ctrlKey) m.push('CommandOrControl');
  if (mac && e.ctrlKey) m.push('Control');
  if (e.altKey) m.push('Alt');
  if (e.shiftKey) m.push('Shift');
  if (!mac && e.metaKey) m.push('Super');
  if (!m.length && !/^F\d+$/.test(klawisz) || (m.length === 1 && m[0] === 'Shift' && !/^F\d+$/.test(klawisz))) return { blad: `Dodaj ${mac ? '⌘, ⌃ lub ⌥' : 'Ctrl lub Alt'}, żeby skrót nie przeszkadzał w pisaniu.` };
  const skrot = [...m, klawisz].join('+');
  const litera = zabieraLitere(skrot);
  return litera ? { blad: `${skrotSlownie(skrot)} to na polskiej klawiaturze „${litera}”. Wybierz inny skrót.` } : { skrot };
}
