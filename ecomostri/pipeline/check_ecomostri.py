"""Gli ecomostri della carta, caso per caso, contro le loro fonti.

Legge ../data/ecomostri.json e ../data/ecomostri_citazioni.csv: una riga per ogni passo di una fonte
citato alla lettera (i tagli segnati con « […] »), con il ruolo che ha nella scheda:
  luogo       quale complesso è e dove sta
  abuso       perché è abusivo, detto dall'atto stesso (sentenza, ordinanza, legge, autorità pubblica),
              non da una parte in causa
  stato       a che punto è: abbattuto, demolizioni avviate, demolizione ordinata, ricorsi pendenti
  dimensioni  quanto è grande
Si ferma se:
  - una citazione non si trova, alla lettera, nella pagina della fonte (scaricata e tenuta in cache;
    i PDF si leggono con PyMuPDF);
  - la fonte di una citazione non è tra le fonti del caso, o una fonte del caso non ha citazioni
    (salvo una riga senza citazione con la nota che dice perché);
  - a un caso manca una citazione di luogo, di abuso o di stato (fa eccezione Alimuri, dove
    l'annullamento delle licenze è caduto: la scheda lo dice);
  - lo stato di un caso non è uno di quelli della carta, o un anno dell'etichetta non sta in una
    citazione di stato o nel titolo della sua fonte;
  - un numero del testo o dell'etichetta (un anno, una cifra) non sta in una citazione del caso,
    nella nota di una sua riga, che dice come è stato calcolato, o nel titolo di una sua fonte
    (la data); e un anno del titolo di una fonte non è nella sua pagina;
  - un testo, una zona, il campo `dove` o una citazione contiene un indirizzo (via, piazza... con il
    numero civico) o il cognome di un privato che le fonti nominano (elenco COGNOMI);
  - una zona non ha nome, coordinate e raggio (o, se è tutto un Comune, il suo riquadro), o la sua
    inquadratura non la contiene;
  - un caso con la vista dal satellite (campo `satellite`) non la lega a un oggetto di OpenStreetMap
    che esiste, sta nel riquadro e nel cerchio del caso e non è un'abitazione, o il riquadro supera
    i 600 metri di lato. Gli oggetti si scaricano dall'API di OpenStreetMap e restano in cache.

Uso:  python3 check_ecomostri.py [--cache DIR]
Libreria standard, più PyMuPDF per i PDF. Il sito del Senato risponde agli script con una verifica
anti-bot: il PDF della sua fonte va scaricato a mano, con il browser, nella cache
(cache/ecomostri/ seguito dai primi 16 caratteri dello SHA-1 dell'indirizzo).
"""
import argparse, csv, hashlib, html, json, math, os, re, sys, urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
DATA = os.path.normpath(os.path.join(HERE, "..", "data"))
UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36"
RUOLI = {"luogo", "abuso", "stato", "dimensioni"}
SENZA_ABUSO = {"alimuri": "le licenze del 1964 sono state annullate dalla Regione, ma l'annullamento è stato dichiarato illegittimo"}
PDF_ACCENTI = {"a`": "à", "e`": "è", "ı`": "ì", "i`": "ì", "o`": "ò", "u`": "ù", "e´": "é"}
# il nome della strada comincia con la maiuscola, dopo un eventuale «del», «della»...:
# «via del Quadraro 110» è un indirizzo, «nel corso della 21a riunione» no
ADDRESS = re.compile(r"\b(?i:via|viale|corso|piazza|piazzale|vico|vicolo|largo|traversa|contrada)\s+"
                     r"(?:(?:del|della|dello|dei|degli|delle|di|da|de|d'|dell')\s*)?[A-ZÀ-Ü][^,.;]{0,40}?\s\d+"
                     r"|\b(?i:strada)\s+\d+")  # a Triscina le strade hanno un numero: «strada 25, n. 24»
# cognomi di privati e nomi di società che compaiono nelle fonti e non devono finire nella carta
COGNOMI = re.compile(r"\b(Casamonica|Mangeruca|Zagaria|Polese|Matarrese|Villaggio Bianco|Fretto|Scatur|Basetti)\b", re.I)
NUMERO = re.compile(r"\d+(?:[.,]\d+)*")
# la vista dal satellite inquadra il complesso, non la località: un oggetto di OpenStreetMap legato al complesso,
# in un riquadro di al massimo 600 metri di lato; mai una casa d'abitazione
SAT_MAX_M = 600
ABITAZIONI = {"house", "detached", "residential", "apartments", "semidetached_house", "terrace", "bungalow", "cabin", "farm", "dormitory"}
OSM_ID = re.compile(r"^(node|way|relation)/(\d+)$")


def text_of(raw):
    t = re.sub(r"(?is)<(script|style|noscript)[^>]*>.*?</\1>", " ", raw)
    t = html.unescape(re.sub(r"<[^>]+>", " ", t))
    return re.sub(r"\s+", " ", t.replace(" ", " ")).strip()


