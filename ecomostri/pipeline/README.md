# Ecomostri: dati e controlli

La pagina `../index.html` (jacopoottaviani.com/ecomostri) è una carta a tutto schermo, senza testo: ogni cifra che mostra è letta da un file in `../data`, nessuna è scritta nell'HTML o nel JavaScript.

Dal 6 dicembre 2026 la pagina ha tre schede, in quest'ordine: Comuni (la prima che si apre), Regioni ed Ecomostri, che mostra gli ecomostri e le demolizioni documentate (le altre due schede non li mostrano). Lo strato delle province (Legambiente) non è più nella pagina: i suoi file e gli script che li controllano restano qui, e la riga della tabella dice da dove venivano.

| Strato | File letti dalla pagina | Da dove vengono |
|---|---|---|
| Regioni | `dati.json`, `mappa_regioni.geojson` | `build_data.py` (Istat) e `build_map.py` (confini) |
| Comuni, vista «Ordinanze eseguite» (i 14 capoluoghi) | `mappa_capoluoghi.geojson`, da `capoluoghi_demolizioni.csv` e `capoluoghi_citazioni.csv` | trascritti a mano dal rapporto Legambiente e riletti nel PDF da `check_abbatti.py` (pp. 15, 19 e 21, con le citazioni); punti dei capoluoghi da `build_map.py` |
| Province (non più nella pagina) | `province_demolizioni.csv`, `demolizioni.csv`, `mappa_province.geojson` | trascritti a mano dal rapporto Legambiente e riletti nel PDF da `check_abbatti.py` (pp. 14 e 17-20; le pp. 12 e 13 no); confini da `build_map.py` |
| Comuni | `fondo_interventi.csv`, `mappa_comuni.geojson` | `build_fondo.py` (decreti del MIT) e `build_map.py` |
| Demolizioni documentate | `demolizioni_punti.geojson` | `demolizioni_documentate.csv`, scritto a mano dai comunicati del ministero dell'Interno e delle prefetture; posizioni da `build_demolizioni.py` |
| Ecomostri | `ecomostri.json` | scritto a mano, con i passi delle fonti in `ecomostri_citazioni.csv`, riletti da `check_ecomostri.py` |

`abusivismo.csv`, `permessi.csv`, `fondo_comuni.csv` e `ecomostri_citazioni.csv` sono scaricabili dalla pagina; i permessi non sono sulla carta.

## Rifare i dati

```
python3 build_data.py --cache /percorso/della/cache
python3 build_fondo.py --cache /percorso/della/cache
python3 check_abbatti.py --cache /percorso/della/cache
python3 build_map.py --cache /percorso/della/cache
python3 build_demolizioni.py --cache /percorso/della/cache
python3 check_ecomostri.py --cache /percorso/della/cache
```

Usano solo la libreria standard, tranne `build_fondo.py`, `check_abbatti.py` e `check_ecomostri.py`, che leggono i PDF con PyMuPDF. `build_map.py` va lanciato dopo `build_data.py` e `build_fondo.py`, perché legge i loro file; `build_demolizioni.py` usa i confini dei Comuni che `build_map.py` tiene in cache.

### build_data.py: la stima dell'Istat

1. **Istat, Rapporto Bes 2024, appendice statistica** (`appendice-statistica-bes-2024-1.zip`, file `Indicatori_per_regione_sesso_REV.xlsx`), indicatore `09PAE003` «Abusivismo edilizio», 2004-2022, stima Cresme. L'appendice dell'edizione 2026 non contiene più l'indicatore.
2. **Istat, permessi di costruire** (SDMX su esploradati.istat.it): abitazioni in fabbricati residenziali nuovi, Italia, dataflow `1_111_DF_DCSC_PERM_RAP1_SER_INT_1` (2000-2009), `111_111_DF_DCSC_PERM_RAP1_1` (2010-2020) e `11_111_DF_DCSC_RESID_CONSTR_1` (dal 2010).

Si ferma se i valori del 2022 di dieci territori non sono quelli della tavola regionale del capitolo 9 del Rapporto Bes 2024, se le regioni che l'Istat accorpa (Piemonte e Valle d'Aosta, Trentino-Alto Adige e Friuli-Venezia Giulia, Umbria e Marche, Abruzzo e Molise, Basilicata e Calabria) non hanno la stessa serie, o se i due dataflow dei permessi non coincidono negli anni in comune.

