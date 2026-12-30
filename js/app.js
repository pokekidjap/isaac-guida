/* Isaac – Guida italiana (guida non ufficiale).
   App senza dipendenze esterne: legge i dati da data/*.json e disegna le schermate.
   Navigazione con l'indirizzo dopo il "#" (es. #/voce/o105), così funziona
   anche pubblicata in una sottocartella (GitHub Pages). */
(function () {
  "use strict";

  const FILE_DATI = ["oggetti", "trinket", "carte", "pillole"];

  const D = { voci: [], personaggi: [], sfide: [], obiettivi: [], perAch: new Map(), segniPer: new Map(), perCodice: new Map(), perNomeEn: new Map(), glossario: null, meta: null, trofei: [], trasformazioni: [], trasfPer: new Map() };
  const vista = document.getElementById("vista");
  const titolo = document.getElementById("titolo");
  const btnIndietro = document.getElementById("indietro");

  // stato della ricerca, conservato quando apri una scheda e torni indietro
  const FILTRI = ["dlc", "qualita", "pool", "sblocco"];
  // tipi: insieme dei gruppi scelti (vuoto = tutti); se ne possono scegliere più di uno
  const stato = { q: "", tipi: new Set(), dlc: "", qualita: "", pool: "", sblocco: "", scroll: 0 };
  try { stato.vista = localStorage.getItem("isaac-guida-vista") || "elenco"; } catch (err) { stato.vista = "elenco"; }
  try { stato.ordine = localStorage.getItem("isaac-guida-ordine") || ""; } catch (err) { stato.ordine = ""; }

  // versione del gioco: "rep" = Repentance senza "+" (es. PS5 senza aggiornamento), "plus" = Repentance+.
  // I testi della guida descrivono Repentance+; con "rep" si usano la qualità di Repentance, si nascondono
  // i 4 achievement solo-plus e le voci diverse mostrano un avviso.
  const CHIAVE_VERSIONE = "isaac-guida-versione";
  let versione = "";
  try { versione = localStorage.getItem(CHIAVE_VERSIONE) || ""; } catch (err) { /* niente */ }
  const suRep = () => versione === "rep";
  const qual = (v) => (suRep() && v.qr != null ? v.qr : v.qualita);
  function scegliVersione(val) {
    versione = val;
    svuotaListe();  // qualità e colori nelle righe dipendono dalla versione
    nomi = null;    // e anche le trasformazioni da collegare nei testi
    try { localStorage.setItem(CHIAVE_VERSIONE, val); } catch (err) { /* niente */ }
    document.querySelectorAll(".barra-versione").forEach((d) => d.remove());
    vai();
  }
  function sceltaVersione() {
    return `<label class="scelta-versione">La mia versione del gioco
      <select data-versione>
        ${opzioni([["", "Non scelta (testi di Repentance+)"], ["rep", "Repentance (senza +)"], ["plus", "Repentance+"]], versione)}
      </select></label>`;
  }
  document.addEventListener("change", (e) => {
    if (e.target.matches && e.target.matches("[data-versione]")) scegliVersione(e.target.value);
  });
  function avvisoVersione(v) {
    if (!suRep() || !v.rp) return "";
    const q = v.cat === "oggetto" && v.qr != null
      ? ` La qualità indicata qui è quella di Repentance (${v.qr}); su Repentance+ è ${v.qualita ?? 0}.` : "";
    return `<p class="avviso piccolo versione">Su <strong>Repentance (senza +)</strong> questa voce è un po' diversa:
      alcuni numeri o dettagli possono non corrispondere.${q}
      <a href="${esc(v.fonte)}" target="_blank" rel="noopener">La pagina della wiki</a> indica entrambe le versioni.</p>`;
  }
  const statoPers = { q: "", gruppo: "", scroll: 0 };
  const statoSfide = { q: "", filtro: "", scroll: 0 };
  let risultati = [];

  // ------------------------------------------------------------ utilità
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  // per la ricerca: minuscolo e senza accenti ("Qualità" = "qualita")
  const norm = (s) => String(s ?? "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

  const G = () => D.glossario;
  const nomeDlc = (k) => (k && G().dlc[k]) || k || "—";
  const nomePool = (k) => G().pool[k] || k;
  const nomeTipo = (k) => G().tipo[k] || k;
  const nomeVisibile = (v) => v.nome_it || v.nome_en;
  const haNomeIt = (v) => v.nome_it && v.nome_it !== v.nome_en;

  // gruppi del filtro "Tipo": chiave, nome nel menu, regola, nome corto sul bottone
  const GRUPPI_TIPO = [
    ["passivo", "Oggetti passivi", (v) => v.cat === "oggetto" && v.tipo === "passivo", "Passivi"],
    ["attivo", "Oggetti attivi", (v) => v.cat === "oggetto" && v.tipo === "attivo", "Attivi"],
    ["trinket", "Trinket", (v) => v.cat === "trinket", "Trinket"],
    ["carte", "Carte", (v) => v.cat === "carta" && (v.tipo === "carta" || v.tipo === "carta speciale"), "Carte"],
    ["rune", "Rune", (v) => v.cat === "carta" && v.tipo === "runa", "Rune"],
    ["pietre", "Pietre dell'anima", (v) => v.cat === "carta" && v.tipo === "pietra dell'anima", "Pietre"],
    ["altri", "Altri consumabili", (v) => v.cat === "carta" && v.tipo === "altro consumabile", "Altri"],
    ["pillola", "Pillole", (v) => v.cat === "pillola", "Pillole"],
  ];
  function etichettaTipi() {
    const s = GRUPPI_TIPO.filter((g) => stato.tipi.has(g[0]));
    if (!s.length) return "Tutti i tipi";
    if (s.length === 1) return s[0][1];
    if (s.length === 2) return s[0][3] + " + " + s[1][3];
    return s.length + " tipi";
  }

  // riquadro colorato (lettera + colore): si usa per le sfide e quando un'icona non è disponibile
  function segno(v) {
    if (v.cat === "personaggio") return { t: iniziale(v), c: v.tainted ? "c-tainted" : "c-pers" };
    if (v.cat === "oggetto") return { t: v.tipo === "attivo" ? "A" : "P", c: "q" + (qual(v) ?? 0) };
    if (v.cat === "trinket") return { t: "T", c: "c-trinket" };
    if (v.cat === "pillola") return { t: "●", c: "c-pill-" + (v.polarita || "neutra") };
    if (v.tipo === "runa") return { t: "R", c: "c-runa" };
    if (v.tipo === "pietra dell'anima") return { t: "✦", c: "c-pietra" };
    if (v.tipo === "altro consumabile") return { t: "?", c: "c-altro" };
    return { t: "C", c: "c-carta" };
  }

  function etichettaBreve(v) {
    if (v.cat === "oggetto") return "Q" + (qual(v) ?? "?");
    if (v.cat === "pillola") return v.polarita === "positiva" ? "+" : v.polarita === "negativa" ? "−" : "±";
    return nomeTipo(v.tipo).split(" (")[0];
  }

  // icona del gioco (scaricata dalla wiki); se manca o non si carica resta il riquadro colorato
  function icona(v, grande) {
    const s = segno(v);
    const cl = `segno${grande ? " grande" : ""}`;
    if (!v.img) return `<span class="${cl} ${s.c}" aria-hidden="true">${esc(s.t)}</span>`;
    return `<span class="${cl} sprite${v.cat === "carta" ? " carta" : ""}" aria-hidden="true" data-t="${esc(s.t)}" data-c="${s.c}"><img src="${v.img}" alt="" loading="lazy" decoding="async"></span>`;
  }
  document.addEventListener("error", (e) => {
    const box = e.target.tagName === "IMG" && e.target.parentNode;
    if (!box || !box.classList || !box.classList.contains("sprite")) return;
    box.classList.remove("sprite");
    box.classList.add(box.dataset.c);
    box.textContent = box.dataset.t;
  }, true);

  const posCat = { oggetto: 0, trinket: 1, carta: 2, pillola: 3 };
  const perGioco = (a, b) => posCat[a.cat] - posCat[b.cat] || a.id - b.id;
  const cacheQualita = {};
  function ordinePerQualita() {  // dipende dalla versione scelta
    const qv = (v) => (v.cat === "oggetto" ? qual(v) ?? 0 : -1);
    return cacheQualita[versione] || (cacheQualita[versione] = [...D.voci].sort((a, b) => qv(b) - qv(a) || perGioco(a, b)));
  }

  async function carica(file) {
    const r = await fetch(file, { cache: "no-cache" });
    if (!r.ok) throw new Error(file + ": " + r.status);
    return r.json();
  }

  // ------------------------------------------------------------ progressi (salvati sul dispositivo)
  // Si salva solo l'elenco degli achievement completati: oggetti sbloccati, segni, sfide e
  // personaggi si ricavano da lì, così non possono mai contraddirsi.
  const CHIAVE = "isaac-guida-progressi";
  const fatti = new Set();
  const trofeiAMano = new Set();  // i pochi trofei PS5 senza achievement corrispondente (per nome)
  let salvataggioOk = true;
  try {
    const p = JSON.parse(localStorage.getItem(CHIAVE) || "null");
    if (p && Array.isArray(p.fatti)) p.fatti.forEach((i) => Number.isInteger(i) && fatti.add(i));
    if (p && Array.isArray(p.trofei)) p.trofei.forEach((n) => typeof n === "string" && trofeiAMano.add(n));
  } catch (e) { salvataggioOk = false; }

  function salvaProgressi() {
    giroFatti++;  // i lucchetti ✓/🔒 nelle righe già pronte si aggiornano quando si torna all'elenco
    try {
      localStorage.setItem(CHIAVE, JSON.stringify({ app: "isaac-guida", versione: 1,
        aggiornato: new Date().toISOString(), fatti: [...fatti].sort((a, b) => a - b), trofei: [...trofeiAMano] }));
      salvataggioOk = true;
    } catch (e) { salvataggioOk = false; }
  }

  const fatto = (id) => fatti.has(id);
  const tuttiFatti = (ids) => ids.length > 0 && ids.every(fatto);
  const sbloccata = (v) => !v.sblocco || fatto(v.sblocco.achievement_id);
  const sfidaCompletata = (v) => fatto(v.premio.achievement_id);
  // Un segreto che si ottiene anche senza il segno (The Left Hand: ??? con Judas, oppure Ultra Pride) ha due
  // spunte: quella del segreto (il suo id) e quella del solo segno (SOLO_SEGNO + id). Chi ha il segno ha anche il segreto.
  const SOLO_SEGNO = 100000;
  function segna(i, si) {
    if (si) { fatti.add(i); if (i > SOLO_SEGNO) fatti.add(i - SOLO_SEGNO); }
    else { fatti.delete(i); fatti.delete(SOLO_SEGNO + i); }
  }
  const idsSegno = (k, segno) => (D.segniPer.get(k) || {})[segno] || [];

  // pulsante di spunta: data-ach = uno o più id separati da virgola
  function spunta(ids, siTesto, noTesto) {
    const ok = tuttiFatti(ids);
    return `<button class="spunta${ok ? " si" : ""}" data-ach="${ids.join(",")}" aria-pressed="${ok}" aria-label="${esc(siTesto || "Fatto")}">
      <span class="casella" aria-hidden="true">${ok ? "✓" : ""}</span>${esc(ok ? siTesto : noTesto)}</button>`;
  }

  function ridisegna() {
    const y = window.scrollY;
    vai();
    window.scrollTo(0, y);
  }

  vista.addEventListener("click", (e) => {
    const b = e.target.closest(".spunta");
    if (!b || !b.dataset.ach) return;
    e.preventDefault();
    const ids = b.dataset.ach.split(",").map(Number).filter(Number.isInteger);
    const togli = tuttiFatti(ids);
    ids.forEach((i) => segna(i, !togli));
    salvaProgressi();
    ridisegna();
  });

  const lucchetto = (v) => !v.sblocco ? ""
    : sbloccata(v) ? `<span class="etichetta fatto" title="Sbloccato (secondo i tuoi progressi)">✓</span>`
    : `<span class="etichetta bloccato" title="Va sbloccato">🔒</span>`;

  // ------------------------------------------------------------ router
  function vai() {
    const parti = (location.hash || "#/oggetti").slice(2).split("/");
    const sezione = parti[0] || "oggetti";
    const codice = decodeURIComponent(parti[1] || "");
    // una scheda personaggio (#/voce/g1) accende la linguetta Personaggi, una sfida (s1) Sfide, le altre Oggetti
    const linguetta = sezione === "scansiona" ? "oggetti"
      : sezione === "tainted" ? "personaggi"
      : ["guide", "info", "stanze", "percorso", "boss", "trasformazioni", "raccolte", "glossario"].includes(sezione) ? "guide"
      : sezione !== "voce" ? sezione
      : codice.startsWith("g") ? "personaggi" : codice.startsWith("s") ? "sfide" : "oggetti";
    document.querySelectorAll(".schede a").forEach((a) => {
      a.classList.toggle("attiva", a.dataset.sezione === linguetta);
    });
    btnIndietro.hidden = sezione !== "voce";

    if (sezione === "voce") return schedaVoce(codice);
    if (sezione === "info") return paginaInfo();
    if (sezione === "scansiona") return paginaScansione();
    if (sezione === "guide") return paginaGuide();
    if (sezione === "stanze") return paginaStanze(codice);
    if (sezione === "raccolte") return paginaRaccolte(codice);
    if (sezione === "tainted") return paginaTainted();
    if (sezione === "glossario") return paginaGlossario();
    if (sezione === "percorso") return paginaPercorso();
    if (sezione === "boss") return paginaBoss(codice);
    if (sezione === "trasformazioni") return paginaTrasformazioni(codice);
    if (sezione === "personaggi") return elencoPersonaggi();
    if (sezione === "sfide") return elencoSfide();
    if (sezione === "progressi") return paginaProgressi();
    return elenco();
  }

  btnIndietro.addEventListener("click", () => {
    if (history.length > 1) history.back(); else location.hash = "#/oggetti";
  });

  // ------------------------------------------------------------ elenco
  function testoRicerca(v) {
    if (!v._cerca) {
      v._cerca = norm([v.nome_it, v.nome_en, v.effetto, v.cavallo, ...(v.dettagli || []),
        ...(v.sinergie || []).map((s) => s.con.join(" ") + " " + s.testo)].join(" "));
    }
    return v._cerca;
  }

  const listaBase = () => (stato.ordine === "qualita" ? ordinePerQualita() : (D.ordini[stato.ordine] || D.voci));

  function criterio() {
    const parole = norm(stato.q).split(/\s+/).filter(Boolean);
    const gruppi = GRUPPI_TIPO.filter((g) => stato.tipi.has(g[0]));
    const [poolTipo, poolNome] = stato.pool ? [stato.pool.slice(0, 1), stato.pool.slice(2)] : [];
    return (v) => {
      if (gruppi.length && !gruppi.some((g) => g[2](v))) return false;
      if (stato.dlc && v.dlc !== stato.dlc) return false;
      if (stato.qualita !== "" && (v.cat !== "oggetto" || String(qual(v)) !== stato.qualita)) return false;
      if (stato.pool) {
        if (v.cat !== "oggetto") return false;
        if (!v.pool[poolTipo === "g" ? "greed" : "normale"].includes(poolNome)) return false;
      }
      if (stato.sblocco === "si" && !v.sblocco) return false;
      if (stato.sblocco === "no" && v.sblocco) return false;
      if (stato.sblocco === "en" && v.tr) return false;
      if (stato.sblocco === "mie" && sbloccata(v)) return false;
      if (parole.length) {
        const t = testoRicerca(v);
        if (!parole.every((p) => t.includes(p))) return false;
      }
      return true;
    };
  }

  function opzioni(valori, scelto) {
    return valori.map(([v, t]) =>
      `<option value="${esc(v)}"${v === scelto ? " selected" : ""}>${esc(t)}</option>`).join("");
  }

  function elenco() {
    titolo.textContent = "Oggetti";
    const oggetti = D.voci.filter((v) => v.cat === "oggetto");
    const poolNorm = [...new Set(oggetti.flatMap((v) => v.pool.normale))]
      .sort((a, b) => nomePool(a).localeCompare(nomePool(b), "it"));
    const poolGreed = [...new Set(oggetti.flatMap((v) => v.pool.greed))]
      .sort((a, b) => nomePool(a).localeCompare(nomePool(b), "it"));
    const dlcPresenti = Object.keys(G().dlc).filter((k) => D.voci.some((v) => v.dlc === k));
    const daTradurre = D.voci.some((v) => !v.tr);

    vista.innerHTML = `
      <div class="cerca con-foto">
        <input id="q" type="search" placeholder="Cerca per nome o effetto (es. lacrime, D6)"
          value="${esc(stato.q)}" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="search">
        <a class="bottone-foto" href="#/scansiona" aria-label="Riconosci un oggetto da una foto" title="Riconosci da una foto">📷</a>
      </div>
      <div class="zona-filtri">
      <div class="filtri">
        <button class="filtro" id="b-tipi" aria-haspopup="true" aria-expanded="false">${esc(etichettaTipi())}</button>
        <select data-o="ordine" aria-label="Ordine">
          ${opzioni([["", "Ordine del gioco"], ["nome", "Nome A–Z"], ["qualita", "Qualità (dalla 4)"]], stato.ordine)}
        </select>
        <select data-f="qualita" aria-label="Qualità">
          ${opzioni([["", "Ogni qualità"], ...[4, 3, 2, 1, 0].map((q) => [String(q), "Qualità " + q])], stato.qualita)}
        </select>
        <select data-f="dlc" aria-label="DLC">
          ${opzioni([["", "Tutti i DLC"], ...dlcPresenti.map((k) => [k, G().dlc[k]])], stato.dlc)}
        </select>
        <select data-f="pool" aria-label="Pool">
          <option value="">Tutti i pool</option>
          <optgroup label="Partita normale">${opzioni(poolNorm.map((p) => ["n:" + p, nomePool(p)]), stato.pool)}</optgroup>
          <optgroup label="Modalità Greed">${opzioni(poolGreed.map((p) => ["g:" + p, "Greed – " + nomePool(p)]), stato.pool)}</optgroup>
        </select>
        <select data-f="sblocco" aria-label="Sblocco">
          ${opzioni([["", "Bloccati e non"], ["si", "Da sbloccare"], ["no", "Disponibili da subito"],
            ["mie", "Ancora bloccati per me"],
            ...(daTradurre ? [["en", "Non ancora tradotti"]] : [])], stato.sblocco)}
        </select>
      </div>
      <div class="menu-tipi" id="menu-tipi" role="group" aria-label="Tipi da mostrare (anche più di uno)" hidden>
        <button data-tipo=""><span class="v" aria-hidden="true"></span>Tutti i tipi</button>
        ${GRUPPI_TIPO.map((g) => `<button data-tipo="${g[0]}"><span class="v" aria-hidden="true"></span>${esc(g[1])}</button>`).join("")}
        <button class="fatto-menu" data-chiudi>Fatto</button>
      </div>
      </div>
      <div class="conteggio"><span id="conta"></span><button id="azzera" hidden>Azzera filtri</button>
        <span class="scelta-vista" role="group" aria-label="Aspetto dell'elenco">
          <button data-vista="elenco" aria-pressed="${stato.vista !== "griglia"}">Elenco</button>
          <button data-vista="griglia" aria-pressed="${stato.vista === "griglia"}">Griglia</button>
        </span></div>
      <ul class="elenco" id="elenco"></ul>
      <p class="vuoto" id="nessuno" hidden>Nessun risultato.</p>`;

    const q = document.getElementById("q");
    // la ricerca aspetta una piccola pausa fra una lettera e l'altra
    let attesa = 0;
    q.addEventListener("input", () => {
      stato.q = q.value;
      clearTimeout(attesa);
      attesa = setTimeout(disegnaElenco, 90);
    });
    vista.querySelectorAll(".filtri select[data-f]").forEach((s) => {
      s.addEventListener("change", () => { stato[s.dataset.f] = s.value; disegnaElenco(); });
    });
    // menu dei tipi: si possono spuntare più tipi; "Tutti i tipi" toglie la scelta
    const bTipi = document.getElementById("b-tipi");
    const menu = document.getElementById("menu-tipi");
    const segnaTipi = () => {
      menu.querySelectorAll("[data-tipo]").forEach((x) => {
        const si = x.dataset.tipo ? stato.tipi.has(x.dataset.tipo) : !stato.tipi.size;
        x.setAttribute("aria-pressed", String(si));
        x.firstElementChild.textContent = si ? "✓" : "";
      });
      bTipi.textContent = etichettaTipi();
      bTipi.classList.toggle("attivo", stato.tipi.size > 0);
    };
    const apriMenu = (si) => {
      menu.hidden = !si;
      bTipi.setAttribute("aria-expanded", String(si));
    };
    segnaTipi();
    bTipi.addEventListener("click", (e) => { e.stopPropagation(); apriMenu(menu.hidden); });
    menu.addEventListener("click", (e) => {
      e.stopPropagation();
      if (e.target.closest("[data-chiudi]")) return apriMenu(false);
      const b = e.target.closest("[data-tipo]");
      if (!b) return;
      const k = b.dataset.tipo;
      if (!k) stato.tipi.clear();
      else if (stato.tipi.has(k)) stato.tipi.delete(k);
      else stato.tipi.add(k);
      segnaTipi();
      disegnaElenco();
    });
    vista.addEventListener("click", () => apriMenu(false), { once: false, signal: fineElenco() });
    // l'ordine non è un filtro: non lo azzera "Azzera filtri" e resta ricordato sul dispositivo
    vista.querySelector("[data-o]").addEventListener("change", (e) => {
      stato.ordine = e.target.value;
      try { localStorage.setItem("isaac-guida-ordine", stato.ordine); } catch (err) { /* memoria piena o bloccata */ }
      disegnaElenco();
    });
    document.getElementById("azzera").addEventListener("click", () => {
      stato.tipi.clear();
      Object.assign(stato, { q: "", dlc: "", qualita: "", pool: "", sblocco: "", scroll: 0 });
      elenco();
    });
    vista.querySelectorAll("[data-vista]").forEach((b) => b.addEventListener("click", () => {
      stato.vista = b.dataset.vista;
      try { localStorage.setItem("isaac-guida-vista", stato.vista); } catch (err) { /* memoria piena o bloccata */ }
      vista.querySelectorAll("[data-vista]").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
      disegnaElenco();
    }));
    disegnaElenco();
    window.scrollTo(0, stato.scroll);
  }

  function rigaVoce(v) {
    return `
      <li class="voce"><a href="#/voce/${v.k}">
        ${icona(v)}
        <span>
          <span class="nome">${esc(nomeVisibile(v))}</span>
          ${haNomeIt(v) ? `<span class="nome-en"> (${esc(v.nome_en)})</span>` : ""}
          <span class="riassunto">${esc(v.effetto)}</span>
        </span>
        <span class="lato">
          <span class="etichetta${v.cat === "oggetto" ? " qb" + (qual(v) ?? 0) : ""}">${esc(etichettaBreve(v))}</span>
          ${lucchetto(v)}
          ${v.tr ? "" : `<span class="etichetta en" title="Non ancora tradotto">EN</span>`}
        </span>
      </a></li>`;
  }

  function cellaGriglia(v) {
    const nome = nomeVisibile(v) + (haNomeIt(v) ? ` (${v.nome_en})` : "");
    return `<li class="cella"><a href="#/voce/${v.k}" title="${esc(nome)}" aria-label="${esc(nome)}">
      ${icona(v)}${v.cat === "pillola" ? `<span class="angolo c-pill-${v.polarita || "neutra"}" aria-hidden="true">${esc(etichettaBreve(v))}</span>` : ""}</a></li>`;
  }
  // Le righe (e le celle della griglia) si costruiscono una volta sola e poi si riusano:
  // filtri e ricerca nascondono/mostrano quelle già pronte, l'ordine le sposta,
  // e tornando da una scheda l'elenco è già lì con le icone già caricate.
  let giroElenco = 0;
  let giroFatti = 0;
  let liste = {};  // "elenco" | "griglia" -> { ul, nodi: Map(k -> li), base }
  function svuotaListe() { liste = {}; }

  // un solo ascoltatore "fuori dal menu" alla volta: si annulla quando l'elenco viene ridisegnato
  let fineAscolto = null;
  function fineElenco() {
    if (fineAscolto) fineAscolto.abort();
    fineAscolto = new AbortController();
    return fineAscolto.signal;
  }

  function listaPronta() {
    const modo = stato.vista === "griglia" ? "griglia" : "elenco";
    const base = listaBase();
    let L = liste[modo];
    if (!L) {
      const ul = document.createElement("ul");
      ul.className = modo === "griglia" ? "elenco griglia" : "elenco";
      ul.id = "elenco";
      ul.innerHTML = base.map(modo === "griglia" ? cellaGriglia : rigaVoce).join("");
      const nodi = new Map();
      Array.from(ul.children).forEach((li, i) => nodi.set(base[i].k, li));
      L = liste[modo] = { ul, nodi, base, fatti: giroFatti };
    } else if (L.base !== base) {
      // si nascondono prima di spostarle: poi riappaiono a gruppi, come dopo un filtro
      const f = document.createDocumentFragment();
      base.forEach((v) => { const li = L.nodi.get(v.k); li.hidden = true; f.appendChild(li); });
      L.ul.appendChild(f);
      L.base = base;
    }
    if (L.fatti !== giroFatti) {  // cambiati i progressi: si rifanno solo i lucchetti
      L.fatti = giroFatti;
      if (modo === "elenco") {
        for (const v of base) {
          if (!v.sblocco) continue;
          const vecchio = L.nodi.get(v.k).querySelector(".lato .fatto, .lato .bloccato");
          if (vecchio && vecchio.classList.contains("fatto") !== sbloccata(v)) vecchio.outerHTML = lucchetto(v);
        }
      }
    }
    return L;
  }

  function disegnaElenco() {
    const L = listaPronta();
    const ul = document.getElementById("elenco");
    if (ul !== L.ul) ul.replaceWith(L.ul);
    // Le prime righe compaiono subito, le altre a gruppi nei momenti liberi:
    // così il tocco risponde all'istante anche quando l'elenco intero è lungo.
    // Le righe già visibili restano come sono (tornando da una scheda non cambia nulla).
    const passa = criterio();
    const mio = ++giroElenco;
    const primi = stato.vista === "griglia" ? 120 : 30;
    const coda = [];
    let mostrati = 0;
    risultati = [];
    for (const v of L.base) {
      const li = L.nodi.get(v.k);
      if (!passa(v)) { if (!li.hidden) li.hidden = true; continue; }
      risultati.push(v);
      if (!li.hidden) mostrati++;
      else if (mostrati < primi) { li.hidden = false; mostrati++; }
      else coda.push(li);
    }
    const gruppo = stato.vista === "griglia" ? 160 : 60;
    const passo = () => {
      if (mio !== giroElenco) return;  // nel frattempo è cambiato il filtro
      coda.splice(0, gruppo).forEach((li) => { li.hidden = false; });
      if (coda.length) requestAnimationFrame(() => setTimeout(passo, 0));
    };
    if (coda.length) requestAnimationFrame(() => setTimeout(passo, 0));
    const attivi = FILTRI.some((k) => stato[k] !== "") || stato.tipi.size || stato.q;
    vista.querySelectorAll(".filtri select[data-f]").forEach((s) => s.classList.toggle("attivo", s.value !== ""));
    document.getElementById("azzera").hidden = !attivi;
    document.getElementById("conta").textContent = `${risultati.length} ${risultati.length === 1 ? "voce" : "voci"}`;
    document.getElementById("nessuno").hidden = risultati.length > 0;
  }

  // salva la posizione nell'elenco prima di aprire una scheda
  vista.addEventListener("click", (e) => {
    if (!e.target.closest(".voce a, .cella a")) return;
    if (location.hash.startsWith("#/personaggi")) statoPers.scroll = window.scrollY;
    else if (location.hash.startsWith("#/sfide")) statoSfide.scroll = window.scrollY;
    else if (/^#\/(scansiona|trasformazioni|tainted)/.test(location.hash)) { /* pagine senza una posizione da ricordare */ }
    else stato.scroll = window.scrollY;
  });

  // ------------------------------------------------------------ collegamenti nei testi
  // Nei testi i nomi del gioco diventano link: boss, personaggi, oggetti, carte, pillole, sfide,
  // trasformazioni, stanze, mendicanti e forzieri. Vince il nome più lungo ("Mom's Heart" prima di
  // "Mom"). "Isaac" e "???" sono sia personaggi sia boss: si collegano solo se il contesto è chiaro
  // ("Sconfiggi Isaac" = il boss, "giocando con Isaac" = il personaggio).
  const ALIAS_BOSS = { "Satana": "satan", "Mega Satana": "mega-satan", "Bestia": "the-beast", "It Lives": "it-lives" };
  const DOPPI = new Set(["Isaac", "???"]);
  const PRIMA_BOSS = /(?:sconfiggi|sconfiggere|sconfitto|batti|battere|battuto|contro|uccidi|uccidere|affronti|affrontare)\s+$/i;
  const PRIMA_PERSONAGGIO = /(?:^|[^\p{L}])(?:con|come)\s+$/iu;
  const PRIMA_TRASF = /trasformazion[ei][^.]*$/i;
  const NOMI_POOL = { "Boss": "Boss Room" };  // nomi dei pool diversi da quelli delle schede
  // nomi dei testi che non coincidono con una scheda ("Angel Shop" non è il Negozio normale)
  const ALIAS_SCHEDE = { "Angel Shop": "#/stanze/negozio-angelo", "Restock Machine": "#/raccolte/rifornimento" };
  let nomi = null, nomiCompleti = false, nomiMancanti = false;
  let giaCollegati = new Map();  // testo già trasformato -> HTML (Progressi ridisegna centinaia di righe)

  function indiceNomi() {
    if (nomi) return nomi;
    giaCollegati = new Map();
    const mappa = new Map(), pool = new Map();  // nome -> destinazioni in ordine di priorità
    const metti = (nome, href, tipo) => {
      if (!nome || nome === "'M" || (nome.length < 3 && !/^D\d+$/.test(nome))) return;
      if (!mappa.has(nome)) mappa.set(nome, []);
      const l = mappa.get(nome);
      if (!l.some((x) => x.tipo === tipo)) l.push({ href, tipo });
    };
    if (bossDati) {
      bossDati.boss.forEach((b) => metti(b.nome, `#/boss/${b.k}`, "boss"));
      Object.entries(ALIAS_BOSS).forEach(([n, k]) => metti(n, `#/boss/${k}`, "boss"));
    }
    D.perNomeEn.forEach((v, n) => metti(n, `#/voce/${v.k}`, v.cat === "personaggio" ? "personaggio" : "voce"));
    D.trasformazioni.filter((t) => !(t.plus && suRep())).forEach((t) => metti(t.nome, `#/trasformazioni/${t.k}`, "trasformazione"));
    [["stanze", "stanza"], ["raccolte", "raccolta"]].forEach(([file, tipo]) => {
      const d = guideCaricate[file];
      if (!d) return;
      d.gruppi.forEach((g) => g.stanze.forEach((r) => {
        const href = `#/${file}/${r.k}`;
        metti(r.nome.replace(/\s*\(.*\)$/, ""), href, tipo);
        // anche il nome inglese, e quello tra parentesi ("Locked Chest (Golden Chest)")
        const en = r.en.match(/^(.*?)\s*(?:\((.*)\))?$/);
        [en[1], en[2]].filter((n) => n && n !== "Chest").forEach((n) => {
          if (n !== "Shop") metti(n, href, tipo);  // "Shop" da solo nei testi è spesso "Angel Shop"
          if (!pool.has(n)) pool.set(n, href);
        });
      }));
    });
    if (guideCaricate.stanze) Object.entries(ALIAS_SCHEDE).forEach(([n, href]) => metti(n, href, "stanza"));
    Object.entries(NOMI_POOL).forEach(([p, n]) => pool.has(n) && pool.set(p, pool.get(n)));
    const elenco = [...mappa.keys()].sort((a, b) => b.length - a.length).map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
    // dopo il nome: niente lettere, e niente "'s" ("Mom's Hand" non è Mom; "Mom's Heart" è già un nome a sé)
    nomi = { mappa, pool, re: new RegExp(`(^|[^\\p{L}\\p{N}])(${elenco.join("|")})(?![\\p{L}\\p{N}]|'s(?!\\p{L}))`, "gu") };
    return nomi;
  }

  function destinazione(nome, lista, prima) {
    if (DOPPI.has(nome)) {
      if (PRIMA_BOSS.test(prima)) return lista.find((x) => x.tipo === "boss");
      if (PRIMA_PERSONAGGIO.test(prima)) return lista.find((x) => x.tipo === "personaggio");
      return null;
    }
    if (lista.length > 1 && PRIMA_TRASF.test(prima)) return lista.find((x) => x.tipo === "trasformazione") || lista[0];
    return lista[0];
  }

  // testo semplice -> HTML con i nomi collegati (escludi = la pagina in cui si è, per non collegarla a sé stessa)
  function collega(testo, escludi) {
    const s = String(testo ?? "").replace(/’/g, "'");  // un solo tipo di apostrofo, come nei nomi
    const { mappa, re } = indiceNomi();
    if (!nomiCompleti) nomiMancanti = true;
    const chiave = (escludi || "") + "\u0001" + s;
    const pronto = giaCollegati.get(chiave);
    if (pronto !== undefined) return pronto;
    let html = "", da = 0;
    re.lastIndex = 0;
    for (let m; (m = re.exec(s));) {
      const inizio = m.index + m[1].length, nome = m[2];
      const dest = destinazione(nome, mappa.get(nome), s.slice(Math.max(0, inizio - 60), inizio));
      if (!dest || dest.href === escludi) continue;
      html += esc(s.slice(da, inizio)) + `<a class="collegato" href="${dest.href}">${esc(nome)}</a>`;
      da = inizio + nome.length;
    }
    html += esc(s.slice(da));
    if (nomiCompleti) giaCollegati.set(chiave, html);
    return html;
  }

  // un pool ("Shop", "Devil Room"...) con il link alla sua scheda, se c'è
  function linkPool(p) {
    const href = indiceNomi().pool.get(p);
    return href ? `<a class="collegato" href="${href}">${esc(nomePool(p))}</a>` : esc(nomePool(p));
  }

  // apre una scheda (details) della pagina e la porta in vista, sotto le barre che restano ferme in alto
  // (testata, avvisi, ricerca dei boss)
  function apriScheda(id) {
    const d = document.getElementById(id);
    if (!d) return;
    d.open = true;
    const porta = () => {
      if (!d.isConnected) return;  // nel frattempo la pagina è cambiata
      let sopra = document.querySelector(".testata").getBoundingClientRect().bottom;
      ["#avvisi", "main .cerca"].forEach((s) => { const e = document.querySelector(s); if (e) sopra += e.offsetHeight; });
      window.scrollTo(0, Math.max(0, d.getBoundingClientRect().top + window.scrollY - sopra - 8));
    };
    // le schede dei boss si disegnano solo quando arrivano vicino allo schermo e cambiano un po' altezza:
    // dopo il primo spostamento si ricontrolla un paio di volte
    [0, 80, 250].forEach((ms) => setTimeout(() => requestAnimationFrame(porta), ms));
  }

  // ------------------------------------------------------------ scheda
  function linkVoce(nomeEn) {
    const v = D.perNomeEn.get(nomeEn);
    if (!v) return esc(nomeEn);
    const t = haNomeIt(v) ? `${v.nome_it} (${v.nome_en})` : v.nome_en;
    return `<a href="#/voce/${v.k}">${esc(t)}</a>`;
  }

  // oggetto citato in una sinergia: icona piccola e nome (tocca per aprire la sua scheda)
  function chipVoce(nomeEn) {
    const v = D.perNomeEn.get(nomeEn);
    if (!v) return `<span class="chip-voce">${esc(nomeEn)}</span>`;
    return `<a class="chip-voce" href="#/voce/${v.k}" title="${esc(v.nome_en)}">${icona(v)}<span>${esc(nomeVisibile(v))}${haNomeIt(v) ? ` <span class="en">(${esc(v.nome_en)})</span>` : ""}</span></a>`;
  }

  function schedaVoce(k) {
    const v = D.perCodice.get(k);
    if (!v) { titolo.textContent = "Voce"; vista.innerHTML = `<p class="vuoto">Voce non trovata.</p>`; return; }
    if (v.cat === "personaggio") return schedaPersonaggio(v);
    if (v.cat === "sfida") return schedaSfida(v);
    const sfidaPremio = v.sblocco && D.sfide.find((x) => x.premio.achievement_id === v.sblocco.achievement_id);
    titolo.textContent = nomeVisibile(v);
    const q = qual(v) ?? 0;
    const pool = (lista) => lista.length ? lista.map(linkPool).join(", ") : "—";
    const qui = `#/voce/${v.k}`;

    // in ordine di importanza: qualità, tipo, sblocco, trasformazioni; DLC e numero in fondo, più discreti
    const etichette = [];
    if (v.cat === "oggetto") {
      etichette.push(`<span class="etichetta qb${q}" title="${esc(G().qualita[q])}">Qualità ${q} <span class="qualita-punti">${"★".repeat(q)}${"☆".repeat(4 - q)}</span></span>`);
    }
    etichette.push(`<span class="etichetta ${v.tipo === "attivo" ? "attivo" : ""}">${esc(v.cat === "oggetto" ? nomeTipo(v.tipo) : nomeTipo(v.tipo).split(" (")[0])}</span>`);
    if (v.cat === "pillola") {
      etichette.push(`<span class="etichetta">${esc(G().polarita[v.polarita] || v.polarita)}</span>`);
    }
    etichette.push(v.sblocco ? `<span class="etichetta bloccato">🔒 Da sbloccare</span>` : `<span class="etichetta fatto">Disponibile da subito</span>`);
    (D.trasfPer.get(v.k) || []).filter((t) => !(t.plus && suRep())).forEach((t) => {
      etichette.push(`<a class="etichetta trasf" href="#/trasformazioni/${t.k}">Trasformazione: ${esc(t.nome)}</a>`);
    });
    if (v.dlc) etichette.push(`<span class="etichetta tenue">${esc(nomeDlc(v.dlc))}</span>`);
    etichette.push(`<span class="etichetta tenue">ID ${v.id}</span>`);

    vista.innerHTML = `
      <article class="dettaglio">
        <div class="intestazione">
          <div class="tessera${v.cat === "oggetto" ? " tq" + (qual(v) ?? 0) : ""}">${icona(v, true)}</div>
          <div>
            <h2>${esc(nomeVisibile(v))}</h2>
            ${haNomeIt(v) ? `<div class="nome-en">Nel gioco: <strong>${esc(v.nome_en)}</strong></div>` : ""}
          </div>
        </div>
        <div class="etichette">${etichette.join("")}</div>

        ${v.tr ? "" : `<p class="avviso piccolo">Traduzione in arrivo: per ora il testo è quello originale della wiki, in inglese.</p>`}
        ${avvisoVersione(v)}

        <section class="riquadro">
          <h3>Effetto</h3>
          <p>${collega(v.effetto, qui)}</p>
          ${v.dettagli.length ? `<ul>${v.dettagli.map((d) => `<li>${collega(d, qui)}</li>`).join("")}</ul>` : ""}
        </section>

        ${v.cat === "pillola" && v.cavallo ? `
        <section class="riquadro">
          <h3>Pillola cavallo (Horse Pill)</h3>
          <p>${collega(v.cavallo, qui)}</p>
        </section>` : ""}

        ${v.sblocco ? `
        <section class="riquadro sblocco">
          <h3>Come si sblocca</h3>
          <p>${collega(v.sblocco.testo, qui)}</p>
          ${sfidaPremio ? `<p>Vai alla sfida: <a href="#/voce/${sfidaPremio.k}">${esc(sfidaPremio.nome_en)} (n. ${sfidaPremio.id})</a></p>` : ""}
          ${spunta([v.sblocco.achievement_id], "Sbloccato", "Segna come sbloccato")}
          <p class="fonte-link">Achievement n. ${esc(v.sblocco.achievement_id)} «${esc(v.sblocco.achievement)}»</p>
        </section>` : ""}

        ${v.cat === "oggetto" ? `
        <section class="riquadro">
          <h3>Dove si trova (pool)</h3>
          <p><strong>Partita normale:</strong> ${pool(v.pool.normale)}</p>
          <p><strong>Modalità Greed:</strong> ${pool(v.pool.greed)}</p>
        </section>` : ""}

        ${v.sinergie.length ? `
        <section class="riquadro">
          <h3>Sinergie principali (una selezione)</h3>
          ${v.sinergie.map((x) => `
            <div class="sinergia">
              ${x.con.length ? `<div class="con">${x.con.map(chipVoce).join(`<span class="o">o</span>`)}</div>` : ""}
              <div>${collega(x.testo, qui)}</div>
            </div>`).join("")}
          <p class="fonte-link"><a href="${esc(v.fonte)}#Synergies" target="_blank" rel="noopener">Elenco completo sulla wiki (in inglese)</a></p>
        </section>` : ""}

        <p class="fonte-link">Fonte: <a href="${esc(v.fonte)}" target="_blank" rel="noopener">pagina della wiki (in inglese)</a>,
          licenza CC BY-SA 4.0.${v.tr ? " Testo tradotto e adattato." : ""}</p>
      </article>`;
    window.scrollTo(0, 0);
  }

  // ------------------------------------------------------------ personaggi
  const CUORI = {  // tipo -> [singolare, plurale, classe colore]
    red: ["cuore rosso", "cuori rossi", "c-rosso"], soul: ["cuore d'anima", "cuori d'anima", "c-anima"],
    black: ["cuore nero", "cuori neri", "c-nero"], bone: ["cuore d'osso", "cuori d'osso", "c-osso"],
    coin: ["cuore-moneta", "cuori-moneta", "c-moneta"], eternal: ["cuore eterno", "cuori eterni", "c-eterno"],
    rotten: ["cuore marcio", "cuori marci", "c-marcio"], golden: ["cuore d'oro", "cuori d'oro", "c-oro"],
    broken: ["cuore spezzato", "cuori spezzati", "c-spezzato"],
  };
  const STAT = [["danno", "Danno"], ["cadenza", "Cadenza (lacrime)"], ["gittata", "Gittata"],
    ["velocita", "Velocità"], ["velocita_tiro", "Velocità del tiro"], ["fortuna", "Fortuna"]];
  const TIPI_PREMIO = { baby: "bambino co-op", personaggio: "personaggio", sfida: "sfida",
    altro: "nuovo elemento", dotazione: "dotazione iniziale" };
  const iniziale = (v) => v.nome_en.replace(/^(Tainted|The)\s+/, "").charAt(0);

  function testoCuori(lista) {
    return lista.map((c) => {
      const t = CUORI[c.tipo] || [c.tipo, c.tipo, ""];
      if (c.vuoto) return `${c.n} ${c.n === 1 ? "contenitore vuoto" : "contenitori vuoti"}`;
      return `${String(c.n).replace(".", ",")} ${c.n === 1 ? t[0] : t[1]}`;
    }).join(", ");
  }

  function iconeCuori(lista) {
    return lista.map((c) => {
      const cls = c.vuoto ? "c-vuoto" : (CUORI[c.tipo] || [])[2] || "";
      return `<span class="cuore ${cls}">${"♥".repeat(Math.min(Math.ceil(c.n), 12))}</span>`;
    }).join("");
  }

  // unisce i gruppi uguali vicini ("1 contenitore vuoto, 1 contenitore vuoto" -> "2 contenitori vuoti")
  const unisciCuori = (lista) => lista.reduce((acc, c) => {
    const u = acc[acc.length - 1];
    if (u && u.tipo === c.tipo && u.vuoto === c.vuoto) u.n += c.n; else acc.push({ ...c });
    return acc;
  }, []);

  function salute(f) {
    f = { ...f, salute: unisciCuori(f.salute), salute_sbloccabile: unisciCuori(f.salute_sbloccabile) };
    if (f.salute_speciale === "nessuna") return "Nessun cuore: muore al primo colpo.";
    if (f.salute_speciale === "casuale") return "Casuale (un mix di cuori rossi e d'anima).";
    if (f.salute_speciale === "invulnerabile") return "Invulnerabile (i danni li subisce l'altra forma).";
    let t = `<span aria-hidden="true">${iconeCuori(f.salute)}</span> ${esc(testoCuori(f.salute))}`;
    if (f.salute_sbloccabile.length) t += ` <span class="piccolo">(🔒 sbloccabile: ${esc(testoCuori(f.salute_sbloccabile))})</span>`;
    return t;
  }

  function rigaIniziale(r) {
    const v = r.k && D.perCodice.get(r.k);
    const nome = v ? `<a href="#/voce/${v.k}">${esc(haNomeIt(v) && r.testo === v.nome_en ? `${v.nome_it} (${v.nome_en})` : r.testo)}</a>` : esc(r.testo);
    return `<li>${nome}${r.sbloccabile ? ` <span class="etichetta bloccato" title="Va sbloccato">🔒</span>` : ""}</li>`;
  }

  function dotazione(f) {
    const righe = [...f.raccoglibili, ...f.oggetti];
    return righe.length ? `<ul>${righe.map(rigaIniziale).join("")}</ul>` : `<p class="piccolo">Nessun oggetto iniziale.</p>`;
  }

  function tabellaStat(f) {
    return `<table class="stat">${STAT.map(([k, t]) => {
      const val = f.stat[k];
      return `<tr><th>${t}</th><td>${val == null ? `<span class="base">base</span>` : esc(val)}</td></tr>`;
    }).join("")}</table>`;
  }

  function rigaSblocco(s) {
    const v = s.k && D.perCodice.get(s.k);
    let premio = s.premio_it || s.premio;
    if (v) premio = `<a href="#/voce/${v.k}">${esc(s.premio_it || (haNomeIt(v) ? `${v.nome_it} (${v.nome_en})` : v.nome_en))}</a>`;
    else premio = esc(premio);
    const tipo = TIPI_PREMIO[s.tipo];
    return `<li><div class="req">${collega(s.testo)}</div>
      <div class="premio">→ ${premio}${tipo ? ` <span class="etichetta">${tipo}</span>` : ""}</div>
      ${spunta([s.achievement_id], "Fatto", "Segna come fatto")}</li>`;
  }

  function filtraPersonaggi() {
    const parole = norm(statoPers.q).split(/\s+/).filter(Boolean);
    return D.personaggi.filter((v) => {
      if (statoPers.gruppo === "normali" && v.tainted) return false;
      if (statoPers.gruppo === "tainted" && !v.tainted) return false;
      if (statoPers.gruppo === "bloccati" && !v.sblocco) return false;
      if (!parole.length) return true;
      if (!v._cerca) v._cerca = norm([v.nome_it, v.nome_en, v.effetto, ...v.dettagli, v.birthright].join(" "));
      return parole.every((p) => v._cerca.includes(p));
    });
  }

  function rigaPersonaggio(v) {
    return `
      <li class="voce"><a href="#/voce/${v.k}">
        ${icona(v)}
        <span>
          <span class="nome">${esc(nomeVisibile(v))}</span>
          <span class="riassunto">${esc(v.effetto)}</span>
        </span>
        <span class="lato">
          ${lucchetto(v)}
          ${v.tr ? "" : `<span class="etichetta en" title="Non ancora tradotto">EN</span>`}
        </span>
      </a></li>`;
  }

  function elencoPersonaggi() {
    titolo.textContent = "Personaggi";
    vista.innerHTML = `
      <div class="cerca">
        <input id="qp" type="search" placeholder="Cerca un personaggio (es. Lilith, volo)"
          value="${esc(statoPers.q)}" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="search">
      </div>
      <div class="filtri">
        <select id="gruppo" aria-label="Gruppo">
          ${opzioni([["", "Tutti i personaggi"], ["normali", "Normali"], ["tainted", "Tainted"], ["bloccati", "Da sbloccare"]], statoPers.gruppo)}
        </select>
      </div>
      <p class="piccolo link-tainted"><a href="#/tainted">Come si sbloccano i personaggi Tainted →</a></p>
      <div id="gruppi"></div>`;
    const disegna = () => {
      const lista = filtraPersonaggi();
      const sel = document.getElementById("gruppo");
      sel.classList.toggle("attivo", sel.value !== "");
      const blocco = (t, l) => l.length ? `<h2 class="gruppo-titolo">${t} <span>${l.length}</span></h2>
        <ul class="elenco">${l.map(rigaPersonaggio).join("")}</ul>` : "";
      document.getElementById("gruppi").innerHTML = lista.length
        ? blocco("Personaggi normali", lista.filter((v) => !v.tainted)) +
          blocco("Personaggi Tainted", lista.filter((v) => v.tainted))
        : `<p class="vuoto">Nessun risultato.</p>`;
    };
    const q = document.getElementById("qp");
    q.addEventListener("input", () => { statoPers.q = q.value; disegna(); });
    document.getElementById("gruppo").addEventListener("change", (e) => { statoPers.gruppo = e.target.value; disegna(); });
    disegna();
    window.scrollTo(0, statoPers.scroll);
  }

  function schedaPersonaggio(v) {
    titolo.textContent = nomeVisibile(v);
    const segni = v.sblocchi.filter((s) => s.segno);
    const altri = v.sblocchi.filter((s) => !s.segno);
    const altroNome = v.tainted ? null : D.personaggi.find((x) => x.tainted && x.id === v.id + 17);
    const qui = `#/voce/${v.k}`;
    const normale = v.tainted ? D.personaggi.find((x) => x.id === v.id - 17) : null;
    const forme = v.forme.map((f) => `
        <section class="riquadro">
          <h3>Seconda forma: ${esc(f.nome_en)}</h3>
          <p><strong>Salute:</strong> ${salute(f)}</p>
          ${tabellaStat(f)}
          ${f.raccoglibili.length || f.oggetti.length ? dotazione(f) : ""}
        </section>`).join("");

    vista.innerHTML = `
      <article class="dettaglio">
        <div class="intestazione">
          <div class="tessera${v.cat === "oggetto" ? " tq" + (qual(v) ?? 0) : ""}">${icona(v, true)}</div>
          <div>
            <h2>${esc(nomeVisibile(v))}</h2>
            ${haNomeIt(v) ? `<div class="nome-en">Nel gioco: <strong>${esc(v.nome_en)}</strong></div>` : ""}
          </div>
        </div>
        <div class="etichette">
          <span class="etichetta">${v.tainted ? "Personaggio Tainted" : "Personaggio"}</span>
          <span class="etichetta dlc">${esc(nomeDlc(v.dlc))}</span>
          ${v.sblocco ? `<span class="etichetta bloccato">🔒 Da sbloccare</span>` : `<span class="etichetta">Disponibile da subito</span>`}
        </div>

        ${v.tr ? "" : `<p class="avviso piccolo">Traduzione in arrivo: per ora il testo è quello originale della wiki, in inglese.</p>`}
        ${avvisoVersione(v)}

        <section class="riquadro">
          <h3>In breve</h3>
          <p>${collega(v.effetto, qui)}</p>
          ${v.dettagli.length ? `<ul>${v.dettagli.map((d) => `<li>${collega(d, qui)}</li>`).join("")}</ul>` : ""}
        </section>

        <section class="riquadro">
          <h3>Salute e statistiche iniziali</h3>
          <p><strong>Salute:</strong> ${salute(v)}</p>
          ${tabellaStat(v)}
          <p class="piccolo">«base» = valore iniziale standard, come Isaac. × = moltiplicatore. — = non applicabile.</p>
        </section>

        <section class="riquadro">
          <h3>Parte con</h3>
          ${dotazione(v)}
        </section>
        ${forme}

        ${v.birthright ? `
        <section class="riquadro">
          <h3>Con ${linkVoce("Birthright")}</h3>
          <p>${collega(v.birthright, qui)}</p>
        </section>` : ""}

        ${v.sblocco ? `
        <section class="riquadro sblocco">
          <h3>Come si sblocca</h3>
          <p>${collega(v.sblocco.testo, qui)}</p>
          ${spunta([v.sblocco.achievement_id], "Sbloccato", "Segna come sbloccato")}
          <p class="fonte-link">Achievement «${esc(v.sblocco.achievement)}»</p>
        </section>` : ""}

        ${segni.length ? `
        <section class="riquadro">
          <h3>Segni di completamento e premi (${new Set(segni.map((x) => x.segno)).size})</h3>
          <p class="piccolo">Cosa sblocchi completando ogni traguardo giocando con ${esc(nomeVisibile(v))}.</p>
          <ul class="sblocchi">${segni.map(rigaSblocco).join("")}</ul>
        </section>` : ""}

        ${altri.length ? `
        <section class="riquadro">
          <h3>Altri sblocchi legati a ${esc(nomeVisibile(v))}</h3>
          <ul class="sblocchi">${altri.map(rigaSblocco).join("")}</ul>
        </section>` : ""}

        ${altroNome || normale ? `<p class="fonte-link">${altroNome ? `Versione Tainted: <a href="#/voce/${altroNome.k}">${esc(nomeVisibile(altroNome))}</a>`
          : `Versione normale: <a href="#/voce/${normale.k}">${esc(nomeVisibile(normale))}</a>`}</p>` : ""}

        <p class="fonte-link">Fonte: <a href="${esc(v.fonte)}" target="_blank" rel="noopener">pagina della wiki (in inglese)</a>,
          licenza CC BY-SA 4.0.${v.tr ? " Testo tradotto e adattato." : ""}</p>
      </article>`;
    window.scrollTo(0, 0);
  }

  // ------------------------------------------------------------ sfide
  const GRUPPI_DLC_SFIDE = ["rebirth", "afterbirth", "afterbirth+", "repentance"];
  const siNo = (b) => b ? "sì" : "no";

  function filtraSfide() {
    const parole = norm(statoSfide.q).split(/\s+/).filter(Boolean);
    const f = statoSfide.filtro;
    return D.sfide.filter((v) => {
      if (f === "libere" && v.sblocco) return false;
      if (f === "bloccate" && !v.sblocco) return false;
      if (f === "bendato" && !v.bendato) return false;
      if (f === "tesoro" && !v.stanze_tesoro) return false;
      if (!parole.length) return true;
      if (!v._cerca) {
        v._cerca = norm([v.nome_it, v.nome_en, v.regole, ...v.dettagli, ...v.consigli, v.personaggio.nome,
          ...v.obiettivo, ...[...v.oggetti, ...v.trinket].map((r) => r.testo), v.premio.achievement].join(" "));
      }
      return parole.every((p) => v._cerca.includes(p));
    });
  }

  const obiettivo = (v) => v.obiettivo_speciale || "Sconfiggi " + v.obiettivo.join(" o ");

  function rigaSfida(v) {
    return `
      <li class="voce"><a href="#/voce/${v.k}">
        <span class="segno c-sfida" aria-hidden="true">${v.id}</span>
        <span>
          <span class="nome">${esc(nomeVisibile(v))}</span>
          <span class="riassunto">${esc(v.personaggio.nome)} · ${esc(obiettivo(v))}${v.bendato ? " · bendato" : ""}</span>
        </span>
        <span class="lato">
          ${sfidaCompletata(v) ? `<span class="etichetta fatto" title="Completata">✓</span>` : !sbloccata(v) ? `<span class="etichetta bloccato" title="Va sbloccata">🔒</span>` : ""}
          ${v.tr ? "" : `<span class="etichetta en" title="Non ancora tradotta">EN</span>`}
        </span>
      </a></li>`;
  }

  function elencoSfide() {
    titolo.textContent = "Sfide";
    vista.innerHTML = `
      <div class="cerca">
        <input id="qs" type="search" placeholder="Cerca una sfida (es. bendato, Mom's Knife)"
          value="${esc(statoSfide.q)}" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="search">
      </div>
      <div class="filtri">
        <select id="filtro-sfide" aria-label="Filtro">
          ${opzioni([["", "Tutte le sfide"], ["libere", "Disponibili da subito"], ["bloccate", "Da sbloccare"],
            ["bendato", "Senza lacrime (bendato)"], ["tesoro", "Con Stanze del Tesoro"]], statoSfide.filtro)}
        </select>
      </div>
      <div id="gruppi"></div>`;
    const disegna = () => {
      const lista = filtraSfide();
      const sel = document.getElementById("filtro-sfide");
      sel.classList.toggle("attivo", sel.value !== "");
      document.getElementById("gruppi").innerHTML = lista.length
        ? GRUPPI_DLC_SFIDE.map((d) => {
          const l = lista.filter((v) => v.dlc === d);
          return l.length ? `<h2 class="gruppo-titolo">${esc(nomeDlc(d))} <span>${l.length}</span></h2>
            <ul class="elenco">${l.map(rigaSfida).join("")}</ul>` : "";
        }).join("")
        : `<p class="vuoto">Nessun risultato.</p>`;
    };
    const q = document.getElementById("qs");
    q.addEventListener("input", () => { statoSfide.q = q.value; disegna(); });
    document.getElementById("filtro-sfide").addEventListener("change", (e) => { statoSfide.filtro = e.target.value; disegna(); });
    disegna();
    window.scrollTo(0, statoSfide.scroll);
  }

  function premioSfida(p) {
    const voci = p.voci.map((k) => D.perCodice.get(k)).filter(Boolean);
    if (p.testo) {
      const link = voci.length ? ` (${voci.map((v) => `<a href="#/voce/${v.k}">${esc(nomeVisibile(v))}</a>`).join(", ")})` : "";
      return `<p>${esc(p.testo)}${link}</p>`;
    }
    if (!voci.length) return `<p>${esc(p.achievement)}</p>`;
    return `<ul>${voci.map((v) => `<li><a href="#/voce/${v.k}">${esc(haNomeIt(v) ? `${v.nome_it} (${v.nome_en})` : v.nome_en)}</a>
      <span class="etichetta">${esc(v.cat === "personaggio" ? "personaggio" : nomeTipo(v.tipo).split(" (")[0])}</span></li>`).join("")}</ul>`;
  }

  function schedaSfida(v) {
    titolo.textContent = nomeVisibile(v);
    const pers = v.personaggio.k && D.perCodice.get(v.personaggio.k);
    const dotazione = [...v.oggetti, ...v.trinket, ...v.raccoglibili];
    const qui = `#/voce/${v.k}`;
    vista.innerHTML = `
      <article class="dettaglio">
        <div class="intestazione">
          <span class="segno grande c-sfida" aria-hidden="true">${v.id}</span>
          <div>
            <h2>${esc(nomeVisibile(v))}</h2>
            <div class="nome-en">Sfida n. ${v.id}</div>
          </div>
        </div>
        <div class="etichette">
          <span class="etichetta dlc">${esc(nomeDlc(v.dlc))}</span>
          ${v.bendato ? `<span class="etichetta attivo">Bendato: niente lacrime</span>` : ""}
          ${v.sblocco ? `<span class="etichetta bloccato">🔒 Da sbloccare</span>` : `<span class="etichetta">Disponibile da subito</span>`}
        </div>

        ${v.tr ? "" : `<p class="avviso piccolo">Traduzione in arrivo: per ora il testo è quello originale della wiki, in inglese.</p>`}
        ${avvisoVersione(v)}

        <section class="riquadro">
          <h3>Regole</h3>
          <p>${collega(v.regole, qui)}</p>
        </section>

        <section class="riquadro">
          <h3>In sintesi</h3>
          <table class="stat">
            <tr><th>Personaggio</th><td>${pers ? `<a href="#/voce/${pers.k}">${esc(nomeVisibile(pers))}</a>` : esc(v.personaggio.nome)}</td></tr>
            <tr><th>Obiettivo</th><td>${collega(obiettivo(v), qui)}</td></tr>
            <tr><th>Salute</th><td>${v.salute_testo ? esc(v.salute_testo) : `<span aria-hidden="true">${iconeCuori(v.salute)}</span> ${esc(testoCuori(v.salute))}`}${v.salute_nota ? ` <span class="piccolo">(${esc(v.salute_nota)})</span>` : ""}</td></tr>
            <tr><th>Stanze del Tesoro</th><td>${siNo(v.stanze_tesoro)}</td></tr>
            <tr><th>Negozi</th><td>${siNo(v.negozi)}</td></tr>
            ${v.maledizioni.length ? `<tr><th>Maledizioni fisse</th><td>${v.maledizioni.map(esc).join("<br>")}</td></tr>` : ""}
          </table>
        </section>

        <section class="riquadro">
          <h3>Parte con</h3>
          ${dotazione.length ? `<ul>${dotazione.map(rigaIniziale).join("")}</ul>` : `<p class="piccolo">Nessun oggetto speciale.</p>`}
        </section>

        ${v.dettagli.length ? `
        <section class="riquadro">
          <h3>Cosa la rende difficile</h3>
          <ul>${v.dettagli.map((d) => `<li>${collega(d, qui)}</li>`).join("")}</ul>
        </section>` : ""}

        ${v.consigli.length ? `
        <section class="riquadro">
          <h3>Consigli (dalla wiki)</h3>
          <ul>${v.consigli.map((d) => `<li>${collega(d, qui)}</li>`).join("")}</ul>
        </section>` : ""}

        <section class="riquadro sblocco">
          <h3>Come si sblocca</h3>
          <p>${v.sblocco ? collega(v.sblocco.testo, qui) : "È disponibile dall'inizio."}</p>
          ${v.sblocco ? spunta([v.sblocco.achievement_id], "Sbloccata", "Segna come sbloccata") : ""}
          ${v.sblocco ? `<p class="fonte-link">Achievement n. ${esc(v.sblocco.achievement_id)} «${esc(v.sblocco.achievement)}»</p>` : ""}
        </section>

        <section class="riquadro">
          <h3>Premio per averla completata</h3>
          ${premioSfida(v.premio)}
          ${spunta([v.premio.achievement_id], "Completata", "Segna come completata")}
          <p class="fonte-link">Achievement n. ${esc(v.premio.achievement_id)} «${esc(v.premio.achievement)}»</p>
        </section>

        <p class="fonte-link">Fonte: <a href="${esc(v.fonte)}" target="_blank" rel="noopener">pagina della wiki (in inglese)</a>,
          licenza CC BY-SA 4.0.${v.tr ? " Testo tradotto e adattato." : ""}</p>
      </article>`;
    window.scrollTo(0, 0);
  }

  // ------------------------------------------------------------ pagina progressi
  const statoProg = { q: "", vista: "da_fare", aperti: new Set(["consigli"]) };

  // Consigli: solo cose di cui conosciamo i prerequisiti (o che non ne hanno), ordinate per
  // quello che sbloccano. Nessuna opinione: ogni consiglio dice il perché.
  function valoreVoce(v) {
    if (v.cat === "personaggio") return 100;
    if (v.cat === "sfida") return 40;
    if (v.cat === "oggetto") return [5, 10, 20, 35, 50][qual(v) ?? 0];
    return 10;
  }

  function prerequisito(a) {
    // ritorna [ok, testo]: ok=false se manca qualcosa che sappiamo essere necessario
    if (a.segno) {
      const p = D.perCodice.get(a.segno.k);
      return [sbloccata(p), `serve ${nomeVisibile(p)}`];
    }
    if (a.sfida) {
      const sf = D.perCodice.get(a.sfida);
      return [sbloccata(sf), `serve la sfida ${sf.nome_en} sbloccata`];
    }
    const tainted = a.voci.map((k) => D.perCodice.get(k)).find((v) => v && v.cat === "personaggio" && v.tainted);
    if (tainted) {
      const normale = D.personaggi.find((x) => x.id === tainted.id - 17);
      return [sbloccata(normale), `serve ${nomeVisibile(normale)}`];
    }
    return [true, ""];
  }

  function consigli() {
    const out = [];
    for (const a of D.obiettivi) {
      if (fatto(a.id)) continue;
      const voci = a.voci.map((k) => D.perCodice.get(k)).filter(Boolean)
        .filter((v) => !(v.cat === "sfida" && a.sfida === v.k));
      let punti = voci.reduce((t, v) => t + valoreVoce(v), 0);
      if (!voci.length && a.premio && a.premio !== "Solo traguardo") punti += 5;
      if (!punti) continue;
      const [ok] = prerequisito(a);
      if (!ok) continue;
      const perche = [];
      voci.forEach((v) => {
        if (v.cat === "personaggio") perche.push(`nuovo personaggio, con ${new Set(v.sblocchi.filter((x) => x.segno).map((x) => x.segno)).size} segni di completamento da fare`);
        else if (v.cat === "sfida") perche.push("apre una nuova sfida");
        else if (v.cat === "oggetto" && qual(v) >= 3) perche.push(`oggetto di qualità ${qual(v)}`);
      });
      if (a.segno) perche.push(`segno di completamento di ${nomeVisibile(D.perCodice.get(a.segno.k))}`);
      if (a.sfida) perche.push("sfida già disponibile");
      out.push({ a, voci, punti, perche });
    }
    return out.sort((x, y) => y.punti - x.punti || x.a.id - y.a.id).slice(0, 10);
  }

  function linkVoci(voci, premio) {
    const l = voci.map((v) => `<a href="#/voce/${v.k}">${esc(haNomeIt(v) ? `${v.nome_it} (${v.nome_en})` : v.nome_en)}</a>`);
    if (premio && premio !== "Solo traguardo") l.push(esc(premio));
    return l.join(", ") || `<span class="piccolo">${esc(premio || "—")}</span>`;
  }

  // conLink: nomi collegati nel testo (non nella lista lunga di Progressi, che deve restare veloce)
  function rigaObiettivo(a, conLink) {
    const voci = a.voci.map((k) => D.perCodice.get(k)).filter(Boolean);
    return `<li class="${fatto(a.id) ? "fatto" : ""}">
      ${spunta([a.id], "", "")}
      <div><div class="req">${conLink ? collega(a.req) : esc(a.req)}</div>
        <div class="premio">→ ${linkVoci(voci, a.premio)}</div>
        <div class="piccolo">n. ${a.id} «${esc(a.nome)}»</div></div></li>`;
  }

  // ---- trofei PS5
  const GRADI = { platinum: "Platino", gold: "Oro", silver: "Argento", bronze: "Bronzo" };
  // con Repentance senza "+" i 4 trofei online non si possono ottenere: non contano nei totali
  const trofeoPossibile = (t) => !(t.plus && suRep());
  const trofeiPossibili = () => D.trofei.filter(trofeoPossibile);
  function trofeoOttenuto(t) {
    if (t.ach) return fatto(t.ach);
    // su PlayStation il Platino chiede solo i trofei del gioco base (non quelli dei DLC)
    if (t.grado === "platinum") return D.trofei.every((x) => x === t || x.gruppo !== t.gruppo || trofeoOttenuto(x));
    return trofeiAMano.has(t.nome);
  }
  function rigaTrofeo(t) {
    const a = t.ach ? D.perAch.get(t.ach) : null;
    const ok = trofeoOttenuto(t);
    const voci = a ? a.voci.map((k) => D.perCodice.get(k)).filter(Boolean) : [];
    const premio = a && (voci.length || (a.premio && a.premio !== "Solo traguardo"))
      ? `<div class="premio">Sblocca: ${linkVoci(voci, a.premio)}</div>` : "";
    const bottone = t.ach ? spunta([t.ach], "Ottenuto", "Segna come ottenuto")
      : t.grado === "platinum" ? `<span class="etichetta${ok ? " fatto" : ""}">${ok ? "✓ Ottenuto" : "si spunta da solo"}</span>`
      : `<button class="spunta${ok ? " si" : ""}" data-trofeo="${esc(t.nome)}" aria-pressed="${ok}">
          <span class="casella" aria-hidden="true">${ok ? "✓" : ""}</span>${ok ? "Ottenuto" : "Segna come ottenuto"}</button>`;
    return `<li class="${ok ? "fatto" : ""}${trofeoPossibile(t) ? "" : " impossibile"}">
      <div class="req"><span class="coppa ${t.grado}" title="${GRADI[t.grado] || ""}" aria-label="Trofeo ${GRADI[t.grado] || ""}">🏆</span>
        <strong>${esc(t.nome)}</strong>${t.rarita != null ? ` <span class="piccolo">(${t.rarita}%)</span>` : ""}</div>
      <div>${esc(t.testo || (a ? a.req : ""))}</div>
      ${premio}
      ${t.plus ? `<div class="piccolo">${suRep() ? "<strong>Non ottenibile con la tua versione</strong> (serve Repentance+): non conta nel totale."
        : "Esiste solo con Repentance+ (gioco online e descrizioni degli oggetti)."}</div>` : ""}
      ${bottone}</li>`;
  }
  vista.addEventListener("click", (e) => {
    const b = e.target.closest("[data-trofeo]");
    if (!b) return;
    e.preventDefault();
    const n = b.dataset.trofeo;
    if (trofeiAMano.has(n)) trofeiAMano.delete(n); else trofeiAMano.add(n);
    salvaProgressi();
    ridisegna();
  });

  function barra(t, n, tot) {
    const pc = tot ? Math.round((n / tot) * 100) : 0;
    return `<div class="barra-riga"><div class="barra-testo"><span>${esc(t)}</span><span>${n} / ${tot}</span></div>
      <div class="barra" role="progressbar" aria-valuenow="${pc}" aria-valuemin="0" aria-valuemax="100"><span style="width:${pc}%"></span></div></div>`;
  }

  function sezioneProg(id, titoloSez, corpo) {
    return `<details class="riquadro sezione-prog" data-id="${id}"${statoProg.aperti.has(id) ? " open" : ""}>
      <summary><h3>${titoloSez}</h3></summary>${statoProg.aperti.has(id) ? corpo() : ""}</details>`;
  }

  function paginaProgressi() {
    titolo.textContent = "Progressi";
    const bloccabili = D.voci.filter((v) => v.sblocco);
    const segniTot = D.personaggi.reduce((t, p) => t + Object.keys(D.segniPer.get(p.k) || {}).length, 0);
    const segniFatti = D.personaggi.reduce((t, p) =>
      t + Object.values(D.segniPer.get(p.k) || {}).filter(tuttiFatti).length, 0);

    const corpoConsigli = () => {
      const lista = consigli();
      if (!lista.length) return `<p class="piccolo">Niente da suggerire: hai completato tutto quello che la guida conosce!</p>`;
      return `<p class="piccolo">Calcolati dai tuoi progressi: solo traguardi di cui hai già i requisiti noti
        (il personaggio o la sfida necessari), ordinati per quello che sbloccano.</p>
        <ul class="sblocchi">${lista.map((c) => `<li>
          <div class="req">${esc(c.a.req)}</div>
          <div class="premio">→ ${linkVoci(c.voci, c.a.premio)}</div>
          ${c.perche.length ? `<div class="piccolo">Perché: ${esc(c.perche.join("; "))}.</div>` : ""}
          ${spunta([c.a.id], "Fatto", "Segna come fatto")}</li>`).join("")}</ul>`;
    };

    const corpoPersonaggi = () => D.personaggi.map((p) => {
      const segni = D.segniPer.get(p.k) || {};
      const ordine = Object.keys(D.meta.segni || {}).filter((k) => segni[k]);
      return `<div class="pers-prog">
        <div class="pers-testa"><a href="#/voce/${p.k}">${esc(nomeVisibile(p))}</a>
          ${p.sblocco ? spunta([p.sblocco.achievement_id], "Sbloccato", "Bloccato") : `<span class="piccolo">disponibile da subito</span>`}</div>
        <div class="segni-griglia">${ordine.map((k) => {
          const ids = segni[k];
          const ok = tuttiFatti(ids);
          return `<button class="spunta chip${ok ? " si" : ""}" data-ach="${ids.join(",")}" aria-pressed="${ok}">${esc(D.meta.segni[k])}</button>`;
        }).join("")}</div></div>`;
    }).join("");

    const corpoTrofei = () => {
      const gruppi = [...new Set(D.trofei.map((t) => t.gruppo))];
      return `<p class="piccolo">Gli 84 trofei della versione PS5. Quasi tutti coincidono con un achievement del gioco:
        spuntare il trofeo o l'achievement è la stessa cosa. Tra parentesi quanti giocatori PS5 ce l'hanno.
        Il Platino richiede solo i trofei del gioco base.${suRep() ? " Con Repentance senza \"+\" i 4 trofei online non si possono ottenere: il totale è 80." : ""}</p>
        ${gruppi.map((g) => {
          const lista = D.trofei.filter((t) => t.gruppo === g);
          const possibili = lista.filter(trofeoPossibile);
          return `<h4 class="gruppo-trofei">${esc(g)} <span class="piccolo">${possibili.filter(trofeoOttenuto).length} / ${possibili.length}</span></h4>
            <ul class="sblocchi trofei">${lista.map(rigaTrofeo).join("")}</ul>`;
        }).join("")}`;
    };

    const corpoSfide = () => `<ul class="sblocchi">${D.sfide.map((v) => `<li>
      <div class="req"><a href="#/voce/${v.k}">${v.id}. ${esc(nomeVisibile(v))}</a>
        ${sbloccata(v) ? "" : `<span class="etichetta bloccato">🔒 da sbloccare</span>`}</div>
      ${spunta([v.premio.achievement_id], "Completata", "Segna come completata")}</li>`).join("")}</ul>`;

    const corpoTutti = () => `
      <div class="cerca interno"><input id="qa" type="search" placeholder="Cerca (es. Satan, Cain, Greed)"
        value="${esc(statoProg.q)}" autocomplete="off" autocorrect="off" spellcheck="false"></div>
      <div class="filtri"><select id="vista-ach" aria-label="Mostra">
        ${opzioni([["da_fare", "Da fare"], ["fatti", "Fatti"], ["tutti", "Tutti"]], statoProg.vista)}</select></div>
      <ul class="sblocchi obiettivi" id="lista-ach"></ul>`;

    vista.innerHTML = `
      <div class="testo">
        ${salvataggioOk ? "" : `<p class="avviso">Attenzione: questo browser non permette di salvare i progressi (forse sei in navigazione privata).</p>`}
        ${sceltaVersione()}
        ${suRep() ? `<p class="piccolo">Con Repentance (senza +) non contano i 4 achievement che esistono solo in Repentance+ (gioco online e descrizioni degli oggetti).</p>` : ""}
        <p class="avviso piccolo">I progressi restano <strong>solo su questo dispositivo</strong>. Su iPhone l'app
          aggiunta alla schermata Home e Safari hanno memorie separate: installa prima l'app e segna i progressi lì.
          Ogni tanto fai un backup (in fondo alla pagina).</p>
      </div>
      <section class="riquadro">
        <h3>Riepilogo</h3>
        ${barra("Achievement", D.obiettivi.filter((a) => fatto(a.id)).length, D.obiettivi.length)}
        ${barra("Personaggi sbloccati", D.personaggi.filter(sbloccata).length, D.personaggi.length)}
        ${barra("Segni di completamento", segniFatti, segniTot)}
        ${barra("Sfide completate", D.sfide.filter(sfidaCompletata).length, D.sfide.length)}
        ${D.trofei.length ? barra("Trofei PS5", trofeiPossibili().filter(trofeoOttenuto).length, trofeiPossibili().length) : ""}
        ${barra("Oggetti, trinket, carte e pillole sbloccati", bloccabili.filter(sbloccata).length, bloccabili.length)}
        <p class="piccolo">Nell'ultima riga contano solo le voci che vanno sbloccate.</p>
      </section>
      ${sezioneProg("consigli", "Cosa ti conviene sbloccare adesso", corpoConsigli)}
      ${D.trofei.length ? sezioneProg("trofei", `Trofei PS5 (${trofeiPossibili().filter(trofeoOttenuto).length} / ${trofeiPossibili().length})`, corpoTrofei) : ""}
      ${sezioneProg("personaggi", "Personaggi e segni di completamento", corpoPersonaggi)}
      ${sezioneProg("sfide", "Sfide", corpoSfide)}
      ${sezioneProg("tutti", `Tutti gli achievement (${D.obiettivi.length})`, corpoTutti)}
      <section class="riquadro">
        <h3>Backup dei progressi</h3>
        <p class="piccolo">Salva una copia per non perdere i progressi o per spostarli su un altro dispositivo.</p>
        <div class="bottoni">
          <button class="bottone" id="b-scarica">Salva file di backup</button>
          <button class="bottone" id="b-copia">Copia come testo</button>
          <label class="bottone">Carica file di backup<input type="file" id="b-file" accept=".json,application/json,text/plain" hidden></label>
        </div>
        <textarea id="b-testo" rows="3" placeholder="…oppure incolla qui il testo del backup"></textarea>
        <div class="bottoni">
          <button class="bottone" id="b-importa">Importa il testo incollato</button>
          <button class="bottone pericolo" id="b-azzera">Azzera tutti i progressi</button>
        </div>
        <p class="piccolo" id="b-esito" role="status"></p>
      </section>`;

    vista.querySelectorAll("details.sezione-prog").forEach((d) => {
      d.addEventListener("toggle", () => {
        const id = d.dataset.id;
        if (d.open === statoProg.aperti.has(id)) return;
        if (d.open) statoProg.aperti.add(id); else statoProg.aperti.delete(id);
        ridisegna();
      });
    });

    const lista = document.getElementById("lista-ach");
    if (lista) {
      const disegna = () => {
        const parole = norm(statoProg.q).split(/\s+/).filter(Boolean);
        const sel = D.obiettivi.filter((a) => {
          if (statoProg.vista === "da_fare" && fatto(a.id)) return false;
          if (statoProg.vista === "fatti" && !fatto(a.id)) return false;
          if (!parole.length) return true;
          if (!a._cerca) a._cerca = norm([a.nome, a.req, a.premio, ...a.voci.map((k) => {
            const v = D.perCodice.get(k); return v ? `${v.nome_it || ""} ${v.nome_en}` : "";
          })].join(" "));
          return parole.every((p) => a._cerca.includes(p));
        });
        lista.innerHTML = sel.length ? sel.map((a) => rigaObiettivo(a)).join("") : `<li class="vuoto">Nessun achievement.</li>`;
      };
      const q = document.getElementById("qa");
      q.addEventListener("input", () => { statoProg.q = q.value; disegna(); });
      document.getElementById("vista-ach").addEventListener("change", (e) => { statoProg.vista = e.target.value; disegna(); });
      disegna();
    }

    // ---- backup
    const esito = (t) => { document.getElementById("b-esito").textContent = t; };
    const testoBackup = () => JSON.stringify({ app: "isaac-guida", versione: 1,
      esportato: new Date().toISOString(), fatti: [...fatti].sort((a, b) => a - b), trofei: [...trofeiAMano] });
    document.getElementById("b-scarica").addEventListener("click", async () => {
      const nome = `isaac-progressi-${new Date().toISOString().slice(0, 10)}.json`;
      const file = new File([testoBackup()], nome, { type: "application/json" });
      try {
        if (navigator.canShare && navigator.canShare({ files: [file] })) {
          await navigator.share({ files: [file], title: "Backup progressi Isaac" });
          esito("Backup condiviso: salvalo in File o mandalo dove preferisci.");
          return;
        }
      } catch (e) { if (e.name === "AbortError") return; }
      const a = document.createElement("a");
      a.href = URL.createObjectURL(file);
      a.download = nome;
      document.body.appendChild(a);
      a.click();
      setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
      esito("File di backup creato: " + nome);
    });
    document.getElementById("b-copia").addEventListener("click", async () => {
      const t = testoBackup();
      const area = document.getElementById("b-testo");
      try {
        await navigator.clipboard.writeText(t);
        esito("Testo del backup copiato: incollalo in una nota o in un messaggio a te stesso.");
      } catch (e) {
        area.value = t;
        area.select();
        esito("Copia automatica non disponibile: il testo è nel riquadro, selezionalo e copialo a mano.");
      }
    });
    const importa = (testo) => {
      let dati;
      try { dati = JSON.parse(testo); } catch (e) { esito("Il testo non è un backup valido."); return; }
      if (!dati || dati.app !== "isaac-guida" || !Array.isArray(dati.fatti)) { esito("Questo non sembra un backup della guida."); return; }
      const ids = dati.fatti.filter((i) => Number.isInteger(i) && D.perAch.has(i));
      const soliSegni = dati.fatti.filter((i) => Number.isInteger(i) && (D.perAch.get(i - SOLO_SEGNO) || {}).segno_a_parte);
      const attuali = [...fatti].filter((i) => i < SOLO_SEGNO).length;
      if (!confirm(`Sostituire i progressi attuali (${attuali} achievement) con quelli del backup (${ids.length})?`)) return;
      fatti.clear();
      [...ids, ...soliSegni].forEach((i) => segna(i, true));
      trofeiAMano.clear();
      if (Array.isArray(dati.trofei)) dati.trofei.forEach((n) => typeof n === "string" && trofeiAMano.add(n));
      salvaProgressi();
      ridisegna();
      esito(`Backup importato: ${ids.length} achievement.`);
    };
    document.getElementById("b-importa").addEventListener("click", () => importa(document.getElementById("b-testo").value.trim()));
    document.getElementById("b-file").addEventListener("change", async (e) => {
      const f = e.target.files[0];
      if (f) importa(await f.text());
      e.target.value = "";
    });
    document.getElementById("b-azzera").addEventListener("click", () => {
      if (!fatti.size) { esito("Non ci sono progressi da azzerare."); return; }
      if (!confirm("Cancellare tutti i progressi salvati su questo dispositivo? Non si può annullare (a meno che tu non abbia un backup).")) return;
      fatti.clear();
      trofeiAMano.clear();
      salvaProgressi();
      ridisegna();
    });
  }

  // ------------------------------------------------------------ altre pagine
  function prossimamente(nome, testo) {
    titolo.textContent = nome;
    vista.innerHTML = `<div class="testo"><p class="vuoto">In arrivo.<br>${esc(testo)}</p></div>`;
    window.scrollTo(0, 0);
  }

  // ------------------------------------------------------------ riconoscimento da foto (prova)
  // Tutto sul telefono: js/scan.js confronta la parte di foto scelta con le icone salvate.
  // riq = riquadro sulla foto, usato = riquadro dell'ultimo risultato, trovato = riquadro trovato col tocco, dito = punto toccato,
  // attesa = tocco arrivato mentre le icone si stavano ancora preparando
  const scan = { img: null, url: "", vista: null, riq: null, usato: null, trovato: false, dito: null, attesa: null, risultati: [] };
  let scanCaricato = null;
  function caricaScan() {
    if (!scanCaricato) {
      scanCaricato = new Promise((ok, no) => {
        const s = document.createElement("script");
        s.src = "js/scan.js";
        s.onload = ok;
        s.onerror = () => { scanCaricato = null; no(new Error("scan.js")); };
        document.head.appendChild(s);
      });
    }
    return scanCaricato;
  }

  function paginaScansione() {
    titolo.textContent = "Riconosci da foto";
    btnIndietro.hidden = false;
    vista.innerHTML = `
      <div class="testo scansione">
        <p class="scan-intro">Fotografa la TV, poi <strong>disegna con il dito un riquadro intorno all'oggetto</strong>, oppure toccalo: lo cerco io tra le icone del gioco.</p>
        <div class="scan-scelte">
          <label class="bottone scan-scegli">📷 Scatta foto
            <input type="file" accept="image/*" capture="environment" id="scan-foto" hidden></label>
          <label class="bottone scan-scegli">🖼️ Dalla galleria
            <input type="file" accept="image/*" id="scan-file" hidden></label>
        </div>
        <div class="scan-area" id="scan-area" hidden>
          <div class="scan-cornice">
            <canvas id="scan-tela" role="img" aria-label="La tua foto: tocca l'oggetto da riconoscere"></canvas>
            <span class="scan-guida" id="scan-guida" hidden>Disegna un riquadro intorno all'oggetto</span>
          </div>
          <div class="scan-comandi">
            <button class="bottone" id="scan-zoom" disabled>🔍 Ingrandisci</button>
            <button class="bottone" id="scan-tutta" disabled>Foto intera</button>
          </div>
        </div>
        <p class="scan-stato" id="scan-stato" aria-live="polite"></p>
        <div id="scan-risultati"></div>
        <p class="piccolo scan-nota">Più il riquadro è vicino all'oggetto, meglio lo riconosco: lascia fuori il piedistallo e il prezzo,
          se riesci. Puoi anche solo toccare l'oggetto.
          Riconosce oggetti e trinket, non pillole, carte o personaggi. Funziona tutto sul telefono, anche senza internet.
          È una prova: controlla sempre la scheda.</p>
      </div>`;
    const area = document.getElementById("scan-area");
    const tela = document.getElementById("scan-tela");
    const ctx = tela.getContext("2d");
    const guida = document.getElementById("scan-guida");
    const statoEl = document.getElementById("scan-stato");
    const bZoom = document.getElementById("scan-zoom");
    const bTutta = document.getElementById("scan-tutta");
    const lista = document.getElementById("scan-risultati");
    const voci = D.voci.filter((v) => (v.cat === "oggetto" || v.cat === "trinket") && v.img);
    const calma = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const ATTESA = "Un attimo, mi sto ancora preparando…";

    // le icone si preparano subito, in silenzio: di solito sono pronte prima che la foto sia scattata.
    // Se non ci riesce (per esempio senza internet) si riprova al tocco dopo.
    let pronta = false, inCorso = null;
    function preparaIcone() {
      if (pronta || inCorso) return;
      inCorso = caricaScan()
        .then(() => window.Scansione.prepara(voci))
        .then(() => {
          pronta = true;
          if (statoEl.textContent === ATTESA) statoEl.textContent = "";
          if (scan.attesa) { const p = scan.attesa; scan.attesa = null; tocca(p); }
          else if (scan.riq && !scan.risultati.length) cercaOra(true);
        })
        .catch(() => {
          scan.attesa = null;
          statoEl.textContent = "Non riesco a preparare il riconoscimento: le icone non si caricano. Riprova con internet.";
        })
        .finally(() => { inCorso = null; });
    }
    preparaIcone();

    // la foto si disegna nella tela (non più alta di metà schermo); "vista" è la parte di foto mostrata (per lo zoom)
    const scala = () => tela.width / scan.vista.w;
    function disegna() {
      const v = scan.vista;
      const larg = area.clientWidth || 340;
      const alt = Math.max(220, Math.round(window.innerHeight * 0.55));
      const cssW = Math.min(larg, Math.round(alt * v.w / v.h)), cssH = Math.round(cssW * v.h / v.w);
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      tela.style.width = cssW + "px";
      tela.style.height = cssH + "px";
      if (tela.width !== Math.round(cssW * dpr)) tela.width = Math.round(cssW * dpr);
      if (tela.height !== Math.round(cssH * dpr)) tela.height = Math.round(cssH * dpr);
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(scan.img, v.x, v.y, v.w, v.h, 0, 0, tela.width, tela.height);
      const r = scan.riq;
      if (r) {
        const s = scala(), x = (r.x - v.x) * s, y = (r.y - v.y) * s, w = r.w * s, h = r.h * s;
        ctx.fillStyle = "rgba(0,0,0,.45)";
        ctx.fillRect(0, 0, tela.width, y); ctx.fillRect(0, y + h, tela.width, tela.height - y - h);
        ctx.fillRect(0, y, x, h); ctx.fillRect(x + w, y, tela.width - x - w, h);
        ctx.strokeStyle = "#ffcf5a"; ctx.lineWidth = 2 * dpr; ctx.strokeRect(x, y, w, h);
      }
      bZoom.disabled = !r;
      bTutta.disabled = v.w === scan.img.naturalWidth && v.h === scan.img.naturalHeight;
    }

    // il pezzo di foto riconosciuto, accanto all'icona del gioco: si vede subito se è lo stesso oggetto
    function disegnaRitaglio(c) {
      const r = scan.usato;
      if (!c || !r) return;
      const W = scan.img.naturalWidth, H = scan.img.naturalHeight;
      const L = Math.max(r.w, r.h) * 1.24;
      const cx = r.x + r.w / 2, cy = r.y + r.h / 2;
      // parte di foto quadrata intorno all'oggetto, tenuta dentro la foto
      const x0 = Math.max(0, cx - L / 2), y0 = Math.max(0, cy - L / 2);
      const x1 = Math.min(W, cx + L / 2), y1 = Math.min(H, cy + L / 2);
      const k = c.width / L;
      const g = c.getContext("2d");
      g.fillStyle = "#000"; g.fillRect(0, 0, c.width, c.height);
      g.imageSmoothingQuality = "high";
      g.drawImage(scan.img, x0, y0, x1 - x0, y1 - y0, (x0 - (cx - L / 2)) * k, (y0 - (cy - L / 2)) * k, (x1 - x0) * k, (y1 - y0) * k);
    }

    function mostraRisultati(scorri) {
      const ris = scan.risultati;
      if (!ris.length) { lista.innerHTML = ""; return; }
      const [primo, ...altri] = ris;
      const v = primo.v;
      lista.innerHTML = `
        <section class="scan-esito" aria-label="Risultato">
          <a class="scan-primo" href="#/voce/${v.k}">
            <span class="scan-occhiello">Secondo me è</span>
            <span class="scan-testa">
              <span class="scan-coppia">
                <span class="scan-fig"><canvas class="scan-ritaglio" id="scan-ritaglio" width="144" height="144" aria-hidden="true"></canvas><span>la tua foto</span></span>
                <span class="scan-uguale" aria-hidden="true">≈</span>
                <span class="scan-fig"><span class="tessera${v.cat === "oggetto" ? " tq" + (qual(v) ?? 0) : ""}">${icona(v, true)}</span><span>nel gioco</span></span>
              </span>
              <span class="scan-nomi">
                <span class="nome">${esc(nomeVisibile(v))}</span>
                ${haNomeIt(v) ? `<span class="nome-en">${esc(v.nome_en)}</span>` : ""}
              </span>
            </span>
            <span class="riassunto">${esc(v.effetto)}</span>
            <span class="scan-apri">Apri la scheda ›</span>
          </a>
          ${altri.length ? `<h3 class="scan-altri-titolo">Se non è questo, forse:</h3>
          <ul class="scan-altri">${altri.map((r, i) => `
            <li style="--i:${i}"><a href="#/voce/${r.v.k}">${icona(r.v)}<span class="nome">${esc(nomeVisibile(r.v))}</span></a></li>`).join("")}
          </ul>` : ""}
          <p class="scan-dati">Dati per i controlli: foto ${scan.img.naturalWidth}×${scan.img.naturalHeight},
            riquadro ${Math.round(scan.usato.w)}×${Math.round(scan.usato.h)} (${esc(scan.usato.come || "")})</p>
        </section>`;
      disegnaRitaglio(document.getElementById("scan-ritaglio"));
      if (scorri) lista.querySelector(".scan-primo").scrollIntoView({ block: "nearest", behavior: calma ? "auto" : "smooth" });
    }

    function cercaOra(scorri) {
      const r = scan.riq;
      if (!r) return;
      if (!pronta) { statoEl.textContent = ATTESA; preparaIcone(); return; }
      // il calcolo dura circa un secondo: prima si fa comparire il messaggio, poi si parte
      const mio = ++animazione, dito = scan.trovato ? scan.dito : null;
      statoEl.textContent = "Sto cercando…";
      scan.risultati = []; mostraRisultati();
      setTimeout(() => {
        if (mio !== animazione || !tela.isConnected) return;
        const res = dito
          ? window.Scansione.cercaTrovato(scan.img, r, dito.x, dito.y, 6)
          : window.Scansione.cercaRiquadro(scan.img, r.x, r.y, r.w, r.h, 6);
        if (!res.riq) {
          statoEl.textContent = "Qui non riconosco niente. Prova a disegnare un riquadro intorno all'oggetto.";
          return;
        }
        const come = dito ? "trovato col tocco" : `disegnato a mano ${Math.round(r.w)}×${Math.round(r.h)}`;
        anima(r, res.riq, () => {
          scan.risultati = res.risultati;
          scan.usato = { ...res.riq, come };
          statoEl.textContent = "Il riquadro giallo mostra cosa ho guardato. Se ha preso la cosa sbagliata, disegnane uno più stretto, senza piedistallo.";
          mostraRisultati(scorri);
        });
      }, 40);
    }

    // il riquadro giallo si sposta da "da" (il dito o il riquadro disegnato) fino all'oggetto trovato, poi arriva il risultato
    let animazione = 0;
    function anima(da, q, fatto) {
      const mio = ++animazione;
      if (calma) { scan.riq = q; disegna(); fatto(); return; }
      const t0 = performance.now(), durata = 260;
      const passo = (t) => {
        if (mio !== animazione || !tela.isConnected) return;
        const k = Math.min(1, (t - t0) / durata), e = 1 - (1 - k) ** 3;
        scan.riq = { x: da.x + (q.x - da.x) * e, y: da.y + (q.y - da.y) * e, w: da.w + (q.w - da.w) * e, h: da.h + (q.h - da.h) * e };
        disegna();
        if (k < 1) requestAnimationFrame(passo); else { scan.riq = q; fatto(); }
      };
      requestAnimationFrame(passo);
    }

    // un tocco: l'app cerca da sola dove finisce l'oggetto
    function tocca(p) {
      guida.hidden = true;
      if (!pronta) { scan.attesa = p; statoEl.textContent = ATTESA; preparaIcone(); return; }
      const q = window.Scansione.trova(scan.img, p.x, p.y);
      if (!q) {
        animazione++;
        scan.riq = null; scan.risultati = [];
        disegna(); mostraRisultati();
        statoEl.textContent = "Qui non vedo un oggetto. Disegna con il dito un riquadro intorno all'oggetto.";
        return;
      }
      statoEl.textContent = "";
      scan.trovato = true; scan.dito = p;
      anima({ x: p.x - q.w * 0.15, y: p.y - q.h * 0.15, w: q.w * 0.3, h: q.h * 0.3 }, q, () => cercaOra(true));
    }

    // stessi passi per la foto appena scattata e per quella presa dalla galleria
    const usaFoto = (file) => {
      const f = file.files && file.files[0];
      if (!f) return;
      if (scan.url) URL.revokeObjectURL(scan.url);
      scan.url = URL.createObjectURL(f);
      const img = new Image();
      img.onload = () => {
        animazione++;
        Object.assign(scan, { img, vista: { x: 0, y: 0, w: img.naturalWidth, h: img.naturalHeight }, riq: null, usato: null, risultati: [], attesa: null });
        area.hidden = false;
        guida.hidden = false;
        statoEl.textContent = "";
        disegna(); mostraRisultati();
        area.scrollIntoView({ block: "nearest", behavior: calma ? "auto" : "smooth" });
        // prova a vuoto mentre si guarda la foto: il telefono prepara la foto grande e il codice,
        // così il primo tocco vero è veloce
        setTimeout(() => {
          if (scan.img === img && window.Scansione) window.Scansione.trova(img, img.naturalWidth / 2, img.naturalHeight / 2);
        }, 400);
      };
      img.onerror = () => { statoEl.textContent = "Non riesco ad aprire questa foto."; };
      img.src = scan.url;
      file.value = "";
    };
    ["scan-foto", "scan-file"].forEach((id) => {
      const file = document.getElementById(id);
      file.addEventListener("change", () => usaFoto(file));
    });

    // dito sulla foto: un tocco cerca l'oggetto da solo, un trascinamento disegna il riquadro a mano
    let inizio = null, daSchermo = null, trascina = false;
    const punto = (e) => {
      const b = tela.getBoundingClientRect(), v = scan.vista;
      return { x: v.x + (e.clientX - b.left) / b.width * v.w, y: v.y + (e.clientY - b.top) / b.height * v.h };
    };
    tela.addEventListener("pointerdown", (e) => {
      if (!scan.img) return;
      tela.setPointerCapture(e.pointerId);
      inizio = punto(e);
      daSchermo = { x: e.clientX, y: e.clientY };
      trascina = false;
    });
    tela.addEventListener("pointermove", (e) => {
      if (!inizio) return;
      if (!trascina && Math.hypot(e.clientX - daSchermo.x, e.clientY - daSchermo.y) < 10) return;
      if (!trascina) { trascina = true; animazione++; guida.hidden = true; scan.trovato = false; }
      const p = punto(e);
      scan.riq = { x: Math.min(inizio.x, p.x), y: Math.min(inizio.y, p.y), w: Math.abs(p.x - inizio.x), h: Math.abs(p.y - inizio.y) };
      disegna();
    });
    const fine = (e) => {
      if (!inizio) return;
      const p0 = inizio;
      inizio = null;
      if (e.type !== "pointerup") { if (trascina) { scan.riq = null; disegna(); } return; }
      // un dito che si muove appena (meno di 24 punti) è comunque un tocco, non un riquadro
      if (!trascina || (Math.abs(e.clientX - daSchermo.x) < 24 && Math.abs(e.clientY - daSchermo.y) < 24)) { tocca(p0); return; }
      const r = scan.riq;
      if (!r || r.w * scala() < 12 || r.h * scala() < 12) { scan.riq = null; statoEl.textContent = ""; disegna(); return; }
      disegna();
      cercaOra(true);
    };
    tela.addEventListener("pointerup", fine);
    tela.addEventListener("pointercancel", fine);

    bZoom.addEventListener("click", () => {
      const r = scan.riq;
      if (!r) return;
      animazione++;
      const m = Math.max(r.w, r.h) * 0.15;  // un po' di margine intorno
      const x = Math.max(0, r.x - m), y = Math.max(0, r.y - m);
      scan.vista = { x, y, w: Math.min(scan.img.naturalWidth - x, r.w + 2 * m), h: Math.min(scan.img.naturalHeight - y, r.h + 2 * m) };
      scan.riq = null;
      disegna();
      guida.hidden = false;
      statoEl.textContent = "";
    });
    bTutta.addEventListener("click", () => {
      scan.vista = { x: 0, y: 0, w: scan.img.naturalWidth, h: scan.img.naturalHeight };
      disegna();
    });

    // tornando da una scheda si ritrova la foto com'era
    if (scan.img) { area.hidden = false; disegna(); mostraRisultati(); }
  }

  // ------------------------------------------------------------ guide
  function paginaGuide() {
    titolo.textContent = "Guide";
    // un'immagine del gioco per ogni guida (se manca, resta solo il testo)
    const img = (nomeEn, file) => {
      const src = file ? `icone/sprite/${file}.png` : (D.perNomeEn.get(nomeEn) || {}).img;
      return src ? `<img src="${src}" alt="" loading="lazy" decoding="async">` : "";
    };
    const voce = (href, immagine, nome, testo) => `<li><a href="${href}"><span class="immagine">${immagine}</span>
      <span class="testi"><strong>${nome}</strong><span>${testo}</span></span></a></li>`;
    vista.innerHTML = `
      <h2 class="titolo-gruppo">Per giocare</h2>
      <ul class="elenco-guide">
        ${voce("#/percorso", img(null, "boss-mom"), "Percorso consigliato", "Le tappe del gioco in ordine, da Mom alla Bestia: come arrivarci e cosa sbloccano.")}
        ${voce("#/boss", img(null, "boss-monstro"), "Boss", "Tutti i boss: dove si trovano, come attaccano e come batterli.")}
        ${voce("#/trasformazioni", img("Guppy's Head"), "Trasformazioni", "Le forme che ottieni con 3 oggetti dello stesso tipo e quali oggetti contano.")}
        ${voce("#/stanze", img("Treasure Map"), "Stanze speciali", "Come si entra e cosa c'è in ogni stanza, con le tabelle del Dado e del Sacrificio.")}
        ${voce("#/raccolte", img("Bum Friend"), "Mendicanti, macchine e forzieri", "Cosa danno i mendicanti, le slot machine, i forzieri e i cuori.")}
        ${voce("#/glossario", img("Black Candle"), "Maledizioni e glossario", "Cosa fanno le maledizioni dei piani, cosa vogliono dire le statistiche e le parole del gioco.")}
        ${voce("#/scansiona", img("The Polaroid"), "Riconosci un oggetto da una foto", "Fotografa la TV e trova l'oggetto (prova).")}
      </ul>
      <h2 class="titolo-gruppo">Personaggi e progressi</h2>
      <ul class="elenco-guide">
        ${voce("#/tainted", img(null, "g18"), "Personaggi Tainted", "Come si sbloccano nell'armadio di Home, e quali hai già.")}
        ${voce("#/progressi", img("Crown Of Light"), "Trofei PS5 e progressi", "Gli 84 trofei, i segni di completamento, le sfide e cosa ti conviene sbloccare adesso.")}
      </ul>
      <h2 class="titolo-gruppo">Altro</h2>
      <ul class="elenco-guide">
        ${voce("#/info", img("Book of Secrets"), "Info", "Versione del gioco, installazione su iPhone, uso senza internet e crediti.")}
      </ul>`;
  }

  let percorso = null;
  function paginaPercorso() {
    titolo.textContent = "Percorso consigliato";
    btnIndietro.hidden = false;
    const fattaT = (t) => (t.trofeo ? trofeiAMano.has(t.trofeo) : t.fatto.every(fatto));
    const pronta = (t) => t.prereq.every(fatto);
    const disegna = () => {
      const prossima = percorso.tappe.find((t) => !fattaT(t) && pronta(t));
      const fatte = percorso.tappe.filter(fattaT).length;
      const segni = D.meta && D.meta.segni ? D.meta.segni : {};
      vista.innerHTML = `
        <div class="testo"><p class="piccolo">Le tappe principali del gioco, nell'ordine in cui di solito si sbloccano.
          Lo stato si calcola dai tuoi progressi: puoi spuntare gli achievement direttamente qui.</p></div>
        <section class="riquadro">${barra("Tappe completate", fatte, percorso.tappe.length)}
          ${prossima ? `<p>Prossima tappa: <a href="#tappa-${prossima.k}" data-vai-tappa="${prossima.k}"><strong>${esc(prossima.titolo)}</strong></a></p>` : ""}</section>
        ${percorso.tappe.map((t, i) => {
          const ok = fattaT(t), aperta = pronta(t);
          const stato = ok ? `<span class="etichetta fatto">✓ Fatta</span>`
            : aperta ? `<span class="etichetta">Puoi farla</span>` : `<span class="etichetta bloccato">🔒 Prima le tappe precedenti</span>`;
          const ach = t.sotto.map((id) => D.perAch.get(id)).filter(Boolean);
          return `<details class="riquadro tappa${ok ? " fatta" : ""}" id="tappa-${t.k}"${t === prossima ? " open" : ""}>
            <summary><span class="sommario"><h3><span class="numero">${i + 1}</span> ${esc(t.titolo)}</h3> ${stato}</span></summary>
            <p><strong>Dove.</strong> ${collega(t.dove)}</p>
            <p><strong>Come.</strong> ${collega(t.come)}</p>
            ${t.consiglio ? `<p class="consiglio"><strong>Consiglio.</strong> ${collega(t.consiglio)}</p>` : ""}
            <p><strong>Sblocca.</strong> ${collega(t.sblocca)}</p>
            ${t.trofeo ? `<p class="piccolo">Non c'è un achievement per la prima Boss Rush: si segna con il trofeo PS5.</p>
              <button class="spunta${ok ? " si" : ""}" data-trofeo="${esc(t.trofeo)}" aria-pressed="${ok}">
              <span class="casella" aria-hidden="true">${ok ? "✓" : ""}</span>${ok ? "Fatta" : "Segna come fatta"}</button>` : ""}
            ${ach.length ? `<ul class="sblocchi obiettivi">${ach.map((a) => rigaObiettivo(a, true)).join("")}</ul>` : ""}
          </details>`;
        }).join("")}
        <section class="riquadro">
          <h3>Segni di completamento</h3>
          <p class="piccolo">Ogni personaggio ha la sua scheda di segni: battere un boss finale con quel personaggio
            gli dà il segno e sblocca qualcosa (lo vedi nella scheda del personaggio). In modalità Difficile il segno vale anche per la Normale.</p>
          <ul class="lista-segni">${Object.entries(segni).filter(([k]) => !["tutti_difficile", "armadio", "quartetto", "hush_bossrush", "cuore_mamma_difficile"].includes(k))
            .map(([, v]) => `<li>${collega(v)}</li>`).join("")}</ul>
          <p class="piccolo">I segni si spuntano in <a href="#/progressi">Progressi</a>, nella sezione dei personaggi.</p>
        </section>
        <p class="piccolo">Fonte: <a href="${esc(percorso.fonte)}" target="_blank" rel="noopener">wiki di Isaac</a> (CC BY-SA 4.0), riassunta e tradotta.</p>`;
      vista.querySelectorAll("[data-vai-tappa]").forEach((a) => a.addEventListener("click", (e) => {
        e.preventDefault();
        const d = document.getElementById("tappa-" + a.dataset.vaiTappa);
        d.open = true;
        d.scrollIntoView({ behavior: "smooth", block: "start" });
      }));
    };
    if (percorso) return disegna();
    vista.innerHTML = `<p class="caricamento">Carico…</p>`;
    carica("data/percorso.json")
      .then((d) => { percorso = d; if (location.hash.startsWith("#/percorso")) disegna(); })
      .catch(() => { vista.innerHTML = `<p class="vuoto">Non riesco a caricare il percorso. Riprova con internet.</p>`; });
  }

  function paginaTrasformazioni(aperta) {
    titolo.textContent = "Trasformazioni";
    btnIndietro.hidden = false;
    const lista = D.trasformazioni.filter((t) => !(t.plus && suRep()));
    vista.innerHTML = `
      <div class="testo"><p class="piccolo">Raccogliendo 3 oggetti dello stesso gruppo nella stessa partita Isaac si trasforma:
        cambia aspetto e ottiene un potere. Tocca una trasformazione per vedere gli oggetti che contano; tocca un oggetto per la sua scheda.</p></div>
      ${lista.map((t) => {
        const voci = [...t.voci, ...(suRep() ? [] : t.voci_plus || [])].map((c) => D.perCodice.get(c)).filter(Boolean);
        return `<details class="riquadro trasformazione" id="trasf-${t.k}"${t.k === aperta ? " open" : ""}>
          <summary><h3>${esc(t.nome)}</h3>${t.plus ? ` <span class="etichetta">solo Repentance+</span>` : ""}</summary>
          <p><strong>Effetto.</strong> ${collega(t.effetto, `#/trasformazioni/${t.k}`)}</p>
          <p><strong>Come.</strong> ${collega(t.come, `#/trasformazioni/${t.k}`)}</p>
          ${voci.length ? `<ul class="elenco griglia">${voci.map(cellaGriglia).join("")}</ul>` : ""}
        </details>`;
      }).join("")}
      <p class="piccolo">Fonte: <a href="https://bindingofisaacrebirth.wiki.gg/wiki/Transformations" target="_blank" rel="noopener">wiki di Isaac</a> (CC BY-SA 4.0), riassunta e tradotta.</p>`;
    if (aperta) apriScheda("trasf-" + aperta);
  }

  let bossDati = null, bossInArrivo = null;
  const statoBoss = { q: "" };
  const caricaBoss = () => (bossDati ? Promise.resolve(bossDati)
    : bossInArrivo || (bossInArrivo = carica("data/boss.json").then((d) => (bossDati = d)).finally(() => { bossInArrivo = null; })));
  function paginaBoss(apri) {
    titolo.textContent = "Boss";
    btnIndietro.hidden = false;
    const scheda = (b) => `<details class="riquadro boss" id="boss-${b.k}">
      <summary>${b.img ? `<img class="ritratto" src="${b.img}" alt="" loading="lazy" decoding="async">` : `<span class="ritratto vuoto" aria-hidden="true">?</span>`}
        <span><strong>${esc(b.nome)}</strong>${b.dove ? `<span class="piccolo dove">${esc(b.dove)}</span>` : ""}</span></summary>
      <p>${collega(b.cosa, `#/boss/${b.k}`)}</p>
      ${b.consiglio ? `<p class="consiglio"><strong>Consiglio.</strong> ${collega(b.consiglio, `#/boss/${b.k}`)}</p>` : ""}
    </details>`;
    const disegna = () => {
      if (apri) statoBoss.q = "";  // arrivando da un link il boss deve essere in elenco
      vista.innerHTML = `
        <div class="cerca"><input id="qb" type="search" placeholder="Cerca un boss (es. Monstro, Satan)"
          value="${esc(statoBoss.q)}" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="search"></div>
        <div id="lista-boss"></div>
        <p class="piccolo">Fonte: <a href="${esc(bossDati.fonte)}" target="_blank" rel="noopener">wiki di Isaac</a> (CC BY-SA 4.0), riassunta e tradotta. Ritratti © Edmund McMillen / Nicalis.</p>`;
      const lista = document.getElementById("lista-boss");
      const filtra = () => {
        const parole = norm(statoBoss.q).split(/\s+/).filter(Boolean);
        const scelti = bossDati.boss.filter((b) => parole.every((p) => norm(b.nome + " " + b.dove + " " + b.cosa).includes(p)));
        const gruppi = [...new Set(scelti.map((b) => b.gruppo))];
        lista.innerHTML = scelti.length ? gruppi.map((g) => `<h2 class="titolo-gruppo">${esc(g)}</h2>
          ${scelti.filter((b) => b.gruppo === g).map(scheda).join("")}`).join("")
          : `<p class="vuoto">Nessun boss trovato.</p>`;
      };
      const q = document.getElementById("qb");
      let attesa = 0;
      q.addEventListener("input", () => { statoBoss.q = q.value; clearTimeout(attesa); attesa = setTimeout(filtra, 90); });
      filtra();
      if (apri) apriScheda("boss-" + apri);
    };
    if (bossDati) return disegna();
    vista.innerHTML = `<p class="caricamento">Carico…</p>`;
    caricaBoss()
      .then(() => { if (location.hash.startsWith("#/boss")) disegna(); })
      .catch(() => { vista.innerHTML = `<p class="vuoto">Non riesco a caricare i boss. Riprova con internet.</p>`; });
  }

  // ------------------------------------------------------------ personaggi Tainted
  function paginaTainted() {
    titolo.textContent = "Personaggi Tainted";
    btnIndietro.hidden = false;
    const tainted = D.personaggi.filter((v) => v.tainted);
    const fatti = tainted.filter(sbloccata).length;
    vista.innerHTML = `
      <section class="riquadro">
        ${barra("Tainted sbloccati", fatti, tainted.length)}
        <h3>Come si sbloccano</h3>
        <ol class="passi">
          <li>Arriva a <strong>Home</strong>, la casa di Isaac: è l'ultimo piano, sulla strada per la Bestia
            (prima devi aver battuto Mother; vedi il <a href="#/percorso">Percorso consigliato</a>).</li>
          <li>Nella camera della mamma apri il grande forziere: la prima volta contiene la <strong>Red Key</strong>.</li>
          <li>Nel corridoio prima della camera della mamma, usa la Red Key sul muro di sinistra
            (con la chiave in mano si vede un contorno rosso appena visibile): si apre un armadio nascosto.</li>
          <li>Dentro c'è la versione Tainted del personaggio che stai usando, che piange per terra:
            <strong>toccala</strong> e la sblocchi subito, anche se poi perdi contro Dogma o la Bestia.</li>
        </ol>
        <p class="consiglio"><strong>Nelle partite dopo.</strong> Il forziere della mamma non ridà quasi mai la Red Key.
          Trucco: prima di prendere Dad's Note, <strong>lascia un trinket a terra</strong> nella Stanza del Tesoro o del Boss di un piano.
          Durante l'Ascesa (quando risali i piani) quel trinket diventa una <strong>Cracked Key</strong>, che apre l'armadio come la Red Key.
          Funziona anche la pietra Soul of Cain.</p>
        <p class="piccolo">Ogni Tainted si sblocca giocando con il suo personaggio normale. Se usi un personaggio
          di cui hai già il Tainted (o un Tainted), nell'armadio trovi invece l'oggetto Inner Child.</p>
      </section>
      <ul class="lista-tainted">${tainted.map((t) => {
        const n = D.personaggi.find((x) => x.id === t.id - 17);
        return `<li class="riquadro${sbloccata(t) ? " fatto" : ""}">
          <a class="icona-link" href="#/voce/${t.k}" aria-label="${esc(nomeVisibile(t))}">${icona(t)}</a>
          <div>
            <a class="nome" href="#/voce/${t.k}">${esc(nomeVisibile(t))}</a>
            ${n ? `<div class="piccolo">Giocando come <a href="#/voce/${n.k}">${esc(nomeVisibile(n))}</a>${sbloccata(n) ? "" : ` <span class="etichetta bloccato">🔒 prima sblocca ${esc(nomeVisibile(n))}</span>`}</div>` : ""}
            <p>${collega(t.effetto, `#/voce/${t.k}`)}</p>
            ${t.sblocco ? spunta([t.sblocco.achievement_id], "Sbloccato", "Segna come sbloccato") : ""}
          </div></li>`;
      }).join("")}</ul>
      <p class="piccolo">Fonte: <a href="https://bindingofisaacrebirth.wiki.gg/wiki/Tainted_Characters" target="_blank" rel="noopener">wiki di Isaac</a> (CC BY-SA 4.0), riassunta e tradotta.</p>`;
  }

  // ------------------------------------------------------------ maledizioni e glossario
  let termini = null;
  const statoGloss = { q: "" };
  function paginaGlossario() {
    titolo.textContent = "Maledizioni e glossario";
    btnIndietro.hidden = false;
    const riga = (t, extra) => `<li><div class="termine"><strong>${esc(t.nome)}</strong>${t.en && t.en !== t.nome ? ` <span class="en">${esc(t.en)}</span>` : ""}</div>
      <p>${collega(t.cosa)}</p>${extra || ""}</li>`;
    const disegna = () => {
      vista.innerHTML = `
        <div class="cerca"><input id="qg" type="search" placeholder="Cerca una parola (es. creep, fortuna, buio)"
          value="${esc(statoGloss.q)}" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="search"></div>
        <div id="gloss"></div>
        <p class="piccolo">Fonte: <a href="${esc(termini.fonte)}" target="_blank" rel="noopener">wiki di Isaac</a> (CC BY-SA 4.0), riassunta e tradotta.</p>`;
      const box = document.getElementById("gloss");
      const filtra = () => {
        const parole = norm(statoGloss.q).split(/\s+/).filter(Boolean);
        const ok = (t) => parole.every((p) => norm(`${t.nome} ${t.en} ${t.cosa} ${t.consiglio || ""}`).includes(p));
        const sezione = (titoloSez, intro, lista, conConsiglio) => {
          const scelti = lista.filter(ok);
          return scelti.length ? `<h2 class="titolo-gruppo">${titoloSez}</h2>
            ${intro && !parole.length ? `<p class="piccolo intro-gruppo">${esc(intro)}</p>` : ""}
            <ul class="glossario riquadro">${scelti.map((t) => riga(t, conConsiglio && t.consiglio
              ? `<p class="consiglio"><strong>Consiglio.</strong> ${collega(t.consiglio)}</p>` : "")).join("")}</ul>` : "";
        };
        const html = sezione("Maledizioni", termini.maledizioni_intro, termini.maledizioni, true)
          + sezione("Statistiche", termini.statistiche_intro, termini.statistiche)
          + sezione("Parole del gioco", "", termini.parole);
        box.innerHTML = html || `<p class="vuoto">Nessuna parola trovata.</p>`;
      };
      const q = document.getElementById("qg");
      let attesa = 0;
      q.addEventListener("input", () => { statoGloss.q = q.value; clearTimeout(attesa); attesa = setTimeout(filtra, 90); });
      filtra();
    };
    if (termini) return disegna();
    vista.innerHTML = `<p class="caricamento">Carico…</p>`;
    carica("data/termini.json")
      .then((d) => { termini = d; if (location.hash.startsWith("#/glossario")) disegna(); })
      .catch(() => { vista.innerHTML = `<p class="vuoto">Non riesco a caricare il glossario. Riprova con internet.</p>`; });
  }

  // pagine-guida a schede (stanze, mendicanti e forzieri...): stessi campi, file diversi
  const guideCaricate = {}, guideInArrivo = {};
  const caricaGuida = (file) => (guideCaricate[file] ? Promise.resolve(guideCaricate[file])
    : guideInArrivo[file] || (guideInArrivo[file] = carica(`data/${file}.json`)
      .then((d) => (guideCaricate[file] = d)).finally(() => { delete guideInArrivo[file]; })));
  function paginaSchede(file, nomePagina, hash, apri) {
    titolo.textContent = nomePagina;
    btnIndietro.hidden = false;
    const disegna = (d) => {
      const et = Object.assign({ entrare: "Come si entra", cosa: "Cosa c'è" }, d.etichette || {});
      vista.innerHTML = `
        <div class="testo"><p class="piccolo">Tocca una voce per aprirla. I nomi inglesi sono quelli del gioco.</p></div>
        ${d.gruppi.map((g) => `<h2 class="titolo-gruppo">${esc(g.titolo)}</h2>
          ${g.intro ? `<p class="piccolo intro-gruppo">${collega(g.intro)}</p>` : ""}
          ${g.stanze.map((r) => `<details class="riquadro stanza" id="scheda-${r.k}">
            <summary><h3>${esc(r.nome)}${r.nome !== r.en ? ` <span class="nome-en">(${esc(r.en)})</span>` : ""}</h3></summary>
            <p><strong>${esc(et.entrare)}.</strong> ${collega(r.entrare, `${hash}/${r.k}`)}</p>
            <p><strong>${esc(et.cosa)}.</strong> ${collega(r.cosa, `${hash}/${r.k}`)}</p>
            ${r.consiglio ? `<p class="consiglio"><strong>Consiglio.</strong> ${collega(r.consiglio, `${hash}/${r.k}`)}</p>` : ""}
            ${r.tabella ? `<table class="tabella"><caption>${esc(r.tabella.titolo)}</caption>
              ${r.tabella.righe.map(([x, y]) => `<tr><th scope="row">${esc(x)}</th><td>${collega(y, `${hash}/${r.k}`)}</td></tr>`).join("")}</table>` : ""}
          </details>`).join("")}`).join("")}
        <p class="piccolo fonte-stanze">Fonte: <a href="${esc(d.fonte)}" target="_blank" rel="noopener">wiki di Isaac</a> (CC BY-SA 4.0), riassunta e tradotta.</p>`;
      if (apri) apriScheda("scheda-" + apri);
    };
    if (guideCaricate[file]) return disegna(guideCaricate[file]);
    vista.innerHTML = `<p class="caricamento">Carico…</p>`;
    caricaGuida(file)
      .then((d) => { if (location.hash.startsWith(hash)) disegna(d); })
      .catch(() => { vista.innerHTML = `<p class="vuoto">Non riesco a caricare questa guida. Riprova con internet.</p>`; });
  }
  const paginaStanze = (k) => paginaSchede("stanze", "Stanze speciali", "#/stanze", k);
  const paginaRaccolte = (k) => paginaSchede("raccolte", "Mendicanti, macchine e forzieri", "#/raccolte", k);

  function paginaInfo() {
    btnIndietro.hidden = false;
    window.scrollTo(0, 0);
    titolo.textContent = "Fonti e crediti";
    const m = D.meta || {};
    const nomiCat = { oggetti: "Oggetti", trinket: "Trinket", carte: "Carte, rune e pietre", pillole: "Pillole", personaggi: "Personaggi", sfide: "Sfide", obiettivi: "Achievement (per i progressi)" };
    const righe = Object.entries(m.conteggi || {}).map(([k, c]) =>
      `<li>${esc(nomiCat[k] || k)}: ${esc(c.totale_wiki)} (tradotti ${esc(c.tradotti)})</li>`).join("");
    vista.innerHTML = `
      <div class="testo">
        <p class="avviso"><strong>Guida non ufficiale.</strong> Questa app è un progetto amatoriale di un fan e
          non ha alcun legame con Edmund McMillen, Nicalis o gli altri autori di <em>The Binding of Isaac</em>.
          I nomi del gioco appartengono ai rispettivi proprietari.</p>

        <h2 id="versione">Versione del gioco</h2>
        <p>I testi descrivono <strong>Repentance+</strong>, l'ultima versione. Se giochi a Repentance senza "+"
          (per esempio su PS5 senza l'aggiornamento), sceglilo qui: la guida usa la qualità degli oggetti di
          Repentance, non conta i 4 achievement che esistono solo in Repentance+ e segnala con un avviso le voci
          che nella tua versione sono un po' diverse. Oggetti, personaggi e sfide sono gli stessi nelle due versioni.</p>
        ${sceltaVersione()}

        <h2 id="iphone">Installarla su iPhone</h2>
        <ol>
          <li>Apri l'indirizzo della guida con <strong>Safari</strong>.</li>
          <li>Tocca il pulsante <strong>Condividi</strong> (il quadrato con la freccia verso l'alto).</li>
          <li>Scorri e scegli <strong>Aggiungi alla schermata Home</strong>, poi <strong>Aggiungi</strong>.</li>
          <li>Apri la guida dall'icona nella schermata Home. Al primo avvio, con internet, salva tutto sul
            telefono: da lì in poi funziona anche offline.</li>
        </ol>
        <p>I progressi della checklist restano solo nel telefono: segnali nell'app installata (non in Safari,
          che ha una memoria separata) e ogni tanto fai un backup dalla pagina Progressi.</p>

        <h2 id="aggiornamenti">Aggiornamenti</h2>
        <p>La guida si aggiorna da sola quando la apri con internet: in alto compare «Sto scaricando una nuova versione»
          e poi il bottone <strong>Aggiorna ora</strong>. Se non lo vedi, puoi controllare qui.</p>
        <p class="piccolo">Versione installata: <strong id="ver-installata">…</strong>
          · dati del ${esc(m.versione_dati || "—")}</p>
        <div class="bottoni"><button class="bottone" id="b-controlla">Controlla aggiornamenti</button></div>
        <p class="piccolo" id="esito-agg" aria-live="polite"></p>

        <h2>Da dove vengono i dati</h2>
        <p>Le informazioni sono prese dalla
          <a href="https://bindingofisaacrebirth.wiki.gg/" target="_blank" rel="noopener">The Binding of Isaac: Rebirth Wiki</a>
          (bindingofisaacrebirth.wiki.gg), scritta dalla community, tramite le sue API pubbliche.</p>
        <p>L'elenco dei trofei PS5 (nomi, tipo e percentuale di giocatori che li hanno) viene da
          <a href="https://psnprofiles.com/trophies/14535-the-binding-of-isaac-repentance" target="_blank" rel="noopener">PSNProfiles</a>;
          il collegamento con gli achievement e i testi in italiano sono di questa guida.</p>
        <p>I testi della wiki sono distribuiti con licenza
          <a href="https://creativecommons.org/licenses/by-sa/4.0/deed.it" target="_blank" rel="noopener">Creative Commons Attribuzione – Condividi allo stesso modo 4.0 (CC BY-SA 4.0)</a>.
          In questa guida sono stati <strong>tradotti in italiano, riassunti e adattati</strong>.
          Di conseguenza anche i dati di questa guida (la cartella <code>data/</code>) sono distribuiti con la stessa licenza CC BY-SA 4.0.
          Ogni scheda ha il collegamento alla pagina originale della wiki.</p>

        <h2>Nomi in italiano</h2>
        <p>Da quanto risulta (verifica di dicembre 2026), la versione attuale del gioco (Repentance+) non
          include una traduzione italiana ufficiale.
          I nomi italiani sono quindi traduzioni di questa guida; accanto c'è sempre il nome inglese,
          così puoi riconoscere l'oggetto nel gioco. La ricerca funziona con entrambi i nomi.</p>

        <h2>Immagini</h2>
        <p>Le icone di oggetti, trinket, carte, pillole e personaggi sono la grafica originale del gioco,
          © Edmund McMillen / Nicalis. Sono prese dalla
          <a href="https://bindingofisaacrebirth.wiki.gg/" target="_blank" rel="noopener">The Binding of Isaac: Rebirth Wiki</a>
          e <strong>non</strong> rientrano nella licenza CC BY-SA dei testi: restano dei loro proprietari e vengono
          rimosse su richiesta. Le pillole hanno tutte la stessa icona perché nel gioco il colore di ogni effetto
          cambia a ogni partita: il segno +, − o ± indica se l'effetto è positivo, negativo o neutro.</p>
        <p>Se un'icona non è disponibile compare un riquadro colorato: per gli oggetti il colore indica la qualità
          e la lettera A/P attivo o passivo; T = trinket, C = carta, R = runa, ✦ = pietra dell'anima, ● = pillola.
          Le sfide e i cuori usano sempre simboli generici.</p>

        <h2>Versione dei dati</h2>
        <ul>
          <li>Versione del gioco coperta: ${esc(m.versione_gioco || "—")}</li>
          <li>Dati scaricati dalla wiki: ${esc(m.scaricato_dalla_wiki || "—")}</li>
          ${righe}
        </ul>
      </div>`;
    attivaControlloAggiornamenti();
  }

  // versione installata = nome della cache dei file dell'app (isaac-guida-<versione>)
  async function versioneInstallata() {
    try { return ((await caches.keys()).find((k) => k.startsWith("isaac-guida-")) || "").slice("isaac-guida-".length); }
    catch (e) { return ""; }
  }
  function attivaControlloAggiornamenti() {
    const etic = document.getElementById("ver-installata");
    const esito = (t) => { document.getElementById("esito-agg").textContent = t; };
    versioneInstallata().then((v) => { etic.textContent = v || "non installata (stai usando la versione online)"; });
    document.getElementById("b-controlla").addEventListener("click", async () => {
      if (!registrazione) { esito("Qui l'aggiornamento automatico non è disponibile: ricarica la pagina."); return; }
      esito("Controllo…");
      let online = "";
      try {
        const testo = await (await fetch("sw.js", { cache: "no-store" })).text();
        online = (testo.match(/VERSIONE = "([^"]+)"/) || [])[1] || "";
      } catch (e) {
        esito("Sei senza internet: riprova quando sei connesso.");
        return;
      }
      ultimoControllo = 0;
      await controllaAggiornamenti();
      const installata = await versioneInstallata();
      if (registrazione.installing || registrazione.waiting || (online && online !== installata)) {
        esito("C'è una versione nuova: la sto scaricando. Tra pochi secondi compare in alto il bottone «Aggiorna ora».");
      } else {
        esito("Hai già l'ultima versione.");
      }
    });
  }

  // ------------------------------------------------------------ offline e installazione
  const avvisi = document.getElementById("avvisi");
  function avviso(html, chiave) {
    const d = document.createElement("div");
    d.className = "avviso-barra";
    d.innerHTML = `<div>${html}</div><button aria-label="Chiudi">✕</button>`;
    d.querySelector("button").addEventListener("click", () => {
      d.remove();
      if (chiave) try { localStorage.setItem(chiave, "1"); } catch (e) { /* niente */ }
    });
    avvisi.appendChild(d);
    return d;
  }

  // ---- aggiornamenti: un solo avviso in alto, prima "sto scaricando", poi il bottone "Aggiorna ora"
  let barraAggiornamento = null;
  function mostraAggiornamento(pronto) {
    if (!barraAggiornamento || !barraAggiornamento.isConnected) {
      barraAggiornamento = avviso("");
      barraAggiornamento.classList.add("aggiornamento");
    }
    barraAggiornamento.firstElementChild.innerHTML = pronto
      ? `È pronta una nuova versione della guida. <button class="bottone-agg" type="button">Aggiorna ora</button>`
      : "Sto scaricando una nuova versione della guida…";
    const b = barraAggiornamento.querySelector(".bottone-agg");
    if (b) b.addEventListener("click", () => location.reload());
  }
  let registrazione = null;
  let ultimoControllo = 0;
  // chiede al server se c'è una versione nuova (al massimo una volta al minuto)
  function controllaAggiornamenti() {
    if (!registrazione || Date.now() - ultimoControllo < 60000) return Promise.resolve();
    ultimoControllo = Date.now();
    return registrazione.update().catch(() => { /* senza internet: si riprova la prossima volta */ });
  }
  if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
    const giaControllata = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.register("sw.js").then((r) => {
      registrazione = r;
      ultimoControllo = Date.now();  // register() ha appena controllato
      r.addEventListener("updatefound", () => {
        if (navigator.serviceWorker.controller) mostraAggiornamento(false);
      });
    }).catch(() => { /* senza offline la guida funziona lo stesso */ });
    // completa in sottofondo il salvataggio delle icone (se un avvio precedente è stato interrotto)
    navigator.serviceWorker.ready.then((r) => r.active && r.active.postMessage("riempi-sprite")).catch(() => {});
    navigator.serviceWorker.addEventListener("controllerchange", () => {
      if (!giaControllata) return; // prima installazione: niente da ricaricare
      mostraAggiornamento(true);
    });
    // su iPhone l'app installata spesso torna dallo sfondo senza riavviarsi: si controlla anche allora,
    // e ogni mezz'ora se resta aperta
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") controllaAggiornamenti();
    });
    setInterval(controllaAggiornamenti, 30 * 60 * 1000);
  }

  // su iPhone, in Safari (non ancora installata): suggerisci di aggiungerla alla schermata Home
  const suIOS = /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  let installataNascosta = false;
  try { installataNascosta = localStorage.getItem("isaac-guida-no-installa") === "1"; } catch (e) { /* niente */ }
  if (suIOS && navigator.standalone === false && !installataNascosta) {
    avviso(`Per usarla come un'app, anche senza internet: tocca <strong>Condividi</strong>
      <span aria-hidden="true">(il quadrato con la freccia)</span> e poi <strong>Aggiungi alla schermata Home</strong>.
      <a href="#/info">Istruzioni</a>`, "isaac-guida-no-installa");
  }

  // ------------------------------------------------------------ avvio
  function chiediVersione() {
    if (versione) return;
    const d = avviso(`Quale versione del gioco hai? <span class="bottoni-versione">
      <button data-scegli="rep">Repentance (senza +)</button><button data-scegli="plus">Repentance+</button></span>`);
    d.classList.add("barra-versione");
    d.querySelectorAll("[data-scegli]").forEach((b) => b.addEventListener("click", () => scegliVersione(b.dataset.scegli)));
  }

  async function avvio() {
    try {
      const [glossario, meta, personaggi, sfide, obiettivi, trofei, trasformazioni, ...gruppi] = await Promise.all([
        carica("data/glossario.json"), carica("data/meta.json").catch(() => null),
        carica("data/personaggi.json"), carica("data/sfide.json"), carica("data/obiettivi.json"),
        carica("data/trofei.json").catch(() => []),
        carica("data/trasformazioni.json").catch(() => []),
        ...FILE_DATI.map((f) => carica(`data/${f}.json`)),
      ]);
      D.glossario = glossario;
      D.trofei = trofei;
      D.trasformazioni = trasformazioni;
      trasformazioni.forEach((t) => [...t.voci, ...(t.voci_plus || [])].forEach((c) => {
        if (!D.trasfPer.has(c)) D.trasfPer.set(c, []);
        D.trasfPer.get(c).push(t);
      }));
      D.meta = meta;
      // l'ordine dei file decide chi vince sui nomi uguali (es. "Cancer": prima l'oggetto)
      gruppi.flat().forEach((v) => {
        D.perCodice.set(v.k, v);
        if (!D.perNomeEn.has(v.nome_en)) D.perNomeEn.set(v.nome_en, v);
      });
      // tre ordinamenti pronti: come la collezione del gioco (tipo e numero), per nome, per qualità
      const chiaveNome = (v) => norm(nomeVisibile(v)).replace(/^[^a-z0-9]+/, "");
      D.voci = gruppi.flat().sort(perGioco);
      D.ordini = {
        "": D.voci,
        nome: [...D.voci].sort((a, b) => chiaveNome(a).localeCompare(chiaveNome(b), "it") || perGioco(a, b)),
      };
      // i personaggi dopo gli oggetti: sui nomi uguali vince la voce già presente
      D.personaggi = personaggi;
      // poi le sfide ("Suicide King" resta la carta, "Glass Cannon" l'oggetto)
      D.sfide = sfide;
      [...personaggi, ...sfide].forEach((v) => {
        D.perCodice.set(v.k, v);
        if (!D.perNomeEn.has(v.nome_en)) D.perNomeEn.set(v.nome_en, v);
      });
      // "???" nei collegamenti è quasi sempre Blue Baby, non la pillola con lo stesso nome
      const blueBaby = personaggi.find((p) => p.nome_en === "???");
      if (blueBaby) D.perNomeEn.set("???", blueBaby);
      Object.defineProperty(D, "obiettivi", {  // con Repentance (senza +) spariscono i 4 achievement solo-plus
        get: () => (suRep() ? obiettivi.filter((a) => !a.solo_plus) : obiettivi), configurable: true });
      obiettivi.forEach((a) => {
        D.perAch.set(a.id, a);
        const segno = a.segno || a.segno_a_parte;
        if (segno) {
          const m = D.segniPer.get(segno.k) || {};
          (m[segno.s] = m[segno.s] || []).push(a.segno ? a.id : SOLO_SEGNO + a.id);
          D.segniPer.set(segno.k, m);
        }
      });
      window.addEventListener("hashchange", vai);
      vai();
      chiediVersione();
      // i nomi di boss, stanze e mendicanti servono per i collegamenti nei testi: arrivano subito dopo
      Promise.all([caricaBoss(), caricaGuida("stanze"), caricaGuida("raccolte")]).catch(() => {}).then(() => {
        nomi = null; nomiCompleti = true;
        if (nomiMancanti) { nomiMancanti = false; vai(); }  // la pagina aperta li aveva senza
      });
    } catch (err) {
      vista.innerHTML = `<p class="vuoto">Impossibile caricare i dati.<br><small>${esc(err.message)}</small></p>`;
    }
  }
  avvio();
})();
