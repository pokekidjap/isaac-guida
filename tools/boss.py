"""Boss -> data/boss.json (e ritratti in icone/sprite/boss-*.png)

Fonti:
- tools/raw/boss_cargo.json: piani di ogni boss e nomi dei ritratti (tabelle "stage" e "boss_portrait" della wiki).
- tools/testi/boss.json: descrizioni e consigli in italiano, scritti per questa guida
  (riassunti dalle pagine della wiki, CC BY-SA 4.0).
Uso: python tools/boss.py            -> scrive data/boss.json
     python tools/boss.py --ritratti -> scarica anche i ritratti che mancano
"""
import json
import re
import sys
from pathlib import Path

from scarica_sprite import CARTELLA, scarica, url_immagini

BASE = Path(__file__).resolve().parent
DATA = BASE.parent / "data"
FONTE = "https://bindingofisaacrebirth.wiki.gg/wiki/Bosses"

# gruppi nell'ordine in cui compaiono nella pagina
FINALI = ["Mom", "Mom's Heart", "It Lives!", "Isaac", "Satan", "???", "The Lamb", "Mega Satan", "Hush",
          "Delirium", "Mother", "Dogma", "The Beast", "Ultra Greed"]
CAVALIERI = ["Famine", "Pestilence", "War", "Death", "Conquest", "Headless Horseman"]
SPECIALI = ["The Fallen", "Krampus", "Uriel", "Gabriel"]
ALTERNATIVI = {"Downpour", "Dross", "Mines", "Ashpit", "Mausoleum", "Gehenna", "Corpse"}
CAPITOLI = {"Basement": 1, "Cellar": 1, "Burning Basement": 1, "Caves": 2, "Catacombs": 2, "Flooded Caves": 2,
            "Depths": 3, "Necropolis": 3, "Dank Depths": 3, "Womb": 4, "Utero": 4, "Scarred Womb": 4}
# boss senza piani nella tabella della wiki: capitolo in cui compaiono
CAPITOLO_A_MANO = {"Baby Plum": 1, "Bumbino": 2, "Clutch": "alt"}
GRUPPI = {1: "Capitolo 1 (Basement, Cellar, Burning Basement)", 2: "Capitolo 2 (Caves, Catacombs, Flooded Caves)",
          3: "Capitolo 3 (Depths, Necropolis, Dank Depths)", 4: "Capitolo 4 (Womb, Utero, Scarred Womb)",
          "alt": "Percorso alternativo di Repentance", "finali": "Boss finali", "cavalieri": "Cavalieri dell'Apocalisse",
          "speciali": "Boss speciali e angeli"}
ORDINE_GRUPPI = ["finali", 1, 2, 3, 4, "alt", "cavalieri", "speciali"]
RITRATTO_PREFERITO = "24"  # versione Repentance del ritratto, se esiste


def slug(nome):
    s = re.sub(r"[^a-z0-9]+", "-", nome.lower().replace("???", "bluebaby").replace("'", "")).strip("-")
    return "boss-" + s


def gruppo(nome, piani):
    if nome in FINALI:
        return "finali"
    if nome in CAVALIERI:
        return "cavalieri"
    if nome in SPECIALI:
        return "speciali"
    if nome in CAPITOLO_A_MANO:
        return CAPITOLO_A_MANO[nome]
    cap = [CAPITOLI[p] for p in piani if p in CAPITOLI]
    if cap:
        return min(cap)
    return "alt" if any(p in ALTERNATIVI for p in piani) else "speciali"


def main():
    cargo = json.loads((BASE / "raw" / "boss_cargo.json").read_text(encoding="utf-8"))
    testi = json.loads((BASE / "testi" / "boss.json").read_text(encoding="utf-8"))
    ritratti = {}
    for r in cargo["boss_portrait"]:
        if r["entity"] not in ritratti or r["dlc"] == RITRATTO_PREFERITO:
            ritratti[r["entity"]] = r["portrait"]
    ritratti.setdefault("It Lives!", ritratti.get("Mom's Heart"))
    ritratti.setdefault("Ultra Greed", None)

    if "--ritratti" in sys.argv:
        CARTELLA.mkdir(parents=True, exist_ok=True)
        da_fare = {slug(n): f for n, f in ritratti.items() if f and n in testi and not (CARTELLA / f"{slug(n)}.png").exists()}
        urls = url_immagini(sorted(set(da_fare.values())))
        for k, f in sorted(da_fare.items()):
            if f in urls:
                scarica(urls[f], CARTELLA / f"{k}.png")
        print(f"ritratti scaricati: {sum(1 for f in da_fare.values() if f in urls)} su {len(da_fare)}")

    out = []
    for nome, t in testi.items():
        piani = cargo["boss"].get(nome, [])
        g = gruppo(nome, piani)
        voce = {"k": slug(nome)[5:], "nome": nome, "gruppo": GRUPPI[g], "ordine": ORDINE_GRUPPI.index(g),
                "dove": t.get("dove_extra") or ", ".join(piani), "cosa": t["cosa"], "consiglio": t.get("consiglio", "")}
        if (CARTELLA / f"{slug(nome)}.png").exists():
            voce["img"] = f"icone/sprite/{slug(nome)}.png"
        out.append(voce)
    finali = {n: i for i, n in enumerate(FINALI + CAVALIERI + SPECIALI)}
    out.sort(key=lambda v: (v["ordine"], finali.get(v["nome"], 99), v["nome"].lower().removeprefix("the ")))
    for v in out:
        del v["ordine"]
    (DATA / "boss.json").write_text(json.dumps({"fonte": FONTE, "boss": out}, ensure_ascii=False, indent=1) + "\n",
                                    encoding="utf-8")
    print(f"boss: {len(out)} ({sum(1 for v in out if 'img' in v)} con ritratto)")


if __name__ == "__main__":
    main()