L'indice è un rapporto tra due flussi dello stesso anno: abitazioni abusive costruite ogni 100 autorizzate. Non è la quota di case abusive sul patrimonio, e può crescere anche quando le case abusive diminuiscono, se i permessi diminuiscono di più.

### build_fondo.py: il fondo per le demolizioni

Legge gli allegati dei decreti del ministero delle Infrastrutture che assegnano ai Comuni i contributi del fondo per la demolizione delle opere abusive (legge 205/2017, art. 1, comma 26): 565/2020, 349/2021, 537/2021, 285/2022, 374/2022, 116/2023, 337/2024, scaricati da trasparenza.mit.gov.it. Il 374/2022 è scansionato e si legge dallo strato di testo OCR.

- Si ferma se la somma di un elenco non è il totale scritto nel decreto.
- L'elenco B del 537/2021 è assegnato «con riserva» e la colonna `con_riserva` lo segna.
- L'elenco B del 285/2022 non è contato, perché il 374/2022 lo sostituisce dopo l'integrazione.
- L'elenco A del 337/2024 salta il numero 28.
- I Comuni sono abbinati ai codici dell'elenco Istat dei Comuni.

Scrive `fondo_interventi.csv`, un intervento per riga con il decreto e il link alla sua pagina, e `fondo_comuni.csv`, i totali per Comune. Nei file e sulla carta non ci sono indirizzi.

### check_abbatti.py: le tabelle di Legambiente rilette nel PDF

Scarica il rapporto «Abbatti l'abuso» 2023 (legambiente.it) e confronta con il testo delle sue tabelle i file trascritti a mano: le regioni (immobili trascritti p. 17, pratiche al prefetto p. 19), le province (esecuzioni p. 14, trascrizioni p. 18, pratiche p. 20), i capoluoghi (pp. 15, 19 e 21) e le citazioni. Nel PDF ogni casella è una riga di testo e le caselle vuote mancano, quindi una riga comincia con la regione e il nome e prende i numeri che seguono. Si ferma se:

- un numero non è quello stampato, o una casella vuota nel PDF è piena nel file, o il contrario (uno zero non è una casella vuota);
- una tabella ha una provincia o un capoluogo in più o in meno del file, o la regione è un'altra;
- una citazione di `capoluoghi_citazioni.csv` non si trova alla lettera nella sua pagina (i tagli segnati con « […] »), o non nomina il suo Comune.

Due righe stampano un'altra popolazione, perché vengono dai soli questionari del 2021 e del 2023: Roma nelle pratiche al prefetto, 1.637.841 abitanti per la provincia (p. 20) e 1.045.185 per il Comune (p. 21). Lo script le controlla contro quei numeri; nei file c'è la popolazione delle altre tabelle, e la nota lo dice.

### build_map.py: i confini e i conti delle province

Scarica i confini Istat di regioni, province e Comuni da openpolis/geojson-italy (CC BY 4.0), li semplifica con Douglas-Peucker e scrive i tre `mappa_*.geojson` in coordinate geografiche. Si ferma se:

- per ogni regione, le province di `province_demolizioni.csv` non sommano i Comuni interpellati, le risposte e le ordinanze emesse ed eseguite della tabella regionale in `demolizioni.csv`. Per il Lazio le eseguite si controllano contro 3.107, perché la tabella regionale stampa 3.017 ma il 17,2% e il totale tornano con 3.107;
- la percentuale stampata di una provincia non è eseguite/emesse;
- gli immobili trascritti e le pratiche al prefetto delle province non sommano quelli della regione (pp. 17 e 19), o una loro percentuale, di una provincia o di una regione, non è il numero diviso le ordinanze emesse. Fa eccezione la riga di Roma per le pratiche al prefetto, che ha la nota (`nota_pratiche`): il rapporto stampa 5,0% dove 494 su 9.651 fa 5,1%;
- per un capoluogo, una percentuale o i cittadini per ordinanza non tornano con i numeri della riga, o un numero (abitanti, emesse, eseguite, trascritti, pratiche) supera quello della sua provincia (a p. 14 il rapporto scrive che il dato provinciale di Benevento non comprende il capoluogo, che è a zero: il controllo regge anche così); o il Comune non si trova una sola volta nella sua provincia tra i confini Istat. Il punto è il baricentro del Comune, come per il fondo;
- un Comune del fondo non si trova tra i confini. I Comuni sardi che hanno cambiato codice con le nuove province si abbinano per nome;
- gli interventi di un Comune non sommano il suo totale.

