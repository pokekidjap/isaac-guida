"""Trasforma i dati grezzi della wiki (tools/raw/) in un sorgente inglese pulito.

Output: tools/fonte/oggetti.en.json
Ogni voce ha un "hash" del testo inglese: se la wiki cambia, costruisci.py
segnala che la traduzione italiana va ricontrollata.

Si considera solo la versione attuale del gioco (Repentance+): le note che
la wiki marca come valide solo per versioni precedenti vengono scartate.
"""
import hashlib
import json
import re
import sys
from pathlib import Path

BASE = Path(__file__).resolve().parent
RAW = BASE / "raw"
FONTE = BASE / "fonte"

# Bit DLC usati dalla wiki (verificati sulla tabella "version")
DLC_BIT = [(1, "rebirth"), (2, "afterbirth"), (4, "afterbirth+"), (8, "repentance"), (16, "repentance+")]
ATTUALE = 16  # Repentance+
REPENTANCE = 8  # versione senza "+" (per esempio quella per PS5 prima dell'aggiornamento)
# segni della wiki per le righe che valgono solo per Repentance+ ({{dlc|r+}}), solo per le versioni
# precedenti ({{dlc|nr+}}) o per un valore diverso in Repentance+ ({{dlcalt|2|r+=3}})
SEGNI_RPLUS = re.compile(r"\{\{dlc\+?\|(?:r\+|nr\+|rnr\+)\}\}|\|\s*r\+\s*=")


def differisce_in_repentance(wikitext):
    """True se la pagina segnala differenze tra Repentance e Repentance+ (curiosità e immagini escluse)."""
    testo = re.split(r"==\s*(?:Trivia|Gallery|Bugs)", wikitext or "")[0]
    return bool(SEGNI_RPLUS.search(testo))


def carica(nome):
    return json.loads((RAW / f"{nome}.json").read_text(encoding="utf-8"))


def dlc_origine(maschera):
    for bit, nome in DLC_BIT:
        if maschera & bit:
            return nome
    return None


# ---------------------------------------------------------------- wikitext
def dlc_attuale(rng):
    """Un range tipo 'r', 'a+', 'nr', 'a+nr' vale per Repentance+ solo se
    non contiene token 'n...' (che indicano una fine prima della versione attuale)."""
    return "n" not in rng.lower()


def _template(m):
    parti = [p.strip() for p in m.group(1).split("|")]
    nome = parti[0].lower()
    args = [p for p in parti[1:] if "=" not in p and ":" not in p]
    kw = dict(p.split("=", 1) for p in parti[1:] if "=" in p)
    kw = {k.strip().lower(): v.strip() for k, v in kw.items()}
    if nome.endswith(" synergy"):  # es. {{Book of Virtues synergy|description=...}}
        return f"{parti[0][:-len(' synergy')]}: {kw.get('description', '')}"
    if nome in ("anchor", "achievement unlock", "unlock"):
        return args[0] if args else ""
    if nome == "column list":
        return kw.get("content", "")
    if nome in ("i", "c", "t", "e", "p", "pill", "card", "rune", "b", "boss", "s", "stage",
                "item", "trinket", "character", "entity", "pickup", "r", "room", "ch", "challenge"):
        return args[0] if args else ""
    if nome == "transformation contribution":
        return f"[trasformazione: {args[0]}]" if args else ""
    if nome in ("a", "achievement", "tf", "g", "plat", "h", "mode", "chal", "unlockable_item"):
        return args[0] if args else ""
    if nome == "ip":
        return kw.get("text") or (args[0] if args else "")
    if nome in ("cu", "curse"):
        return f"Curse of {args[0].title()}" if args else ""
    if nome == "pennies":
        return f"{args[0]} pennies" if args else ""
    if nome == "=":
        return "="
    if nome == "blindfolded":
        return "blindfolded"
    if nome == "unlockable":
        return ""
    if nome == "dlcalt":
        # {{dlcalt|valore predefinito|r+=valore in Repentance+}}: prendi la variante attuale
        for chiave in ("r+", "r", "anr+", "a+r+", "nr+"):
            if chiave in kw and dlc_attuale(chiave):
                return kw[chiave]
        return args[0] if args else ""
    if nome == "dlc":
        return ""
    SCARTATI[nome] = SCARTATI.get(nome, 0) + 1
    ESEMPI.setdefault(nome, m.group(0)[:120])
    return ""


SCARTATI, ESEMPI = {}, {}


MARK = "\x00"


