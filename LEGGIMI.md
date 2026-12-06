# Isaac – Guida italiana (non ufficiale)

App web (PWA) in italiano per *The Binding of Isaac: Rebirth* e i DLC
Afterbirth, Afterbirth+, Repentance e Repentance+. Pensata per iPhone.

> Guida amatoriale e non ufficiale: nessun legame con Edmund McMillen o Nicalis.

## Struttura delle cartelle

| Cartella / file | A cosa serve |
|---|---|
| `index.html`, `css/`, `js/` | L'app (codice). |
| `data/` | **I dati letti dall'app**, in file JSON separati dal codice. |
| `data/oggetti.json`, `trinket.json`, `carte.json`, `pillole.json` | Oggetti, trinket, carte/rune e pillole tradotti (generati: non modificarli a mano). |
| `data/personaggi.json`, `data/sfide.json` | Personaggi e sfide tradotti (generati). |
| `data/obiettivi.json` | Tutti gli achievement con requisito in italiano: serve alla pagina Progressi (generato). |
| `data/glossario.json` | Nomi italiani di stanze/pool, DLC e qualità: si può modificare a mano. |
| `data/meta.json` | Data dei dati e conteggi. |
| `manifest.webmanifest` | Nome, colori e icone dell'app installata sulla schermata Home. |
| `sw.js` | Service worker: salva l'app sul telefono così funziona anche senza internet. |
| `tools/scarica_wiki.py` | Scarica i dati aggiornati dalla wiki (in inglese) in `tools/raw/`. |
| `tools/estrai.py` | Pulisce i dati della wiki → `tools/fonte/*.en.json`. |
| `tools/traduzioni/<categoria>/` | **Le traduzioni italiane**: qui si corregge un testo. Regole in `tools/traduzioni/_regole.md`. |
| `tools/da_tradurre.py` | Mostra le voci ancora da tradurre o da ricontrollare. |
| `tools/costruisci.py` | Unisce dati e traduzioni → `data/*.json` e aggiorna la versione in `sw.js`. |
| `tools/icone.py` | Ridisegna le icone PNG in `icone/` (disegno generico, nessuna grafica del gioco). |
| `tools/scarica_sprite.py` | Scarica dalla wiki le icone del gioco in `icone/sprite/` (o1.png = oggetto 1, g1.png = personaggio 1…). |
| `icone/` | Icone dell'app. |
| `icone/sprite/` | Icone del gioco (© Edmund McMillen / Nicalis, vedi Licenze). |

## Provarla sul computer

Serve Python. Dalla cartella del progetto:

```
python -m http.server 8765
```

poi apri `http://localhost:8765` nel browser. Se apri `index.html` con un doppio
clic la pagina resta vuota: il browser blocca la lettura dei file JSON.

## Aggiornare i dati quando esce nuovo contenuto

```
python tools/scarica_wiki.py --pagine-tutte
python tools/estrai.py
python tools/scarica_sprite.py
python tools/costruisci.py
```

`costruisci.py` indica quante voci mancano di traduzione e quali traduzioni
vanno ricontrollate perché nel frattempo il testo della wiki è cambiato.
Per una traduzione da ricontrollare: correggi il testo italiano, cancella la sua riga
`"hash"` e poi esegui `python tools/costruisci.py --firma` (registra il nuovo hash).
Le traduzioni nuove, ancora senza `"hash"`, vengono firmate allo stesso modo.

**Importante:** dopo *qualsiasi* modifica (dati, testi, codice, icone) esegui di nuovo
`python tools/costruisci.py`. Cambia la versione scritta in `sw.js`: è così che
l'iPhone capisce che c'è una versione nuova e la scarica (alla prima apertura con
internet compare l'avviso "Guida aggiornata"). Se `sw.js` non cambia, il telefono
continua a usare la copia vecchia salvata.

## Repentance e Repentance+

I testi descrivono Repentance+. `tools/estrai.py` segna anche le voci che su Repentance (senza "+",
per esempio la versione PS5 senza aggiornamento) sono diverse e, per gli oggetti, la loro qualità in
Repentance. Nell'app (pagina Info o Progressi) si sceglie la propria versione: con Repentance si
usano quelle qualità, compare un avviso sulle voci diverse e non contano i 4 achievement solo-plus.

## Funzionamento offline

Alla prima apertura con internet l'app salva tutti i suoi file sul dispositivo
(19 file, circa 1,2 MB, più le 1039 icone, circa 1,4 MB, scaricate in sottofondo) e da quel momento funziona anche senza connessione.
I progressi (achievement spuntati) restano solo sul dispositivo: dalla pagina
Progressi si può esportare un codice/file di backup e reimportarlo.

## Licenze

- **Dati** (`data/`, `tools/traduzioni/`, `tools/fonte/`, `tools/raw/`): derivati dalla
  [The Binding of Isaac: Rebirth Wiki](https://bindingofisaacrebirth.wiki.gg/),
  tradotti e adattati. Licenza [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).
  Vedi `data/LICENZA-DATI.md`.
- **Icone del gioco** (`icone/sprite/`): grafica originale © Edmund McMillen / Nicalis, presa
  dalla wiki. **Non** è coperta dalla licenza CC BY-SA dei dati e viene rimossa su richiesta dei titolari.
- **Codice** (`index.html`, `css/`, `js/`, `tools/*.py`): scritto per questo progetto.