### build_demolizioni.py: le demolizioni documentate

Legge `demolizioni_documentate.csv` e scrive `demolizioni_punti.geojson`. Si ferma se:

- la citazione di una riga non si trova, alla lettera, nella pagina della fonte (scaricata e tenuta in cache);
- una citazione o una località contiene un indirizzo (via, piazza... con il numero civico);
- una riga conta più di un edificio e la citazione non dice quanti, in cifre o in lettere;
- il Comune non si trova, una sola volta, tra i confini Istat;
- lo stato non è «eseguita» o «avviata», una data non è nella forma AAAA-MM-GG, AAAA-MM o AAAA, un ecomostro citato non è nella carta.

La località nominata dalla fonte si cerca in OpenStreetMap con Nominatim (una richiesta al secondo, risposte in cache) e si tiene solo se è un luogo (un centro abitato, una contrada, una spiaggia: non una strada, un incrocio, una stazione o un sito archeologico) e cade dentro il Comune; altrimenti il punto è il Comune, e la scheda lo dice. Le righe che appartengono a un ecomostro restano nel file ma non diventano punti: le elenca la scheda dell'ecomostro.

### check_ecomostri.py: gli ecomostri contro le fonti

Legge `ecomostri.json` e `ecomostri_citazioni.csv`, scarica le pagine delle fonti (le tiene in cache; i PDF si leggono con PyMuPDF) e si ferma se:

- una citazione non si trova, alla lettera, nella pagina della sua fonte (i tagli segnati con « […] »);
- la fonte di una citazione non è tra le fonti del caso, o una fonte del caso non ha citazioni;
- a un caso manca un passo che dica dove sta (`luogo`), perché è abusivo detto dall'atto stesso e non da una parte in causa (`abuso`), a che punto è (`stato`). Fa eccezione Alimuri: l'annullamento delle licenze del 1964 è stato dichiarato illegittimo, e la scheda lo dice;
- lo stato non è uno dei quattro della carta, o un anno dell'etichetta non sta in un passo di stato o nel titolo della sua fonte;
- un numero del testo o dell'etichetta, un anno o una cifra, non sta in un passo del caso, nella nota che dice come è stato calcolato o nella data del titolo di una fonte; e un anno del titolo di una fonte non è nella sua pagina;
- un testo, una zona, il campo `dove` o una citazione contiene un indirizzo (via, piazza... con il numero civico; a Triscina anche «strada» con il numero) o il cognome di un privato che le fonti nominano;
- una zona non ha nome, coordinate e raggio, o la sua inquadratura non la contiene.
- un caso con la vista dal satellite (`satellite`) non la lega a un oggetto di OpenStreetMap che si scarica, che sta nel riquadro e nel cerchio del caso e non è una casa d'abitazione, o il riquadro supera i 600 metri di lato. Gli oggetti si scaricano dall'API di OpenStreetMap e si tengono nella cache (`osm/`).