def filtra_versioni(t):
    """La wiki marca le varianti di testo per versione con un'icona DLC
    ([[File:Dlc nr indicator.png]]) o con {{dlc|nr}}. Teniamo solo le varianti
    valide in Repentance+. Una variante scartata finisce al primo separatore
    ('<br>' o ' / '), oltre il quale il testo torna comune."""
    t = re.sub(r"\[\[File:Dlc ([^ \]]+) indicator\.png[^\]]*\]\]",
               lambda m: MARK + m.group(1).replace("†", "+") + MARK, t)
    # {{dlc+|X}} ... {{dlc-}}: blocco con inizio e fine espliciti
    t = re.sub(r"\{\{\s*dlc\+\s*\|\s*([^}|]+)[^}]*\}\}", lambda m: MARK + "+" + m.group(1).strip() + MARK,
               t, flags=re.I)
    t = re.sub(r"\{\{\s*dlc-\s*\}\}", MARK + "*" + MARK, t, flags=re.I)
    t = re.sub(r"\{\{\s*dlc\s*\|\s*([^}|]+)[^}]*\}\}", lambda m: MARK + m.group(1).strip() + MARK,
               t, flags=re.I)
    pezzi = t.split(MARK)
    out = [pezzi[0]]
    for i in range(1, len(pezzi) - 1, 2):
        rng, seg = pezzi[i], pezzi[i + 1]
        if rng == "*":
            out.append(seg)  # fine di un blocco {{dlc+}}: testo di nuovo comune
        elif rng.startswith("+"):
            out.append(seg if dlc_attuale(rng[1:]) else "")
        elif dlc_attuale(rng):
            out.append(seg)
        else:
            m = re.search(r"<br\s*/?>|\s/\s", seg)
            out.append(seg[m.end():] if m else "")
    return "".join(out)


def pulisci(testo):
    if not testo:
        return ""
    t = filtra_versioni(testo)
    t = re.sub(r"\[\[Category:[^\]]*\]\]", "", t)
    t = re.sub(r"<br\s*/?>", " ", t)
    t = re.sub(r"<math>.*?</math>", "", t, flags=re.S)
    t = re.sub(r"<ref[^>]*?/>|<ref.*?</ref>", "", t, flags=re.S)
    t = re.sub(r"\[\[(?:File|Image):[^\[\]]*?(?:\[\[[^\]]*\]\][^\[\]]*?)*\]\]", "", t)
    # prima i link [[pagina|testo]], così il loro "|" non spezza i template che li contengono
    t = re.sub(r"\[\[:?[^\]|]*\|([^\]]*)\]\]", r"\1", t)
    t = re.sub(r"\[\[:?([^\]]*)\]\]", r"\1", t)
    for _ in range(4):  # template annidati
        t = re.sub(r"\{\{([^{}]*)\}\}", _template, t)
    t = re.sub(r"\{\{[^{}]*?\|\s*content\s*=\s*", "", t)  # elenchi a colonne che continuano a capo
    t = re.sub(r"\{\{\s*[^{}|]* synergy\s*\|\s*description\s*=\s*", "", t)
    t = t.replace("{{", "").replace("}}", "")
    t = re.sub(r"\[\[:?[^\]|]*\|([^\]]*)\]\]", r"\1", t)
    t = re.sub(r"\[\[:?([^\]]*)\]\]", r"\1", t)
    t = re.sub(r"<[^>]+>", "", t)
    t = t.replace("&zwj;", "").replace("&nbsp;", " ").replace("'''", "").replace("''", "")
    t = re.sub(r"[ \t]+", " ", t)
    t = re.sub(r"\s+([.,:;])", r"\1", t)
    return t.strip()


def sezione(wikitext, titolo):
    m = re.search(r"^==\s*" + re.escape(titolo) + r"\s*==\s*$(.*?)(?=^==[^=]|\Z)",
                  wikitext, flags=re.M | re.S)
    return m.group(1) if m else ""


