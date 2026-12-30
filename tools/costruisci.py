"""Unisce il sorgente inglese (tools/fonte/) e le traduzioni (tools/traduzioni/)
nei file letti dall'app (data/).

Uso:
    python tools/costruisci.py           # costruisce data/*.json e fa i controlli
    python tools/costruisci.py --firma   # registra l'hash del testo inglese nelle traduzioni che non lo hanno

Ogni voce ha un codice: lettera della categoria + numero (o105 = oggetto 105,
t1 = trinket 1, c1 = carta 1, p0 = pillola 0).

Le voci non ancora tradotte entrano lo stesso nell'app, con il testo inglese
e il segno "da tradurre", così la guida è sempre completa.

Controlli:
  - traduzioni "scadute" (il testo della wiki è cambiato dopo la traduzione)
  - numeri presenti nell'italiano ma non nel testo inglese (possibile errore)
  - nomi italiani ripetuti
"""
import json
import re
from urllib.parse import quote
import sys
import time
from pathlib import Path

BASE = Path(__file__).resolve().parent
DATA = BASE.parent / "data"
TRAD = BASE / "traduzioni"
WIKI = "https://bindingofisaacrebirth.wiki.gg/wiki/"

CATEGORIE = [  # (file sorgente/uscita, prefisso codice, nome categoria)
    ("oggetti", "o", "oggetto"),
    ("trinket", "t", "trinket"),
    ("carte", "c", "carta"),
    ("pillole", "p", "pillola"),
]


def url_wiki(pagina, ancora=""):
    """Indirizzo della pagina wiki: spazi -> _, e i caratteri come ? & + % codificati
    (senza, "Tainted ???" o "XVIII - The Moon?" aprirebbero la pagina sbagliata)."""
    sicuri = "_()',!:-./*"
    u = WIKI + quote(pagina.replace(" ", "_"), safe=sicuri)
    return u + ("#" + quote(ancora.replace(" ", "_"), safe=sicuri) if ancora else "")


def leggi(p):
    return json.loads(Path(p).read_text(encoding="utf-8"))


SPRITE = BASE.parent / "icone" / "sprite"
SPRITE_MANCANTI = []


def con_versione(voce, o):
    """Segna le voci che su Repentance (senza "+") sono diverse; per gli oggetti anche la qualità."""
    if o.get("diversa_in_repentance"):
        voce["rp"] = 1
    if "qualita_repentance" in o:
        voce["qr"] = o["qualita_repentance"]
    return voce


def con_immagine(voce, codice):
    """Aggiunge il percorso dell'icona (tools/scarica_sprite.py) se il file esiste."""
    nome = "pillola" if codice.startswith("p") else codice
    if (SPRITE / f"{nome}.png").exists():
        voce["img"] = f"icone/sprite/{nome}.png"
    else:
        SPRITE_MANCANTI.append(codice)
    return voce


# "???" nel gioco è il nome di Blue Baby (personaggio e boss), del piano Blue Womb e di una pillola:
# nei testi italiani si aggiunge tra parentesi di quale si tratta.
PIANO_BLUE_WOMB = re.compile(r"\b(verso|per Boss Rush e|tranne|in stile|porte chiuse in) \?\?\?( \(e Hush\))?")
BLUE_BABY = re.compile(r"(?<!pillole )(?<!pillola )\?\?\?(?!'s| \(|\))")
NON_TOCCARE = {"nome_en", "nome_it", "con", "fonte", "pagina", "k", "img", "segno"}


# achievement che valgono come segno di un personaggio ma si ottengono anche in un altro modo:
# il testo del segno da solo sarebbe incompleto
REQUISITO_COMPLETO = {
    77: "Sconfiggi Ultra Pride con qualsiasi personaggio, oppure ??? giocando come Judas.",  # The Left Hand
}


def chiarisci(x, chiave=None):
    if isinstance(x, dict):
        if x.get("k") == "p31":  # la pillola "???"
            return x
        return {k: (v if k in NON_TOCCARE else chiarisci(v, k)) for k, v in x.items()}
    if isinstance(x, list):
        return [chiarisci(v, chiave) for v in x]
    if isinstance(x, str) and "???" in x:
        x = PIANO_BLUE_WOMB.sub(lambda m: f"{m.group(1)} ??? (Blue Womb){' e Hush' if m.group(2) else ''}", x)
        return BLUE_BABY.sub("??? (Blue Baby)", x)
    return x


