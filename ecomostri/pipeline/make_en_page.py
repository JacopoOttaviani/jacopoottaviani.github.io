"""Writes the English page ../en/index.html from the Italian ../index.html: same markup, scripts and styles (../app.css and
../app.js are shared; app.js reads the page's lang), with the Italian text swapped for the English below. Run it after every
change to index.html or to the Italian texts in data/. It stops, and writes nothing, if
- a sentence it translates is no longer in the Italian page, so the two never drift apart silently;
- an English text in data/ecomostri_en.json, demolizioni_en.json or capoluoghi_en.json was made from an Italian text that
  has changed since (each stores the Italian it translates), is missing, or has lost a number of its Italian.
usage: python3 make_en_page.py"""
import json, os, re, sys, csv

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, "..")
DATA = os.path.join(ROOT, "data")
OG_EN = "og-image-en.jpg?v=2026-12-07a"


# ── the English texts of the data ──
def digits(s):
    """the numbers of a text, separators dropped: 1.950 and 1,950 are both 1950; 4,39 and 4.39 both 439"""
    return re.findall(r"\d+", re.sub(r"(?<=\d)[.,](?=\d)", "", s))


# no addresses and no private names in the English either: the Italian checks' patterns (check_ecomostri.py), plus English street words
sys.path.insert(0, HERE)
from check_ecomostri import ADDRESS, COGNOMI
EN_ADDRESS = re.compile(r"\b(?i:street|square|avenue|lane|(?<!state )road)\s+(?:no\.?\s*)?\d+|\b(?i:no)\.\s*\d+")


def private(what, en):
    return [f"{what}: an address or a private name in the English"] if en and (ADDRESS.search(en) or EN_ADDRESS.search(en) or COGNOMI.search(en)) else []


def check_data():
    bad = []
    load = lambda f: json.load(open(os.path.join(DATA, f), encoding="utf-8"))
    E, TE = load("ecomostri.json"), load("ecomostri_en.json")
    DOC, TD = load("demolizioni_punti.geojson"), load("demolizioni_en.json")
    GK, TC = load("mappa_capoluoghi.geojson"), load("capoluoghi_en.json")

    def pair(what, it, now, en):
        if it != now:
            bad.append(f"{what}: the Italian has changed since it was translated")
        elif not en:
            bad.append(f"{what}: no English")
        else:
            bad.extend(private(what, en))
            miss = [d for d in digits(it) if d not in "".join(digits(en)) and d not in re.sub(r"\D", " ", en).split()]
            if miss:
                bad.append(f"{what}: numbers missing from the English: {miss}")

    pair("nota", TE.get("nota_it"), E["nota"], TE.get("nota"))
    for k in E["stati"]:
        if not TE["stati"].get(k):
            bad.append(f"stato {k}: no English")
    for c in E["casi"]:
        t = TE["casi"].get(c["id"])
        if not t:
            bad.append(f"{c['id']}: not translated")
            continue
        for k in ("nome", "etichetta", "dove", "testo"):
            pair(f"{c['id']} {k}", t["it"].get(k), c[k], t.get(k))
        for z in t["zone"]:
            bad.extend(private(f"{c['id']} zone {z}", z))
        if len(t["zone"]) != len(c["zone"]):
            bad.append(f"{c['id']} zone: {len(t['zone'])} English names for {len(c['zone'])} zones")
    if set(TE["casi"]) - {c["id"] for c in E["casi"]}:
        bad.append(f"translated cases no longer in ecomostri.json: {sorted(set(TE['casi']) - {c['id'] for c in E['casi']})}")
    for f in DOC["features"]:
        p = f["properties"]
        t = TD.get(p["id"])
        if not t:
            bad.append(f"{p['id']}: not translated")
            continue
        for k in ("tipo", "fonte", "localita", "citazione"):
            if (p.get(k) or "") or (t["it"].get(k) or ""):
                pair(f"{p['id']} {k}", t["it"].get(k) or "", p.get(k) or "", t.get(k))
    quotes = [(f["properties"]["sigla"], q["testo"]) for f in GK["features"] for q in f["properties"]["citazioni"]]
    for s, q in quotes:
        t = next((x for x in TC["citazioni"] if x["sigla"] == s and x["it"] == q), None)
        pair(f"{s} quote {q[:30]}…", t and t["it"], q, t and t["en"])
    # the app reads the quotes from the geojson; the CSV offered for download must say the same
    rows = list(csv.DictReader(open(os.path.join(DATA, "capoluoghi_citazioni.csv"), encoding="utf-8")))
    if sorted((r["sigla"], r["citazione"]) for r in rows) != sorted(quotes):
        bad.append("capoluoghi_citazioni.csv and mappa_capoluoghi.geojson no longer hold the same quotes")
    for f in GK["features"]:
        p = f["properties"]
        if p.get("nota"):
            t = TC["note"].get(p["sigla"])
            pair(f"{p['sigla']} nota", t and t["it"], p["nota"], t and t["en"])
    return bad


