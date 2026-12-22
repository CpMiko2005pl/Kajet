// node tests/ui/uruchom.js [folder na zrzuty] [części…] — każda część ma własny pusty profil, więc mogą iść równolegle.
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const zrzuty = path.resolve(process.argv[2] || path.join(os.tmpdir(), 'kajet-zrzuty'));
const czesci = process.argv.length > 3 ? process.argv.slice(3) : ['edytor', 'widoki', 'sejf', 'ciemny', 'okna'];
const electron = require('electron');

const jedna = czesc => new Promise(ok => {
  const profil = fs.mkdtempSync(path.join(os.tmpdir(), 'kajet-test-'));
  const wynik = path.join(zrzuty, `wynik-${czesc}.json`);
  fs.rmSync(wynik, { force: true });
  const p = spawn(electron, [path.join(__dirname, '..', '..')], {
    env: { ...process.env, KAJET_DANE: profil, KAJET_TEST: path.join(__dirname, czesc === 'okna' ? 'okna.js' : 'sprawdz.js'), KAJET_ZRZUTY: zrzuty, KAJET_CZESC: czesc }, stdio: ['ignore', 'pipe', 'pipe'],
  });
  let log = '';
  p.stdout.on('data', d => { log += d; }); p.stderr.on('data', d => { log += d; });
  const limit = setTimeout(() => { log += '\nprzekroczony czas 75 s'; p.kill(); }, 75000);
  // proces Electrona potrafi wisieć jeszcze chwilę po zapisaniu wyniku, więc nie czekamy na niego bez końca
  const gotowe = setInterval(() => { if (fs.existsSync(wynik)) { clearInterval(gotowe); setTimeout(() => p.kill(), 1500); } }, 300);
  p.on('exit', kod => {
    clearTimeout(limit); clearInterval(gotowe);
    let w = null;
    try { w = JSON.parse(fs.readFileSync(wynik, 'utf8')); } catch { /* test nie doszedł do końca */ }
    console.log(`\n== ${czesc} (kod ${kod})`);
    if (!w) console.log('brak wyniku\n' + log.slice(-2500));
    else {
      for (const [dobrze, nazwa, opis] of w.wyniki) console.log(dobrze ? '  ok   ' : '  BŁĄD ', nazwa, opis || '');
      for (const b of new Set(w.bledy)) console.log('  konsola:', b.slice(0, 400));
    }
    try { fs.rmSync(profil, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* Windows bywa wolny przy zwalnianiu plików */ }
    ok(!!w && w.wyniki.every(x => x[0]));
  });
});
fs.mkdirSync(zrzuty, { recursive: true });
// dwa okna naraz: przy czterech słabszy komputer nie nadąża i testy padają na czasie
const kolejka = [...czesci], wyniki = [];
const pracownik = async () => { while (kolejka.length) wyniki.push(await jedna(kolejka.shift())); };
Promise.all([pracownik(), pracownik()]).then(() => process.exit(wyniki.every(Boolean) ? 0 : 1));