def scrivi(p, obj, compatto=False):
    if Path(p).parent == DATA:
        obj = chiarisci(obj)
    testo = json.dumps(obj, ensure_ascii=False, separators=(",", ":")) if compatto \
        else json.dumps(obj, ensure_ascii=False, indent=1)
    Path(p).write_text(testo + "\n", encoding="utf-8")


def carica_traduzioni():
    """Tutti i file .json sotto tools/traduzioni/, uniti. Ritorna {codice: (voce, file)}."""
    tutte = {}
    for f in sorted(TRAD.rglob("*.json")):
        for k, v in leggi(f).items():
            if k.startswith("_"):
                continue
            if k in tutte:
                print(f"  ATTENZIONE: {k} tradotto due volte ({tutte[k][1].name} e {f.name})")
            tutte[k] = (v, f)
    return tutte


def testo_inglese(o):
    parti = [o.get("descrizione_en", ""), o.get("pillola_cavallo_en", "")]
    for e in o.get("effetti_en", []) + o.get("sinergie_en", []):
        parti += [e["testo"], *e["dettagli"]]
    if o.get("sblocco"):
        parti.append(o["sblocco"]["requisito_en"])
    return " ".join(parti)


def numeri(s):
    """Numeri 'significativi' (decimali o >= 10), con la virgola normalizzata in punto."""
    out = set()
    for n in re.findall(r"\d+(?:[.,]\d+)?", s):
        n = n.replace(",", ".")
        if "." in n or int(n) >= 10:
            out.add(n.rstrip("0").rstrip(".") if "." in n else n)
    return out


def costruisci_voce(o, cat, pref, t):
    codice = f"{pref}{o['id']}"
    voce = {
        "k": codice, "cat": cat, "id": o["id"],
        "nome_it": None, "nome_en": o["nome_en"], "tipo": o["tipo"], "dlc": o["dlc"],
        "effetto": o["descrizione_en"], "dettagli": [], "sblocco": None, "sinergie": [],
        "fonte": url_wiki(o["pagina"], o["nome_en"] if cat == "pillola" else ""),
        "tr": False,
    }
    if cat == "oggetto":
        voce["qualita"] = o["qualita"]
        voce["pool"] = o["pool"]
    if cat == "pillola":
        voce["polarita"] = o["polarita"]
        voce["classe"] = o["classe"]
        voce["cavallo"] = o["pillola_cavallo_en"]
    if o["sblocco"]:
        voce["sblocco"] = {"achievement_id": o["sblocco"]["achievement_id"],
                           "achievement": o["sblocco"]["achievement"],
                           "testo": o["sblocco"]["requisito_en"]}
    if t:
        voce["tr"] = True
        voce["nome_it"] = t.get("nome_it")
        voce["effetto"] = t["effetto"]
        voce["dettagli"] = t.get("dettagli", [])
        voce["sinergie"] = t.get("sinergie", [])
        if voce["sblocco"] and t.get("sblocco"):
            voce["sblocco"]["testo"] = t["sblocco"]
        if cat == "pillola" and "cavallo" in t:
            voce["cavallo"] = t["cavallo"]
    return voce


# ---------------------------------------------------------------- personaggi

# righe di testo libero delle dotazioni iniziali (i nomi di oggetti restano in inglese)
RIGHE_IT = {
    "1 bomb": "1 bomba", "1 Bomb": "1 bomba", "1 coin": "1 moneta", "3 coins": "3 monete",
    "3 Coins": "3 monete", "1 Key": "1 chiave", "1 key": "1 chiave", "1 pill": "1 pillola",
    "1 Full Health pill": "1 pillola Full Health", "4 soul charges": "4 cariche d'anima",
    "6 blood charges": "6 cariche di sangue", "3 Poop bombs": "3 cacche",
    "Flight": "Volo", "Spectral tears": "Lacrime spettrali", "Triple shot": "Tiro triplo",
    "Quadruple shot": "Tiro quadruplo", "Short range Brimstone": "Brimstone a corto raggio",
    "Innate Lil Larva": "Effetto di Lil Larva innato", "blindfolded": "Bendata (non spara lacrime)",
    "Box of Friends (unlisted)": "Box of Friends (non mostrato nella scelta)",
    "Random active item": "Oggetto attivo casuale", "Random passive item": "Oggetto passivo casuale",
    "0-2 bombs": "0-2 bombe", "0-1 key": "0-1 chiavi", "0-5 coins": "0-5 monete",
    "0-1 trinket, pill, or card": "0-1 trinket, pillola o carta",
    "0-2 Bomb(s)": "0-2 bombe", "0-1 Key(s)": "0-1 chiavi", "0-5 Coin(s)": "0-5 monete",
    "0-1 Trinket, Pill, or Card": "0-1 trinket, pillola o carta",
    # sfide
    "1 random pill": "1 pillola casuale", "1 Lemon Party pill": "1 pillola Lemon Party",
    "2 random tarot cards": "2 carte dei tarocchi casuali", "50 coins": "50 monete",
    "8-10 random items": "Da 8 a 10 oggetti casuali",
}

