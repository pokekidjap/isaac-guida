"""Scarica i dati grezzi (in inglese) dalla wiki della community.

Fonte: https://bindingofisaacrebirth.wiki.gg (licenza CC BY-SA 4.0).
Usa le API ufficiali di MediaWiki/Cargo e salva tutto in tools/raw/.
Non scarica immagini o sprite.

Uso:
    python tools/scarica_wiki.py            # tabelle Cargo
    python tools/scarica_wiki.py --pagine "The Sad Onion" "Brimstone"   # + testo pagine
    python tools/scarica_wiki.py --pagine-tutte                         # testo di tutte le pagine oggetto
"""
import json
import sys
import time
import urllib.parse
import urllib.request
from pathlib import Path

API = "https://bindingofisaacrebirth.wiki.gg/api.php"
UA = "IsaacGuidaIT/0.1 (guida non ufficiale, uso personale non commerciale)"
RAW = Path(__file__).resolve().parent / "raw"
PAUSA = 1.0  # secondi tra una richiesta e l'altra, per non sovraccaricare la wiki

TABELLE = {
    "collectible": "id,alias,dlc,is_activated,unlocked_by,link,description",
    "collectible_name": "collectible,dlc,name",
    "collectible_quality": "collectible,dlc,quality",
    "collectible_tag": "collectible,dlc,tag",
    "pool": "alias,name,dlc,is_greed",
    "pool_collectible": "pool,collectible,dlc,weight",
    "trinket": "id,alias,dlc,unlocked_by,link,description",
    "trinket_name": "trinket,dlc,name",
    "pickup": "id,alias,dlc,type,unlocked_by,link,description",
    "pickup_name": "pickup,dlc,name",
    "player": "id,alias,dlc,parent,unlocked_by,health,collectibles,pickups,luck,shot_speed,description",
    "player_name": "player,dlc,name",
    "challenge": "number,alias,dlc,unlocked_by,unlocks,used_character,goal,curse,health,item,trinket,pickup,has_shops,has_treasure_rooms,blindfolded,description",
    "challenge_name": "challenge,dlc,name",
    "achievement": "id,alias,name,dlc,requirements,description,link",
    "version": "name,number,dlc,date",
}


def chiama(params):
    params = dict(params, format="json")
    url = API + "?" + urllib.parse.urlencode(params)
    for tentativo in range(4):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": UA})
            with urllib.request.urlopen(req, timeout=60) as r:
                dati = json.load(r)
            time.sleep(PAUSA)
            if "error" in dati:
                raise RuntimeError(dati["error"])
            return dati
        except Exception as e:  # rete instabile: riprova con attesa crescente
            if tentativo == 3:
                raise
            print(f"  errore ({e}), riprovo...")
            time.sleep(3 * (tentativo + 1))


def scarica_tabella(nome, campi):
    righe, offset = [], 0
    while True:
        d = chiama({
            "action": "cargoquery", "tables": nome, "fields": campi,
            "limit": 500, "offset": offset,
        })
        pagina = [x["title"] for x in d.get("cargoquery", [])]
        righe += pagina
        if len(pagina) < 500:
            break
        offset += 500
    # Cargo restituisce i nomi dei campi con lo spazio: li riportiamo col trattino basso
    righe = [{k.replace(" ", "_"): v for k, v in r.items()} for r in righe]
    return righe


def scarica_pagine(titoli):
    """Scarica il wikitext di più pagine, 50 per richiesta."""
    out = {}
    titoli = list(dict.fromkeys(titoli))
    for i in range(0, len(titoli), 50):
        blocco = titoli[i:i + 50]
        d = chiama({
            "action": "query", "prop": "revisions", "rvprop": "content|ids",
            "rvslots": "main", "redirects": 1, "titles": "|".join(blocco),
        })
        q = d["query"]
        alias = {}
        for r in q.get("normalized", []) + q.get("redirects", []):
            alias[r["to"]] = alias.get(r["from"], r["from"])
        for p in q["pages"].values():
            if "revisions" not in p:
                print("  pagina mancante:", p.get("title"))
                continue
            rev = p["revisions"][0]
            testo = rev["slots"]["main"]["*"]
            out[p["title"]] = {"revid": rev["revid"], "wikitext": testo}
            if p["title"] in alias:
                out[alias[p["title"]]] = out[p["title"]]
        print(f"  pagine {i + len(blocco)}/{len(titoli)}")
    return out


def pagine_sfide():
    """Titoli delle pagine delle sfide, presi dai requisiti degli achievement
    ("Complete [[Pagina|Nome (challenge #N)]]")."""
    import re
    righe = json.loads((RAW / "achievement.json").read_text(encoding="utf-8"))
    out = {}
    for r in righe:
        m = re.search(r"Complete \[\[([^|\]]+)\|[^\]]*challenge #(\d+)", r.get("requirements", ""))
        if m:
            out[int(m.group(2))] = m.group(1)
    return [out[k] for k in sorted(out)]


def main():
    RAW.mkdir(exist_ok=True)
    args = sys.argv[1:]
    if "--solo-pagine" not in args:
        for nome, campi in TABELLE.items():
            print("Tabella", nome)
            righe = scarica_tabella(nome, campi)
            (RAW / f"{nome}.json").write_text(
                json.dumps(righe, ensure_ascii=False, indent=1), encoding="utf-8")
            print(f"  {len(righe)} righe")

    titoli = []
    if "--pagine" in args:
        titoli = [a for a in args[args.index("--pagine") + 1:] if not a.startswith("--")]
    if "--pagine-sfide" in args:
        titoli += ["Challenges", "Curses"] + pagine_sfide()
    if "--pagine-tutte" in args:
        for tab in ("collectible", "trinket", "pickup"):
            righe = json.loads((RAW / f"{tab}.json").read_text(encoding="utf-8"))
            titoli += [r["link"] for r in righe if r.get("link")]
        # pagine lette da estrai.py fuori dalle tabelle: pillole e personaggi
        normali = ["Isaac", "Magdalene", "Cain", "Judas", "??? (Character)", "Eve", "Samson", "Azazel",
                   "Lazarus", "Eden", "The Lost", "Lilith", "Keeper", "Apollyon", "The Forgotten",
                   "Bethany", "Jacob and Esau"]
        tainted = ["Tainted " + n.replace("The ", "").replace(" (Character)", "").replace("Jacob and Esau", "Jacob")
                   for n in normali]
        titoli += ["Pills", "Birthright", "Completion Marks", "Characters"] + normali + tainted
        titoli += ["Challenges", "Curses"] + pagine_sfide()
    if titoli:
        f = RAW / "pagine.json"
        esistenti = json.loads(f.read_text(encoding="utf-8")) if f.exists() else {}
        esistenti.update(scarica_pagine(titoli))
        f.write_text(json.dumps(esistenti, ensure_ascii=False, indent=1), encoding="utf-8")

    (RAW / "scaricato_il.txt").write_text(time.strftime("%Y-%m-%d %H:%M UTC", time.gmtime()))
    print("Fatto.")


if __name__ == "__main__":
    main()
