/* Riconoscimento di un oggetto da una foto, tutto sul telefono (niente internet, niente servizi esterni).
   Idea: si confronta la parte di foto scelta con le icone del gioco già salvate nell'app.
   Per ogni icona e per la foto si calcola una "firma": la sagoma e i colori ridotti a una griglia
   12×12, presi solo dentro il contorno dell'oggetto. Poi si cercano le icone con la firma più simile,
   correggendo luce e colore (le foto della TV sono più scure o più calde delle icone). */
(function () {
  "use strict";
  const N = 12;                 // lato della griglia della firma
  const LATO_FOTO = 72;         // la parte di foto scelta si riduce a questo lato (pixel)

  // firma da un'immagine: pixel RGBA + funzione che dice se un pixel fa parte dell'oggetto
  function firma(px, w, h, dentro) {
    let x0 = w, y0 = h, x1 = -1, y1 = -1;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (dentro(x, y)) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    }
    if (x1 < 0) return null;
    const bw = x1 - x0 + 1, bh = y1 - y0 + 1;
    // l'oggetto si centra in un quadrato (la forma allungata resta allungata)
    const lato = Math.max(bw, bh), ox = x0 - (lato - bw) / 2, oy = y0 - (lato - bh) / 2;
    const col = new Float32Array(N * N * 3), cov = new Float32Array(N * N), tot = new Float32Array(N * N);
    for (let y = Math.floor(oy); y < oy + lato; y++) for (let x = Math.floor(ox); x < ox + lato; x++) {
      const cx = Math.min(N - 1, Math.max(0, Math.floor((x - ox) / lato * N)));
      const cy = Math.min(N - 1, Math.max(0, Math.floor((y - oy) / lato * N)));
      const c = cy * N + cx;
      tot[c]++;
      if (x < 0 || y < 0 || x >= w || y >= h || !dentro(x, y)) continue;
      const i = (y * w + x) * 4;
      col[c * 3] += px[i]; col[c * 3 + 1] += px[i + 1]; col[c * 3 + 2] += px[i + 2];
      cov[c]++;
    }
    for (let c = 0; c < N * N; c++) {
      if (cov[c]) { col[c * 3] /= cov[c]; col[c * 3 + 1] /= cov[c]; col[c * 3 + 2] /= cov[c]; }
      cov[c] = tot[c] ? cov[c] / tot[c] : 0;
    }
    return { col, cov, asp: bw / bh };
  }

  // icone: si caricano una volta sola (dalla memoria del telefono) e se ne calcola la firma
  let icone = null;
  function prepara(voci, avanzamento) {
    if (icone) return Promise.resolve(icone);
    const tela = document.createElement("canvas");
    const ctx = tela.getContext("2d", { willReadFrequently: true });
    let fatte = 0;
    return Promise.all(voci.map((v) => new Promise((ok) => {
      const img = new Image();
      img.onload = () => {
        tela.width = img.naturalWidth; tela.height = img.naturalHeight;
        ctx.clearRect(0, 0, tela.width, tela.height);
        ctx.drawImage(img, 0, 0);
        const d = ctx.getImageData(0, 0, tela.width, tela.height).data;
        const f = firma(d, tela.width, tela.height, (x, y) => d[(y * tela.width + x) * 4 + 3] > 128);
        if (avanzamento) avanzamento(++fatte, voci.length);
        ok(f ? { v, f } : null);
      };
      img.onerror = () => { if (avanzamento) avanzamento(++fatte, voci.length); ok(null); };
      img.src = v.img;
    }))).then((r) => (icone = r.filter(Boolean)));
  }

  const dist = (d, i, r, g, b) => Math.hypot(d[i] - r, d[i + 1] - g, d[i + 2] - b);

  // firma della parte di foto scelta: lo sfondo è il colore più comune sul bordo del riquadro,
  // l'oggetto sono i pixel abbastanza diversi dallo sfondo
  function firmaFoto(sorgente, sx, sy, sw, sh) {
    const s = LATO_FOTO / Math.max(sw, sh);
    const w = Math.max(8, Math.round(sw * s)), h = Math.max(8, Math.round(sh * s));
    const tela = document.createElement("canvas");
    tela.width = w; tela.height = h;
    const ctx = tela.getContext("2d", { willReadFrequently: true });
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(sorgente, sx, sy, sw, sh, 0, 0, w, h);
    const d = ctx.getImageData(0, 0, w, h).data;
    const bordo = [];
    for (let x = 0; x < w; x++) { bordo.push((0 * w + x) * 4, ((h - 1) * w + x) * 4, (1 * w + x) * 4, ((h - 2) * w + x) * 4); }
    for (let y = 0; y < h; y++) { bordo.push((y * w) * 4, (y * w + w - 1) * 4, (y * w + 1) * 4, (y * w + w - 2) * 4); }
    const med = (k) => bordo.map((i) => d[i + k]).sort((a, b) => a - b)[bordo.length >> 1];
    const [r, g, b] = [med(0), med(1), med(2)];
    const db = bordo.map((i) => dist(d, i, r, g, b)).sort((a, b) => a - b);
    const soglia = Math.max(28, db[Math.floor(db.length * 0.8)] * 1.3);
    const lumB = r + g + b + 1;
    // si provano più modi di separare l'oggetto dallo sfondo; per ogni icona conta il più somigliante.
    // L'ultimo tiene solo il pezzo più grande: così il prezzo del negozio dentro il riquadro non disturba
    const varianti = [separa(true), separa(false), separa(true, true)].filter(Boolean);
    if (!varianti.length) varianti.push(firma(d, w, h, () => true));
    return varianti;

    function separa(ombra, soloGrande) {
    const segna = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if (dist(d, i, r, g, b) <= soglia) continue;
      // ombra: stesso colore dello sfondo ma più scuro (l'oggetto invece ha contorni quasi neri o colori diversi)
      const lum = d[i] + d[i + 1] + d[i + 2] + 1;
      if (ombra && lum < lumB * 0.95 && lum > lumB * 0.45) {
        const k = lum / lumB;
        if (Math.hypot(d[i] - r * k, d[i + 1] - g * k, d[i + 2] - b * k) < soglia * 0.4) continue;
      }
      segna[y * w + x] = 1;
    }
    // si tengono solo i pezzi grandi: i puntini sparsi del pavimento non sono l'oggetto
    const gruppo = new Int32Array(w * h).fill(-1), grand = [];
    for (let i0 = 0; i0 < w * h; i0++) {
      if (!segna[i0] || gruppo[i0] >= 0) continue;
      const id = grand.length, pila = [i0];
      gruppo[i0] = id; let n = 0;
      while (pila.length) {
        const i = pila.pop(); n++;
        const x = i % w, y = (i / w) | 0;
        for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, y > 0 ? i - w : -1, y < h - 1 ? i + w : -1]) {
          if (j >= 0 && segna[j] && gruppo[j] < 0) { gruppo[j] = id; pila.push(j); }
        }
      }
      grand.push(n);
    }
    const max = Math.max(0, ...grand);
    const piuGrande = grand.indexOf(max);
    const dentro = soloGrande ? (x, y) => gruppo[y * w + x] === piuGrande
      : (x, y) => { const id = gruppo[y * w + x]; return id >= 0 && grand[id] >= max * 0.15; };
    const f = firma(d, w, h, dentro);
    // separazione non riuscita (oggetto troppo piccolo): variante scartata
    const pieno = f ? f.cov.reduce((a, c) => a + c, 0) / (N * N) : 0;
    return pieno < 0.04 ? null : f;
    }
  }

  // quanto due firme si somigliano (più basso = più simile)
  function distanza(p, s) {
    let errCov = 0;
    for (let c = 0; c < N * N; c++) errCov += Math.abs(p.cov[c] - s.cov[c]);
    errCov /= N * N;
    // correzione di luce/colore: per ogni canale il fattore che avvicina di più l'icona alla foto
    const ps = [0, 0, 0], ss = [0, 0, 0];
    let comuni = 0;
    for (let c = 0; c < N * N; c++) {
      if (p.cov[c] < 0.3 || s.cov[c] < 0.3) continue;
      comuni++;
      for (let k = 0; k < 3; k++) { ps[k] += p.col[c * 3 + k] * s.col[c * 3 + k]; ss[k] += s.col[c * 3 + k] ** 2 + 1; }
    }
    if (comuni < 6) return 9;
    const gain = ps.map((x, k) => Math.min(2.2, Math.max(0.45, x / ss[k])));
    let errCol = 0;
    for (let c = 0; c < N * N; c++) {
      if (p.cov[c] < 0.3 || s.cov[c] < 0.3) continue;
      let e = 0;
      for (let k = 0; k < 3; k++) e += (p.col[c * 3 + k] - gain[k] * s.col[c * 3 + k]) ** 2;
      errCol += Math.sqrt(e) / 255;
    }
    errCol /= comuni;
    return errCol + 0.8 * errCov + 0.25 * Math.abs(Math.log(p.asp / s.asp));
  }

  function cerca(sorgente, sx, sy, sw, sh, quanti) {
    const pp = firmaFoto(sorgente, sx, sy, sw, sh);
    return icone.map((x) => ({ v: x.v, d: Math.min(...pp.map((p) => distanza(p, x.f))) }))
      .sort((a, b) => a.d - b.d).slice(0, quanti || 6);
  }

  window.Scansione = { prepara, cerca, pronta: () => !!icone };
})();