# segni di completamento: chiave -> (etichetta breve, requisito in italiano)
SEGNI_IT = {
    "cuore_mamma_difficile": ("Mom's Heart (Difficile)", "Sconfiggi Mom's Heart o It Lives! in modalità Difficile"),
    "isaac": ("Isaac", "Sconfiggi Isaac"),
    "satan": ("Satan", "Sconfiggi Satan"),
    "bluebaby": ("???", "Sconfiggi ???"),
    "lamb": ("The Lamb", "Sconfiggi The Lamb"),
    "boss_rush": ("Boss Rush", "Completa la Boss Rush"),
    "hush": ("Hush", "Sconfiggi Hush"),
    "mega_satan": ("Mega Satan", "Sconfiggi Mega Satan"),
    "delirium": ("Delirium", "Sconfiggi Delirium"),
    "ultra_greed": ("Ultra Greed", "Sconfiggi Ultra Greed (modalità Greed)"),
    "ultra_greedier": ("Ultra Greedier", "Sconfiggi Ultra Greedier (modalità Greedier)"),
    "mother": ("Mother", "Sconfiggi Mother"),
    "beast": ("The Beast", "Sconfiggi The Beast"),
    "tutti_difficile": ("Tutti in Difficile", "Ottieni tutti i segni di completamento in modalità Difficile"),
    "armadio": ("Armadio di Home", "Apri la stanza segreta nel muro di Home con Red Key o Cracked Key"),
    "quartetto": ("Isaac, ???, Satan e The Lamb", "Sconfiggi Isaac, ???, Satan e The Lamb"),
    "hush_bossrush": ("Hush e Boss Rush", "Sconfiggi Hush e completa la Boss Rush"),
}
ORDINE_SEGNI = list(SEGNI_IT)

# premi che sono dotazioni iniziali del personaggio stesso (Keeper): testo italiano e voce collegata
DOTAZIONI = {
    "Keeper holds Wooden Nickel": ("Wooden Nickel tra gli oggetti iniziali", "Wooden Nickel"),
    "Keeper holds Store Key": ("Store Key tra gli oggetti iniziali", "Store Key"),
    "Keeper now holds... A Penny!": ("1 moneta iniziale e un terzo cuore-moneta", None),
}


def formatta_stat(v):
    """Valori delle statistiche come li dà la wiki, in forma italiana (virgola, ×)."""
    if v is None:
        return None
    v = v.strip()
    if v in ("－", "-", "—"):
        return "—"
    v = re.sub(r"\(\s*\*\s*", "(×", v)
    v = re.sub(r"(^|[;\s])x(?=[\d])", lambda m: m.group(1) + "×", v)
    v = v.replace(" at a Red Heart", " con un cuore rosso")
    v = re.sub(r"^(\S+) to (\S+)$", r"da \1 a \2", v)
    v = re.sub(r"(\d)\.(\d)", r"\1,\2", v)
    return v


def cerca_codice(indice, nome):
    """Codice di una voce dal nome inglese (anche con maiuscole diverse: "Forever alone")."""
    if not nome:
        return None
    if nome in indice:
        return indice[nome]
    basso = nome.lower()
    return next((v for k, v in indice.items() if k.lower() == basso), None)


def righe_iniziali(righe, indice, avvisi, chi):
    out = []
    for r in righe:
        nome = r["nomi"][0] if r["nomi"] else (r["testo_en"] if r["testo_en"] in indice else None)
        testo = RIGHE_IT.get(r["testo_en"])
        if testo is None:
            # "Forever alone", "3 Butt Bombs", "Jacob: 20/20": solo il nome (con quantità o chi lo tiene)
            if nome and re.fullmatch(r"(?:\d+ |Jacob: |Esau: )?" + re.escape(nome), r["testo_en"], flags=re.I):
                testo = r["testo_en"]
            else:
                testo = r["testo_en"]
                avvisi.append(f"{chi}: riga iniziale senza traduzione: {r['testo_en']}")
        out.append({"testo": testo, "k": cerca_codice(indice, nome),
                    "sbloccabile": r["sbloccabile"]})
    return out