# ── the page ──
src = open(os.path.join(ROOT, "index.html"), encoding="utf-8").read()
DIALOG_NOTE = ("The texts of the cases are translated from the Italian page, quotations included: the original wording is on the "
               '<a href="../" hreflang="it">Italian page</a>.')

R = [
    ('<html lang="it">', '<html lang="en">'),
    ("<title>Ecomostri: la carta dell'abusivismo edilizio in Italia</title>", "<title>Eyesores: a map of illegal building in Italy</title>"),
    ('<meta name="description" content="Una carta dell\'abusivismo edilizio in Italia: i fondi del ministero per abbattere, Comune per Comune, la stima Istat regione per regione e gli ecomostri, con le fonti di ogni dato.">',
     '<meta name="description" content="A map of illegal building in Italy: the ministry\'s demolition funds comune by comune, Istat\'s estimate region by region and the eyesores, every figure sourced.">'),
    ('<link rel="canonical" href="https://jacopoottaviani.com/ecomostri/">', '<link rel="canonical" href="https://jacopoottaviani.com/ecomostri/en/">'),
    ('<meta property="og:title" content="Ecomostri">', '<meta property="og:title" content="Eyesores">'),
    ('<meta property="og:description" content="La carta dell\'abusivismo edilizio in Italia: Comuni, regioni ed ecomostri, con le fonti di ogni dato.">',
     '<meta property="og:description" content="A map of illegal building in Italy: comuni, regions and eyesores, with the source of every figure.">'),
    ('<meta property="og:url" content="https://jacopoottaviani.com/ecomostri/">', '<meta property="og:url" content="https://jacopoottaviani.com/ecomostri/en/">'),
    ('<meta property="og:locale" content="it_IT">\n<meta property="og:locale:alternate" content="en_GB">', '<meta property="og:locale" content="en_GB">\n<meta property="og:locale:alternate" content="it_IT">'),
    ('content="La carta dell\'Italia con un cerchio per ogni Comune che ha ricevuto contributi per demolire, più grande dove la somma è maggiore, accanto al pannello con la legenda."',
     'content="The map of Italy with a circle for every comune that received contributions for demolitions, larger where the sum is greater, beside the panel with the legend."'),
    ('href="icon.svg"', 'href="../icon.svg"'), ('href="icon-32.png"', 'href="../icon-32.png"'), ('href="apple-touch-icon.png"', 'href="../apple-touch-icon.png"'),
    ('href="app.css?v=', 'href="../app.css?v='), ('src="app.js?v=', 'src="../app.js?v='),
    # menu bar: each page's home link goes to its own language
    ('<a class="bar-home" href="https://jacopoottaviani.com/it/"', '<a class="bar-home" href="https://jacopoottaviani.com/"'),
    ('<span class="bar-here" aria-current="page">Ecomostri</span>', '<span class="bar-here" aria-current="page">Eyesores</span>'),
    ('aria-label="Fonti e dati"><span>Fonti e dati</span>', 'aria-label="Sources and data"><span>Sources and data</span>'),
    ('aria-label="Offrimi un caffè su Ko-fi"', 'aria-label="Buy me a coffee on Ko-fi"'), ('<span>Offrimi un caffè</span>', '<span>Buy me a coffee</span>'),
    ('<div class="bar-lang" role="group" aria-label="Lingua">', '<div class="bar-lang" role="group" aria-label="Language">'),
    ('<a href="./" hreflang="it" lang="it" aria-current="page" aria-label="Italiano">', '<a href="../" hreflang="it" lang="it" aria-label="Italiano">'),
    ('<a href="en/" hreflang="en" lang="en" aria-label="English">', '<a href="./" hreflang="en" lang="en" aria-current="page" aria-label="English">'),
    ('aria-label="Tema scuro" title="Tema scuro"', 'aria-label="Dark theme" title="Dark theme"'),
    # panel
    ('aria-label="Carta dell\'abusivismo edilizio in Italia"', 'aria-label="Map of illegal building in Italy"'),
    ('<p class="kicker">L\'Italia comune per comune</p>', '<p class="kicker">Italy, comune by comune</p>'),
    ('<h1 id="ttl">Abusi e demolizioni</h1>', '<h1 id="ttl">Illegal building and demolitions</h1>'),
    ('aria-label="Riduci il pannello"><span class="fold-txt" aria-hidden="true">Dettagli</span>', 'aria-label="Collapse the panel"><span class="fold-txt" aria-hidden="true">Details</span>'),
    ('aria-label="Strato della carta"', 'aria-label="Map layer"'),
    ('aria-controls="layer" tabindex="-1">Regioni</button>', 'aria-controls="layer" tabindex="-1">Regions</button>'),
    ('aria-controls="layer" tabindex="-1">Ecomostri</button>', 'aria-controls="layer" tabindex="-1">Eyesores</button>'),
    ('aria-label="Dato dei Comuni"', 'aria-label="Comuni data"'),
    ('title="Contributi del ministero delle Infrastrutture per demolire">Fondi per demolire</button>', 'title="The Ministry of Infrastructure\'s contributions for demolitions">Demolition funds</button>'),
    ('title="Ordinanze di demolizione emesse ed eseguite nei capoluoghi (Legambiente)">Ordinanze eseguite</button>', 'title="Demolition orders issued and carried out in the provincial capitals (Legambiente)">Orders carried out</button>'),
    ('<span class="sr">Cerca un ecomostro</span>', '<span class="sr">Search the eyesores</span>'),
    ('placeholder="Cerca per nome, Comune o provincia"', 'placeholder="Search by name, comune or province"'),
    ('aria-label="Fai scorrere gli anni" title="Fai scorrere gli anni"', 'aria-label="Play through the years" title="Play through the years"'),
    ('aria-label="Anno"', 'aria-label="Year"'),
    ('<h2>Demolizioni documentate</h2>', '<h2>Documented demolitions</h2>'),
    ('<span class="sr">Mostra le demolizioni sulla carta</span>', '<span class="sr">Show the demolitions on the map</span>'),
    ('<h2 id="eco-ttl">I casi</h2>', '<h2 id="eco-ttl">The cases</h2>'),
    ('aria-label="Chiudi la scheda"', 'aria-label="Close the card"'),
    ('La carta non si è caricata. I dati restano scaricabili da «Fonti e dati», in alto.', 'The map did not load. The data can still be downloaded from “Sources and data”, at the top.'),
    # the sources dialog
    ('<h2 id="fonti-ttl">Fonti e dati</h2>', '<h2 id="fonti-ttl">Sources and data</h2>'),
    ('aria-label="Chiudi"', 'aria-label="Close"'),
    ('<h3>Regioni</h3>', '<h3>Regions</h3>'),
    ('''<p>Istat, <a href="https://www.istat.it/wp-content/uploads/2025/11/appendice-statistica-bes-2024-1.zip">Rapporto Bes 2024, appendice statistica</a> (file <i>Indicatori_per_regione_sesso_REV.xlsx</i>), indicatore 09PAE003 «Abusivismo edilizio»: abitazioni abusive costruite nell'anno ogni 100 autorizzate dai Comuni, stima del Cresme. È un rapporto tra due flussi dello stesso anno, non la quota di case abusive sul totale: può crescere anche se le case abusive calano, quando i permessi calano di più. L'Istat dà un solo valore per cinque coppie di regioni (Piemonte e Valle d'Aosta, Trentino-Alto Adige e Friuli-Venezia Giulia, Umbria e Marche, Abruzzo e Molise, Basilicata e Calabria), e la carta le colora insieme. L'ultimo anno è provvisorio.</p>''',
     '''<p>Istat, <a href="https://www.istat.it/wp-content/uploads/2025/11/appendice-statistica-bes-2024-1.zip">Bes Report 2024, statistical appendix</a> (file <i>Indicatori_per_regione_sesso_REV.xlsx</i>), indicator 09PAE003 <i lang="it">Abusivismo edilizio</i> (illegal building): illegal homes built in the year for every 100 authorised by the comuni, as estimated by Cresme. It is a ratio between two flows in the same year, not the share of illegal homes in the housing stock: it can rise even when illegal homes fall, if permits fall faster. Istat gives a single value for five pairs of regions (Piedmont and Aosta Valley, Trentino-Alto Adige and Friuli-Venezia Giulia, Umbria and Marche, Abruzzo and Molise, Basilicata and Calabria), and the map colours them together. The last year is provisional.</p>'''),
    ('''<p>La serie si ferma lì: nel <a href="https://www.istat.it/wp-content/uploads/2025/11/09-Paesaggio-e-patrimonio-culturale.pdf">capitolo 9 del Rapporto Bes 2024</a> l'Istat scrive che l'aggiornamento dell'indicatore è stato interrotto, e l'<a href="https://www.istat.it/wp-content/uploads/2026/10/Appendice-statistica-bes-edizione-2026.zip">appendice dell'edizione 2026</a> non lo contiene più.</p>''',
     '''<p>The series stops there: in <a href="https://www.istat.it/wp-content/uploads/2025/11/09-Paesaggio-e-patrimonio-culturale.pdf">chapter 9 of the Bes Report 2024</a> Istat writes that it has stopped updating the indicator, and the <a href="https://www.istat.it/wp-content/uploads/2026/10/Appendice-statistica-bes-edizione-2026.zip">appendix to the 2026 edition</a> no longer includes it.</p>'''),
    ('''<p>Ministero delle Infrastrutture e dei trasporti, decreti che assegnano ai Comuni i contributi del <a href="https://www.mit.gov.it/node/21331">fondo per la demolizione delle opere abusive</a> (legge 205/2017, articolo 1, comma 26). Sono somme assegnate per abbattere, non demolizioni eseguite. Gli elenchi sono letti dagli allegati dei decreti, e la somma di ciascuno torna con il totale scritto nel decreto. La carta somma gli interventi per Comune e non mostra indirizzi.</p>''',
     '''<p>Ministry of Infrastructure and Transport, decrees assigning to the comuni the contributions of the <a href="https://www.mit.gov.it/node/21331">fund for the demolition of illegal buildings</a> (law 205/2017, article 1, paragraph 26). They are sums assigned for demolition, not demolitions carried out. The lists are read from the decrees' annexes, and the sum of each matches the total written in the decree. The map adds up the projects by comune and shows no addresses.</p>'''),
    ('<h3>Comuni: ordinanze eseguite</h3>', '<h3>Comuni: orders carried out</h3>'),
    ('''<p>Legambiente, <a href="https://www.legambiente.it/wp-content/uploads/2023/10/Abbatti-Abuso_report2023.pdf">Abbatti l'abuso, rapporto 2023</a>, tabelle dei Comuni capoluogo alle pagine 15, 19 e 21, su dati forniti dai Comuni di Campania, Calabria, Lazio, Puglia e Sicilia. È un monitoraggio civico, non una statistica ufficiale: conta solo i Comuni che hanno risposto, e i capoluoghi che hanno risposto sono 14. Il rapporto dà queste cifre in tabella solo per i capoluoghi; di pochi altri Comuni parla nel testo.</p>''',
     '''<p>Legambiente, <a href="https://www.legambiente.it/wp-content/uploads/2023/10/Abbatti-Abuso_report2023.pdf"><i lang="it">Abbatti l'abuso</i>, 2023 report</a>, tables of the provincial capitals on pages 15, 19 and 21, from data supplied by the comuni of Campania, Calabria, Lazio, Puglia and Sicily. It is civic monitoring, not official statistics: it counts only the comuni that answered, and 14 provincial capitals answered. The report gives these figures in tables only for the capitals; it mentions a few other comuni in its text.</p>'''),
    ('''<p>Le ordinanze sono quelle emesse dal 2004 al 2022 e quelle eseguite; la scheda di ogni capoluogo dà anche gli immobili trascritti al patrimonio del Comune (un'ordinanza non eseguita entro 90 giorni porta l'immobile al Comune, DPR 380/2001, articolo 31) e le pratiche trasmesse al prefetto da settembre 2020 al 2022 (legge 120/2020, articolo 10-bis), in percentuale delle ordinanze emesse come le calcola il rapporto. Quante delle ordinanze non eseguite siano ancora aperte il rapporto non lo dice, e la carta non fa la sottrazione. Lo script <a href="pipeline/check_abbatti.py">check_abbatti.py</a> rilegge nel PDF i numeri delle tabelle e le frasi citate nelle schede. Il cerchio sta nel Comune, non in un luogo preciso.</p>''',
     '''<p>The orders are those issued from 2004 to 2022 and those carried out; each capital's card also gives the properties acquired by the comune (an order not carried out within 90 days passes the property to the comune: Presidential Decree 380/2001, article 31) and the files sent to the prefect from September 2020 to 2022 (law 120/2020, article 10-bis), as percentages of the orders issued, as the report calculates them. How many of the orders not carried out are still open, the report does not say, and the map does not subtract one figure from the other. The script <a href="pipeline/check_abbatti.py">check_abbatti.py</a> reads the table figures and the sentences quoted in the cards back from the PDF; the cards give those sentences in the original Italian, with our translation. The circle marks the comune, not a precise place.</p>'''),
    ('''<p>Demolizioni di edifici abusivi, eseguite o avviate, raccontate dai comunicati del <a href="https://www.interno.gov.it/it/notizie">ministero dell'Interno</a> (con l'archivio precedente al 2014, che comprende le notizie dei Vigili del fuoco) e delle <a href="https://prefettura.interno.gov.it/">prefetture</a>; una riga cita anche una notizia del sito dei <a href="https://www.vigilfuoco.it/">Vigili del fuoco</a>. I comunicati sono stati cercati con le parole della demolizione (demolizione, abbattimento, ruspe, brillamento, ecomostro) e letti uno per uno. Ogni riga ha la citazione testuale del comunicato e il link, e lo script <a href="pipeline/build_demolizioni.py">build_demolizioni.py</a> controlla che la citazione sia nella pagina.</p>''',
     '''<p>Demolitions of illegal buildings, carried out or begun, reported in the press releases of the <a href="https://www.interno.gov.it/it/notizie">Ministry of the Interior</a> (with the archive from before 2014, which includes the news of the fire service, the Vigili del fuoco) and of the <a href="https://prefettura.interno.gov.it/">prefectures</a>; one row also cites a news item from the <a href="https://www.vigilfuoco.it/">Vigili del fuoco</a> website. The press releases were searched with the Italian words for demolition (<i lang="it">demolizione, abbattimento, ruspe, brillamento, ecomostro</i>) and read one by one. Each row has the press release's own words and the link, and the script <a href="pipeline/build_demolizioni.py">build_demolizioni.py</a> checks that the quotation is on the page; the cards give it in the original Italian, with our translation.</p>'''),
    ('''<p>Restano fuori gli ordini di demolizione non eseguiti, i finanziamenti, i sequestri, gli sgomberi di insediamenti informali e le piccole strutture (muri, cancelli, tettoie, cappelle votive). Non c'è un archivio pubblico delle demolizioni eseguite con i luoghi: i portali di dati aperti nazionale e regionali non ne hanno, la banca dati nazionale sull'abusivismo edilizio del ministero delle Infrastrutture non è aperta al pubblico e i siti delle prefetture conservano le notizie solo degli ultimi anni. La carta mostra quindi i casi documentati, non tutte le demolizioni: dove le prefetture comunicano di più, sembrano esserci più demolizioni.</p>''',
     '''<p>Left out are demolition orders not carried out, funding, seizures, evictions from informal settlements and small structures (walls, gates, canopies, roadside shrines). There is no public archive of the demolitions carried out, with their locations: the national and regional open-data portals have none, the Ministry of Infrastructure's national database on illegal building is not open to the public and the prefectures' websites keep news only for the last few years. So the map shows the documented cases, not all demolitions: where the prefectures publish more, there seem to be more demolitions.</p>'''),
    ('''<p>Il punto è la località nominata dal comunicato, se OpenStreetMap la ritrova dentro il Comune; altrimenti è il Comune. Le demolizioni che riguardano un ecomostro della carta sono elencate nella sua scheda.</p>''',
     '''<p>The point is the place the press release names, if OpenStreetMap finds it inside the comune; otherwise it is the comune. Demolitions involving an eyesore on the map are listed in its card.</p>'''),
    ('<h3>Demolizioni documentate</h3>', '<h3>Documented demolitions</h3>'),
    ('<h3>Ecomostri</h3>', '<h3>Eyesores</h3>'),
    ('<p id="notes-eco"></p>', '<p id="notes-eco"></p>\n      <p>' + DIALOG_NOTE + '</p>'),
    ('''<p>Le immagini satellitari sono di Esri (World Imagery) e non sono datate: dove un edificio è stato abbattuto, la foto può mostrare il lotto vuoto oppure un'immagine di prima della demolizione.</p>''',
     '''<p>The satellite images are Esri's (World Imagery) and are undated: where a building was demolished, the photo may show the empty plot or an image from before the demolition.</p>'''),
    ('<h3>Confini e mappa di base</h3>', '<h3>Boundaries and base map</h3>'),
    ('''<p>Confini Istat di regioni e Comuni, rielaborati da <a href="https://github.com/openpolis/geojson-italy">openpolis/geojson-italy</a> (CC BY 4.0) e semplificati. Mappa di base © <a href="https://openfreemap.org/">OpenFreeMap</a>, dati © <a href="https://www.openstreetmap.org/copyright">i contributori di OpenStreetMap</a>; immagini satellitari © Esri, Maxar, Earthstar Geographics e la comunità degli utenti GIS.</p>''',
     '''<p>Istat boundaries of the regions and comuni, reworked from <a href="https://github.com/openpolis/geojson-italy">openpolis/geojson-italy</a> (CC BY 4.0) and simplified. Base map © <a href="https://openfreemap.org/">OpenFreeMap</a>, data © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>; satellite imagery © Esri, Maxar, Earthstar Geographics and the GIS User Community.</p>'''),
    ('<h3>Dati e codice</h3>', '<h3>Data and code</h3>'),
    ('>Abusivismo per regione, CSV</a>', '>Illegal building by region, CSV</a>'),
    ('>Permessi di costruire, Italia, CSV</a>', '>Building permits, Italy, CSV</a>'),
    ('>Fondo, interventi, CSV</a>', '>Fund, projects, CSV</a>'),
    ('>Fondo, Comuni, CSV</a>', '>Fund, comuni, CSV</a>'),
    ('>Ordinanze nei capoluoghi, CSV</a>', '>Orders in the provincial capitals, CSV</a>'),
    ('>Ordinanze nei capoluoghi, citazioni, CSV</a>', '>Orders in the provincial capitals, quotations, CSV</a>'),
    ('>Demolizioni documentate, CSV</a>', '>Documented demolitions, CSV</a>'),
    ('>Ecomostri, JSON</a>', '>Eyesores, JSON</a>'),
    ('<a href="data/ecomostri_citazioni.csv" download>Ecomostri, citazioni dalle fonti, CSV</a>',
     '<a href="data/ecomostri_citazioni.csv" download>Eyesores, quotations from the sources, CSV</a>\n'
     '        <a href="data/ecomostri_en.json" download>English texts: eyesores, JSON</a>\n'
     '        <a href="data/demolizioni_en.json" download>English texts: documented demolitions, JSON</a>\n'
     '        <a href="data/capoluoghi_en.json" download>English texts: provincial capitals, JSON</a>'),
    ('''<p>Gli script che scaricano e controllano i dati sono nella cartella <a href="pipeline/README.md">pipeline</a>: <a href="pipeline/build_data.py">build_data.py</a> per l'Istat, <a href="pipeline/build_fondo.py">build_fondo.py</a> per i decreti del ministero, <a href="pipeline/check_abbatti.py">check_abbatti.py</a> per le tabelle e le citazioni di Legambiente contro il PDF, <a href="pipeline/build_map.py">build_map.py</a> per i confini e i punti dei capoluoghi, <a href="pipeline/check_ecomostri.py">check_ecomostri.py</a> per le schede degli ecomostri contro le citazioni delle fonti. Per segnalare un errore o un caso da aggiungere, contattami su <a href="https://jacopoottaviani.com/it/#contact">jacopoottaviani.com</a>.</p>''',
     '''<p>The scripts that download and check the data are in the <a href="pipeline/README.md">pipeline</a> folder: <a href="pipeline/build_data.py">build_data.py</a> for Istat, <a href="pipeline/build_fondo.py">build_fondo.py</a> for the ministry's decrees, <a href="pipeline/check_abbatti.py">check_abbatti.py</a> for Legambiente's tables and quotations against the PDF, <a href="pipeline/build_map.py">build_map.py</a> for the boundaries and the capitals' points, <a href="pipeline/check_ecomostri.py">check_ecomostri.py</a> for the eyesores' cards against the quotations from the sources, and <a href="pipeline/make_en_page.py">make_en_page.py</a>, which writes this English page from the Italian one and checks the English texts against the Italian they were translated from. The sources, the data files and the scripts' notes are in Italian. To report an error or a case to add, get in touch at <a href="https://jacopoottaviani.com/#contact">jacopoottaviani.com</a>.</p>'''),
    ("</svg>L'autore</h3>", "</svg>The author</h3>"),
    ('''<p>Jacopo Ottaviani è un giornalista dei dati e informatico. I suoi lavori sono usciti, tra gli altri, su The Guardian, Der Spiegel ed El País. Scrive di AI e giornalismo per il Reuters Institute. <a href="https://jacopoottaviani.com/it/">jacopoottaviani.com</a></p>''',
     '''<p>Jacopo Ottaviani is an Italian data journalist and computer scientist. His work has appeared in The Guardian, Der Spiegel and El País, among others. He writes about AI and journalism for the Reuters Institute. <a href="https://jacopoottaviani.com/">jacopoottaviani.com</a></p>'''),
]

