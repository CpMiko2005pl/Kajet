import { createReadStream } from 'node:fs';
import { Readable } from 'node:stream';

const TYPY = {
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', avif: 'image/avif',
  bmp: 'image/bmp', ico: 'image/x-icon', svg: 'image/svg+xml',
  webm: 'audio/webm', weba: 'audio/webm', ogg: 'audio/ogg', oga: 'audio/ogg', opus: 'audio/ogg', mp3: 'audio/mpeg',
  m4a: 'audio/mp4', aac: 'audio/aac', wav: 'audio/wav', flac: 'audio/flac', mp4: 'video/mp4',
  json: 'application/json', pdf: 'application/pdf', txt: 'text/plain; charset=utf-8', woff2: 'font/woff2',
};

// HTML i reszta nieznanych idą jako zwykłe bajty, żeby załącznik nigdy nie stał się stroną.
export const typTresci = (nazwa) => TYPY[nazwa.split('.').pop().toLowerCase()] ?? 'application/octet-stream';

/** 'bytes=0-99' → { od, doKad }; null = brak zakresu; undefined = zakres poza plikiem. */
export function zakres(naglowek, rozmiar) {
  const m = /^bytes=(\d*)-(\d*)$/.exec(naglowek?.trim() ?? '');
  if (!m || (!m[1] && !m[2])) return null;
  const od = m[1] ? Number(m[1]) : Math.max(0, rozmiar - Number(m[2]));
  const doKad = m[1] && m[2] ? Math.min(Number(m[2]), rozmiar - 1) : rozmiar - 1;
  return od > doKad || od >= rozmiar ? undefined : { od, doKad };
}

const odmowa = (status) => new Response(null, { status, headers: { 'X-Content-Type-Options': 'nosniff' } });

/** Obsługa kajet://zal/<plik>. */
export async function odpowiedzZalacznik(magazyn, zadanie) {
  let adres;
  try {
    adres = new URL(zadanie.url);
  } catch {
    return odmowa(400);
  }
  if (adres.host !== 'zal' || !['GET', 'HEAD'].includes(zadanie.method)) return odmowa(404);
  const z = await magazyn.znajdzZalacznik(`kajet://zal${adres.pathname}`);
  if (!z) return odmowa(404);

  const naglowki = {
    'Content-Type': typTresci(z.nazwa),
    'X-Content-Type-Options': 'nosniff',
    'Accept-Ranges': 'bytes',
    'Access-Control-Allow-Origin': '*',
    // SVG otwarte wprost nie może uruchamiać skryptów.
    'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox",
    'Cache-Control': z.bufor ? 'no-store' : 'private, max-age=3600',
  };
  const kawalek = zakres(zadanie.headers.get('range'), z.rozmiar);
  if (kawalek === undefined) return new Response(null, { status: 416, headers: { ...naglowki, 'Content-Range': `bytes */${z.rozmiar}` } });
  const { od, doKad } = kawalek ?? { od: 0, doKad: z.rozmiar - 1 };
  naglowki['Content-Length'] = String(doKad - od + 1);
  if (kawalek) naglowki['Content-Range'] = `bytes ${od}-${doKad}/${z.rozmiar}`;

  let tresc = null;
  if (zadanie.method === 'GET' && z.rozmiar) {
    tresc = z.bufor
      ? new Uint8Array(z.bufor.subarray(od, doKad + 1))
      : Readable.toWeb(createReadStream(z.sciezka, { start: od, end: doKad }));
  }
  return new Response(tresc, { status: kawalek ? 206 : 200, headers: naglowki });
}