def costruisci_forma(f, indice, avvisi, chi):
    return {
        "nome_en": f["nome_en"], "salute": f["salute"], "salute_sbloccabile": f["salute_sbloccabile"],
        "salute_speciale": f["salute_speciale"],
        "stat": {k: formatta_stat(f.get(k)) for k in
                 ("danno", "cadenza", "gittata", "velocita", "velocita_tiro", "fortuna")},
        "raccoglibili": righe_iniziali(f["raccoglibili"], indice, avvisi, chi),
        "oggetti": righe_iniziali(f["oggetti"], indice, avvisi, chi),
    }


def testo_inglese_personaggio(o):
    parti = [o["descrizione_en"], o["birthright_en"]]
    for e in o["effetti_en"]:
        parti += [e["testo"], *e["dettagli"]]
    for s in o["sblocchi"] + ([o["sblocco"]] if o["sblocco"] else []):
        parti.append(s["requisito_en"])
    for k in ("danno", "cadenza", "gittata", "velocita", "velocita_tiro", "fortuna"):
        parti.append(o.get(k) or "")
    return " ".join(parti)


def costruisci_personaggi(trad, indice, usate, nomi_it, scadute, numeri_sospetti, firma, da_riscrivere):
    fonte = leggi(BASE / "fonte" / "personaggi.en.json")
    # achievement che sblocca una sfida -> codice della sfida (per i premi "sfida")
    sfida_da_ach = {x["sblocco"]["achievement_id"]: f"s{x['id']}"
                    for x in leggi(BASE / "fonte" / "sfide.en.json") if x.get("sblocco")}
    for o in fonte:  # i personaggi stessi entrano nell'indice dei nomi (per i premi "The Broken" ecc.)
        indice.setdefault(o["nome_en"], f"g{o['id']}")
    avvisi, uscita = [], []
    for o in fonte:
        codice = f"g{o['id']}"
        t, f = trad.get(codice, (None, None))
        voce = costruisci_forma(o, indice, avvisi, codice)
        voce.update({
            "k": codice, "cat": "personaggio", "id": o["id"], "nome_it": None, "nome_en": o["nome_en"],
            "tainted": o["tainted"], "dlc": o["dlc"], "effetto": o["descrizione_en"].split("\n")[0],
            "dettagli": [], "birthright": o["birthright_en"], "sblocco": None, "sblocchi": [],
            "forme": [costruisci_forma(x, indice, avvisi, codice) for x in o["forme"]],
            "fonte": url_wiki(o["pagina"]), "tr": False,
        })
        extra_it = (t or {}).get("sblocchi_extra", {})
        if o["sblocco"]:
            req = o["sblocco"]["requisito_en"]
            testo = (t or {}).get("sblocco")
            m = re.match(r"Use Red Key \(etc\.\) to open the hidden closet in Home as (.+)$", req)
            if not testo and m:
                testo = f"{SEGNI_IT['armadio'][1]}, giocando come {m.group(1)}."
            voce["sblocco"] = {"achievement_id": o["sblocco"]["achievement_id"],
                               "achievement": o["sblocco"]["achievement"], "testo": testo or req,
                               "tr": bool(testo)}
        for s in o["sblocchi"]:
            k_premio = indice.get(s["link"]) or indice.get(s["achievement"])
            if s["tipo_premio"] == "sfida":
                k_premio = sfida_da_ach.get(s["achievement_id"])
            if s["segno"]:
                testo, tr = REQUISITO_COMPLETO.get(s["achievement_id"], SEGNI_IT[s["segno"]][1]).rstrip("."), True
            else:
                testo = extra_it.get(str(s["achievement_id"]))
                tr = bool(testo)
                if not tr:
                    testo = s["requisito_en"]
                    avvisi.append(f"{codice}: sblocco {s['achievement_id']} senza traduzione: {s['requisito_en']}")
            # se il premio ha una scheda (oggetto, trinket...) vale quella, non la descrizione dell'achievement
            tipo = ("personaggio" if (k_premio or "").startswith("g") else "sfida" if (k_premio or "").startswith("s")
                    else None if k_premio else s["tipo_premio"])
            premio_it = None
            if s["achievement"] in DOTAZIONI:
                premio_it, nome = DOTAZIONI[s["achievement"]]
                k_premio, tipo = indice.get(nome) if nome else None, "dotazione"
            elif not k_premio and not tipo:
                tipo = "altro"  # raccoglibili, forzieri, macchine... senza scheda nella guida
            voce["sblocchi"].append({
                "achievement_id": s["achievement_id"], "premio": s["achievement"], "premio_it": premio_it,
                "k": k_premio, "tipo": tipo,
                "segno": s["segno"], "testo": testo, "tr": tr,
            })
        voce["sblocchi"].sort(key=lambda x: (ORDINE_SEGNI.index(x["segno"]) if x["segno"] else 99,
                                             x["achievement_id"]))
        if t:
            usate.add(codice)
            voce["tr"] = True
            voce["nome_it"] = t.get("nome_it")
            voce["effetto"] = t["effetto"]
            voce["dettagli"] = t.get("dettagli", [])
            voce["birthright"] = t.get("birthright", voce["birthright"])
            if firma and "hash" not in t:
                t["hash"] = o["hash"]
                da_riscrivere.add(f)
            if t.get("hash") and t["hash"] != o["hash"]:
                scadute.append(f"{codice} {o['nome_en']}")
            it = " ".join([t.get("effetto", ""), t.get("birthright", ""), t.get("sblocco", ""),
                           *t.get("dettagli", []), *extra_it.values()])
            extra = numeri(it) - numeri(testo_inglese_personaggio(o))
            if extra:
                numeri_sospetti.append(f"{codice} {o['nome_en']}: {', '.join(sorted(extra))}")
            if t.get("nome_it"):
                nomi_it.setdefault(t["nome_it"].lower(), []).append(codice)
        uscita.append(con_versione(con_immagine(voce, codice), o))
    scrivi(DATA / "personaggi.json", uscita, compatto=True)
    for a in avvisi:
        print("  ", a)
    return {"tradotti": sum(v["tr"] for v in uscita), "totale_wiki": len(uscita)}