def punti(sez, con_partner=False):
    """Estrae i punti elenco di primo livello (con i sotto-punti) validi oggi."""
    out = []
    corrente = None
    for riga in sez.splitlines():
        m = re.match(r"^(\*+)\s*(.*)$", riga)
        if not m:
            continue
        livello, testo = len(m.group(1)), m.group(2)
        d = re.match(r"^\{\{\s*dlc\s*\|\s*([^}|]+)[^}]*\}\}", testo, flags=re.I)
        if d and not dlc_attuale(d.group(1)):
            if livello == 1:
                # il punto descrive una versione vecchia; i suoi sotto-punti marcati come
                # attuali diventano un punto a sé
                corrente = {"testo": "", "partner": [], "dettagli": [], "vecchio": True}
                if con_partner and ":" in testo:
                    testa = re.sub(r"^\{\{\s*dlc\s*\|[^}]*\}\}", "", testo).split(":", 1)[0]
                    corrente["partner"] = [n for n in (pulisci("{{" + x + "}}") for x in
                                           re.findall(r"\{\{([^{}]*)\}\}", testa)) if n]
                    corrente["testo"] = pulisci(testa) + ":"
                out.append(corrente)
            continue
        if livello == 1:
            partner, vecchio = [], False
            if con_partner and ":" in testo:
                testa = testo.split(":", 1)[0]
                tpl = re.findall(r"\{\{([^{}]*)\}\}", testa)
                tpl = [x for x in tpl if not x.strip().lower().startswith("dlc")]
                for x in tpl:
                    parti = [p.strip() for p in x.split("|")]
                    # {{i|Nome|nr}}: la sinergia con quell'oggetto vale solo fino a una versione vecchia
                    if len(parti) > 2 and re.fullmatch(r"[anr+†]+", parti[2]) and not dlc_attuale(parti[2]):
                        continue
                    nome = pulisci("{{" + x + "}}")
                    if nome:
                        partner.append(nome)
                vecchio = bool(tpl) and not partner
                if vecchio:
                    partner = [n for n in (pulisci("{{" + x + "}}") for x in tpl) if n]
            corrente = {"testo": pulisci(testo), "partner": partner, "dettagli": [], "vecchio": vecchio}
            out.append(corrente)
        elif corrente is not None and livello == 2:
            if corrente["vecchio"] and not d:
                continue  # sotto un punto vecchio teniamo solo ciò che è marcato come attuale
            dettaglio = pulisci(testo)
            if dettaglio:
                corrente["dettagli"].append(dettaglio)
    risultato = []
    for p in out:
        vecchio = p.pop("vecchio")
        if vecchio:
            # resta valido solo ciò che i sotto-punti dicono per la versione attuale
            if not p["dettagli"]:
                continue
            testa = p["testo"].split(":", 1)[0].strip()
            p["testo"] = (testa + ": " if testa else "") + " ".join(p["dettagli"])
            p["dettagli"] = []
        if p["testo"]:
            risultato.append(p)
    return risultato


def hash_testo(obj):
    return hashlib.sha1(json.dumps(obj, sort_keys=True, ensure_ascii=False).encode()).hexdigest()[:10]


# ---------------------------------------------------------------- oggetti
def estrai_oggetti():
    coll = carica("collectible")
    qual = carica("collectible_quality")
    pc = carica("pool_collectible")
    pool = {p["alias"]: p for p in carica("pool")}
    ach = {a["alias"]: a for a in carica("achievement")}
    pagine_f = RAW / "pagine.json"
    pagine = json.loads(pagine_f.read_text(encoding="utf-8")) if pagine_f.exists() else {}

    maschere, righe = {}, {}
    for r in coll:
        i, m = int(r["id"]), int(r["dlc"])
        maschere[i] = maschere.get(i, 0) | m
        if m & ATTUALE:
            righe[i] = r

    qualita = {r["collectible"]: int(r["quality"]) for r in qual if int(r["dlc"]) & ATTUALE}
    qualita_r = {r["collectible"]: int(r["quality"]) for r in qual if int(r["dlc"]) & REPENTANCE}
    pools = {}
    for r in pc:
        if int(r["dlc"]) & ATTUALE:
            p = pool.get(r["pool"], {})
            chiave = "greed" if p.get("is_greed") == "1" else "normale"
            pools.setdefault(r["collectible"], {"normale": [], "greed": []})[chiave].append(
                p.get("name", r["pool"]))

    out = []
    for i in sorted(righe):
        r = righe[i]
        alias = r["alias"]
        voce = {
            "id": i,
            "nome_en": alias,
            "pagina": r["link"] or alias,
            "tipo": "attivo" if r["is_activated"] == "1" else "passivo",
            "dlc": dlc_origine(maschere[i]),
            "qualita": qualita.get(alias),
            "pool": pools.get(alias, {"normale": [], "greed": []}),
            "descrizione_en": pulisci(r["description"]),
            "sblocco": None,
        }
        voce = completa(voce, r.get("unlocked_by"), ach, pagine)
        if alias in qualita_r and qualita_r[alias] != voce["qualita"]:
            voce["qualita_repentance"] = qualita_r[alias]
            voce["diversa_in_repentance"] = True
        out.append(voce)
    return out


def completa(voce, unlocked_by, ach, pagine):
    """Aggiunge sblocco, effetti e sinergie (dal testo della pagina) e l'hash."""
    if unlocked_by:
        a = ach.get(unlocked_by)
        voce["sblocco"] = {
            "achievement_id": int(a["id"]) if a else None,
            "achievement": a["name"] if a else unlocked_by,
            "requisito_en": pulisci(a["requirements"]) if a else "",
        }
    pg = pagine.get(voce.get("pagina"))
    if pg:
        voce["revid"] = pg["revid"]
        wt = pg["wikitext"]
        voce["effetti_en"] = punti(sezione(wt, "Effects") or sezione(wt, "Effect"))
        voce["sinergie_en"] = punti(sezione(wt, "Synergies"), con_partner=True)
    voce["hash"] = hash_testo({k: voce.get(k) for k in
                               ("descrizione_en", "sblocco", "effetti_en", "sinergie_en")})
    return voce


def _comuni():
    pagine_f = RAW / "pagine.json"
    pagine = json.loads(pagine_f.read_text(encoding="utf-8")) if pagine_f.exists() else {}
    ach = {a["alias"]: a for a in carica("achievement")}
    return ach, pagine