Il sito del Senato risponde agli script con una verifica anti-bot: il PDF del resoconto citato per Alimuri va scaricato a mano, con il browser, nella cache (`ecomostri/` seguito dai primi 16 caratteri dello SHA-1 dell'indirizzo).

## I file scritti a mano

- `demolizioni.csv`: la tabella «Il rapporto tra ordinanze ed esecuzioni nelle cinque regioni (2004-2022)» del rapporto Legambiente «Abbatti l'abuso» 2023 (p. 13), come è stampata, con gli immobili trascritti (p. 17, «Le trascrizioni nel patrimonio immobiliare dei Comuni») e le pratiche al prefetto (p. 19, «Le pratiche trasmesse alle prefetture ex L.120/2020») di ogni regione. La colonna `nota` dice dove non torna, e la pagina la mostra nelle fonti.
- `province_demolizioni.csv`: le tabelle provinciali dello stesso rapporto, «Le risposte dei Comuni. La classifica su scala provinciale» (p. 12: Comuni e popolazione della provincia), «Il rapporto tra ordinanze ed esecuzioni su scala provinciale» (p. 14), «Le trascrizioni nel patrimonio immobiliare dei Comuni su scala provinciale» (p. 18) e «Le pratiche trasmesse alle prefetture su scala provinciale» (p. 20, da settembre 2020 al 2022, dai questionari 2021 e 2023). Crotone c'è con le colonne vuote, perché nessuno dei suoi Comuni ha risposto; per Roma la nota del rapporto dice che il dato del Comune viene da 7 municipi su 15, e `nota_pratiche` dice dove la riga delle pratiche al prefetto non torna.
- `capoluoghi_demolizioni.csv`: i 14 Comuni capoluogo che hanno risposto, dalle tabelle «Il rapporto tra ordinanze ed esecuzioni nei comuni capoluogo» (p. 15), «Le trascrizioni nel patrimonio immobiliare nei comuni capoluogo» (p. 19) e «Le pratiche trasmesse alle prefetture nei comuni capoluogo» (p. 21). Dove la tabella lascia vuota la casella (gli immobili trascritti di Enna, Salerno, Messina e Taranto; le pratiche di Catanzaro, Vibo Valentia, Salerno e Taranto) la colonna è vuota, non zero. `pagine` dice dove sono le righe.
- `capoluoghi_citazioni.csv`: le frasi del rapporto che nominano un capoluogo, una riga per capoluogo e frase (la stessa frase si ripete se ne nomina più d'uno), con la pagina e il tema (`eseguite`, `trascritti`, `prefetto`, o `provincia` per le due frasi di p. 14, che parlano del dato della provincia e del suo capoluogo). La scheda le mostra nell'ordine del file, prima quelle sul Comune. I tagli sono segnati con « […] »: la frase di p. 17 su Roma si ferma prima di «le altre sono a zero», che la tabella di p. 19 non conferma (Avellino ha lo 0,1%, quattro caselle sono vuote). Frosinone, Salerno, Caltanissetta, Messina, Taranto e Vibo Valentia non sono nominati nel testo, e la loro scheda lo dice.
- `demolizioni_documentate.csv`: una riga per ogni demolizione di un edificio abusivo, eseguita o avviata, raccontata da un comunicato del ministero dell'Interno (con le notizie dei Vigili del fuoco del suo archivio) o di una prefettura, con un passo citato alla lettera (`citazione`, i tagli segnati con « […] ») e la data dell'evento quando la fonte la dà (`data_evento`), altrimenti solo quella del comunicato (`data_fonte`). `localita` è il luogo come lo nomina la fonte, mai un indirizzo; `ecomostro` lega la riga a un caso di `ecomostri.json`. Non ci sono: le ordinanze non eseguite, i finanziamenti, i sequestri, gli sgomberi di insediamenti e baraccopoli, i manufatti minori. Non esiste un archivio pubblico delle demolizioni (la banca dati nazionale del ministero delle Infrastrutture non è consultabile e i siti delle prefetture tengono solo le notizie recenti), quindi il file raccoglie i casi documentati, non un censimento.
- `ecomostri.json`: i casi. Ognuno ha almeno un atto pubblico tra le fonti (legge, sentenza, resoconto parlamentare, comunicato di un ministero, di una prefettura, di una Regione o di un Comune), e lo stato è quello della fonte più recente, con l'anno nell'etichetta quando le fonti lo danno (per Fuenti no): abbattuto, demolizioni avviate, demolizione ordinata (un giudice ha confermato l'ordine di demolire, o il Comune ha acquisito l'area; lo stato non dice se l'ordine è stato eseguito, la scheda sì quando le fonti lo dicono) o ricorsi pendenti. Un caso entra solo se gli atti dicono quale complesso è, che è abusivo (l'atto stesso, non una parte in causa) e a che punto è, e se il luogo che nominano è in OpenStreetMap dentro il Comune, oppure, quando OpenStreetMap non lo ha, il caso sta sul punto con cui OpenStreetMap indica il Comune (Ardea, Randazzo; e Alimuri, dal 2026-12-06, perché i luoghi che OpenStreetMap chiama così stanno, nei confini Istat, nel Comune di Meta e non a Vico Equense, dove il Senato colloca l'edificio: la zona ha `"comune": true` e per `inquadra` il riquadro del Comune, la carta non disegna un cerchio e il campo `dove` lo dice); `check_ecomostri.py` controlla che per i primi tre ci sia un passo citato. Le `zone` sono località di OpenStreetMap (cercate con Nominatim) con un raggio indicativo (per Le Vigne il podere omonimo, il solo luogo con quel nome nel Comune), o per La Sonrisa il punto con cui OpenStreetMap segna l'albergo, e la carta disegna un cerchio intorno; non per le zone di tutto un Comune. Le due pagine del Comune di Ardea non sono più in rete e le fonti sono le loro copie nell'Internet Archive, che `check_ecomostri.py` scarica come le altre. Un clic sul cerchio porta la carta all'inquadratura della zona: `inquadra` ([ovest, sud, est, nord]) quando un oggetto di OpenStreetMap porta il nome del luogo (Parco Perotti, la località e la spiaggia di Fuenti; nessuna fonte consultata dice che gli edifici stavano proprio lì), altrimenti il cerchio stesso. Il campo `dove` dice, per ogni caso, da dove viene l'inquadratura e la pagina lo mostra nella scheda. Il pulsante «Guarda dal satellite» compare solo nei casi con il campo `satellite`: `osm`, gli oggetti di OpenStreetMap che portano il nome del complesso (non quello della località), e `inquadra`, il riquadro in cui la carta li mostra. Un punto non ha estensione: il riquadro è un quadrato di 300 metri di lato centrato sul punto. Dal 2026-12-06 lo ha solo La Sonrisa (il punto che OpenStreetMap chiama Grand Hotel La Sonrisa); per Parco Perotti e i Giardini del Fuenti nessuna fonte ufficiale consultata dice che stanno dove sorgevano gli edifici (il programma di mandato 2014 del Comune di Bari non è più in rete né nell'Internet Archive), e gli altri casi non hanno un oggetto con il nome del complesso. Le case dei privati non sono indicate una per una.
- `ecomostri_citazioni.csv`: i passi delle fonti su cui poggia ogni scheda, alla lettera, una riga per passo, con il caso, il ruolo (`luogo`, `abuso`, `stato`, `dimensioni`), l'indirizzo della fonte e una `nota` quando un numero della scheda è ricavato (una somma, «circa ottanta», «ieri» in una pagina datata, un refuso della fonte). Ogni anno e ogni cifra delle schede viene da qui; `check_ecomostri.py` lo controlla.

## La pagina inglese

`../en/index.html` non si modifica a mano: la scrive `make_en_page.py` da `../index.html`, sostituendo il testo italiano con l'inglese della sua lista, e punta agli stessi `../app.css` e `../app.js`. `app.js` legge la lingua da `<html lang>` e sceglie parole, formato dei numeri e date. Dopo ogni modifica a `../index.html`, o ai testi italiani in `../data/`, va rilanciato:

```
python3 make_en_page.py
```

I testi inglesi dei dati sono in tre file:
- `ecomostri_en.json`: nota, stati e schede;
- `demolizioni_en.json`: tipo, fonte, località e citazione;
- `capoluoghi_en.json`: citazioni e nota di Roma.

Ogni testo inglese tiene accanto l'italiano da cui è tradotto. Le citazioni restano in italiano, alla lettera, con la nostra traduzione sotto.

Lo script si ferma senza scrivere nulla se:
- una frase della sua lista non è più nella pagina italiana;
- un testo italiano dei dati è cambiato dopo la traduzione, o manca la sua traduzione;
- un numero dell'italiano non è nell'inglese;
- le citazioni di `capoluoghi_citazioni.csv` non sono più quelle di `mappa_capoluoghi.geojson`.

In quei casi va aggiornata la traduzione, nel file inglese, insieme al suo `it`. Se la pagina inglese trova comunque un testo non aggiornato, mostra l'italiano e lo segnala nella console.

## Immagine di condivisione

`../og-image.jpg` è la pagina stessa, come si apre (sulla vista Comuni), fotografata a 1200x630. Con il server locale avviato sulla radice del sito (porta 8765) e Node 22 o più recente:

```
node og_image.mjs /tmp/og.png
sips -s format jpeg -s formatOptions 82 /tmp/og.png --out ../og-image.jpg
```

`og_image.mjs` apre la pagina in Chrome senza finestra, guidandolo con il protocollo DevTools, e scatta dopo un'attesa vera di 15 secondi. Il vecchio comando con `--screenshot` e `--virtual-time-budget` scatta su un orologio virtuale e il 2026-12-06 ha fotografato la carta vuota sei volte su sei. Se l'immagine esce comunque senza carta, basta rilanciare lo script. Dopo ogni nuova immagine vanno aggiornati il `?v=` di `og:image` e `twitter:image` e, se la vista è cambiata, `og:image:alt` in `../index.html`.

L'immagine inglese `../og-image-en.jpg` si fa allo stesso modo dalla pagina inglese, con `node og_image.mjs /tmp/og-en.png http://localhost:8765/ecomostri/en/`; il suo `?v=` è `OG_EN` in `make_en_page.py`.