def norm(s):
    s = s.replace(" ", " ").replace("­", "").replace("’", "'").replace("‘", "'")
    s = s.replace("“", '"').replace("”", '"')
    return re.sub(r"\s+", " ", s).strip()


def page(url, cache):
    path = os.path.join(cache, "ecomostri", hashlib.sha1(url.encode()).hexdigest()[:16])
    if not os.path.exists(path):
        os.makedirs(os.path.dirname(path), exist_ok=True)
        req = urllib.request.Request(url, headers={"User-Agent": UA})
        with urllib.request.urlopen(req, timeout=90) as r:
            data = r.read()
        with open(path, "wb") as f:
            f.write(data)
    data = open(path, "rb").read()
    if data[:5] == b"%PDF-":
        try:
            import pymupdf
        except ImportError:
            import fitz as pymupdf
        pymupdf.TOOLS.mupdf_display_errors(False)
        doc = pymupdf.open(stream=data, filetype="pdf")
        t = "\n".join(p.get_text() for p in doc)
        t = re.sub(r"([a-zà-ù])-\n\s*([a-zà-ù])", r"\1\2", t)  # parole spezzate a capo
        for k, v in PDF_ACCENTI.items():  # «e`» per «è» nei resoconti stampati del Senato
            t = t.replace(k, v)
        return norm(t)
    return norm(text_of(data.decode("utf-8", errors="ignore")))


def osm_obj(ref, cache):
    """Bounds [w, s, e, n] and tags of an OpenStreetMap object, from the API (cached)."""
    kind, num = OSM_ID.match(ref).groups()
    url = "https://api.openstreetmap.org/api/0.6/%s/%s%s.json" % (kind, num, "" if kind == "node" else "/full")
    path = os.path.join(cache, "osm", "%s-%s.json" % (kind, num))
    if not os.path.exists(path):
        os.makedirs(os.path.dirname(path), exist_ok=True)
        req = urllib.request.Request(url, headers={"User-Agent": "ecomostri-check/1.0"})
        with urllib.request.urlopen(req, timeout=90) as r:
            open(path, "wb").write(r.read())
    els = json.load(open(path, encoding="utf-8"))["elements"]
    nodes = [e for e in els if e["type"] == "node"]
    me = next(e for e in els if e["type"] == kind and str(e["id"]) == num)
    return [min(n["lon"] for n in nodes), min(n["lat"] for n in nodes), max(n["lon"] for n in nodes), max(n["lat"] for n in nodes)], me.get("tags", {})