# ---------------------------------------------------------------- trinket
def estrai_trinket():
    ach, pagine = _comuni()
    out = []
    for r in sorted(carica("trinket"), key=lambda r: int(r["id"])):
        m = int(r["dlc"])
        if not m & ATTUALE:
            continue
        voce = {
            "id": int(r["id"]), "nome_en": r["alias"], "pagina": r["link"] or r["alias"],
            "tipo": "trinket", "dlc": dlc_origine(m),
            "descrizione_en": pulisci(r["description"]), "sblocco": None,
        }
        out.append(completa(voce, r["unlocked_by"], ach, pagine))
    return out


# ---------------------------------------------------------------- carte, rune, pietre
TIPO_PICKUP = {"card": "carta", "special card": "carta speciale", "rune": "runa",
               "soul stone": "pietra dell'anima", "": "altro consumabile"}


def estrai_carte():
    ach, pagine = _comuni()
    out = []
    for r in sorted(carica("pickup"), key=lambda r: int(r["id"])):
        m = int(r["dlc"])
        if not m & ATTUALE:
            continue
        voce = {
            "id": int(r["id"]), "nome_en": r["alias"], "pagina": r["link"] or r["alias"],
            "tipo": TIPO_PICKUP.get(r["type"], r["type"]), "dlc": dlc_origine(m),
            "descrizione_en": pulisci(r["description"]), "sblocco": None,
        }
        out.append(completa(voce, r["unlocked_by"], ach, pagine))
    return out


# ---------------------------------------------------------------- pillole
def estrai_pillole():
    """Le pillole non hanno una tabella Cargo: le leggiamo dalla tabella della pagina 'Pills'."""
    ach, pagine = _comuni()
    wt = pagine["Pills"]["wikitext"]
    tab = sezione(wt, "Pill Effects")
    out = []
    dlc_corrente = "rebirth"
    DLC_TITOLO = {"afterbirth †": "afterbirth+", "afterbirth+": "afterbirth+", "afterbirth": "afterbirth",
                  "repentance+": "repentance+", "repentance": "repentance"}
    for blocco in re.split(r"^\|-\s*id=\"[^\"]*\"\s*$", tab, flags=re.M)[1:]:
        intestazione = re.search(r"colspan[^\n]*?\[\[([^\]|]+)", blocco)
        prossimo_dlc = DLC_TITOLO.get(intestazione.group(1).strip().lower()) if intestazione else None
        dlc_voce = dlc_corrente  # l'intestazione del DLC sta in fondo al blocco: vale per le righe dopo
        if prossimo_dlc:
            dlc_corrente = prossimo_dlc
        blocco = re.split(r"\n\|-\s*\n!|\n\|}", blocco)[0]
        celle = []
        for riga in blocco.strip().splitlines():
            riga = riga.strip()
            if not riga.startswith("|"):
                if celle:
                    celle[-1] += "\n" + riga
                continue
            for c in re.split(r"\|\|", riga[1:]):
                celle.append(c.split("|", 1)[1] if re.match(r"^\s*style=", c) else c)
        celle = [c.strip().lstrip("|").strip() for c in celle]
        if len(celle) < 5:
            continue
        pid, nome, pol, classe, eff = celle[:5]
        cav = celle[5] if len(celle) > 5 else ""
        nome_pulito = pulisci(nome)
        if not nome_pulito or not pulisci(eff):
            continue  # pillola non presente nella versione attuale
        polarita = {"+": "positiva", "-": "negativa", "N": "neutra"}.get(pulisci(pol).strip(), pulisci(pol))
        sblocco = re.search(r"achievement unlock\s*\|\s*([^}|]+)", eff)
        eff = re.sub(r"(<br\s*/?>)?\s*Unlocked by:.*?(\}\}\.?|$)", "", eff, flags=re.S)
        voce = {
            "id": int(re.sub(r"\D", "", pulisci(pid)) or -1), "nome_en": nome_pulito, "pagina": "Pills",
            "tipo": "pillola", "dlc": dlc_voce, "polarita": polarita,
            "classe": pulisci(classe),
            "descrizione_en": pulisci(eff), "pillola_cavallo_en": pulisci(cav), "sblocco": None,
        }
        voce = completa(voce, sblocco.group(1).strip() if sblocco else None, ach, {})
        voce["diversa_in_repentance"] = bool(SEGNI_RPLUS.search(" ".join(celle)))
        voce["hash"] = hash_testo({k: voce.get(k) for k in ("descrizione_en", "pillola_cavallo_en", "sblocco")})
        out.append(voce)
    return out


# ---------------------------------------------------------------- personaggi
# Ordine del menu del gioco. Il codice è g1..g17 (normali) e g18..g34 (Tainted).
NORMALI = ["Isaac", "Magdalene", "Cain", "Judas", "???", "Eve", "Samson", "Azazel", "Lazarus",
           "Eden", "The Lost", "Lilith", "Keeper", "Apollyon", "The Forgotten", "Bethany", "Jacob and Esau"]
