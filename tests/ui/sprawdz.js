// Test w prawdziwym oknie: KAJET_TEST=tests/ui/sprawdz.js. Pisze, klika i sprawdza pliki na dysku.
// Zrzuty trafiają do KAJET_ZRZUTY, wynik do wynik.json w tym folderze.
const fs = require('node:fs');
const path = require('node:path');
const przyklad = require('./przyklad.js');

module.exports = async ({ app, okno }) => {
  const dokad = process.env.KAJET_ZRZUTY;
  const czesc = process.env.KAJET_CZESC || 'wszystko';
  fs.mkdirSync(dokad, { recursive: true });
  const w = okno.webContents;
  const bledy = [], wyniki = [];
  w.on('console-message', (_e, poziom, tekst, linia, zrodlo) => { if (poziom >= 3) bledy.push(`${tekst} (${path.basename(zrodlo || '')}:${linia})`); });
  const js = kod => w.executeJavaScript(`(async () => { ${kod} })()`, true);
  const czekaj = ms => new Promise(r => setTimeout(r, ms));
  const az = async (warunek, opis, ms = 5000) => { const k = Date.now() + ms; for (;;) { const v = await js(`return ${warunek}`); if (v) return v; if (Date.now() > k) throw new Error('nie doczekałem się: ' + opis); await czekaj(40); } };
  // pierwsza klatka ukrytego okna bywa nieaktualna, dlatego bierzemy drugą
  const zrzut = async n => { await czekaj(200); await w.capturePage(); await czekaj(150); fs.writeFileSync(path.join(dokad, n + '.png'), (await w.capturePage()).toPNG()); };
  const pisz = async t => { for (const z of t) { if (z === '\n') { klawisz('Enter'); } else { w.sendInputEvent({ type: 'char', keyCode: z }); } await czekaj(9); } };
  const klawisz = (keyCode, modifiers = []) => { w.sendInputEvent({ type: 'keyDown', keyCode, modifiers }); if (keyCode === 'Enter') w.sendInputEvent({ type: 'char', keyCode: '\u000d', modifiers }); w.sendInputEvent({ type: 'keyUp', keyCode, modifiers }); };
  const srodek = sel => js(`const e = ${sel.startsWith('(') ? sel : `document.querySelector(${JSON.stringify(sel)})`}; if (!e) return null; e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(); return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) }`);
  const klik = async (sel, opcje = {}) => { const s = await srodek(sel); if (!s) throw new Error('nie ma ' + sel); w.sendInputEvent({ type: 'mouseMove', ...s }); w.sendInputEvent({ type: 'mouseDown', ...s, button: 'left', clickCount: 1, ...opcje }); w.sendInputEvent({ type: 'mouseUp', ...s, button: 'left', clickCount: 1, ...opcje }); await czekaj(120); };
  const zTekstem = (sel, t) => `([...document.querySelectorAll(${JSON.stringify(sel)})].find(x => x.textContent.includes(${JSON.stringify(t)})))`;
  const test = async (nazwa, fn) => { try { await fn(); wyniki.push([true, nazwa]); } catch (e) { wyniki.push([false, nazwa, e.message]); await zrzut('BLAD-' + wyniki.length).catch(() => {}); } };
  const naDysku = async (fn, opis, ms = 6000) => { const k = Date.now() + ms; for (;;) { try { if (fn()) return; } catch { /* plik właśnie się podmienia */ } if (Date.now() > k) throw new Error('na dysku: ' + opis); await czekaj(60); } };
  const rowne = (a, b, opis = '') => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${opis} jest ${JSON.stringify(a)}, miało być ${JSON.stringify(b)}`); };

  try {
    const { foldery, notatki } = przyklad(new Date().toLocaleDateString('sv'));
    await az('!!document.querySelector(".uklad")', 'start');
    await js(`const s = await kajet.start(); await kajet.ustawienia.zapisz({ ...s.ustawienia, powitany: true, motyw: 'jasny', imie: 'Ola' });
      await kajet.foldery.zapisz(${JSON.stringify(foldery)}); let i = 0;
      for (const n of ${JSON.stringify(notatki)}) await kajet.notatka.zapisz({ okladka: '', tagi: [], przypieta: false, ulubiona: false, kolor: '', papier: '', czcionka: '', archiwum: false, usunieto: null, dziennik: null, przypomnienie: null, sejf: false, utworzono: Date.now() - (++i) * 36e5, ...n });`);
    const dane = (await js('return (await kajet.start()).folderDanych'));
    const plik = id => JSON.parse(fs.readFileSync(path.join(dane, 'notatki', id + '.json'), 'utf8'));
    const przeladuj = async () => { w.reload(); await czekaj(300); await az('!!document.querySelector(".uklad")', 'przeładowanie'); };
    await przeladuj();
    const ma = c => czesc === 'wszystko' || czesc === c;

    if (ma('edytor')) {
      let id;
      await test('nowa notatka: tytuł, tekst i nagłówek z klawiatury', async () => {
        await klik('.nowa'); await az('document.activeElement?.classList.contains("naglowek-tytul")', 'kursor w tytule');
        await pisz('Plan na Nowy Rok'); klawisz('Enter'); await czekaj(80);
        await pisz('Pierwsza linia.\n## '); await pisz('Cele\n');
        await az('!!document.querySelector(".tresc h2")', 'nagłówek');
      });
      await test('menu / wstawia listę zadań, a @ termin', async () => {
        await pisz('/zada'); await az('document.querySelectorAll(".podpowiedzi button").length === 1', 'podpowiedzi'); klawisz('Enter'); await czekaj(100);
        await pisz('Biegać @jutro'); await az('!!document.querySelector(".podpowiedzi")', 'daty'); klawisz('Enter'); await az('!!document.querySelector(".tresc .termin")', 'termin');
      });
      await test('# tag i [[ link do notatki', async () => {
        klawisz('Enter'); klawisz('Enter'); await czekaj(80); await pisz('Zobacz [[B-drz'); await az('!!document.querySelector(".podpowiedzi")', 'lista notatek'); klawisz('Enter'); await az('!!document.querySelector(".tresc .link-notatki")', 'link');
        await pisz('oraz #noworoczne '); await az('!!document.querySelector(".tag-w-tekscie")', 'tag');
      });
      await test('zapis na dysk zgadza się z tym, co widać', async () => {
        id = await js('return (await kajet.start()).notatki.sort((a, b) => b.utworzono - a.utworzono)[0].id');
        await naDysku(() => JSON.stringify(plik(id).doc).includes('noworoczne'), 'treść'); const p = plik(id); rowne(p.tytul, 'Plan na Nowy Rok', 'tytuł');
        rowne(p.doc.content.map(x => x.type).slice(0, 4), ['paragraph', 'heading', 'taskList', 'paragraph'], 'bloki');
        const m = await js(`return (await kajet.start()).notatki.find(n => n.id === ${JSON.stringify(id)})`);
        rowne([m.zadania.length, !!m.zadania[0].termin, m.linki, m.tagiTekst], [1, true, ['n-drzewa'], ['noworoczne']], 'pochodne');
        await zrzut('edytor-pisanie');
      });
      await test('pogrubienie, cofnij i ponów', async () => {
        await pisz('grube'); klawisz('Left', ['shift', 'control']); await czekaj(60); klawisz('B', ['control']); await az('!!document.querySelector(".tresc strong")', 'pogrubienie');
        klawisz('Z', ['control']); await az('!document.querySelector(".tresc strong")', 'cofnięcie'); klawisz('Y', ['control']); await az('!!document.querySelector(".tresc strong")', 'ponowienie');
      });
      await test('szybkie przejście do innej notatki nie gubi tekstu', async () => {
        klawisz('End'); await pisz(' OSTATNIE'); await klik(zTekstem('.wpis', 'Indeksy')); await naDysku(() => JSON.stringify(plik(id).doc).includes('OSTATNIE'), 'ostatnie słowo');
        await az('document.querySelector(".naglowek-tytul")?.value.startsWith("Indeksy")', 'druga notatka');
      });
      await test('bogata notatka: kod, wzór, tabela, okładka', async () => { rowne(await js('return [".kod", ".katex", ".tresc table", ".okladka-1", ".ramka", ".hljs-keyword"].map(s => !!document.querySelector(s))'), [true, true, true, true, true, true]); await zrzut('notatka'); });
      await test('odhaczenie zadania w edytorze', async () => { await klik('.tresc li[data-checked="false"] input'); await naDysku(() => plik('n-indeksy').doc.content.find(x => x.type === 'taskList').content[1].attrs.checked, 'odhaczenie'); rowne(plik('n-indeksy').doc.content.find(x => x.type === 'taskList').content.map(x => x.attrs.checked), [true, true, false]); });
      await test('znajdź bez ogonków i zamień', async () => {
        klawisz('F', ['control']); await az('!!document.querySelector(".szukajka input")', 'szukajka'); await pisz('wiersze'); rowne(await js('return document.querySelector(".szukajka input").value'), 'wiersze', 'pole szukajki'); await az('document.querySelectorAll(".traf").length === 1', 'trafienie');
        await zrzut('szukajka'); klawisz('Escape'); await az('!document.querySelector(".szukajka")', 'zamknięcie');
      });
      await test('uchwyt na marginesie otwiera menu bloku i przenosi', async () => {
        const s = await srodek('.tresc > p'); w.sendInputEvent({ type: 'mouseMove', x: s.x, y: s.y }); await az('!!document.querySelector(".uchwyt.widac")', 'uchwyt'); await klik('.uchwyt button:last-child'); await az('!!document.querySelector(".menu")', 'menu'); await zrzut('menu-bloku');
        await klik(zTekstem('.menu button', 'Przenieś niżej')); await az('document.querySelector(".tresc").firstElementChild.tagName === "H2"', 'przeniesienie'); klawisz('Z', ['control']); await az('document.querySelector(".tresc").firstElementChild.tagName === "P"', 'cofnięcie');
      });
      await test('panel: spis treści i powiązania', async () => { await klik('.notatka-gora button[title^="Spis"]'); await az('document.querySelectorAll(".spis button").length === 3', 'spis'); await zrzut('panel'); await klik(zTekstem('.panel .wybor button', 'Linki')); await az('document.querySelectorAll(".odsylacz").length >= 2', 'powiązania'); await klik('.notatka-gora button[title^="Spis"]'); });
      await test('odręczna notatka na liniach', async () => { await klik(zTekstem('.wpis', 'Pierniki')); await az('!!document.querySelector(".papier-linie[data-pismo=odreczna]")', 'papier'); await zrzut('linie'); });
      await test('skupienie i wyjście klawiszem Esc', async () => { klawisz('F9'); await az('!document.querySelector(".bok")', 'skupienie'); await zrzut('skupienie'); klawisz('Escape'); await az('!!document.querySelector(".bok")', 'wyjście'); });
      await test('wklejenie Markdowna robi z niego bloki', async () => {
        klawisz('N', ['control']); await czekaj(500); klawisz('Enter'); await czekaj(100);
        await js('const d = new DataTransfer(); d.setData("text/plain", "# Tytuł\\n\\n- [x] jedno\\n- [ ] drugie\\n\\n**grubo**"); document.querySelector(".tresc").dispatchEvent(new ClipboardEvent("paste", { clipboardData: d, bubbles: true, cancelable: true }))');
        await az('document.querySelectorAll(".tresc ul[data-type=taskList] > li").length === 2 && !!document.querySelector(".tresc h1") && !!document.querySelector(".tresc strong")', 'bloki');
      });
      await test('wklejony obraz trafia do załączników', async () => {
        await js('const c = Object.assign(document.createElement("canvas"), { width: 300, height: 120 }); const g = c.getContext("2d"); g.fillStyle = "#2743c4"; g.fillRect(0, 0, 300, 120); const b = await new Promise(r => c.toBlob(r)); const d = new DataTransfer(); d.items.add(new File([b], "zdjecie.png", { type: "image/png" })); document.querySelector(".tresc").dispatchEvent(new ClipboardEvent("paste", { clipboardData: d, bubbles: true, cancelable: true }))');
        await az('document.querySelector(".tresc .obraz img")?.naturalWidth === 300', 'obraz'); if (!fs.readdirSync(path.join(dane, 'zalaczniki')).some(f => f.endsWith('.png'))) throw new Error('nie ma pliku');
      });
    }

    if (ma('widoki')) {
      for (const [nr, n] of [[1, 'dzis'], [3, 'zadania'], [4, 'kalendarz'], [5, 'fiszki'], [6, 'mapa']]) {
        await test('widok: ' + n, async () => { klawisz(String(nr), ['control']); await az('!!document.querySelector(".widok h1, .widok canvas, .widok-tresc > *")', n); await czekaj(n === 'mapa' ? 2500 : 300); if (await js('return document.body.textContent.includes("Ten widok się wysypał")')) throw new Error('widok się wysypał'); await zrzut(n); });
      }
      await test('odhaczenie w widoku Zadania zmienia notatkę', async () => {
        klawisz('3', ['control']); await czekaj(300); await klik('(() => { const w = [...document.querySelectorAll(".widok-tresc *")].filter(x => x.textContent.includes("Karp") && x.querySelector("input[type=checkbox], [role=checkbox]")); return w[w.length - 1]?.querySelector("input[type=checkbox], [role=checkbox]"); })()'); await czekaj(500);
        rowne(plik('n-zakupy').doc.content[0].content[1].attrs.checked, true);
      });
      await test('paleta: szukanie bez ogonków otwiera notatkę', async () => { klawisz('K', ['control']); await az('!!document.querySelector(".modal input")', 'paleta'); await pisz('bezie'); await czekaj(250); await zrzut('paleta'); klawisz('Enter'); await az('document.querySelector(".naglowek-tytul")?.value === "Krzywe Béziera"', 'notatka'); });
      for (const typ of ['ustawienia', 'szablony']) await test('okno: ' + typ, async () => { if (typ === 'ustawienia') klawisz(',', ['control']); else klawisz('N', ['control', 'shift']); await az('!!document.querySelector(".modal")', typ); await zrzut(typ); klawisz('Escape'); await az('!document.querySelector(".modal")', 'zamknięcie'); });
      await test('kosz i cofnięcie', async () => { klawisz('2', ['control']); await czekaj(200); await klik(zTekstem('.wpis', 'Książki')); await czekaj(300); await js('document.querySelector(".wpis.wl").focus()'); klawisz('Delete'); await czekaj(300); if (!plik('n-ksiazki').usunieto) throw new Error('nie w koszu'); await klik(zTekstem('.toast button', 'Cofnij')); await czekaj(300); rowne(plik('n-ksiazki').usunieto, null); });
      await test('widok kart', async () => { await klik('.lista-gora button[title^="Pokaż jako"]'); await zrzut('karty'); await klik('.lista-gora button[title^="Pokaż jako"]'); });
    }

    if (ma('sejf')) {
      await test('sejf: założenie, szyfr na dysku, zamknięcie i złe hasło', async () => {
        await klik(zTekstem('.wpis', 'Aplikacja do podlewania')).catch(async () => { klawisz('2', ['control']); await czekaj(300); await klik(zTekstem('.wpis', 'Aplikacja do podlewania')); });
        await az('document.querySelector(".naglowek-tytul")?.value.startsWith("Aplikacja")', 'notatka'); await klik('.notatka-gora button[title="Więcej"]'); await klik(zTekstem('.menu button', 'Włóż do sejfu'));
        await az('document.querySelectorAll(".modal input").length === 2', 'okno hasła'); await pisz('tajnehaslo1'); await klik('.modal input:nth-of-type(2)'); await pisz('tajnehaslo1');
        rowne(await js('return [...document.querySelectorAll(".modal input")].map(x => x.value)'), ['tajnehaslo1', 'tajnehaslo1'], 'hasła w polach'); klawisz('Enter');
        await az('(await kajet.start()).notatki.find(n => n.id === "n-projekt").sejf', 'zaszyfrowanie', 9000);
        const surowe = fs.readFileSync(path.join(dane, 'notatki', 'n-projekt.json'), 'utf8'); if (/podlewania|rośli|Olę|tajnehaslo/.test(surowe)) throw new Error('tekst jawny na dysku');
        await js('await kajet.sejf.zamknij()'); await czekaj(300); rowne(await js('return (await kajet.start()).notatki.find(n => n.id === "n-projekt").zamkniete'), true, 'zamknięcie');
        await js('return 1'); klawisz('2', ['control']); await czekaj(250); await klik(zTekstem('.wpis', 'Zaszyfrowana')); await az('!!document.querySelector(".zamknieta input")', 'ekran hasła'); await zrzut('sejf');
        await klik('.zamknieta input'); await pisz('zlehaslo99'); klawisz('Enter'); await az('!!document.querySelector(".zamknieta .blad")', 'odmowa', 9000);
        await pisz('tajnehaslo1'); klawisz('Enter'); await az('document.querySelector(".naglowek-tytul")?.value.startsWith("Aplikacja")', 'otwarcie', 9000);
      });
      await test('pisanie w notatce z sejfu nadal szyfruje', async () => { await az('!!document.querySelector(".tresc > p")', 'treść'); await klik('.tresc > p'); klawisz('End'); await pisz(' SEKRETNE'); await czekaj(1300); const s = fs.readFileSync(path.join(dane, 'notatki', 'n-projekt.json'), 'utf8'); if (s.includes('SEKRETNE')) throw new Error('jawne'); if (!JSON.stringify(await js('return (await kajet.notatka.wczytaj("n-projekt")).doc')).includes('SEKRETNE')) throw new Error('nie zapisano'); });
    }

    if (ma('ciemny')) {
      await js('const s = await kajet.start(); await kajet.ustawienia.zapisz({ ...s.ustawienia, motyw: "ciemny" })'); await przeladuj();
      klawisz('2', ['control']); await czekaj(300); await test('ciemny motyw', async () => { await klik(zTekstem('.wpis', 'Indeksy')); await czekaj(500); await zrzut('ciemny-notatka'); klawisz('1', ['control']); await czekaj(300); await zrzut('ciemny-dzis'); klawisz('4', ['control']); await czekaj(300); await zrzut('ciemny-kalendarz'); });
      await test('najmniejsze okno', async () => { okno.setSize(760, 520); await czekaj(300); klawisz('2', ['control']); await czekaj(300); await zrzut('male'); const wyst = await js('return [...document.querySelectorAll("#kajet *")].filter(x => x.getBoundingClientRect().right > innerWidth + 1 && !x.closest(".kartka-przewijanie")).slice(0, 4).map(x => x.className || x.tagName)'); if (wyst.length) throw new Error('wystaje: ' + wyst.join(', ')); });
    }
  } catch (e) { wyniki.push([false, 'przebieg testu', e.stack]); }
  fs.writeFileSync(path.join(dokad, `wynik-${czesc}.json`), JSON.stringify({ wyniki, bledy }, null, 1));
  app.exit(wyniki.every(x => x[0]) ? 0 : 1);
};