# ---------------------------------------------------------------- sfide
OBIETTIVI_IT = {"Isaac (Boss)": "Isaac", "??? (Boss)": "???"}
PERSONAGGI_ALIAS = {"Jacob": "Jacob and Esau"}
# premi che non hanno una scheda: testo italiano e voce collegata (personaggio per le dotazioni)
PREMI_IT = {
    "Gold Heart": ("Cuore d'oro (Gold Heart): nuovo tipo di cuore", None, "altro"),
    "Gold Bomb": ("Bomba d'oro (Gold Bomb): nuovo raccoglibile", None, "altro"),
    "Charged Key": ("Chiave carica (Charged Key): nuovo raccoglibile", None, "altro"),
    "Laz Bleeds More!": ("Lazarus parte con Anemic", "Lazarus", "dotazione"),
    "Maggy Now Holds a Pill!": ("Magdalene parte con una pillola Full Health", "Magdalene", "dotazione"),
    "Samson Feels Healthy!": ("Samson parte con Child's Heart", "Samson", "dotazione"),
}


def testo_inglese_sfida(o):
    parti = [o["descrizione_en"], o["regole_en"], o["obiettivo_speciale_en"],
             *o["difficolta_en"], *o["strategia_en"], *o["note_en"]]
    if o["sblocco"]:
        parti.append(o["sblocco"]["requisito_en"])
    return " ".join(parti)