TAINTED = {"The Lost": "Tainted Lost", "The Forgotten": "Tainted Forgotten", "Jacob and Esau": "Tainted Jacob"}
ALIAS_TABELLA = {"Jacob and Esau": "Jacob"}  # nome della riga nella tabella Cargo "player"
STAT = [("damage", "danno"), ("tears", "cadenza"), ("range", "gittata"), ("speed", "velocita"),
        ("shot speed", "velocita_tiro"), ("luck", "fortuna")]
CUORI_EN = {"red": "Red Heart", "soul": "Soul Heart", "black": "Black Heart", "bone": "Bone Heart",
            "coin": "Coin Heart", "eternal": "Eternal Heart", "rotten": "Rotten Heart",
            "broken": "Broken Heart", "golden": "Golden Heart"}


def _cuori_lista(v):
    """Cuori iniziali come lista strutturata: [{"n": 2, "tipo": "red", "vuoto": False}, ...]."""
    out = []
    for nome, corpo in re.findall(r"\{\{\s*(hearts?)\s*\|([^{}]*)\}\}", v, flags=re.I):
        parti = [p.strip().lower() for p in corpo.split("|")]
        if nome.lower() == "heart":  # {{heart|red|empty}} = un cuore
            out.append({"n": 1, "tipo": parti[0], "vuoto": "empty" in parti[1:]})
            continue
        for p in parti:
            if "=" in p:
                k, n = [x.strip() for x in p.split("=", 1)]
                out.append({"n": float(n) if "." in n else int(n), "tipo": k, "vuoto": False})
            elif p:
                out.append({"n": 1, "tipo": p, "vuoto": False})
    return out


def _cuori(m):
    return ", ".join(f"{c['n']} {'Empty ' if c['vuoto'] else ''}{CUORI_EN.get(c['tipo'], c['tipo'])}"
                     for c in _cuori_lista(m.group(0)))


def _valore_infobox(v):
    v = re.sub(r"\{\{\s*(hearts?)\s*\|([^{}]*)\}\}", lambda m: " " + _cuori(m) + " ", v, flags=re.I)
    v = re.sub(r"\{\{\s*unlockable\s*\}\}", "(unlockable) ", v, flags=re.I)
    v = re.sub(r"\[\[(?:File|Image):[^\]]*\|([^\]|]*)\]\]", lambda m: m.group(1), v, flags=re.I)  # immagini: tieni la didascalia
    return re.sub(r"\s+", " ", v).strip()


def _infobox(wt):
    m = re.search(r"\{\{infobox character(.*?)\n\}\}", wt, flags=re.S | re.I)
    campi = {}
    for riga in (m.group(1) if m else "").splitlines():
        r = re.match(r"^\s*\|\s*([^=]+?)\s*=\s*(.*)$", riga)
        if r:
            campi[r.group(1).lower()] = r.group(2)
    return campi


def _nomi_template(raw):
    """Nomi di oggetti/trinket/carte citati con {{i|...}} ecc., solo varianti attuali.
    Ritorna [(nome, sbloccabile)]."""
    out = []
    for pezzo in re.split(r"<br\s*/?>", filtra_versioni(raw)):
        sbl = "unlockable" in pezzo.lower()
        for n in re.findall(r"\{\{\s*(?:i|t|c|card|p|pill|rune)\s*\|\s*([^}|]+)", pezzo, flags=re.I):
            out.append({"nome": n.strip(), "sbloccabile": sbl})
    return out


def _forma(campi, suffisso, nome):
    f = {"nome_en": nome}
    salute = campi.get("health" + suffisso)
    f["salute_en"] = pulisci(_valore_infobox(salute)) if salute else ""
    base, _, extra = (salute or "").partition("{{unlockable}}")
    f["salute"] = _cuori_lista(base)
    f["salute_sbloccabile"] = _cuori_lista(extra)
    for k, out in STAT:
        v = campi.get(k + suffisso)
        f[out] = pulisci(_valore_infobox(v)) if v else None
    # salute senza cuori: casi speciali espliciti (vuoto = nessun cuore, es. The Lost)
    testo_salute = f["salute_en"].lower()
    f["salute_speciale"] = ("casuale" if "random" in testo_salute else
                            "invulnerabile" if "invulnerable" in testo_salute else
                            "nessuna" if not f["salute"] else None)
    for k, out in (("pickups", "raccoglibili"), ("collectibles", "oggetti")):
        v = campi.get(k + suffisso)
        f[out] = _righe(v) if v else []
    return f


