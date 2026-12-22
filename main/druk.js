// PDF, drukowanie i zamiana obrazów na PNG w ukrytym oknie. Strona idzie z pamięci przez kajet://druk,
// nie przez plik tymczasowy — inaczej notatka z sejfu trafiłaby jawnie na dysk.
import fs from 'node:fs/promises';
import path from 'node:path';
import { BrowserWindow, session } from 'electron';
import { BladKajet } from './bledy.js';
import { zlozHtml } from './eksport.js';
import { losowe } from './pliki.js';
import { odpowiedzZalacznik } from './protokol.js';
import { UI, stan } from './stan.js';

const strony = new Map();
let sesja;

function przygotujSesje() {
  if (sesja) return sesja;
  sesja = session.fromPartition('druk');
  sesja.protocol.handle('kajet', async (zadanie) => {
    const { host, pathname } = new URL(zadanie.url);
    if (host === 'zal') return odpowiedzZalacznik(stan.magazyn, zadanie);
    const nazwa = decodeURIComponent(pathname.slice(1));
    if (host === 'druk' && strony.has(nazwa)) {
      return new Response(strony.get(nazwa), { headers: { 'Content-Type': 'text/html; charset=utf-8', 'X-Content-Type-Options': 'nosniff' } });
    }
    if (host === 'druk' && /^[\w-][\w.-]*\.woff2$/.test(nazwa)) {
      const dane = await fs.readFile(path.join(UI, nazwa)).catch(() => null);
      if (dane) return new Response(dane, { headers: { 'Content-Type': 'font/woff2', 'Access-Control-Allow-Origin': '*' } });
    }
    return new Response(null, { status: 404 });
  });
  sesja.setPermissionRequestHandler((_wc, _co, odp) => odp(false));
  sesja.setPermissionCheckHandler(() => false);
  sesja.webRequest.onBeforeRequest((d, odp) => odp({ cancel: !/^(kajet|data|blob|devtools):/.test(d.url) && !(d.url.startsWith('https:') && d.resourceType === 'image') }));
  return sesja;
}

async function zeStrona(html, fn) {
  const nazwa = `${losowe(8)}.html`;
  strony.set(nazwa, html);
  const okno = new BrowserWindow({
    show: false, width: 900, height: 1200,
    webPreferences: { session: przygotujSesje(), sandbox: true, contextIsolation: true, nodeIntegration: false, spellcheck: false },
  });
  try {
    await okno.loadURL(`kajet://druk/${nazwa}`);
    return await fn(okno.webContents);
  } finally {
    strony.delete(nazwa);
    if (!okno.isDestroyed()) okno.destroy();
  }
}

async function stronaNotatki(notatka, fn) {
  const html = await zlozHtml(notatka, {
    csp: "default-src 'none'; img-src kajet: data: https:; font-src kajet: data:; style-src 'unsafe-inline'",
    zalacznik: async (nazwa) => `kajet://zal/${nazwa}`,
    czcionka: async (plik) => `kajet://druk/${plik}`,
  });
  return zeStrona(html, async (wc) => {
    await wc.executeJavaScript(`Promise.race([
      Promise.all([document.fonts.ready, ...[...document.images].map((i) => { i.loading = 'eager'; return i.decode().catch(() => {}); })]),
      new Promise((ok) => setTimeout(ok, 8000)),
    ]).then(() => true)`);
    return fn(wc);
  });
}

export function zrobPdf(notatka) {
  return stronaNotatki(notatka, (wc) =>
    wc.printToPDF({
      pageSize: 'A4',
      printBackground: true,
      displayHeaderFooter: true,
      headerTemplate: '<span></span>',
      footerTemplate: '<div style="width:100%;text-align:center;font:9px system-ui,sans-serif;color:#888"><span class="pageNumber"></span> / <span class="totalPages"></span></div>',
      margins: { top: 0.75, bottom: 0.8, left: 0.8, right: 0.8 },
      generateTaggedPDF: true,
    }));
}

/** Otwiera systemowe okno drukowania; false, gdy użytkownik zrezygnował. */
export function drukuj(notatka) {
  return stronaNotatki(notatka, (wc) =>
    new Promise((ok, blad) => {
      wc.print({ printBackground: true }, (udane, powod) => {
        if (udane) ok(true);
        else if (/cancel/i.test(powod ?? '')) ok(false);
        else blad(new BladKajet('Nie udało się wydrukować. Sprawdź, czy drukarka jest podłączona.'));
      });
    }));
}

/** webp, avif, svg… → PNG, bo Word rozumie tylko kilka formatów. */
export function naPng(nazwa) {
  const html = `<!DOCTYPE html><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src kajet:">`;
  return zeStrona(html, async (wc) => {
    const adres = await wc.executeJavaScript(`(async () => {
      const obraz = new Image();
      obraz.crossOrigin = 'anonymous';
      obraz.src = ${JSON.stringify(`kajet://zal/${nazwa}`)};
      await obraz.decode();
      const w = obraz.naturalWidth || 800, h = obraz.naturalHeight || 600, s = Math.min(1, 2400 / Math.max(w, h));
      const c = Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(w * s)), height: Math.max(1, Math.round(h * s)) });
      c.getContext('2d').drawImage(obraz, 0, 0, c.width, c.height);
      return c.toDataURL('image/png');
    })()`);
    return Buffer.from(adres.slice(adres.indexOf(',') + 1), 'base64');
  });
}