def costruisci_sfide(trad, indice, usate, nomi_it, scadute, numeri_sospetti, firma, da_riscrivere):
    fonte = leggi(BASE / "fonte" / "sfide.en.json")
    # premio -> voci che quell'achievement sblocca (più affidabile del nome: "2 new pills")
    per_ach = {}
    for nome_file, pref, _ in CATEGORIE + [("personaggi", "g", "personaggio")]:
        for x in leggi(BASE / "fonte" / f"{nome_file}.en.json"):
            if x.get("sblocco") and x["sblocco"].get("achievement_id"):
                per_ach.setdefault(x["sblocco"]["achievement_id"], []).append(f"{pref}{x['id']}")
    avvisi, uscita = [], []
    for o in fonte:
        codice = f"s{o['id']}"
        t, f = trad.get(codice, (None, None))
        pers = PERSONAGGI_ALIAS.get(o["personaggio_en"], o["personaggio_en"])
        premio = o["premio"]
        k_pers = {x["nome_en"]: f"g{x['id']}" for x in leggi(BASE / "fonte" / "personaggi.en.json")}.get(pers)
        premio_it, nome_pers, tipo = PREMI_IT.get(premio["achievement"], (None, None, None))
        voci_premio = per_ach.get(premio["achievement_id"], [])
        if nome_pers:
            voci_premio = [indice[nome_pers]]
        if not voci_premio and not premio_it:
            avvisi.append(f"{codice}: premio senza voce: {premio['achievement']}")
        voce = {
            "k": codice, "cat": "sfida", "id": o["id"], "nome_it": None, "nome_en": o["nome_en"], "dlc": o["dlc"],
            "personaggio": {"nome": pers, "k": k_pers or indice.get(pers)},  # "???" è Blue Baby, non la pillola
            "obiettivo": [OBIETTIVI_IT.get(x, x) for x in o["obiettivo_en"]],
            "obiettivo_speciale": o["obiettivo_speciale_en"] or None,
            "maledizioni": o["maledizioni_en"],
            "salute": o["salute"], "salute_nota": "Jacob ed Esau insieme" if pers == "Jacob and Esau" else None,
            "negozi": o["negozi"], "stanze_tesoro": o["stanze_tesoro"], "bendato": o["bendato"],
            "oggetti": righe_iniziali(o["oggetti"], indice, avvisi, codice),
            "trinket": righe_iniziali(o["trinket"], indice, avvisi, codice),
            "raccoglibili": righe_iniziali(o["raccoglibili"], indice, avvisi, codice),
            "regole": o["regole_en"] or o["descrizione_en"], "dettagli": [], "consigli": [],
            "sblocco": None,
            "premio": {"achievement_id": premio["achievement_id"], "achievement": premio["achievement"],
                       "testo": premio_it, "voci": voci_premio, "tipo": tipo},
            "fonte": url_wiki(o["pagina"]), "tr": False,
        }
        if not voce["personaggio"]["k"]:
            avvisi.append(f"{codice}: personaggio non trovato: {pers}")
        if o["sblocco"]:
            voce["sblocco"] = {"achievement_id": o["sblocco"]["achievement_id"],
                               "achievement": o["sblocco"]["achievement"],
                               "testo": (t or {}).get("sblocco") or o["sblocco"]["requisito_en"],
                               "tr": bool((t or {}).get("sblocco"))}
        if t:
            usate.add(codice)
            voce["tr"] = True
            voce["nome_it"] = t.get("nome_it")
            voce["regole"] = t["regole"]
            voce["dettagli"] = t.get("dettagli", [])
            voce["consigli"] = t.get("consigli", [])
            if t.get("obiettivo"):
                voce["obiettivo_speciale"] = t["obiettivo"]
            if t.get("salute"):  # quando i cuori della tabella non bastano (Backasswards)
                voce["salute_testo"] = t["salute"]
            if o["sblocco"] and not t.get("sblocco"):
                avvisi.append(f"{codice}: sblocco senza traduzione")
            if firma and "hash" not in t:
                t["hash"] = o["hash"]
                da_riscrivere.add(f)
            if t.get("hash") and t["hash"] != o["hash"]:
                scadute.append(f"{codice} {o['nome_en']}")
            it = " ".join([t.get("regole", ""), t.get("sblocco", ""), t.get("obiettivo", ""), t.get("salute", ""),
                           *t.get("dettagli", []), *t.get("consigli", [])])
            extra = numeri(it) - numeri(testo_inglese_sfida(o))
            if extra:
                numeri_sospetti.append(f"{codice} {o['nome_en']}: {', '.join(sorted(extra))}")
            if t.get("nome_it") and t["nome_it"] != o["nome_en"]:
                nomi_it.setdefault(t["nome_it"].lower(), []).append(codice)
        uscita.append(con_versione(voce, o))
    scrivi(DATA / "sfide.json", uscita, compatto=True)
    for a in avvisi:
        print("  ", a)
    return {"tradotti": sum(v["tr"] for v in uscita), "totale_wiki": len(uscita)}