def _righe(raw):
    """Un campo dell'infobox diviso per riga (<br>): [{testo_en, nomi, sbloccabile}].
    Tiene anche il testo libero (Flight, Triple shot, 4 soul charges...)."""
    out = []
    for pezzo in re.split(r"<br\s*/?>", filtra_versioni(raw)):
        sbl = "unlockable" in pezzo.lower()
        nomi = [n.strip() for n in
                re.findall(r"\{\{\s*(?:i|t|c|card|p|pill|rune)\s*\|\s*([^}|]+)", pezzo, flags=re.I)]
        testo = pulisci(re.sub(r"\{\{\s*unlockable\s*\}\}", "", pezzo, flags=re.I))
        testo = re.sub(r"\s+", " ", testo).strip()
        if testo and testo.lower() != "none":
            out.append({"testo_en": testo, "nomi": nomi, "sbloccabile": sbl})
    return out


# Segni di completamento: requisito (senza " as <personaggio>") -> chiave
SEGNI = [
    ("Defeat Mom's Heart or It Lives! on Hard mode", "cuore_mamma_difficile"),
    ("Defeat Isaac, ???, Satan, and The Lamb", "quartetto"),
    ("Defeat Hush and Boss Rush", "hush_bossrush"),
    ("Defeat Isaac", "isaac"), ("Defeat Satan", "satan"), ("Defeat ???", "bluebaby"),
    ("Defeat The Lamb", "lamb"), ("Complete the Boss Rush", "boss_rush"),
    ("Complete Boss Rush", "boss_rush"), ("Defeat Hush", "hush"),
    ("Defeat Mega Satan", "mega_satan"), ("Defeat Delirium", "delirium"),
    ("Defeat Ultra Greedier", "ultra_greedier"), ("Defeat Ultra Greed", "ultra_greed"),
    ("Defeat Mother", "mother"), ("Defeat The Beast", "beast"),
    ("Earn all Hard mode Completion Marks", "tutti_difficile"),
    ("Earn all 12 Completion Marks on Hard mode", "tutti_difficile"),
    ("Use Red Key (etc.) to open the hidden closet in Home", "armadio"),
]


SEGNO_ECCEZIONI = {"The Left Hand": "bluebaby"}  # "...or ??? as Judas"


def _segno(req, nome, achievement=""):
    """Chiave del segno di completamento, o None se il requisito non è un segno standard."""
    if achievement in SEGNO_ECCEZIONI:
        return SEGNO_ECCEZIONI[achievement]
    base = re.sub(r"\s+as " + re.escape(nome) + r"$", "", req.strip())
    for testo, chiave in SEGNI:
        if base == testo:
            return chiave
    return None


def _tipo_premio(descr):
    d = descr.lower()
    if "co-player baby" in d:
        return "baby"
    if "new character" in d:
        return "personaggio"
    if "challenge" in d:
        return "sfida"
    return None


def _richiede_personaggio(req, nome):
    prima = r"(?<!Tainted )" if not nome.startswith("Tainted") else ""
    return re.search(prima + r"\bas " + re.escape(nome) + r"(?=$|[\s,.;)])", req) is not None


def _tabella_birthright(pagine):
    """Dalla tabella della pagina 'Birthright': {nome personaggio: effetto}."""
    wt = pagine.get("Birthright", {}).get("wikitext", "")
    out = {}
    for blocco in re.split(r"^\s*\|-", wt, flags=re.M)[1:]:
        m = re.match(r'\s*id="([^"]+)"', blocco)
        if not m:
            continue
        celle = [c.strip() for c in re.findall(r"^\s*\|\s*(.*)$", blocco, flags=re.M)]
        celle = [re.sub(r'^(?:rowspan|data-sort-value)="[^"]*"\s*\|\s*', "", c) for c in celle]
        if len(celle) >= 3:
            out[m.group(1)] = pulisci(celle[2])
    return out


# pagine il cui titolo non è il nome del personaggio (??? è una disambigua)
PAGINA_SPECIALE = {"???": "??? (Character)"}


