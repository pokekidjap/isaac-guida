/* Riconoscimento di un oggetto da una foto, tutto sul telefono (niente internet, niente servizi esterni).
   Idea: ogni icona del gioco si "appoggia" sulla foto in tante posizioni e grandezze, correggendo luce e
   colore (le foto della TV sono più scure o più calde delle icone). Vince l'icona che spiega meglio quello
   che si vede sopra il pavimento. Prima una ricerca veloce su una foto molto ridotta, poi una precisa. */
(function () {
  "use strict";
  const LATO_TOCCO = 96;        // le finestre intorno al dito si riducono a questo lato

  // icone: si caricano una volta sola (dalla memoria del telefono) e se ne tengono i pixel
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
        const t = modello(d, tela.width, tela.height);
        if (avanzamento) avanzamento(++fatte, voci.length);
        ok(t ? { v, t } : null);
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
    let scelto = null;
    for (const f of fin) {
      const { w, h, sf } = f;
      if (Math.hypot(sf.r - pav[0], sf.g - pav[1], sf.b - pav[2]) > 45) continue;   // finestra dentro l'oggetto
      const r = pezzoToccato(pezzi(f.d, w, h, sf, true), w, h, (px - f.sx) * f.s, (py - f.sy) * f.s);
      if (!r) continue;
      // il pezzo esce dalla finestra: l'oggetto è più grande, si passa alla finestra dopo
      if ((r.x0 === 0 && f.libero.l) || (r.y0 === 0 && f.libero.t) || (r.x1 === w - 1 && f.libero.r) || (r.y1 === h - 1 && f.libero.b)) continue;
      const q = { x: f.sx + r.x0 / f.s, y: f.sy + r.y0 / f.s, w: (r.x1 - r.x0 + 1) / f.s, h: (r.y1 - r.y0 + 1) / f.s };
      // se la finestra dopo vede un pezzo molto più grande, il primo era solo un dettaglio (un occhio, una croce)
      if (!scelto || Math.max(q.w, q.h) > Math.max(scelto.w, scelto.h) * 1.6) scelto = q;
    }
    return scelto;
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

  // ---------- sovrapposizione: ogni icona si "appoggia" sulla foto in tante posizioni e grandezze ----------
  // Non serve ritagliare l'oggetto (che nella foto è attaccato al piedistallo o vicino al prezzo): vince
  // l'icona che spiega meglio i pixel diversi dal pavimento, dopo aver corretto luce e colori.
  const GROSSO = 24, FINE = 80;   // lato della foto ridotta nella ricerca veloce e in quella precisa
  const CANDIDATI = 60, POSTI = 4;           // quante icone passano dalla ricerca veloce a quella precisa

  // l'icona senza i bordi vuoti: colori già moltiplicati per l'opacità
  function modello(d, w, h) {
    let x0 = w, y0 = h, x1 = -1, y1 = -1;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3] > 128) {
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
    if (x1 < 0) return null;
    const bw = x1 - x0 + 1, bh = y1 - y0 + 1, p = new Float32Array(bw * bh * 4);
    for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) {
      const i = ((y + y0) * w + x + x0) * 4, j = (y * bw + x) * 4, a = d[i + 3] / 255;
      p[j] = d[i] * a; p[j + 1] = d[i + 1] * a; p[j + 2] = d[i + 2] * a; p[j + 3] = a;
    }
    return { p, w: bw, h: bh, pronte: new Map() };
  }

  // l'icona ridotta (media delle aree) perché il lato lungo sia L pixel; solo i pixel che contano, in fila
  function ridotta(t, L) {
    const gia = t.pronte.get(L);
    if (gia) return gia;
    const s = L / Math.max(t.w, t.h), w = Math.ceil(t.w * s), h = Math.ceil(t.h * s);
    const somma = new Float32Array(w * h * 4);
    const S = 4;   // ogni pixel dell'icona vale S×S puntini
    for (let y = 0; y < t.h * S; y++) for (let x = 0; x < t.w * S; x++) {
      const i = (((y / S) | 0) * t.w + ((x / S) | 0)) * 4;
      const j = (Math.min(h - 1, ((y + 0.5) / S * s) | 0) * w + Math.min(w - 1, ((x + 0.5) / S * s) | 0)) * 4;
      for (let k = 0; k < 4; k++) somma[j + k] += t.p[i + k];
    }
    const area = S * S / (s * s), xs = [], ys = [], al = [], col = [];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const j = (y * w + x) * 4, a = somma[j + 3] / area;
      if (a < 0.15) continue;
      xs.push(x); ys.push(y); al.push(Math.min(1, a));
      for (let k = 0; k < 3; k++) col.push(somma[j + k] / somma[j + 3]);
    }
    const r = { w, h, n: xs.length, xs: Int16Array.from(xs), ys: Int16Array.from(ys), a: Float32Array.from(al), c: Float32Array.from(col) };
    t.pronte.set(L, r);
    return r;
  }

  // colore del pavimento e suo disturbo: si leggono in una cornice che va un po' fuori dal riquadro, così
  // funziona anche se il riquadro è strettissimo. Sopra e ai lati: sotto ci sono spesso il piedistallo o il prezzo
  function pavimento(sorgente, r) {
    const W = sorgente.naturalWidth || sorgente.width, H = sorgente.naturalHeight || sorgente.height;
    const m = Math.max(r.w, r.h) * 0.15;
    const x = Math.max(0, r.x - m), y = Math.max(0, r.y - m);
    const { d, w, h } = leggi(sorgente, x, y, Math.min(W, r.x + r.w + m) - x, Math.min(H, r.y + r.h + m) - y, 48);
    const b = [], sp = 4;
    for (let v = 0; v < h * 0.6; v++) for (let u = 0; u < w; u++) if (v < sp || u < sp || u >= w - sp) b.push((v * w + u) * 4);
    const med = (k) => b.map((i) => d[i + k]).sort((p, q) => p - q)[b.length >> 1];
    const pav = [med(0), med(1), med(2)];
    const db = b.map((i) => dist(d, i, ...pav)).sort((p, q) => p - q);
    return { pav, rumore: db[Math.floor(db.length * 0.7)] * 1.3 };
  }

  // il pezzo di foto pronto per il confronto: pixel, colore del pavimento, quanto ogni pixel ne è diverso
  function scena(sorgente, r, lato, fondo) {
    const { d, w, h, s } = leggi(sorgente, r.x, r.y, r.w, r.h, lato);
    const pav = fondo.pav;
    const p = new Float32Array(w * h * 3), div = new Float32Array(w * h);
    for (let i = 0; i < w * h; i++) {
      for (let k = 0; k < 3; k++) p[i * 3 + k] = d[i * 4 + k];
      div[i] = Math.hypot(d[i * 4] - pav[0], d[i * 4 + 1] - pav[1], d[i * 4 + 2] - pav[2]);
    }
    const ord = Array.from(div).sort((x, y) => x - y);
    const tetto = Math.max(30, ord[Math.floor(ord.length * 0.92)] * 0.8);
    for (let i = 0; i < div.length; i++) div[i] = Math.min(tetto, div[i]);
    // disturbo del pavimento (macchie, righe dello schermo): non conta come "qualcosa di scoperto"
    const rumore = Math.min(tetto * 0.5, fondo.rumore);
    const netto = div.map((x) => Math.max(0, x - rumore));
    // somme cumulate di "netto": per sapere subito quanto c'è in un rettangolo
    const som = new Float64Array((w + 1) * (h + 1));
    for (let y = 0; y < h; y++) for (let x = 0, riga = 0; x < w; x++) {
      riga += netto[y * w + x];
      som[(y + 1) * (w + 1) + x + 1] = som[y * (w + 1) + x + 1] + riga;
    }
    return { p, div, netto, som, w, h, s, pav, tetto };
  }

  // quanto l'icona, messa in (ox, oy), spiega la foto: più alto = meglio.
  // Colore della foto = colore dell'icona × g + o, con g e o quasi uguali per rosso, verde e blu
  const PG = 2500, PO = 0.5;
  function spiega(sc, m, ox, oy) {
    const { p, div, netto, w, pav, tetto } = sc, { n, xs, ys, a, c } = m;
    let N1 = 0, sr = 0, sg = 0, sb = 0, rr = 0, gg = 0, bb = 0, qr = 0, qg = 0, qb = 0, xr = 0, xg = 0, xb = 0;
    for (let i = 0, t = 0; i < n; i++, t += 3) {
      if (a[i] < 0.6) continue;
      const j = ((ys[i] + oy) * w + xs[i] + ox) * 3; N1++;
      const r = c[t], g = c[t + 1], b = c[t + 2], u = p[j], v = p[j + 1], z = p[j + 2];
      sr += r; sg += g; sb += b; rr += r * r; gg += g * g; bb += b * b;
      qr += u; qg += v; qb += z; xr += r * u; xg += g * v; xb += b * z;
    }
    if (N1 < 5) return -1e9;
    // stima comune ai tre colori, tirata verso valori normali
    const S1 = sr + sg + sb, Q1 = qr + qg + qb, NN = N1 * 3, l0 = NN * 400;
    let g0 = (xr + xg + xb + l0 * 0.8 - S1 * Q1 / NN) / (rr + gg + bb + l0 - S1 * S1 / NN);
    g0 = Math.min(1.8, Math.max(0.3, g0));
    const o0 = (Q1 - g0 * S1) / NN, D = N1 * (1 + PO);
    const stima = (s2, s1, x, q) => { const E = x + N1 * PG * g0, F = q + N1 * PO * o0; return Math.max(0.2, (E * D - s1 * F) / ((s2 + N1 * PG) * D - s1 * s1)); };
    const gr = stima(rr, sr, xr, qr), gv = stima(gg, sg, xg, qg), gb = stima(bb, sb, xb, qb);
    const or = (qr + N1 * PO * o0 - sr * gr) / D, ov = (qg + N1 * PO * o0 - sg * gv) / D, ob = (qb + N1 * PO * o0 - sb * gb) / D;
    const mr = qr / N1, mg = qg / N1, mb = qb / N1;
    let tot = 0, dett = 0, base = 0, coperto = 0;
    for (let i = 0, t = 0; i < n; i++, t += 3) {
      const q = (ys[i] + oy) * w + xs[i] + ox, j = q * 3, al = a[i], be = 1 - al;
      const u = al * (gr * c[t] + or) + be * pav[0] - p[j], v = al * (gv * c[t + 1] + ov) + be * pav[1] - p[j + 1], z = al * (gb * c[t + 2] + ob) + be * pav[2] - p[j + 2];
      const e = Math.min(tetto, Math.sqrt(u * u + v * v + z * z));
      const u1 = al * mr + be * pav[0] - p[j], v1 = al * mg + be * pav[1] - p[j + 1], z1 = al * mb + be * pav[2] - p[j + 2];
      tot += div[q] - e; base += div[q]; coperto += netto[q];
      dett += Math.min(tetto, Math.sqrt(u1 * u1 + v1 * v1 + z1 * z1)) - e;
    }
    // quello che resta scoperto accanto e sopra l'icona: nel gioco sotto l'oggetto ci sono il piedistallo
    // o il prezzo, sopra niente. Se sopra avanza qualcosa, l'icona è appoggiata nel posto sbagliato
    const W1 = w + 1, giu = (oy + m.h) * W1;
    const resto = Math.max(0, sc.som[giu + ox + m.w] - sc.som[giu + ox] - coperto);
    const v = tot + dett - 0.6 * resto, area = tetto * w * sc.h;
    return v <= 0 ? v / area : v / area / Math.pow((base + 0.02 * area) / area, 0.45);
  }

  // ricerca veloce: per ogni icona il posto e la grandezza migliori dentro il riquadro r.
  // gradi = grandezze da provare (parte del riquadro), gioco = quanto il centro può spostarsi
  function veloce(g, r, gradi, gioco, quante) {
    const lung = Math.max(g.w, g.h), prime = [];
    for (const x of icone) {
      let p = -1e9, m = null, X = 0, Y = 0;
      for (const q of gradi) {
        const k = ridotta(x.t, Math.round(lung * q));
        if (k.w > g.w || k.h > g.h) continue;
        const cx = (g.w - k.w) / 2, cy = (g.h - k.h) / 2;
        const ax = Math.max(0, Math.round(cx - g.w * gioco)), bx = Math.min(g.w - k.w, Math.round(cx + g.w * gioco));
        const ay = Math.max(0, Math.round(cy - g.h * gioco * 1.25)), by = Math.min(g.h - k.h, Math.round(cy + g.h * gioco));
        for (let oy = ay; oy <= by; oy += 2) for (let ox = ax; ox <= bx; ox += 2) {
          const v = spiega(g, k, ox, oy);
          if (v > p) { p = v; m = k; X = ox; Y = oy; }
        }
      }
      if (!m) continue;
      const X0 = X, Y0 = Y;   // aggiustamento di un pixel intorno al punto migliore
      for (let oy = Math.max(0, Y0 - 1); oy <= Math.min(g.h - m.h, Y0 + 1); oy++) for (let ox = Math.max(0, X0 - 1); ox <= Math.min(g.w - m.w, X0 + 1); ox++) {
        const v = spiega(g, m, ox, oy);
        if (v > p) { p = v; X = ox; Y = oy; }
      }
      prime.push({ x, p, riq: { x: r.x + X / g.s, y: r.y + Y / g.s, w: m.w / g.s, h: m.h / g.s } });
    }
    return prime.sort((a, b) => b.p - a.p).slice(0, quante);
  }

  // ricerca precisa: si parte dal posto trovato e ci si sposta finché migliora
  function precisa(f, r, c) {
    const LF = Math.max(f.w, f.h), q = c.riq;
    const cx = (q.x + q.w / 2 - r.x) * f.s, cy = (q.y + q.h / 2 - r.y) * f.s, L0 = Math.round(Math.max(q.w, q.h) * f.s);
    const prova = (L, x, y) => {
      if (L < 8 || L > LF) return null;
      const m = ridotta(c.x.t, L), ox = Math.round(x - m.w / 2), oy = Math.round(y - m.h / 2);
      if (ox < 0 || oy < 0 || ox + m.w > f.w || oy + m.h > f.h) return null;
      return { p: spiega(f, m, ox, oy), L, x, y, ox, oy, w: m.w, h: m.h };
    };
    let b = null;
    for (const dl of [-3, 0, 3]) {
      let k = prova(L0 + dl, cx, cy);
      if (!k) continue;
      for (let passo = 2; passo >= 1; passo--) for (let giro = 0; giro < 6; giro++) {
        let m = k;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const z = prova(k.L, k.x + dx * passo, k.y + dy * passo);
          if (z && z.p > m.p) m = z;
        }
        if (m === k) break;
        k = m;
      }
      if (!b || k.p > b.p) b = k;
    }
    if (!b) return null;
    for (const dl of [-1, 1]) { const z = prova(b.L + dl, b.x, b.y); if (z && z.p > b.p) b = z; }
    return { v: c.x.v, d: -b.p, riq: { x: r.x + b.ox / f.s, y: r.y + b.oy / f.s, w: b.w / f.s, h: b.h / f.s } };
  }

  const comune = (a, b) => {   // quanto due riquadri coincidono (0-1)
    const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x), h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
    return w <= 0 || h <= 0 ? 0 : w * h / (a.w * a.h + b.w * b.h - w * h);
  };
  function allarga(sorgente, r, m) {
    const W = sorgente.naturalWidth || sorgente.width, H = sorgente.naturalHeight || sorgente.height;
    const x = Math.max(0, r.x - m), y = Math.max(0, r.y - m);
    return { x, y, w: Math.min(W, r.x + r.w + m) - x, h: Math.min(H, r.y + r.h + m) - y };
  }

  // Due passate: la prima guarda tutto il riquadro e propone qualche posto dove potrebbe stare l'oggetto,
  // la seconda riguarda da vicino quei posti. Alla fine tutte le icone si giudicano sulla stessa scena.
  function confrontaSopra(sorgente, r, quanti, altriPosti) {
    const fondo = pavimento(sorgente, r);
    // col tocco i posti si conoscono già: la prima passata non serve
    const prime = altriPosti ? [] : veloce(scena(sorgente, r, GROSSO, fondo), r, [0.4, 0.5, 0.63, 0.78, 0.9], 0.24, CANDIDATI);
    const posti = [];
    for (const c of prime) {
      if (posti.length >= POSTI) break;
      if (!posti.some((q) => comune(q, c.riq) > 0.6)) posti.push(c.riq);
    }
    if (altriPosti) posti.push(...altriPosti);
    const tutte = prime.slice(0, 40);
    for (const q of posti) {
      const s = allarga(sorgente, q, Math.max(q.w, q.h) * 0.12);
      tutte.push(...veloce(scena(sorgente, s, GROSSO, fondo), s, [0.7, 0.8, 0.9], 0.13, 30));
    }
    const f = scena(sorgente, r, FINE, fondo), viste = new Map();
    for (const c of tutte) {
      const z = precisa(f, r, c), gia = z && viste.get(z.v);
      if (z && (!gia || z.d < gia.d)) viste.set(z.v, z);
    }
    return [...viste.values()].sort((a, b) => a.d - b.d).slice(0, quanti || 6);
  }

  // dopo il tocco: "trova" dà solo un'idea di quanto è grande l'oggetto (spesso ha il piedistallo attaccato,
  // o è solo un dettaglio), quindi si guardano anche quadrati di più misure intorno al dito
  function cercaTrovato(sorgente, q, px, py, quanti) {
    const L = Math.max(q.w, q.h);
    const quadrati = [0.5, 0.7, 0.95, 1.3].map((k) => ({ x: px - L * k / 2, y: py - L * k / 2, w: L * k, h: L * k }));
    const x0 = Math.min(q.x, px - L * 0.65), y0 = Math.min(q.y, py - L * 0.65);
    const x1 = Math.max(q.x + q.w, px + L * 0.65), y1 = Math.max(q.y + q.h, py + L * 0.65);
    const r = allarga(sorgente, { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }, L * 0.05);
    const ris = confrontaSopra(sorgente, r, quanti, quadrati);
    return { riq: ris.length ? ris[0].riq : null, risultati: ris };
  }

  function cercaRiquadro(sorgente, sx, sy, sw, sh, quanti) {
    const W = sorgente.naturalWidth || sorgente.width, H = sorgente.naturalHeight || sorgente.height;
    const mx = sw * 0.07, my = sh * 0.07, x = Math.max(0, sx - mx), y = Math.max(0, sy - my);
    const ris = confrontaSopra(sorgente, { x, y, w: Math.min(W, sx + sw + mx) - x, h: Math.min(H, sy + sh + my) - y }, quanti);
    return { riq: ris.length ? ris[0].riq : null, risultati: ris };
  }

  window.Scansione = { prepara, cercaRiquadro, trova, cercaTrovato, pronta: () => !!icone };
})();
