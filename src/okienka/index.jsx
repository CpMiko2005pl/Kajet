import { okienko } from '../stan.js';
import { Pytanie } from '../skladniki.jsx';
import Rysunek from './rysunek.jsx';
import Wzor from './wzor.jsx';
import { Data, Przypomnienie } from './daty.jsx';
import Podglad from './podglad.jsx';
import Paleta from './paleta.jsx';
import Szablony from './szablony.jsx';
import Ustawienia from './ustawienia.jsx';
import Powitanie from './powitanie.jsx';

const OKNA = { pytanie: Pytanie, rysunek: Rysunek, wzor: Wzor, data: Data, przypomnienie: Przypomnienie, podglad: Podglad, paleta: Paleta, szablony: Szablony, ustawienia: Ustawienia, powitanie: Powitanie };
const klucze = new WeakMap();
let nr = 0;

export function Okienka() {
  const o = okienko.value;
  const Okno = o && OKNA[o.typ];
  if (!Okno) return null;
  if (!klucze.has(o)) klucze.set(o, ++nr); // każde otwarcie to świeże okno, nawet tego samego typu
  return <Okno o={o} key={klucze.get(o)} />;
}
