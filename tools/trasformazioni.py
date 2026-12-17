"""Trasformazioni -> data/trasformazioni.json

Fonte: tools/raw/collectible_tag.json (etichette degli oggetti sulla wiki: ogni trasformazione conta gli
oggetti con una certa etichetta) e tools/fonte/oggetti.en.json (nome inglese -> numero dell'oggetto).
I testi in italiano sono scritti qui, riassunti dalle pagine della wiki (CC BY-SA 4.0).
Uso: python tools/trasformazioni.py (lo chiama anche costruisci.py)
"""
import json
from pathlib import Path

BASE = Path(__file__).resolve().parent
DATA = BASE.parent / "data"
REPENTANCE, SOLO_PLUS = 8, 16

# chiave, nome, etichetta della wiki (o None), effetto, come si ottiene (se non bastano 3 oggetti dell'elenco)
TRASFORMAZIONI = [
    ("guppy", "Guppy", "guppy", "Voli, e ogni lacrima che colpisce un nemico ha 2 probabilità su 3 di creare una mosca blu che attacca per te.", None),
    ("beelzebub", "Beelzebub", "fly", "Voli; le piccole mosche nemiche diventano mosche blu alleate e quelle grandi diventano amiche e ti seguono.", None),
    ("fun-guy", "Fun Guy", "mushroom", "+1 contenitore di cuore rosso.", None),
    ("seraphim", "Seraphim", "angel", "Voli e ricevi 3 cuori anima.", None),
    ("bob", "Bob", "bob", "Lasci dietro di te una scia verde velenosa che ferisce i nemici.", None),
    ("spun", "Spun", "syringe", "+2 danno, un po' più di velocità e una pillola in regalo.", None),
    ("yes-mother", "Yes Mother?", "mom", "Un coltello fisso dietro di te che ferisce i nemici, come Mom's Knife.", None),
    ("conjoined", "Conjoined", "baby", "Due piccoli tumori sulla testa sparano lacrime in diagonale; in cambio un po' meno danno e meno lacrime.", None),
    ("leviathan", "Leviathan", "devil", "Voli e ricevi 2 cuori neri.", None),
    ("oh-crap", "Oh Crap", "poop", "Ogni volta che distruggi una cacca recuperi mezzo cuore rosso.", None),
    ("bookworm", "Bookworm", "book", "Circa una volta su quattro spari una lacrima in più, come con 20/20.", None),
    ("spider-baby", "Spider Baby", "spider", "Un ragno amico che dà effetti strani (veleno, rallentamento...) ai nemici che tocca.", None),
    ("adult", "Adult", None, "+1 contenitore di cuore rosso.", "Prendi 3 volte la pillola Puberty."),
    ("stompy", "Stompy", None, "Quando subisci danni a volte crei onde di roccia; in Repentance rompi gli ostacoli camminandoci sopra.",
     "Diventa gigante 3 volte: con Leo, Magic Mushroom o la pillola One makes you larger."),
    ("super-bum", "Super Bum", None, "I tuoi tre mendicanti amici si uniscono in uno solo che raccoglie tutto: monete, cuori e chiavi.",
     "Raccogli Bum Friend, Dark Bum e Key Bum nella stessa partita."),
    ("necromancer", "Necromancer", "dead", "Potenzia The Necronomicon.", None),
]
ESTRA = {"stompy": ["Leo", "Magic Mushroom"], "super-bum": ["Bum Friend", "Dark Bum", "Key Bum"]}
SOLO_PLUS_TRASF = {"necromancer"}


def main():
    oggetti = json.loads((BASE / "fonte" / "oggetti.en.json").read_text(encoding="utf-8"))
    per_nome = {o["nome_en"]: f"o{o['id']}" for o in oggetti}
    etichette = json.loads((BASE / "raw" / "collectible_tag.json").read_text(encoding="utf-8"))
    out = []
    for k, nome, tag, effetto, come in TRASFORMAZIONI:
        voci, solo_plus = [], []
        for r in etichette:
            if tag and r["tag"] == tag and r["collectible"] in per_nome:
                codice = per_nome[r["collectible"]]
                if int(r["dlc"]) & REPENTANCE:
                    voci.append(codice)
                elif int(r["dlc"]) & SOLO_PLUS:
                    solo_plus.append(codice)
        voci += [per_nome[n] for n in ESTRA.get(k, []) if n in per_nome]
        voce = {"k": k, "nome": nome, "effetto": effetto,
                "come": come or "Raccogli 3 oggetti di questo elenco nella stessa partita.",
                "voci": sorted(set(voci), key=lambda c: int(c[1:]))}
        if solo_plus:
            voce["voci_plus"] = sorted(set(solo_plus), key=lambda c: int(c[1:]))
        if k in SOLO_PLUS_TRASF:
            voce["plus"] = 1
        out.append(voce)
    (DATA / "trasformazioni.json").write_text(json.dumps(out, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(f"trasformazioni: {len(out)}")


if __name__ == "__main__":
    main()
