"""Scarica dalla wiki le icone (sprite) di oggetti, trinket, carte/rune, pillole e personaggi.

Le immagini sono grafica del gioco: (c) Edmund McMillen / Nicalis, ospitate dalla wiki
bindingofisaacrebirth.wiki.gg. Vengono salvate in icone/sprite/<codice>.png
(es. o1.png = oggetto 1, t1.png = trinket 1, c1.png = carta 1, g1.png = personaggio 1).
Le pillole non hanno un'immagine per effetto (il colore cambia a ogni partita):
tutte usano icone/sprite/pillola.png.

Uso:
    python tools/scarica_sprite.py          # scarica solo le icone che mancano
    python tools/scarica_sprite.py --tutte  # riscarica tutto
Poi: python tools/costruisci.py
"""
import json
import sys
import time
import urllib.request
from pathlib import Path

from scarica_wiki import chiama, UA, PAUSA

BASE = Path(__file__).resolve().parent
CARTELLA = BASE.parent / "icone" / "sprite"
PILLOLA = "Pill_WhiteWhite.png"

# nomi di file che sulla wiki non seguono la regola generale (caratteri speciali nel nome)
SPECIALI = {
    "o15": "Collectible Less Than Three icon.png",       # <3
    "o109": "Collectible Money = Power icon.png",
    "o245": "Collectible 20 20 icon.png",                # 20/20
    "o320": "Collectible Blue Baby's Only Friend icon.png",
    "o484": "Collectible Wait What icon.png",
    "t57": "Trinket Blue Baby's Soul icon.png",
    "c48": "Pickup Q Card icon.png",                     # ? Card
}


def nome_carta(nome):
    """Le carte rovesciate ("XIII - Death?") sulla wiki sono "XIII - Inverted Death"."""
    if nome.endswith("?") and " - " in nome:
        num, resto = nome[:-1].split(" - ", 1)
        return f"{num} - Inverted {resto}"
    return nome

# categoria -> (file fonte, prefisso codice, modello del nome del file sulla wiki)
CATEGORIE = [
    ("oggetti", "o", "Collectible {} icon.png"),
    ("trinket", "t", "Trinket {} icon.png"),
    ("carte", "c", "Pickup {} icon.png"),
    ("personaggi", "g", "Character {} icon.png"),
]


def url_immagini(file_wiki):
    """nome file -> url, a gruppi di 50 (limite dell'API)."""
    out = {}
    for i in range(0, len(file_wiki), 50):
        gruppo = file_wiki[i:i + 50]
        d = chiama({"action": "query", "titles": "|".join("File:" + f for f in gruppo),
                    "prop": "imageinfo", "iiprop": "url"})
        norm = {n["to"]: n["from"] for n in d["query"].get("normalized", [])}
        for pg in d["query"]["pages"].values():
            info = pg.get("imageinfo")
            if info:
                originale = norm.get(pg["title"], pg["title"])[len("File:"):]
                out[originale] = info[0]["url"]
    return out


def scarica(url, dest):
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=60) as r:
        dati = r.read()
    if not dati.startswith(b"\x89PNG"):
        raise RuntimeError(f"non è un PNG: {url}")
    dest.write_bytes(dati)
    time.sleep(PAUSA / 4)


def main():
    tutte = "--tutte" in sys.argv
    CARTELLA.mkdir(parents=True, exist_ok=True)
    richieste = {}  # codice -> nome file wiki
    for nome_file, pref, modello in CATEGORIE:
        for v in json.loads((BASE / "fonte" / f"{nome_file}.en.json").read_text(encoding="utf-8")):
            codice = f"{pref}{v['id']}"
            nome = nome_carta(v["nome_en"]) if pref == "c" else v["nome_en"]
            richieste[codice] = SPECIALI.get(codice) or modello.format(nome)
    richieste["pillola"] = PILLOLA
    da_fare = {k: f for k, f in richieste.items() if tutte or not (CARTELLA / f"{k}.png").exists()}
    print(f"icone da scaricare: {len(da_fare)} su {len(richieste)}")
    urls = url_immagini(sorted(set(da_fare.values())))
    mancanti = []
    for k, f in sorted(da_fare.items()):
        if f in urls:
            scarica(urls[f], CARTELLA / f"{k}.png")
        else:
            mancanti.append(f"{k} ({f})")
    print(f"scaricate: {len(da_fare) - len(mancanti)}")
    if mancanti:
        print(f"NON TROVATE sulla wiki ({len(mancanti)}):", "; ".join(mancanti))


if __name__ == "__main__":
    main()
