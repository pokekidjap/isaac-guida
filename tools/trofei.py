"""Trofei PlayStation (PS5) di The Binding of Isaac: Repentance -> data/trofei.json

Fonte: tools/raw/trofei_ps5.json (lista dei trofei copiata da PSNProfiles, 84 trofei).
Ogni trofeo si collega all'achievement del gioco con la stessa condizione: così la spunta del trofeo
e quella dell'achievement sono la stessa cosa. I pochi trofei senza achievement si spuntano a mano
(il Platino si calcola da solo).
Uso: python tools/trofei.py
"""
import json
import re
from pathlib import Path

BASE = Path(__file__).resolve().parent
RAW = BASE / "raw"
DATA = BASE.parent / "data"

# trofei il cui nome non coincide con quello dell'achievement: collegati per condizione
MANUALE = {
    "The Relic": 20,            # Isaac battuto con Magdalene
    "The Coin Bag": 21,         # Isaac con Cain
    "The Bomb Bag": 46,         # Satana con Cain
    "The Guillotine": 107,      # Isaac con Judas
    "The Satanic Bible": 126,   # Isaac con Azazel
    "A Blank Card": 121,        # Isaac con Eden
    "The Book Of Secrets": 122, # Satana con Eden
    "The Halo": 27,             # Mom battuta usando The Bible
    "Transcendence": 8,         # Mom's Heart 3 volte
    "Blue Baby": 32,            # Mom's Heart 10 volte (sblocca ???)
    "Lost Poster": 149,         # The Lamb con Isaac
    "Dark Room": 348,           # sconfiggere The Lamb
    "Real Platinum God": 84,
}
# trofei senza achievement corrispondente: testo italiano scritto qui
SENZA = {
    "Platinum": "Ottieni tutti gli altri trofei del gioco base (quelli dei DLC non servono). Si spunta da solo.",
    "Challenges": "Completa tutte le sfide.",
    "Boss Rush": "Completa la Boss Rush: sconfiggi Mom entro 20 minuti dall'inizio della partita ed entra nella porta che si apre.",
    "The Chest": "Sconfiggi ??? (Blue Baby) alla fine del Chest.",
}
GRUPPI = {
    "Base Game": "Gioco base",
    "The Binding of Isaac: Afterbirth": "Afterbirth",
    "The Binding of Isaac: Afterbirth+": "Afterbirth+",
    "DLC Pack 3": "Repentance",
}
SOLO_ONLINE = {"Play Online", "Win Online", "Win Online Daily", "Item Descriptions"}


def norm(s):
    return re.sub(r"[^a-z0-9%]", "", s.lower().replace("&", "and"))


def main():
    trofei = json.loads((RAW / "trofei_ps5.json").read_text(encoding="utf-8"))
    ach = json.loads((RAW / "achievement.json").read_text(encoding="utf-8"))
    per_nome = {}
    for a in ach:
        per_nome.setdefault(norm(a["name"]), []).append(int(a["id"]))
    out = []
    for i, t in enumerate(trofei, 1):
        nome = t["nome"]
        if nome in MANUALE:
            a = MANUALE[nome]
        elif nome in SENZA:
            a = None
        else:
            cand = per_nome.get(norm(nome), [])
            if len(cand) != 1:
                raise SystemExit(f"trofeo senza achievement sicuro: {nome} {cand}")
            a = cand[0]
        voce = {"n": i, "nome": nome, "grado": t["grado"], "gruppo": GRUPPI.get(t["gruppo"].strip(), t["gruppo"].strip()),
                "ach": a, "rarita": t.get("rarita")}
        if a is None:
            voce["testo"] = SENZA[nome]
        if nome in SOLO_ONLINE:
            voce["plus"] = 1
        out.append(voce)
    (DATA / "trofei.json").write_text(json.dumps(out, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(f"trofei: {len(out)} ({sum(1 for x in out if x['ach'])} collegati a un achievement)")


if __name__ == "__main__":
    main()
