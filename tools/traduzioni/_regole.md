# Regole di traduzione (da rileggere a ogni blocco)

Un file JSON per blocco: `tools/traduzioni/<categoria>/NNN-....json`, chiavi = codice voce
(o = oggetto, t = trinket, c = carta/runa/pietra, p = pillola + id della wiki).

Campi: `nome_it`, `effetto` (1-2 frasi), `dettagli` (0-4 punti), `sblocco` (solo se la voce
è bloccata), `sinergie` (0-5, le più utili: [{"con": [nomi inglesi esatti], "testo": ...}]),
per le pillole anche `cavallo` (effetto della pillola cavallo).

1. Ogni frase deve avere una fonte nel testo inglese estratto: niente opinioni o aggiunte
   ("uno dei più forti", consigli inventati). I consigli vanno solo se la wiki li dà.
2. Numeri identici all'inglese (virgola decimale italiana): costruisci.py li controlla.
3. **Nei testi liberi i nomi di oggetti, trinket, personaggi, boss e stanze speciali restano
   in inglese** (come nel gioco). Il nome italiano compare solo nel campo `nome_it`.
   Eccezione: termini generici del glossario (Stanza del Tesoro, Stanza del Diavolo, cuore d'anima…).
4. `nome_it`: traduzione fedele e breve; se il nome è un nome proprio, un gioco di parole
   intraducibile o una sigla, lasciare il nome inglese (es. "20/20", "Ipecac").
   Deve essere unico in tutta la guida (costruisci.py lo controlla).
   Decisi: Brimstone = "Fuoco e Zolfo", Sulfur = "Zolfo".
5. Termini fissi (vedi data/glossario.json → termini): tears = lacrime (cadenza di tiro);
   fire rate = cadenza; range = gittata; shot speed = velocità del tiro; homing = a ricerca;
   spectral = spettrali; piercing = perforanti; familiar = famiglio; Soul Heart = cuore d'anima;
   Black Heart = cuore nero; Bone Heart = cuore d'osso; Eternal Heart = cuore eterno;
   Rotten Heart = cuore marcio; Broken Heart = cuore spezzato; Golden Heart = cuore d'oro;
   Heart Container = contenitore di cuore; pickup = raccoglibile; pedestal = piedistallo;
   creep = scia (di liquido); wisp = fuoco fatuo; reroll = rimescolare; charge = carica;
   floor = piano; room = stanza; tear effect = effetto delle lacrime; troll bomb = bomba troll;
   blue fly / blue spider = mosca blu / ragno blu; curse = maledizione; transformation = trasformazione.
6. Tono: seconda persona ("spari", "ottieni"), frasi brevi e chiare.

## Personaggi (tools/traduzioni/personaggi/, codici g1-g17 normali, g18-g34 Tainted)

Campi: `nome_it` (i nomi dei personaggi restano in inglese; "???" diventa "??? (Blue Baby)"
perché esiste anche la pillola ???), `effetto` (1-2 frasi: cosa rende unico il personaggio),
`dettagli` (3-6 punti: dotazione, meccaniche, consigli SOLO se la wiki li dà), `birthright`,
`sblocco` (requisito del personaggio; per i Tainted si genera da solo),
`sblocchi_extra` ({id achievement: requisito}) per gli sblocchi che non sono segni standard.

Generati da costruisci.py, non vanno tradotti a mano: requisiti dei segni di completamento
(SEGNI_IT), righe di testo libero della dotazione (RIGHE_IT), statistiche (virgola e ×).
Se compare un avviso "senza traduzione", aggiungere la voce lì o in `sblocchi_extra`.
Lazarus Risen non ha una scheda statistiche nella wiki: è descritto nei dettagli di Lazarus (Black Judas nasce dall'oggetto Judas' Shadow).
