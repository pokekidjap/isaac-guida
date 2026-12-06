"""Crea le icone PNG dell'app (iPhone non usa l'icona SVG per la schermata Home).

Disegno generico fatto per questa guida (una goccia/lacrima), nessuna grafica del gioco.
Solo Python standard: la forma viene trasformata in poligoni e riempita con antialiasing.

Uso:
    python tools/icone.py
"""
import math
import struct
import zlib
from pathlib import Path

CARTELLA = Path(__file__).resolve().parent.parent / "icone"
SFONDO = (0x12, 0x12, 0x14)
ROSSO = (0xE0, 0x47, 0x5B)
RIFLESSO = (0xFF, 0xD2, 0xD8)
SUB = 4  # sotto-campioni per lato (antialiasing)


def bezier(p0, p1, p2, p3, n=40):
    out = []
    for i in range(1, n + 1):
        t = i / n
        a, b, c, d = (1 - t) ** 3, 3 * (1 - t) ** 2 * t, 3 * (1 - t) * t ** 2, t ** 3
        out.append((a * p0[0] + b * p1[0] + c * p2[0] + d * p3[0],
                    a * p0[1] + b * p1[1] + c * p2[1] + d * p3[1]))
    return out


def arco(cx, cy, r, da, a, n=60):
    return [(cx + r * math.cos(math.radians(da + (a - da) * i / n)),
             cy + r * math.sin(math.radians(da + (a - da) * i / n))) for i in range(n + 1)]


def goccia():
    """La stessa goccia di icone/icona.svg (coordinate su 512)."""
    p = [(256, 56)]
    p += bezier((256, 56), (196, 146), (136, 210), (136, 282))
    p += arco(256, 282, 120, 180, 0)[1:]           # metà inferiore del cerchio, da sinistra a destra
    p += bezier((376, 282), (376, 210), (316, 146), (256, 56))
    return p


def riflesso():
    """Tratto curvo chiaro dentro la goccia (spessore 18, estremi arrotondati)."""
    cx, cy, r, w = 250.9, 290.8, 52, 9
    esterno = arco(cx, cy, r + w, 192, 100)
    interno = arco(cx, cy, r - w, 100, 192)
    tappi = [arco(*arco(cx, cy, r, a, a, 1)[0], w, 0, 360, 24) for a in (192, 100)]
    return [esterno + interno] + tappi


def copertura(poligoni, n, scala, dx, dy):
    """Frazione di ogni pixel coperta dai poligoni (regola pari/dispari per poligono, unione tra poligoni)."""
    cop = [0.0] * (n * n)
    passo = 1.0 / SUB
    for riga in range(n * SUB):
        y = (riga + 0.5) * passo
        spans = []
        for poli in poligoni:
            xs = []
            for (x1, y1), (x2, y2) in zip(poli, poli[1:] + poli[:1]):
                y1s, y2s = y1 * scala + dy, y2 * scala + dy
                if (y1s <= y) != (y2s <= y):
                    t = (y - y1s) / (y2s - y1s)
                    xs.append((x1 + t * (x2 - x1)) * scala + dx)
            xs.sort()
            spans += list(zip(xs[0::2], xs[1::2]))
        if not spans:
            continue
        # unione degli intervalli, poi copertura orizzontale per sotto-campioni
        spans.sort()
        uniti = [list(spans[0])]
        for a, b in spans[1:]:
            if a <= uniti[-1][1]:
                uniti[-1][1] = max(uniti[-1][1], b)
            else:
                uniti.append([a, b])
        base = (riga // SUB) * n
        for a, b in uniti:
            for s in range(max(0, int(a * SUB)), min(n * SUB, int(math.ceil(b * SUB)))):
                xc = (s + 0.5) * passo
                if a <= xc < b:
                    cop[base + s // SUB] += 1.0 / (SUB * SUB)
    return cop


def png(percorso, n, pixel):
    righe = b"".join(b"\x00" + bytes(c for px in pixel[r * n:(r + 1) * n] for c in px) for r in range(n))

    def blocco(tipo, dati):
        return struct.pack(">I", len(dati)) + tipo + dati + struct.pack(">I", zlib.crc32(tipo + dati) & 0xFFFFFFFF)

    dati = (b"\x89PNG\r\n\x1a\n" + blocco(b"IHDR", struct.pack(">IIBBBBB", n, n, 8, 2, 0, 0, 0))
            + blocco(b"IDAT", zlib.compress(righe, 9)) + blocco(b"IEND", b""))
    percorso.write_bytes(dati)


def mescola(a, b, f):
    return tuple(round(x + (y - x) * f) for x, y in zip(a, b))


def icona(n, margine):
    """margine = frazione del lato lasciata libera intorno al disegno (le icone 'maskable' ne vogliono di più)."""
    lato = n * (1 - 2 * margine)
    scala = lato / 400            # la goccia occupa circa 400 unità (da y=56 a y=402)
    dx = n / 2 - 256 * scala
    dy = n / 2 - 229 * scala      # centro verticale della goccia
    c_goccia = copertura([goccia()], n, scala, dx, dy)
    c_rifl = copertura(riflesso(), n, scala, dx, dy)
    pixel = []
    for g, r in zip(c_goccia, c_rifl):
        col = mescola(SFONDO, ROSSO, min(g, 1))
        col = mescola(col, RIFLESSO, min(r, 1) * 0.75)
        pixel.append(col)
    return pixel


def main():
    CARTELLA.mkdir(exist_ok=True)
    for nome, n, margine in (("apple-touch-icon.png", 180, 0.12), ("icona-192.png", 192, 0.12),
                             ("icona-512.png", 512, 0.12), ("icona-maskable-512.png", 512, 0.2)):
        png(CARTELLA / nome, n, icona(n, margine))
        print("creata", nome)


if __name__ == "__main__":
    main()
