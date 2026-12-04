# Ecomostri: dati e controlli

La pagina `../index.html` (jacopoottaviani.com/ecomostri) legge tre file in `../data`:

- `dati.json` e i due CSV, `abusivismo.csv` e `permessi.csv`, scritti da `build_data.py`;
- `regioni.json`, i confini delle regioni già proiettati per la carta, scritto da `build_data.py`;
- `ecomostri.json`, i casi, scritto a mano: ogni caso ha almeno un atto pubblico tra le fonti, e lo stato è quello della fonte più recente, con l'anno nell'etichetta;
- `demolizioni.csv`, scritto a mano dalla tabella «Il rapporto tra ordinanze ed esecuzioni nelle cinque regioni (2004-2022)» del rapporto Legambiente «Abbatti l'abuso» 2023 (p. 13), così come è stampata. La riga del Lazio non torna (3.017 su 18.090 fa 16,7%, non 17,2%) e le righe sommano 10.718 eseguite, non 10.808: la colonna `nota` lo dice e la pagina pure. Il grafico legge il CSV direttamente.

## Rifare i dati

```
python3 build_data.py --cache /percorso/della/cache
python3 check_text.py
```

`build_data.py` usa solo la libreria standard. Scarica:

1. **Istat, Rapporto Bes 2024, appendice statistica** (`appendice-statistica-bes-2024-1.zip`, file `Indicatori_per_regione_sesso_REV.xlsx`), indicatore `09PAE003` «Abusivismo edilizio», 2004-2022, stima Cresme. L'appendice dell'edizione 2026 non contiene più l'indicatore.
2. **Istat, permessi di costruire** (SDMX su esploradati.istat.it): abitazioni in fabbricati residenziali nuovi, Italia, dataflow `1_111_DF_DCSC_PERM_RAP1_SER_INT_1` (2000-2009), `111_111_DF_DCSC_PERM_RAP1_1` (2010-2020) e `11_111_DF_DCSC_RESID_CONSTR_1` (dal 2010, per completare gli anni recenti; per gli anni comuni i valori devono coincidere).
3. **Confini delle regioni**, Istat via openpolis/geojson-italy (CC BY 4.0), proiettati (equirettangolare, latitudine di riferimento 42°) e semplificati con Douglas-Peucker.

Controlli che fermano lo script: i valori del 2022 di dieci territori devono essere quelli della tavola regionale del capitolo 9 del Rapporto Bes 2024; le regioni che Istat accorpa (Piemonte e Valle d'Aosta, Trentino-Alto Adige e Friuli-Venezia Giulia, Umbria e Marche, Abruzzo e Molise, Basilicata e Calabria) devono avere la stessa serie; i due dataflow dei permessi devono coincidere negli anni in comune.

`check_text.py` confronta le cifre del testo (gli `<span data-k="TERRITORIO:ANNO">`, `data-k="permessi:ANNO"` e `data-k="dem:REGIONE:COLONNA"`) con i CSV ed esce con errore se una non corrisponde. Va lanciato dopo ogni modifica al testo o ai dati.

## Immagine di condivisione

`og-source.html` disegna l'immagine 1200x630 dai dati. Con il server locale avviato sulla radice del sito (porta 8765):

```
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --hide-scrollbars \
  --user-data-dir=/tmp/og-chrome --window-size=1200,630 --virtual-time-budget=4000 \
  --screenshot=/tmp/og.png "http://localhost:8765/ecomostri/pipeline/og-source.html"
sips -s format jpeg -s formatOptions 82 /tmp/og.png --out ../og-image.jpg
```

Dopo ogni nuova immagine va aggiornato il `?v=` di `og:image` e `twitter:image` in `../index.html`.

## Leggere l'indice

È un rapporto tra due flussi dello stesso anno: abitazioni abusive costruite ogni 100 autorizzate. Non è la quota di case abusive sul patrimonio, e può crescere anche quando le case abusive diminuiscono, se i permessi diminuiscono di più. Per questo la pagina mostra accanto la serie delle abitazioni autorizzate, senza moltiplicare le due serie.
