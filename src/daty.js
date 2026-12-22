// Daty kalendarzowe trzymamy jako 'RRRR-MM-DD' w czasie lokalnym, nigdy przez UTC.
export const MIESIACE = ['styczeń', 'luty', 'marzec', 'kwiecień', 'maj', 'czerwiec', 'lipiec', 'sierpień', 'wrzesień', 'październik', 'listopad', 'grudzień'];
export const MIESIACE_D = ['stycznia', 'lutego', 'marca', 'kwietnia', 'maja', 'czerwca', 'lipca', 'sierpnia', 'września', 'października', 'listopada', 'grudnia'];
export const DNI = ['niedziela', 'poniedziałek', 'wtorek', 'środa', 'czwartek', 'piątek', 'sobota'];
export const DNI_KR = ['nd', 'pn', 'wt', 'śr', 'cz', 'pt', 'sb'];

const dwa = n => String(n).padStart(2, '0');
export const iso = d => `${d.getFullYear()}-${dwa(d.getMonth() + 1)}-${dwa(d.getDate())}`;
export const zIso = s => { const [r, m, d] = s.split('-').map(Number); return new Date(r, m - 1, d); };
export const dzis = () => iso(new Date());
export const dodajDni = (s, n) => { const d = zIso(s); d.setDate(d.getDate() + n); return iso(d); };
export const roznica = s => Math.round((zIso(s) - zIso(dzis())) / 864e5);

export function dataSlownie(s, zDniem = false) {
  const d = zIso(s);
  const rok = d.getFullYear() === new Date().getFullYear() ? '' : ' ' + d.getFullYear();
  return (zDniem ? DNI[d.getDay()] + ', ' : '') + d.getDate() + ' ' + MIESIACE_D[d.getMonth()] + rok;
}

export function terminSlownie(s) {
  const r = roznica(s);
  if (r === 0) return 'dziś';
  if (r === 1) return 'jutro';
  if (r === -1) return 'wczoraj';
  if (r > 1 && r < 7) return DNI[zIso(s).getDay()];
  if (r < 0 && r > -7) return `${-r} dni temu`;
  return dataSlownie(s);
}

export const godzina = ms => { const d = new Date(ms); return dwa(d.getHours()) + ':' + dwa(d.getMinutes()); };

export function kiedy(ms) {
  const minut = Math.floor((Date.now() - ms) / 60000);
  if (minut < 1) return 'przed chwilą';
  if (minut < 60) return `${minut} min temu`;
  const dzien = iso(new Date(ms));
  const r = roznica(dzien);
  if (r === 0) return 'dziś, ' + godzina(ms);
  if (r === -1) return 'wczoraj, ' + godzina(ms);
  return dataSlownie(dzien);
}

export const odmiana = (n, jeden, kilka, wiele) => {
  if (n === 1) return jeden;
  const j = n % 10, d = n % 100;
  return j >= 2 && j <= 4 && (d < 12 || d > 14) ? kilka : wiele;
};
export const ile = (n, jeden, kilka, wiele) => `${n.toLocaleString('pl')} ${odmiana(n, jeden, kilka, wiele)}`;

const bez = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ł/g, 'l');
const SKROTY_DNI = [['niedz', 'nd'], ['pon', 'pn'], ['wt'], ['sr'], ['czw', 'cz'], ['pia', 'pt'], ['sob', 'sb']];

// „jutro”, „piątek”, „24.12”, „24 grudnia”, „za 3 dni” → propozycje dat
export function zgadnijDaty(tekst) {
  const q = bez(tekst.trim());
  const t = dzis();
  const w = [];
  const dodaj = (nazwa, data) => { if (!w.some(x => x.data === data)) w.push({ nazwa, data }); };
  if (!q || 'dzis'.startsWith(q) || q === 'dzisiaj') dodaj('Dziś', t);
  if (!q || 'jutro'.startsWith(q)) dodaj('Jutro', dodajDni(t, 1));
  if (!q || 'pojutrze'.startsWith(q)) dodaj('Pojutrze', dodajDni(t, 2));
  if (!q || 'za tydzien'.startsWith(q)) dodaj('Za tydzień', dodajDni(t, 7));
  if (q) SKROTY_DNI.forEach((skr, i) => {
    const pelna = bez(DNI[i]);
    if (pelna.startsWith(q) || skr.some(k => q === k)) {
      const r = (i - zIso(t).getDay() + 7) % 7 || 7;
      dodaj(DNI[i][0].toUpperCase() + DNI[i].slice(1), dodajDni(t, r));
    }
  });
  let m = q.match(/^za (\d{1,3})( dni| dzien| d)?$/);
  if (m) dodaj(`Za ${m[1]} dni`, dodajDni(t, +m[1]));
  m = q.match(/^(\d{1,2})[.\-/ ](\d{1,2}|[a-z]+)[.\-/ ]?(\d{4})?$/);
  if (m) {
    const mies = /^\d+$/.test(m[2]) ? +m[2] - 1 : MIESIACE_D.findIndex(x => bez(x).startsWith(m[2]));
    if (mies >= 0 && mies < 12) {
      const teraz = new Date();
      let d = new Date(m[3] ? +m[3] : teraz.getFullYear(), mies, +m[1]);
      if (d.getMonth() === mies) {
        if (!m[3] && iso(d) < t) d = new Date(teraz.getFullYear() + 1, mies, +m[1]);
        dodaj(dataSlownie(iso(d)), iso(d));
      }
    }
  }
  return w;
}
