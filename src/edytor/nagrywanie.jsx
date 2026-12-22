import { signal } from '@preact/signals';
import { K, toast, sprobuj } from '../stan.js';
import { I } from '../ikony.jsx';
import { godzina, dataSlownie, dzis } from '../daty.js';

const stan = signal(null); // { sek, poziom }
let rec = null, kawalki = [], zegar, start = 0, cel = null, strumien = null, ctx = null;

export async function nagrywaj(editor) {
  if (stan.value) return toast('Nagrywanie już trwa');
  try { strumien = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }); } catch {
    return toast('Nie mam dostępu do mikrofonu. Sprawdź, czy jest podłączony i czy system pozwala aplikacjom go używać.', null, 8000);
  }
  cel = editor; kawalki = [];
  rec = new MediaRecorder(strumien, { mimeType: 'audio/webm;codecs=opus', audioBitsPerSecond: 48000 });
  rec.ondataavailable = e => { if (e.data.size) kawalki.push(e.data); };
  ctx = new AudioContext();
  const an = ctx.createAnalyser(); an.fftSize = 512;
  ctx.createMediaStreamSource(strumien).connect(an);
  const b = new Uint8Array(an.fftSize);
  start = Date.now();
  rec.start(1000);
  stan.value = { sek: 0, poziom: 0 };
  zegar = setInterval(() => {
    an.getByteTimeDomainData(b);
    stan.value = { sek: (Date.now() - start) / 1000, poziom: Math.min(1, Math.max(...b.map(x => Math.abs(x - 128))) / 60) };
  }, 100);
}

async function koniec(zapisz) {
  if (!rec) return;
  const r = rec, sek = (Date.now() - start) / 1000, e = cel;
  rec = null; clearInterval(zegar);
  await new Promise(ok => { r.onstop = ok; r.stop(); });
  strumien.getTracks().forEach(t => t.stop()); ctx.close();
  stan.value = null;
  if (!zapisz) return;
  const nazwa = `Nagranie ${dataSlownie(dzis())}, ${godzina(start)}`;
  const z = await sprobuj(async () => K.zalacznik.dodaj({ nazwa: 'nagranie.webm', dane: await new Blob(kawalki).arrayBuffer() }), 'Nie zapisano nagrania');
  if (!z) return;
  if (e.isDestroyed) return toast('Notatka została zamknięta, więc nagranie nie zostało wstawione', null, 8000);
  e.chain().focus().insertContent({ type: 'nagranie', attrs: { src: z.src, nazwa, czas: Math.round(sek) } }).run();
}
// Zmiana notatki w trakcie nagrywania: najpierw dokończ nagranie w starej.
export const dokonczNagranie = e => (rec && cel === e ? koniec(true) : null);

export function PasekNagrywania() {
  const s = stan.value;
  if (!s) return null;
  return (
    <div class="nagrywanie" role="status">
      <span class="nagrywanie-kropka" style={{ transform: `scale(${1 + s.poziom})` }} />
      <b>Nagrywam {Math.floor(s.sek / 60)}:{String(Math.floor(s.sek % 60)).padStart(2, '0')}</b>
      <button type="button" class="przycisk" onClick={() => koniec(false)}>Odrzuć</button>
      <button type="button" class="przycisk glowny" onClick={() => koniec(true)}><I n="check" s={16} /> Wstaw do notatki</button>
    </div>
  );
}
