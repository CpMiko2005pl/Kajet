import { Menu, app, clipboard, shell } from 'electron';
import { pokazOkno } from './okna.js';
import { wyslij } from './stan.js';

export function polecenie(nazwa) {
  pokazOkno();
  wyslij('polecenie', nazwa);
}

export function bezpiecznyLink(url) {
  try {
    const u = new URL(String(url));
    return ['http:', 'https:', 'mailto:'].includes(u.protocol) ? u.href : null;
  } catch {
    return null;
  }
}

export function menuKontekstowe(okno, p) {
  const wc = okno.webContents;
  const { canCut, canCopy, canPaste, canSelectAll } = p.editFlags;
  const link = bezpiecznyLink(p.linkURL);
  const grupy = [];

  if (p.isEditable && p.misspelledWord) {
    grupy.push([
      ...p.dictionarySuggestions.slice(0, 5).map((slowo) => ({ label: slowo, click: () => wc.replaceMisspelling(slowo) })),
      ...(p.dictionarySuggestions.length ? [] : [{ label: 'Brak podpowiedzi', enabled: false }]),
      { type: 'separator' },
      { label: 'Dodaj do słownika', click: () => wc.session.addWordToSpellCheckerDictionary(p.misspelledWord) },
    ]);
  }
  if (link) {
    grupy.push([
      { label: 'Otwórz link', click: () => shell.openExternal(link) },
      { label: 'Kopiuj adres linku', click: () => clipboard.writeText(link) },
    ]);
  }
  if (p.isEditable) {
    grupy.push([
      { label: 'Wytnij', accelerator: 'CmdOrCtrl+X', enabled: canCut, click: () => wc.cut() },
      { label: 'Kopiuj', accelerator: 'CmdOrCtrl+C', enabled: canCopy, click: () => wc.copy() },
      { label: 'Wklej', accelerator: 'CmdOrCtrl+V', enabled: canPaste, click: () => wc.paste() },
      { label: 'Wklej bez formatowania', accelerator: 'CmdOrCtrl+Shift+V', enabled: canPaste, click: () => wc.pasteAndMatchStyle() },
    ]);
    grupy.push([{ label: 'Zaznacz wszystko', accelerator: 'CmdOrCtrl+A', enabled: canSelectAll, click: () => wc.selectAll() }]);
  } else if (p.selectionText.trim()) {
    grupy.push([{ label: 'Kopiuj', accelerator: 'CmdOrCtrl+C', enabled: canCopy, click: () => wc.copy() }]);
  }

  if (!grupy.length) return;
  Menu.buildFromTemplate(grupy.flatMap((g, i) => (i ? [{ type: 'separator' }, ...g] : g))).popup({ window: okno });
}

/** Na Windows i Linuksie paska menu nie ma; na Macu bez niego nie działałyby nawet Cmd+C i Cmd+Q. */
export function ustawMenuAplikacji() {
  if (process.platform !== 'darwin') return Menu.setApplicationMenu(null);
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    {
      label: 'Kajet',
      submenu: [
        { role: 'about', label: 'O programie Kajet' },
        { type: 'separator' },
        { role: 'hide', label: 'Ukryj Kajet' },
        { role: 'hideOthers', label: 'Ukryj pozostałe' },
        { role: 'unhide', label: 'Pokaż wszystkie' },
        { type: 'separator' },
        { label: 'Zakończ Kajet', accelerator: 'Cmd+Q', click: () => app.quit() },
      ],
    },
    {
      label: 'Plik',
      submenu: [
        { label: 'Nowa notatka', click: () => polecenie('nowa') },
        { label: 'Dzisiejszy dziennik', click: () => polecenie('dziennik') },
        { type: 'separator' },
        { role: 'close', label: 'Zamknij okno' },
      ],
    },
    {
      label: 'Edycja',
      submenu: [
        { role: 'undo', label: 'Cofnij' },
        { role: 'redo', label: 'Ponów' },
        { type: 'separator' },
        { role: 'cut', label: 'Wytnij' },
        { role: 'copy', label: 'Kopiuj' },
        { role: 'paste', label: 'Wklej' },
        { role: 'pasteAndMatchStyle', label: 'Wklej bez formatowania' },
        { role: 'selectAll', label: 'Zaznacz wszystko' },
        { type: 'separator' },
        { label: 'Szukaj…', click: () => polecenie('szukaj') },
      ],
    },
    {
      label: 'Okno',
      submenu: [
        { role: 'minimize', label: 'Minimalizuj' },
        { role: 'zoom', label: 'Powiększ' },
        { role: 'togglefullscreen', label: 'Pełny ekran' },
      ],
    },
  ]));
}
