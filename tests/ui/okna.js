// Pierwsze uruchomienie i okienka w prawdziwej aplikacji: KAJET_TEST=tests/ui/okna.js (node tests/ui/uruchom.js <folder> okna)
const fs = require('node:fs');
const path = require('node:path');

module.exports = async ({ app, okno }) => {
  const dokad = process.env.KAJET_ZRZUTY;
  const w = okno.webContents;
  const bledy = [], wyniki = [];
  w.on('console-message', (_e, poziom, tekst, linia) => { if (poziom >= 3) bledy.push(`${tekst} (${linia})`); });
  const js = kod => w.executeJavaScript(`(async () => { ${kod} })()`, true);
  const czekaj = ms => new Promise(r => setTimeout(r, ms));
  const az = async (warunek, opis, ms = 9000) => { const k = Date.now() + ms; for (;;) { const v = await js(`return ${warunek}`); if (v) return v; if (Date.now() > k) throw new Error('nie doczekałem się: ' + opis); await czekaj(50); } };
  const zrzut = async n => { await czekaj(250); await w.capturePage(); await czekaj(150); fs.writeFileSync(path.join(dokad, n + '.png'), (await w.capturePage()).toPNG()); };
  const klikTekst = t => js(`const b = [...document.querySelectorAll('button')].filter(x => x.offsetParent && x.textContent.trim().startsWith(${JSON.stringify(t)})).pop(); if (!b) throw new Error('nie ma przycisku ' + ${JSON.stringify(t)}); b.click()`);
  const test = async (nazwa, fn) => { try { await fn(); wyniki.push([true, nazwa]); } catch (e) { wyniki.push([false, nazwa, e.message]); await zrzut('BLAD-okna-' + wyniki.length).catch(() => {}); } };
  const dane = async () => js('return (await kajet.start())');

  await test('powitanie i notatki startowe', async () => {
    await az('!!document.querySelector(".modal, [role=dialog]")', 'powitanie'); await zrzut('powitanie'); await klikTekst('Zaczynamy');
    await az('(await kajet.start()).notatki.length >= 3', 'notatki startowe'); await az('!document.querySelector("[role=dialog]")', 'zamknięcie');
    if (!(await dane()).ustawienia.powitany) throw new Error('powitanie pokaże się drugi raz');
    await js('[...document.querySelectorAll(".bok-guzik")].find(x => x.title === "Notatki").click()'); await az('document.querySelectorAll(".wpis").length >= 3', 'lista'); await js('document.querySelector(".wpis").click()'); await az('!!document.querySelector(".tresc > *")', 'treść'); await zrzut('startowa');
  });
  await test('skrót szybkiej notatki nie zabiera polskich liter', async () => { const s = (await dane()).ustawienia.skrot; if (/Alt\+[ACELNOSXZ]$/.test(s)) throw new Error('blokuje literę: ' + s); });
  await test('ustawienia: każda zakładka', async () => {
    await js('[...document.querySelectorAll(".bok-guzik")].find(x => x.title === "Ustawienia").click()'); await az('!!document.querySelector("[role=tab]")', 'zakładki');
    const n = await js('return document.querySelectorAll("[role=tab]").length');
    for (let i = 0; i < n; i++) { const nazwa = await js(`const t = document.querySelectorAll('[role=tab]')[${i}]; t.click(); return t.textContent.trim()`); await zrzut('ustawienia-' + i); if (!nazwa) throw new Error('zakładka bez nazwy'); }
    await js('document.querySelector("[role=dialog] .zamknij").click()');
  });
  await test('rysunek zapisuje się w notatce', async () => {
    await js('document.querySelector(".pasek button[title=Rysunek]").click()'); await az('!!document.querySelector("[role=dialog] canvas")', 'tablica'); await czekaj(300);
    const r = await js('const r = [...document.querySelectorAll("[role=dialog] canvas")].pop().getBoundingClientRect(); return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) }');
    w.sendInputEvent({ type: 'mouseDown', x: r.x - 120, y: r.y, button: 'left', clickCount: 1 });
    for (let i = 0; i <= 24; i++) { w.sendInputEvent({ type: 'mouseMove', x: r.x - 120 + i * 10, y: Math.round(r.y + Math.sin(i / 3) * 60), button: 'left', modifiers: ['leftButtonDown'] }); await czekaj(12); }
    w.sendInputEvent({ type: 'mouseUp', x: r.x + 120, y: r.y, button: 'left', clickCount: 1 }); await zrzut('rysunek');
    await js('const d = document.querySelector("[role=dialog]"); [...d.querySelectorAll("button.glowny")].pop().click()'); await az('document.querySelector(".tresc .obraz.rys img")?.naturalWidth > 0', 'rysunek w notatce'); await zrzut('rysunek-w-notatce');
  });
  await test('kopia zapasowa i przywrócenie nie gubi notatek', async () => {
    await czekaj(1200); const przed = (await dane()).notatki.length; await js('await kajet.kopie.zrob()'); const l = await js('return await kajet.kopie.lista()'); if (!l.length) throw new Error('brak kopii');
    await js('await kajet.notatka.usun((await kajet.start()).notatki[0].id)'); await js(`await kajet.kopie.przywroc(${JSON.stringify(l[0].plik)})`); await czekaj(800);
    const po = (await dane()).notatki.length; if (po !== przed) throw new Error(`było ${przed}, jest ${po}`);
  });
  fs.writeFileSync(path.join(dokad, `wynik-${process.env.KAJET_CZESC}.json`), JSON.stringify({ wyniki, bledy }, null, 1));
  app.exit(wyniki.every(x => x[0]) ? 0 : 1);
};