out, bad = src, []
for r in R:
    old, new, n = (r + (1,))[:3]
    if out.count(old) != n:
        bad.append(f"expected {n}, found {out.count(old)}: {old[:110]}")
        continue
    out = out.replace(old, new)
# the preview image (og and twitter), and the links to the data and the scripts, one folder up
for pat, rep, n in [(r'ecomostri/og-image\.jpg\?v=[^"]+', "ecomostri/" + OG_EN, 2), (r'href="data/', 'href="../data/', 12), (r'href="pipeline/', 'href="../pipeline/', 9)]:
    out, k = re.subn(pat, rep, out)
    if k != n:
        bad.append(f"expected {n} of {pat}, found {k}")
bad += check_data()
if not os.path.exists(os.path.join(ROOT, OG_EN.split("?")[0])):   # the image is shot from the English page, so it can come after
    print(f"warning: {OG_EN.split('?')[0]} is missing: make it with og_image.mjs from the English page before publishing", file=sys.stderr)
if bad:
    print("English page NOT written:", *bad, sep="\n  ", file=sys.stderr)
    sys.exit(1)
os.makedirs(os.path.join(ROOT, "en"), exist_ok=True)
open(os.path.join(ROOT, "en", "index.html"), "w", encoding="utf-8").write(out)
print("en/index.html written,", len(R), "replacements; the English texts of the data match their Italian")
