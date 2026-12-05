# Ecomostri: dati e controlli

La pagina `../index.html` (jacopoottaviani.com/ecomostri) è una carta a tutto schermo, senza testo: ogni cifra che mostra è letta da un file in `../data`, nessuna è scritta nell'HTML o nel JavaScript.

| Strato | File letti dalla pagina | Da dove vengono |
|---|---|---|
| Regioni | `dati.json`, `mappa_regioni.geojson` | `build_data.py` (Istat) e `build_map.py` (confini) |
| Province | `province_demolizioni.csv`, `demolizioni.csv`, `mappa_province.geojson` | trascritti a mano dal rapporto Legambiente; confini da `build_map.py` |
| Comuni | `fondo_interventi.csv`, `mappa_comuni.geojson` | `build_fondo.py` (decreti del MIT) e `build_map.py` |
| Demolizioni documentate | `demolizioni_punti.geojson` | `demolizioni_documentate.csv`, scritto a mano dai comunicati del ministero dell'Interno e delle prefetture; posizioni da `build_demolizioni.py` |
| Ecomostri | `ecomostri.json` | scritto a mano |

`abusivismo.csv`, `permessi.csv` e `fondo_comuni.csv` sono scaricabili dalla pagina; i permessi non sono sulla carta.

## Rifare i dati

```
python3 build_data.py --cache /percorso/della/cache
python3 build_fondo.py --cache /percorso/della/cache
python3 build_map.py --cache /percorso/della/cache
python3 build_demolizioni.py --cache /percorso/della/cache
```

Usano solo la libreria standard, tranne `build_fondo.py`, che legge i PDF con PyMuPDF. `build_map.py` va lanciato dopo `build_data.py` e `build_fondo.py`, perché legge i loro file; `build_demolizioni.py` usa i confini dei Comuni che `build_map.py` tiene in cache.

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

### build_map.py: i confini e i conti delle province

Scarica i confini Istat di regioni, province e Comuni da openpolis/geojson-italy (CC BY 4.0), li semplifica con Douglas-Peucker e scrive i tre `mappa_*.geojson` in coordinate geografiche. Si ferma se:

- per ogni regione, le province di `province_demolizioni.csv` non sommano i Comuni interpellati, le risposte e le ordinanze emesse ed eseguite della tabella regionale in `demolizioni.csv`. Per il Lazio le eseguite si controllano contro 3.107, perché la tabella regionale stampa 3.017 ma il 17,2% e il totale tornano con 3.107;
- la percentuale stampata di una provincia non è eseguite/emesse;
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

## I file scritti a mano

- `demolizioni.csv`: la tabella «Il rapporto tra ordinanze ed esecuzioni nelle cinque regioni (2004-2022)» del rapporto Legambiente «Abbatti l'abuso» 2023 (p. 13), come è stampata. La colonna `nota` dice dove non torna, e la pagina la mostra nelle fonti.
- `province_demolizioni.csv`: le tabelle provinciali dello stesso rapporto, «Le risposte dei Comuni. La classifica su scala provinciale» (p. 12: Comuni e popolazione della provincia) e «Il rapporto tra ordinanze ed esecuzioni su scala provinciale» (p. 14). Crotone c'è con le colonne vuote, perché nessuno dei suoi Comuni ha risposto; per Roma la nota del rapporto dice che il dato del Comune viene da 7 municipi su 15.
- `demolizioni_documentate.csv`: una riga per ogni demolizione di un edificio abusivo, eseguita o avviata, raccontata da un comunicato del ministero dell'Interno (con le notizie dei Vigili del fuoco del suo archivio) o di una prefettura, con un passo citato alla lettera (`citazione`, i tagli segnati con « […] ») e la data dell'evento quando la fonte la dà (`data_evento`), altrimenti solo quella del comunicato (`data_fonte`). `localita` è il luogo come lo nomina la fonte, mai un indirizzo; `ecomostro` lega la riga a un caso di `ecomostri.json`. Non ci sono: le ordinanze non eseguite, i finanziamenti, i sequestri, gli sgomberi di insediamenti e baraccopoli, i manufatti minori. Non esiste un archivio pubblico delle demolizioni (la banca dati nazionale del ministero delle Infrastrutture non è consultabile e i siti delle prefetture tengono solo le notizie recenti), quindi il file raccoglie i casi documentati, non un censimento.
- `ecomostri.json`: i casi. Ognuno ha almeno un atto pubblico tra le fonti (legge, sentenza, resoconto parlamentare, comunicato di un ministero, di una prefettura o di una Regione), e lo stato è quello della fonte più recente, con l'anno nell'etichetta. Le `zone` sono località di OpenStreetMap (cercate con Nominatim) con un raggio indicativo: la carta disegna un cerchio intorno alla località. Un clic sul cerchio porta la carta all'inquadratura della zona: `inquadra` ([ovest, sud, est, nord]) quando un oggetto di OpenStreetMap identifica l'area dell'edificio (Parco Perotti, la località e la spiaggia di Fuenti, la costa di Alimuri), altrimenti il cerchio stesso. Il campo `dove` dice, per ogni caso, da dove viene l'inquadratura e la pagina lo mostra nella scheda. Le case dei privati non sono indicate una per una.

## Immagine di condivisione

`../og-image.jpg` è la pagina stessa fotografata a 1200x630. Con il server locale avviato sulla radice del sito (porta 8765):

```
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --hide-scrollbars \
  --user-data-dir=/tmp/og-chrome --window-size=1200,630 --virtual-time-budget=20000 \
  --use-angle=swiftshader --enable-unsafe-swiftshader \
  --screenshot=/tmp/og.png "http://localhost:8765/ecomostri/"
sips -s format jpeg -s formatOptions 82 /tmp/og.png --out ../og-image.jpg
```

Chrome senza finestra a volte fotografa la carta prima che arrivino le tessere e l'immagine esce bianca: in quel caso basta rilanciare il comando. Dopo ogni nuova immagine va aggiornato il `?v=` di `og:image` e `twitter:image` in `../index.html`.