def estrai_personaggi():
    ach_lista = carica("achievement")
    ach = {a["alias"]: a for a in ach_lista}
    righe = {r["alias"]: r for r in carica("player")}
    pagine = json.loads((RAW / "pagine.json").read_text(encoding="utf-8"))
    nomi = NORMALI + [TAINTED.get(n, "Tainted " + n) for n in NORMALI]
    tab_br = _tabella_birthright(pagine)
    out = []
    for i, nome in enumerate(nomi, start=1):
        alias = ALIAS_TABELLA.get(nome, nome)
        r = righe[alias]
        pag = PAGINA_SPECIALE.get(nome, nome)
        wt = pagine[pag]["wikitext"]
        campi = _infobox(wt)
        if not campi.get("luck") and r.get("luck"):
            campi["luck"] = r["luck"]
        voce = {
            "id": i, "nome_en": nome, "pagina": pag, "tainted": i > len(NORMALI),
            "dlc": dlc_origine(int(r["dlc"])), "revid": pagine[pag]["revid"],
        }
        voce.update({k: v for k, v in _forma(campi, "", nome).items() if k != "nome_en"})
        # seconde forme (Esau, The Soul, Dead Tainted Lazarus, Tainted Soul...)
        voce["forme"] = []
        if campi.get("name 2"):
            voce["forme"].append(_forma(campi, " 2", pulisci(campi["name 2"])))
        fine_box = re.search(r"\{\{infobox character.*?\n\}\}", wt, flags=re.S | re.I)
        intro = wt[fine_box.end():] if fine_box else wt
        intro = re.split(r"^==", intro, maxsplit=1, flags=re.M)[0]
        # via le righe fatte solo di un template di servizio (es. {{quote|...}}), non i {{dlc|...}}
        intro = "\n".join(l for l in intro.splitlines()
                          if not re.fullmatch(r"\s*\{\{(?!\s*dlc)[^{}]*\}\}\s*", l))
        voce["descrizione_en"] = pulisci(intro)
        voce["effetti_en"] = punti(sezione(wt, "Notes"))
        if not voce["effetti_en"]:  # alcune pagine scrivono le note a paragrafi
            voce["effetti_en"] = [{"testo": pulisci(par), "partner": [], "dettagli": []}
                                  for par in re.split(r"\n\s*\n", sezione(wt, "Notes"))
                                  if pulisci(par) and not par.lstrip().startswith(("==", "{{"))]
        nascita = [p for p in punti(sezione(wt, "Item Interactions") or sezione(wt, "Interactions"), con_partner=True)
                   if "Birthright" in p["partner"]]
        voce["birthright_en"] = tab_br.get(nome) or (
            nascita[0]["testo"].split(":", 1)[-1].strip() if nascita else "")
        voce["sblocco"] = None
        if r.get("unlocked_by"):
            a = ach.get(r["unlocked_by"])
            voce["sblocco"] = {"achievement_id": int(a["id"]) if a else None,
                               "achievement": a["name"] if a else r["unlocked_by"],
                               "requisito_en": pulisci(a["requirements"]) if a else ""}
        voce["sblocchi"] = []
        for a in ach_lista:
            req = pulisci(a["requirements"])
            if _richiede_personaggio(req, nome):
                voce["sblocchi"].append({"achievement_id": int(a["id"]), "achievement": a["name"],
                                         "link": a.get("link") or "",
                                         "tipo_premio": "baby" if (a.get("link") or "").startswith("Co-op") else _tipo_premio(a.get("description") or ""),
                                         "segno": _segno(req, nome, a["name"]), "requisito_en": req})
        voce["hash"] = hash_testo({k: voce.get(k) for k in
                                   ("descrizione_en", "effetti_en", "birthright_en", "sblocco",
                                    "salute_en", "raccoglibili", "oggetti", "forme")})
        out.append(voce)
    return out


# ---------------------------------------------------------------- sfide
SALUTE_SFIDA = {"red": "red", "soul": "soul", "black": "black"}


def _infobox_generico(wt, nome):
    """Campi di un {{infobox <nome>}} contando le graffe (i valori possono andare a capo)."""
    i = wt.lower().find("{{infobox " + nome)
    if i < 0:
        return {}, 0
    livello, j = 0, i
    while j < len(wt):
        if wt.startswith("{{", j):
            livello += 1
            j += 2
        elif wt.startswith("}}", j):
            livello -= 1
            j += 2
            if livello == 0:
                break
        else:
            j += 1
    corpo = wt[i + len("{{infobox " + nome):j - 2]
    # dividi sui "|" di primo livello (non quelli dentro {{...}} o [[...]])
    pezzi, buf, liv, k = [], [], 0, 0
    while k < len(corpo):
        due = corpo[k:k + 2]
        if due in ("{{", "[["):
            liv += 1
            buf.append(due)
            k += 2
        elif due in ("}}", "]]"):
            liv -= 1
            buf.append(due)
            k += 2
        elif corpo[k] == "|" and liv == 0:
            pezzi.append("".join(buf))
            buf = []
            k += 1
        else:
            buf.append(corpo[k])
            k += 1
    pezzi.append("".join(buf))
    campi = {}
    for p in pezzi:
        if "=" in p:
            chiave, valore = p.split("=", 1)
            campi[chiave.strip().lower()] = valore.strip()
    return campi, j


def _salute_cargo(v):
    """Cuori dalla tabella Cargo (immagini 'Full red heart', 'Empty red heart'...)."""
    out = []
    for alt in re.findall(r"\|(Full|Empty|Half) (red|soul|black) heart\]\]", v):
        stato, tipo = alt
        c = {"n": 0.5 if stato == "Half" else 1, "tipo": SALUTE_SFIDA[tipo], "vuoto": stato == "Empty"}
        if out and out[-1]["tipo"] == c["tipo"] and out[-1]["vuoto"] == c["vuoto"]:
            out[-1]["n"] += c["n"]
        else:
            out.append(c)
    return out