# ---------------------------------------------------------------- achievement (per i progressi)
def costruisci_obiettivi(trad, usate):
    """Elenco completo degli achievement, collegati alle voci della guida.
    I progressi dell'app sono solo l'insieme degli id completati: tutto il resto si ricava da qui."""
    ach = sorted((a for a in leggi(BASE / "raw" / "achievement.json") if int(a["dlc"]) & 16),
                 key=lambda a: int(a["id"]))
    voci, premi, segni, segni_a_parte, sfida_fatta = {}, {}, {}, {}, {}
    req = {}  # id -> lista di (priorità, testo italiano)

    def aggiungi(i, prio, testo):
        if i and testo:
            req.setdefault(i, []).append((prio, testo))

    for nome_file, _, _ in CATEGORIE:
        for v in leggi(DATA / f"{nome_file}.json"):
            if v["sblocco"]:
                i = v["sblocco"]["achievement_id"]
                voci.setdefault(i, []).append(v["k"])
                aggiungi(i, 6, v["sblocco"]["testo"] if v["tr"] else None)
    for v in leggi(DATA / "personaggi.json"):
        nome = v["nome_it"] or v["nome_en"]
        if v["sblocco"]:
            i = v["sblocco"]["achievement_id"]
            voci.setdefault(i, []).append(v["k"])
            aggiungi(i, 4, v["sblocco"]["testo"] if v["sblocco"]["tr"] else None)
        for x in v["sblocchi"]:
            i = x["achievement_id"]
            if x["segno"]:
                (segni_a_parte if i in REQUISITO_COMPLETO else segni)[i] = {"k": v["k"], "s": x["segno"]}
                aggiungi(i, 1, REQUISITO_COMPLETO.get(i) or f"{SEGNI_IT[x['segno']][1]} giocando come {nome}.")
            elif x["tr"]:
                aggiungi(i, 3, x["testo"])
            if x["premio_it"]:
                premi[i] = x["premio_it"]
            if x["k"] and x["k"] not in voci.get(i, []) and x["tipo"] != "dotazione":
                voci.setdefault(i, []).append(x["k"])
    for v in leggi(DATA / "sfide.json"):
        i = v["premio"]["achievement_id"]
        sfida_fatta[i] = v["k"]
        aggiungi(i, 2, f"Completa la sfida {v['nome_en']} (n. {v['id']}).")
        for k in ([] if v["premio"]["tipo"] == "dotazione" else v["premio"]["voci"]):
            if k not in voci.get(i, []):
                voci.setdefault(i, []).append(k)
        if v["premio"]["testo"]:
            premi[i] = v["premio"]["testo"]
        if v["sblocco"]:
            j = v["sblocco"]["achievement_id"]
            if v["k"] not in voci.get(j, []):
                voci.setdefault(j, []).append(v["k"])
            aggiungi(j, 5, v["sblocco"]["testo"] if v["sblocco"]["tr"] else None)
    uscita, senza = [], []
    for a in ach:
        i = int(a["id"])
        t, _ = trad.get(f"a{i}", (None, None))
        if t:
            usate.add(f"a{i}")
            aggiungi(i, 7, t["requisito"])
            premi.setdefault(i, t.get("premio"))
        testi = sorted(req.get(i, []))
        if not testi:
            senza.append(f"{i} {a['name']}")
        uscita.append({
            "id": i, "nome": a["name"],
            "req": testi[0][1] if testi else re.sub(r"\s+", " ", a["requirements"]),
            "tr": bool(testi), "voci": list(dict.fromkeys(voci.get(i, []))), "premio": premi.get(i),
            "segno": segni.get(i), "sfida": sfida_fatta.get(i),
            # il segreto si ottiene anche senza il segno: nell'app hanno due spunte diverse
            **({"segno_a_parte": segni_a_parte[i]} if i in segni_a_parte else {}),
            **({"solo_plus": 1} if int(a["dlc"]) == 16 else {}),  # esiste solo in Repentance+
        })
    scrivi(DATA / "obiettivi.json", uscita, compatto=True)
    if senza:
        print(f"   achievement senza testo italiano ({len(senza)}):", "; ".join(senza))
    return {"tradotti": sum(x["tr"] for x in uscita), "totale_wiki": len(uscita)}


def aggiorna_service_worker():
    """Scrive in sw.js l'elenco dei file da tenere offline e una versione che cambia
    quando cambia uno qualsiasi di essi (così il telefono scarica gli aggiornamenti)."""
    import hashlib
    radice = BASE.parent
    file = (["index.html", "manifest.webmanifest", "css/app.css", "js/app.js", "js/scan.js"]
            + sorted(f"data/{f.name}" for f in DATA.glob("*.json"))
            + sorted(f"icone/{f.name}" for f in (radice / "icone").iterdir() if f.suffix in (".png", ".svg")))
    h = hashlib.sha1()
    for f in file:
        h.update(f.encode() + (radice / f).read_bytes())
    versione = h.hexdigest()[:12]
    sw = radice / "sw.js"
    testo = sw.read_text(encoding="utf-8")
    testo = re.sub(r'const VERSIONE = ".*?";', f'const VERSIONE = "{versione}";', testo)
    testo = re.sub(r"const FILE = \[.*?\];", "const FILE = " + json.dumps(["./"] + file) + ";", testo, flags=re.S)
    # le icone hanno una cache a parte, con una versione propria: correggere un testo
    # non fa riscaricare tutte le immagini
    sprite = sorted(SPRITE.glob("*.png"))
    hs = hashlib.sha1()
    for f in sprite:
        hs.update(f.name.encode() + f.read_bytes())
    testo = re.sub(r'const VERSIONE_SPRITE = ".*?";', f'const VERSIONE_SPRITE = "{hs.hexdigest()[:12]}";', testo)
    testo = re.sub(r"const SPRITE = \[.*?\];", "const SPRITE = " + json.dumps([f.stem for f in sprite], separators=(",", ":")) + ";",
                   testo, flags=re.S)
    sw.write_text(testo, encoding="utf-8")
    return versione


