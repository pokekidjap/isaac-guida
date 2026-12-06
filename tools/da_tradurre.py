"""Mostra in forma compatta le prossime voci da tradurre (strumento di lavoro).

Uso:
    python tools/da_tradurre.py oggetti 25          # prossime 25 voci senza traduzione
    python tools/da_tradurre.py oggetti --chiavi o8,o34   # voci precise (anche già tradotte)
    python tools/da_tradurre.py oggetti --scadute   # voci la cui traduzione va ricontrollata
"""
import json
import sys
from pathlib import Path

BASE = Path(__file__).resolve().parent
PREF = {"oggetti": "o", "trinket": "t", "carte": "c", "pillole": "p", "personaggi": "g", "sfide": "s"}


def taglia(s, n):
    return s if len(s) <= n else s[:n].rsplit(" ", 1)[0] + "…"


def main():
    cat = sys.argv[1]
    pref = PREF[cat]
    fonte = json.loads((BASE / "fonte" / f"{cat}.en.json").read_text(encoding="utf-8"))
    trad = {}
    for f in (BASE / "traduzioni").rglob("*.json"):
        trad.update(json.loads(f.read_text(encoding="utf-8")))

    args = sys.argv[2:]
    if "--chiavi" in args:
        chiavi = set(args[args.index("--chiavi") + 1].split(","))
        voci = [o for o in fonte if f"{pref}{o['id']}" in chiavi]
    elif "--scadute" in args:
        voci = [o for o in fonte if f"{pref}{o['id']}" in trad
                and trad[f"{pref}{o['id']}"].get("hash") not in (None, o["hash"])]
    else:
        n = int(args[0]) if args else 25
        voci = [o for o in fonte if f"{pref}{o['id']}" not in trad][:n]

    if cat == "personaggi":
        for o in voci:
            mostra_personaggio(o)
        return
    if cat == "sfide":
        for o in voci:
            mostra_sfida(o)
        return
    for o in voci:
        testa = f"## {pref}{o['id']} {o['nome_en']} [{o['tipo']}, {o['dlc']}"
        if "qualita" in o:
            testa += f", Q{o['qualita']}"
        if "polarita" in o:
            testa += f", {o['polarita']}, classe {o['classe']}"
        print(testa + "]")
        print("D:", o["descrizione_en"])
        if o.get("pillola_cavallo_en"):
            print("CAVALLO:", o["pillola_cavallo_en"])
        for e in o.get("effetti_en", []):
            print(" E:", taglia(e["testo"], 300))
            for d in e["dettagli"][:4]:
                print("   -", taglia(d, 160))
        if o.get("sblocco"):
            print("SBLOCCO:", o["sblocco"]["requisito_en"])
        sin = o.get("sinergie_en", [])
        if sin:
            print(f" SINERGIE ({len(sin)}):")
            for s in sin:
                corpo = s["testo"].split(":", 1)[1] if s["partner"] and ":" in s["testo"] else s["testo"]
                print("  *", "/".join(s["partner"]) or "-", "→", taglia(corpo.strip(), 130))
        print()


def mostra_personaggio(o):
    """Per i personaggi niente tagli: si traduce dal testo intero."""
    print(f"## g{o['id']} {o['nome_en']} [{o['dlc']}{', tainted' if o['tainted'] else ''}]")
    print("D:", o["descrizione_en"])
    for e in o["effetti_en"]:
        print(" E:", e["testo"])
        for d in e["dettagli"]:
            print("   -", d)
    print("BIRTHRIGHT:", o["birthright_en"])
    righe = [r["testo_en"] for r in o["raccoglibili"] + o["oggetti"] if not r["nomi"]]
    if righe:
        print("RIGHE INIZIALI (testo libero):", " | ".join(righe))
    if o.get("sblocco"):
        print("SBLOCCO:", o["sblocco"]["requisito_en"])
    for s in o["sblocchi"]:
        if not s["segno"]:
            print(f"  SBLOCCO EXTRA {s['achievement_id']} {s['achievement']}: {s['requisito_en']}")
    print()


def mostra_sfida(o):
    print(f"## s{o['id']} {o['nome_en']} [{o['dlc']}] {o['personaggio_en']} -> {'/'.join(o['obiettivo_en'])}"
          f"{' bendato' if o['bendato'] else ''}")
    print("D:", o["descrizione_en"])
    if o["regole_en"]:
        print("REGOLE:", o["regole_en"])
    righe = [r["testo_en"] for r in o["oggetti"] + o["trinket"] + o["raccoglibili"] if not r["nomi"]]
    if righe:
        print("RIGHE INIZIALI (testo libero):", " | ".join(righe))
    for k, et in (("difficolta_en", "DIFF"), ("strategia_en", "STRAT"), ("note_en", "NOTE")):
        for t in o[k][:8]:
            print(f" {et}:", taglia(t, 400))
    if o.get("sblocco"):
        print("SBLOCCO:", o["sblocco"]["requisito_en"])
    print("PREMIO:", o["premio"]["achievement"], "->", o["premio"]["link"], "|", o["premio"]["descrizione_en"])
    print()


if __name__ == "__main__":
    main()
