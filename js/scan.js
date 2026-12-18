/* Riconoscimento di un oggetto da una foto, tutto sul telefono (niente internet, niente servizi esterni).
   Idea: si confronta la parte di foto scelta con le icone del gioco già salvate nell'app.
   Per ogni icona e per la foto si calcola una "firma": la sagoma e i colori ridotti a una griglia
   12×12, presi solo dentro il contorno dell'oggetto. Poi si cercano le icone con la firma più simile,
   correggendo luce e colore (le foto della TV sono più scure o più calde delle icone). */
(function () {
  "use strict";
  const N = 12;                 // lato della griglia della firma
  const LATO_FOTO = 72;         // la parte di foto scelta si riduce a questo lato (pixel)
  const LATO_TOCCO = 96;        // le finestre intorno al dito si riducono a questo lato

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
    }))).then((r) => {
      const pronte = r.filter(Boolean);
      if (!pronte.length) throw new Error("nessuna icona");   // senza icone (per esempio senza internet) si riprova la volta dopo
      return (icone = pronte);
    });
  }

  const dist = (d, i, r, g, b) => Math.hypot(d[i] - r, d[i + 1] - g, d[i + 2] - b);

  // una parte della foto, ridotta perché il lato più lungo sia "lato" pixel.
  // Si riduce al massimo a metà per volta: ogni browser (anche quello dell'iPhone) dà lo stesso
  // risultato pulito; ridurre tutto in un colpo solo può fare "sfarfallare" le righe del pavimento.
  function leggi(sorgente, sx, sy, sw, sh, lato) {
    const s = lato / Math.max(sw, sh);
    const w = Math.max(8, Math.round(sw * s)), h = Math.max(8, Math.round(sh * s));
    let src = sorgente, x = sx, y = sy, cw = sw, ch = sh;
    while (cw > w * 2 || ch > h * 2) {
      const nw = Math.max(w, Math.round(cw / 2)), nh = Math.max(h, Math.round(ch / 2));
      const t = document.createElement("canvas");
      t.width = nw; t.height = nh;
      const g = t.getContext("2d");
      g.imageSmoothingQuality = "high";
      g.drawImage(src, x, y, cw, ch, 0, 0, nw, nh);
      libera(src, sorgente);
      src = t; x = 0; y = 0; cw = nw; ch = nh;
    }
    const tela = document.createElement("canvas");
    tela.width = w; tela.height = h;
    const ctx = tela.getContext("2d", { willReadFrequently: true });
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(src, x, y, cw, ch, 0, 0, w, h);
    libera(src, sorgente);
    const d = ctx.getImageData(0, 0, w, h).data;
    libera(tela);
    return { d, w, h, s };
  }
  // le tele di passaggio si svuotano subito: l'iPhone ha poca memoria per le tele e la libera tardi
  function libera(tela, tranne) {
    if (tela !== tranne && tela instanceof HTMLCanvasElement) { tela.width = 0; tela.height = 0; }
  }

  // i pixel del bordo (due righe e due colonne per lato)
  function bordo(w, h) {
    const b = [];
    for (let x = 0; x < w; x++) { b.push((0 * w + x) * 4, ((h - 1) * w + x) * 4, (1 * w + x) * 4, ((h - 2) * w + x) * 4); }
    for (let y = 0; y < h; y++) { b.push((y * w) * 4, (y * w + w - 1) * 4, (y * w + 1) * 4, (y * w + w - 2) * 4); }
    return b;
  }

  // sfondo = il colore più comune sul bordo; soglia = quanto un pixel deve esserne diverso per essere oggetto
  function sfondo(d, b) {
    const med = (k) => b.map((i) => d[i + k]).sort((x, y) => x - y)[b.length >> 1];
    const [r, g, b0] = [med(0), med(1), med(2)];
    const db = b.map((i) => dist(d, i, r, g, b0)).sort((x, y) => x - y);
    return { r, g, b: b0, soglia: Math.max(28, db[Math.floor(db.length * 0.8)] * 1.3) };
  }

  // pixel dell'oggetto (diversi dallo sfondo, ombra esclusa se richiesto) raccolti in pezzi uniti:
  // gruppo[pixel] = numero del pezzo (o -1), grand[pezzo] = quanti pixel ha
  function pezzi(d, w, h, sf, ombra) {
    return unisci(maschera(d, w, h, sf, ombra), w, h);
  }
  function maschera(d, w, h, sf, ombra) {
    const { r, g, b, soglia } = sf;
    const lumB = r + g + b + 1;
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
    return segna;
  }
  function unisci(segna, w, h) {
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
    return { gruppo, grand };
  }

  // firma della parte di foto scelta: lo sfondo è il colore più comune sul bordo del riquadro,
  // l'oggetto sono i pixel abbastanza diversi dallo sfondo
  function firmaFoto(sorgente, sx, sy, sw, sh) {
    const { d, w, h } = leggi(sorgente, sx, sy, sw, sh, LATO_FOTO);
    const sf = sfondo(d, bordo(w, h));
    // si provano più modi di separare l'oggetto dallo sfondo; per ogni icona conta il più somigliante.
    // L'ultimo tiene solo il pezzo più grande: così il prezzo del negozio dentro il riquadro non disturba
    const varianti = [separa(true), separa(false), separa(true, true)].filter(Boolean);
    if (!varianti.length) varianti.push(firma(d, w, h, () => true));
    return varianti;

    function separa(ombra, soloGrande) {
      // si tengono solo i pezzi grandi: i puntini sparsi del pavimento non sono l'oggetto
      const { gruppo, grand } = pezzi(d, w, h, sf, ombra);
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

  function confronta(pp, quanti) {
    return icone.map((x) => ({ v: x.v, d: Math.min(...pp.map((p) => distanza(p, x.f))) }))
      .sort((a, b) => a.d - b.d).slice(0, quanti || 6);
  }

  function cerca(sorgente, sx, sy, sw, sh, quanti) {
    return confronta(firmaFoto(sorgente, sx, sy, sw, sh), quanti);
  }

  // Oggetto toccato col dito: si guardano finestre quadrate sempre più grandi intorno al dito.
  // Lo sfondo "vero" è il colore dei bordi delle finestre più grandi (il pavimento): una finestra
  // piccola, tutta dentro l'oggetto, ha i bordi di un altro colore e si salta (altrimenti si
  // troverebbe solo un dettaglio, per esempio la croce sulla copertina della Bibbia).
  // Nella prima finestra buona si prende il pezzo sotto il dito; se non esce dalla finestra, è l'oggetto.
  // Le finestre si misurano sulla foto intera (anche se è ingrandita sullo schermo).
  // Restituisce il riquadro in pixel della foto, o null.
  const FINESTRE = [0.05, 0.07, 0.1, 0.14, 0.2, 0.28, 0.4, 0.56, 0.8];
  function trova(sorgente, px, py) {
    const W = sorgente.naturalWidth || sorgente.width, H = sorgente.naturalHeight || sorgente.height;
    const rif = Math.min(W, H);
    const fin = FINESTRE.map((q) => {
      const L = q * rif;
      const sx = Math.max(0, px - L / 2), sy = Math.max(0, py - L / 2);
      const ex = Math.min(W, px + L / 2), ey = Math.min(H, py + L / 2);
      if (ex - sx < 8 || ey - sy < 8) return null;
      const f = leggi(sorgente, sx, sy, ex - sx, ey - sy, LATO_TOCCO);
      f.sx = sx; f.sy = sy;
      f.libero = { l: sx > 0, t: sy > 0, r: ex < W, b: ey < H };   // lati dove la finestra non è tagliata dalla foto
      f.b = bordo(f.w, f.h);
      f.sf = sfondo(f.d, f.b);
      return f;
    }).filter(Boolean);
    if (!fin.length) return null;
    // colore del pavimento: dai bordi delle due finestre più grandi
    const camp = [];
    fin.slice(-2).forEach((f) => f.b.forEach((i) => camp.push(f.d[i], f.d[i + 1], f.d[i + 2])));
    const med = (k) => camp.filter((_, j) => j % 3 === k).sort((x, y) => x - y)[(camp.length / 3) >> 1];
    const pav = [med(0), med(1), med(2)];
    for (const f of fin) {
      const { w, h, sf } = f;
      if (Math.hypot(sf.r - pav[0], sf.g - pav[1], sf.b - pav[2]) > 45) continue;   // finestra dentro l'oggetto
      const r = pezzoToccato(pezzi(f.d, w, h, sf, true), w, h, (px - f.sx) * f.s, (py - f.sy) * f.s);
      if (!r) continue;
      // il pezzo esce dalla finestra: l'oggetto è più grande, si passa alla finestra dopo
      if ((r.x0 === 0 && f.libero.l) || (r.y0 === 0 && f.libero.t) || (r.x1 === w - 1 && f.libero.r) || (r.y1 === h - 1 && f.libero.b)) continue;
      return { x: f.sx + r.x0 / f.s, y: f.sy + r.y0 / f.s, w: (r.x1 - r.x0 + 1) / f.s, h: (r.y1 - r.y0 + 1) / f.s };
    }
    return null;
  }

  // il pezzo sotto il dito, come riquadro {x0, y0, x1, y1} in pixel della finestra (o null):
  // il più grande toccato (o appena accanto al dito), oppure che racchiude il punto toccato
  // (toccando una parte dell'oggetto del colore del pavimento si prende comunque l'oggetto intero)
  function pezzoToccato({ gruppo, grand }, w, h, tx, ty) {
    const n = grand.length;
    const x0 = new Int32Array(n).fill(w), y0 = new Int32Array(n).fill(h), x1 = new Int32Array(n).fill(-1), y1 = new Int32Array(n).fill(-1);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const id = gruppo[y * w + x];
      if (id < 0) continue;
      if (x < x0[id]) x0[id] = x; if (x > x1[id]) x1[id] = x; if (y < y0[id]) y0[id] = y; if (y > y1[id]) y1[id] = y;
    }
    const rag = Math.max(2, Math.max(w, h) * 0.06);
    let scelto = -1;
    const prova = (id) => { if (id >= 0 && grand[id] >= 6 && (scelto < 0 || grand[id] > grand[scelto])) scelto = id; };
    for (let y = Math.max(0, Math.floor(ty - rag)); y <= Math.min(h - 1, Math.ceil(ty + rag)); y++) {
      for (let x = Math.max(0, Math.floor(tx - rag)); x <= Math.min(w - 1, Math.ceil(tx + rag)); x++) {
        if ((x - tx) ** 2 + (y - ty) ** 2 <= rag * rag) prova(gruppo[y * w + x]);
      }
    }
    for (let id = 0; id < n; id++) if (x0[id] <= tx && tx <= x1[id] && y0[id] <= ty && ty <= y1[id]) prova(id);
    return scelto < 0 ? null : { x0: x0[scelto], y0: y0[scelto], x1: x1[scelto], y1: y1[scelto] };
  }

  // dopo il tocco: si confronta l'oggetto trovato con un po' di margine intorno (due margini diversi,
  // per ogni icona conta il più somigliante)
  function cercaTrovato(sorgente, r, quanti) {
    const W = sorgente.naturalWidth || sorgente.width, H = sorgente.naturalHeight || sorgente.height;
    const pp = [];
    [0.12, 0.3].forEach((m) => {
      const mx = r.w * m, my = r.h * m;
      const x = Math.max(0, r.x - mx), y = Math.max(0, r.y - my);
      pp.push(...firmaFoto(sorgente, x, y, Math.min(W, r.x + r.w + mx) - x, Math.min(H, r.y + r.h + my) - y));
    });
    return confronta(pp, quanti);
  }

  // Riquadro disegnato a mano: sul telefono l'oggetto è piccolo e il riquadro viene quasi sempre largo
  // (dentro finiscono anche il prezzo, il pavimento, un pezzo di Isaac). Dentro il riquadro si cerca
  // l'oggetto: il pezzo grande più vicino al centro che non tocca i bordi; il riquadro si stringe su di lui.
  // Restituisce { riq: riquadro stretto (o null se era già stretto), risultati }.
  function cercaRiquadro(sorgente, sx, sy, sw, sh, quanti) {
    const r = stringi(sorgente, sx, sy, sw, sh);
    // riquadro già stretto: si guarda con un po' di pavimento intorno (anche se il dito ha tagliato i bordi dell'oggetto)
    return { riq: r, risultati: cercaTrovato(sorgente, r || { x: sx, y: sy, w: sw, h: sh }, quanti) };
  }
  function stringi(sorgente, sx, sy, sw, sh) {
    const f = leggi(sorgente, sx, sy, sw, sh, LATO_TOCCO);
    const { w, h } = f;
    const { gruppo, grand } = pezzi(f.d, w, h, sfondo(f.d, bordo(w, h)), true);
    const n = grand.length;
    const x0 = new Int32Array(n).fill(w), y0 = new Int32Array(n).fill(h), x1 = new Int32Array(n).fill(-1), y1 = new Int32Array(n).fill(-1);
    const mx = new Float64Array(n), my = new Float64Array(n);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const id = gruppo[y * w + x];
      if (id < 0) continue;
      mx[id] += x; my[id] += y;
      if (x < x0[id]) x0[id] = x; if (x > x1[id]) x1[id] = x; if (y < y0[id]) y0[id] = y; if (y > y1[id]) y1[id] = y;
    }
    let scelto = -1, meglio = 0;
    for (let id = 0; id < n; id++) {
      if (grand[id] < Math.max(6, w * h * 0.01)) continue;
      const tocca = x0[id] === 0 || y0[id] === 0 || x1[id] === w - 1 || y1[id] === h - 1;
      const dc = Math.hypot(mx[id] / grand[id] / (w / 2) - 1, my[id] / grand[id] / (h / 2) - 1) / Math.SQRT2;   // 0 al centro, 1 nell'angolo
      const punti = grand[id] * (tocca ? 0.3 : 1) * (1 - 0.6 * dc);
      if (punti > meglio) { meglio = punti; scelto = id; }
    }
    if (scelto < 0) return null;
    const bw = x1[scelto] - x0[scelto] + 1, bh = y1[scelto] - y0[scelto] + 1;
    if (bw > w * 0.8 && bh > h * 0.8) return null;   // il riquadro era già stretto sull'oggetto
    return { x: sx + x0[scelto] / f.s, y: sy + y0[scelto] / f.s, w: bw / f.s, h: bh / f.s };
  }

  window.Scansione = { prepara, cerca, cercaRiquadro, trova, cercaTrovato, pronta: () => !!icone };
})();