def main():
    firma = "--firma" in sys.argv
    trad = carica_traduzioni()
    file_da_riscrivere = set()
    conteggi, scadute, numeri_sospetti, usate = {}, [], [], set()
    nomi_it = {}
    indice = {}  # nome inglese -> codice, per collegare le voci tra loro

    for nome_file, pref, cat in CATEGORIE:
        fonte = leggi(BASE / "fonte" / f"{nome_file}.en.json")
        uscita = []
        for o in fonte:
            codice = f"{pref}{o['id']}"
            t, f = trad.get(codice, (None, None))
            if t:
                usate.add(codice)
                if firma and "hash" not in t:
                    t["hash"] = o["hash"]
                    file_da_riscrivere.add(f)
                if t.get("hash") and t["hash"] != o["hash"]:
                    scadute.append(f"{codice} {o['nome_en']}")
                it = " ".join([t.get("effetto", ""), t.get("sblocco") or "", t.get("cavallo", ""),
                               *t.get("dettagli", []), *(s["testo"] for s in t.get("sinergie", []))])
                extra = numeri(it) - numeri(testo_inglese(o))
                if extra:
                    numeri_sospetti.append(f"{codice} {o['nome_en']}: {', '.join(sorted(extra))}")
                if t.get("nome_it"):
                    nomi_it.setdefault(t["nome_it"].lower(), []).append(codice)
            uscita.append(con_versione(con_immagine(costruisci_voce(o, cat, pref, t), codice), o))
            indice.setdefault(o["nome_en"], codice)
        scrivi(DATA / f"{nome_file}.json", uscita, compatto=True)
        conteggi[nome_file] = {"tradotti": sum(v["tr"] for v in uscita), "totale_wiki": len(uscita)}

    conteggi["personaggi"] = costruisci_personaggi(trad, indice, usate, nomi_it, scadute,
                                                   numeri_sospetti, firma, file_da_riscrivere)
    conteggi["sfide"] = costruisci_sfide(trad, indice, usate, nomi_it, scadute,
                                         numeri_sospetti, firma, file_da_riscrivere)
    conteggi["obiettivi"] = costruisci_obiettivi(trad, usate)

    for f in file_da_riscrivere:  # salva gli hash appena registrati
        contenuto = leggi(f)
        for k in contenuto:
            if k in trad and trad[k][1] == f:
                contenuto[k] = trad[k][0]
        scrivi(f, contenuto)

    raw = BASE / "raw" / "scaricato_il.txt"
    scrivi(DATA / "meta.json", {
        "versione_dati": time.strftime("%Y-%m-%d"),
        "scaricato_dalla_wiki": raw.read_text().strip() if raw.exists() else None,
        "versione_gioco": "Repentance+",
        "conteggi": conteggi,
        "segni": {k: v[0] for k, v in SEGNI_IT.items()},  # etichette brevi dei segni di completamento
        "licenza_dati": "CC BY-SA 4.0",
    })

    for nome, c in conteggi.items():
        print(f"{nome}: {c['tradotti']} tradotti su {c['totale_wiki']}")
    from trofei import main as trofei_main  # data/trofei.json (trofei PS5)
    trofei_main()
    from boss import main as boss_main  # data/boss.json (boss)
    boss_main()
    from trasformazioni import main as trasformazioni_main  # data/trasformazioni.json
    trasformazioni_main()
    print("versione per l'uso offline (sw.js):", aggiorna_service_worker())
    if SPRITE_MANCANTI:
        print(f"  ATTENZIONE: {len(SPRITE_MANCANTI)} voci senza icona (esegui tools/scarica_sprite.py):",
              ", ".join(SPRITE_MANCANTI[:30]))
    orfane = set(trad) - usate
    if orfane:
        print("  Traduzioni senza voce corrispondente:", ", ".join(sorted(orfane)))
    if scadute:
        print(f"  DA RICONTROLLARE ({len(scadute)}), testo wiki cambiato:", "; ".join(scadute))
    doppi = {n: c for n, c in nomi_it.items() if len(c) > 1}
    if doppi:
        print("  NOMI ITALIANI RIPETUTI:", "; ".join(f"{n} = {', '.join(c)}" for n, c in doppi.items()))
    if numeri_sospetti:
        print(f"  Numeri da verificare ({len(numeri_sospetti)}):")
        for r in numeri_sospetti:
            print("   -", r)


if __name__ == "__main__":
    main()