def _blocchi(sez):
    """Testo di una sezione come lista di righe: punti elenco (con sotto-punti) e paragrafi."""
    out = []
    for p in punti(sez):
        out.append(p["testo"] + ("".join(" / " + d for d in p["dettagli"]) if p["dettagli"] else ""))
    for par in re.split(r"\n\s*\n", sez):
        righe = [l for l in par.splitlines() if l.strip() and not l.lstrip().startswith(("*", "=", "{|", "|", "!"))]
        t = pulisci("\n".join(righe))
        if t and len(t) > 3:
            out.append(t)
    return out


def estrai_sfide():
    ach_lista = carica("achievement")
    ach = {a["alias"]: a for a in ach_lista}
    pagine = json.loads((RAW / "pagine.json").read_text(encoding="utf-8"))
    titoli = {}
    for a in ach_lista:
        m = re.search(r"Complete \[\[([^|\]]+)\|[^\]]*challenge #(\d+)", a["requirements"])
        if m:
            titoli[int(m.group(2))] = m.group(1)
    out = []
    for r in sorted(carica("challenge"), key=lambda r: int(r["number"])):
        n = int(r["number"])
        pag = titoli[n]
        wt = pagine[pag]["wikitext"]
        campi, fine = _infobox_generico(wt, "challenge")
        intro = re.split(r"^==", wt[fine:], maxsplit=1, flags=re.M)[0]
        intro = "\n".join(l for l in intro.splitlines()
                          if not re.fullmatch(r"\s*\{\{(?!\s*dlc)[^{}]*\}\}\s*", l) and "__TOC__" not in l)
        voce = {
            "id": n, "nome_en": r["alias"], "pagina": pag, "dlc": dlc_origine(int(r["dlc"])),
            "revid": pagine[pag]["revid"],
            "personaggio_en": r["used_character"] or "Isaac",
            "obiettivo_en": re.findall(r"link=([^|\]]+)", r["goal"]),
            "obiettivo_speciale_en": pulisci(campi.get("special goal", "")),
            "maledizioni_en": re.findall(r"\[\[:Curses\|([^\]]+)\]\]", r["curse"]),
            "salute": _salute_cargo(r["health"]),
            "negozi": r["has_shops"] == "1", "stanze_tesoro": r["has_treasure_rooms"] == "1",
            "bendato": r["blindfolded"] == "1",
        }
        for k, dest in (("item", "oggetti"), ("trinket", "trinket"), ("pickup", "raccoglibili")):
            v = campi.get(k)
            voce[dest] = _righe(v) if v else ([{"testo_en": pulisci(r[k]), "nomi": [], "sbloccabile": False}]
                                              if r[k] else [])
        voce["descrizione_en"] = pulisci(intro)
        voce["regole_en"] = pulisci(campi.get("description") or r["description"])
        voce["difficolta_en"] = _blocchi(sezione(wt, "Difficulty"))
        voce["strategia_en"] = _blocchi(sezione(wt, "Strategy") or sezione(wt, "Strategies"))
        voce["note_en"] = _blocchi(sezione(wt, "Notes"))
        voce["sblocco"] = None
        if r.get("unlocked_by"):
            a = ach.get(r["unlocked_by"])
            voce["sblocco"] = {"achievement_id": int(a["id"]) if a else None,
                               "achievement": a["name"] if a else r["unlocked_by"],
                               "requisito_en": pulisci(a["requirements"]) if a else ""}
        a = ach.get(r["unlocks"])
        voce["premio"] = {"achievement_id": int(a["id"]), "achievement": a["name"],
                          "link": a.get("link") or "", "descrizione_en": a.get("description") or ""} if a else None
        voce["hash"] = hash_testo({k: voce.get(k) for k in
                                   ("descrizione_en", "regole_en", "difficolta_en", "strategia_en", "note_en",
                                    "sblocco", "premio", "oggetti", "trinket", "raccoglibili", "obiettivo_speciale_en")})
        out.append(voce)
    return out


def main():
    FONTE.mkdir(exist_ok=True)
    scelte = sys.argv[1:]
    for nome, funz in (("oggetti", estrai_oggetti), ("trinket", estrai_trinket),
                       ("carte", estrai_carte), ("pillole", estrai_pillole),
                       ("personaggi", estrai_personaggi), ("sfide", estrai_sfide)):
        if scelte and nome not in scelte:
            continue
        voci = funz()
        pagine = _comuni()[1]
        for v in voci:  # le pillole sono già segnate riga per riga
            if v.get("pagina") != "Pills" and differisce_in_repentance((pagine.get(v.get("pagina")) or {}).get("wikitext")):
                v["diversa_in_repentance"] = True
        (FONTE / f"{nome}.en.json").write_text(json.dumps(voci, ensure_ascii=False, indent=1), encoding="utf-8")
        print(f"{nome}: {len(voci)} (con testo pagina: {sum('effetti_en' in o for o in voci)})")
    # uso: python tools/estrai.py personaggi   (solo le categorie indicate)


if __name__ == "__main__":
    main()