def metri(box):
    """Width and height of a [w, s, e, n] box, in metres."""
    k = 111320 * math.cos(math.radians((box[1] + box[3]) / 2))
    return (box[2] - box[0]) * k, (box[3] - box[1]) * 111320


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--cache", default=os.path.join(HERE, "cache"))
    a = ap.parse_args()

    E = json.load(open(os.path.join(DATA, "ecomostri.json"), encoding="utf-8"))
    rows = list(csv.DictReader(open(os.path.join(DATA, "ecomostri_citazioni.csv"), encoding="utf-8")))
    casi = {c["id"]: c for c in E["casi"]}
    errors, pages = [], {}

    for i, r in enumerate(rows, start=2):
        where = "riga %d (%s)" % (i, r["caso"])
        c = casi.get(r["caso"])
        if not c:
            errors.append("%s: il caso non è nella carta" % where)
            continue
        if r["fonte_url"] not in {f["url"] for f in c["fonti"]}:
            errors.append("%s: la fonte non è tra quelle del caso: %s" % (where, r["fonte_url"]))
        if not r["citazione"]:
            if not r["nota"]:
                errors.append("%s: senza citazione, la nota deve dire perché" % where)
            continue
        if r["ruolo"] not in RUOLI:
            errors.append("%s: ruolo %r" % (where, r["ruolo"]))
        if ADDRESS.search(r["citazione"]) or COGNOMI.search(r["citazione"] + " " + r["nota"]):
            errors.append("%s: un indirizzo o un cognome nella citazione o nella nota" % where)
        url = r["fonte_url"]
        if url not in pages:
            try:
                pages[url] = page(url, a.cache)
            except Exception as e:  # noqa: BLE001
                errors.append("%s: la fonte non si scarica (%s)" % (where, e))
                pages[url] = ""
        body = pages[url]
        if body:
            for frag in norm(r["citazione"]).split(" […] "):
                frag = frag.strip(" .…")
                if frag and frag not in body:
                    errors.append("%s: citazione non trovata nella fonte: %r" % (where, frag[:80]))

    for cid, c in casi.items():
        mine = [r for r in rows if r["caso"] == cid]
        titoli = {f["url"]: f["titolo"] for f in c["fonti"]}
        ruoli = {r["ruolo"] for r in mine if r["citazione"]}
        for need in ("luogo", "abuso", "stato"):
            if need not in ruoli and not (need == "abuso" and cid in SENZA_ABUSO):
                errors.append("%s: manca una citazione di %s" % (cid, need))
        for f in c["fonti"]:
            if not any(r["fonte_url"] == f["url"] for r in mine):
                errors.append("%s: la fonte %r non ha citazioni" % (cid, f["titolo"]))
        for f in c["fonti"]:  # l'anno nel titolo di una fonte è nella sua pagina
            body = pages.get(f["url"], "")
            for anno in re.findall(r"\b(?:19|20)\d\d\b", f["titolo"]):
                if body and anno not in body:
                    errors.append("%s: l'anno %s del titolo %r non è nella pagina della fonte" % (cid, anno, f["titolo"]))
        if c["stato"] not in E["stati"]:
            errors.append("%s: stato %r" % (cid, c["stato"]))
        di_stato = " ".join(r["citazione"] + " " + titoli.get(r["fonte_url"], "") for r in mine if r["ruolo"] == "stato")
        for anno in re.findall(r"\b(1[89]\d\d|20\d\d)\b", c["etichetta"]):
            if anno not in di_stato:
                errors.append("%s: l'anno %s dell'etichetta non è in una citazione di stato né nel titolo della sua fonte" % (cid, anno))
        for k in ("testo", "dove", "nome", "etichetta"):
            if ADDRESS.search(c.get(k, "")) or COGNOMI.search(c.get(k, "")):
                errors.append("%s: un indirizzo o un cognome nel campo %s" % (cid, k))
        # ogni numero della scheda sta in una citazione, o nella nota che spiega il calcolo
        pagliaio = " ".join(norm(r["citazione"]) + " " + r["nota"] for r in mine) + " " + " ".join(titoli.values())
        for k in ("testo", "etichetta"):
            for n in sorted(set(NUMERO.findall(c[k]))):
                if not re.search(r"(?<![\d.,])%s(?![\d]|[.,]\d)" % re.escape(n), pagliaio):
                    errors.append("%s: il numero %s del campo %s non è in una citazione né in una nota" % (cid, n, k))
        if not c.get("zone"):
            errors.append("%s: nessuna zona" % cid)
        for z in c.get("zone", []):
            if ADDRESS.search(z.get("nome", "")):
                errors.append("%s: un indirizzo nella zona %r" % (cid, z.get("nome")))
            # una zona di tutto un Comune (la località non è in OpenStreetMap) non ha cerchio, ma il riquadro del Comune
            if not (z.get("nome") and isinstance(z.get("lat"), (int, float)) and isinstance(z.get("lon"), (int, float))
                    and (z.get("inquadra") if z.get("comune") else isinstance(z.get("raggio_m"), (int, float)) and z["raggio_m"] > 0)):
                errors.append("%s: zona incompleta %r" % (cid, z.get("nome")))
                continue
            box = z.get("inquadra")
            if box and not (box[0] <= z["lon"] <= box[2] and box[1] <= z["lat"] <= box[3]):
                errors.append("%s: l'inquadratura della zona %r non la contiene" % (cid, z["nome"]))
        sat = c.get("satellite")
        if sat:
            box, refs = sat.get("inquadra"), sat.get("osm") or []
            if not (isinstance(box, list) and len(box) == 4 and refs and all(OSM_ID.match(r) for r in refs)):
                errors.append("%s: la vista dal satellite vuole gli oggetti di OpenStreetMap e il riquadro" % cid)
                continue
            w, h = metri(box)
            if max(w, h) > SAT_MAX_M:
                errors.append("%s: il riquadro del satellite è di %d x %d metri, oltre %d" % (cid, w, h, SAT_MAX_M))
            for r in refs:
                try:
                    b, tags = osm_obj(r, a.cache)
                except Exception as e:  # noqa: BLE001
                    errors.append("%s: %s non si scarica da OpenStreetMap (%s)" % (cid, r, e))
                    continue
                if not (box[0] <= b[0] and box[1] <= b[1] and b[2] <= box[2] and b[3] <= box[3]):
                    errors.append("%s: %s esce dal riquadro del satellite" % (cid, r))
                if tags.get("building") in ABITAZIONI:
                    errors.append("%s: %s è un'abitazione (building=%s)" % (cid, r, tags["building"]))
                lon, lat = (b[0] + b[2]) / 2, (b[1] + b[3]) / 2
                dentro = any(
                    (z["inquadra"][0] <= lon <= z["inquadra"][2] and z["inquadra"][1] <= lat <= z["inquadra"][3]) if z.get("comune")
                    else math.hypot((lon - z["lon"]) * 111320 * math.cos(math.radians(lat)), (lat - z["lat"]) * 111320) <= z["raggio_m"]
                    for z in c["zone"])
                if not dentro:
                    errors.append("%s: %s non sta nel cerchio del caso" % (cid, r))

    if errors:
        print("\n".join(errors))
        sys.exit("%d errori" % len(errors))
    print("%d casi, %d citazioni da %d fonti: tutto torna" % (len(casi), sum(1 for r in rows if r["citazione"]), len(pages)))


if __name__ == "__main__":
    main()
