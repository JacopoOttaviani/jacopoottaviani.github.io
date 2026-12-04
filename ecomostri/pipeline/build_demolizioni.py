"""Le demolizioni documentate: dalla tabella scritta a mano ai punti sulla carta.

Legge ../data/demolizioni_documentate.csv, una riga per demolizione eseguita o avviata, ciascuna
con il comunicato del ministero dell'Interno o di una prefettura che la racconta e un passo citato
alla lettera. Per ogni riga:
  - scarica la pagina della fonte (o la legge dalla cache) e si ferma se la citazione non c'è;
  - trova il Comune tra i confini Istat (openpolis, CC BY 4.0, gli stessi di build_map.py);
  - cerca la località nominata dalla fonte in OpenStreetMap (Nominatim) e la tiene solo se è un luogo
    (non una strada, un incrocio, una stazione o un sito) e cade dentro il Comune; altrimenti, o se la fonte non nomina una località, mette il punto nel Comune.
Le righe che appartengono a un ecomostro della carta restano nel file con il campo `ecomostro`, ma la
pagina non le disegna come punti: la scheda dell'ecomostro le elenca.

Scrive ../data/demolizioni_punti.geojson. Nessun indirizzo: la posizione più precisa è la località.

Uso:  python3 build_demolizioni.py [--cache DIR]
Solo libreria standard.
"""
import argparse, csv, html, json, os, re, sys, time, urllib.parse, urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import build_map  # noqa: E402  (fetch dei confini, key, label_point)

DATA = os.path.normpath(os.path.join(HERE, "..", "data"))
UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36"
NOMINATIM = "https://nominatim.openstreetmap.org/search"
STATI = {"eseguita", "avviata"}
CASI = {c["id"] for c in json.load(open(os.path.join(DATA, "ecomostri.json"), encoding="utf-8"))["casi"]}
# un indirizzo nella citazione: via, piazza... seguita da un nome e da un numero civico
# il numero di edifici, se più di uno, deve stare nella citazione, in cifre o in lettere
NUMERI = {2: "due", 3: "tre", 4: "quattro", 5: "cinque", 6: "sei", 7: "sette", 8: "otto", 9: "nove", 10: "dieci"}
# gli oggetti di OpenStreetMap che possono stare per una località: non strade, incroci, stazioni, siti
LUOGHI = {"place", "boundary", "natural", "landuse"}
ADDRESS = re.compile(r"\b(via|viale|corso|piazza|piazzale|vico|vicolo|largo|traversa)\s+[A-ZÀ-Ü][^,.;]{0,40}?\s\d+", re.I)


def text_of(raw):
    t = re.sub(r"(?is)<(script|style|noscript)[^>]*>.*?</\1>", " ", raw)
    t = html.unescape(re.sub(r"<[^>]+>", " ", t))
    return re.sub(r"\s+", " ", t.replace(" ", " ")).strip()


def norm(s):
    return re.sub(r"\s+", " ", s.replace(" ", " ").replace("’", "'").replace("“", '"').replace("”", '"')).strip()


def page(row, cache):
    path = os.path.join(cache, "demolizioni", row["id"] + ".html")
    if not os.path.exists(path):
        os.makedirs(os.path.dirname(path), exist_ok=True)
        req = urllib.request.Request(row["fonte_url"], headers={"User-Agent": UA})
        with urllib.request.urlopen(req, timeout=60) as r, open(path, "wb") as f:
            f.write(r.read())
    return text_of(open(path, encoding="utf-8", errors="ignore").read())


def inside(lon, lat, geom):
    polys = geom["coordinates"] if geom["type"] == "MultiPolygon" else [geom["coordinates"]]
    for poly in polys:
        hit = False
        for ri, ring in enumerate(poly):
            c = False
            for (x1, y1), (x2, y2) in zip(ring, ring[1:]):
                if (y1 > lat) != (y2 > lat) and lon < (x2 - x1) * (lat - y1) / (y2 - y1) + x1:
                    c = not c
            if ri == 0:
                hit = c
            elif c:
                hit = False   # nel buco
        if hit:
            return True
    return False


def geocode(q, cache):
    path = os.path.join(cache, "nominatim", re.sub(r"[^a-z0-9]+", "_", q.lower())[:120] + ".json")
    if not os.path.exists(path):
        os.makedirs(os.path.dirname(path), exist_ok=True)
        url = NOMINATIM + "?" + urllib.parse.urlencode({"q": q, "format": "jsonv2", "countrycodes": "it", "limit": 8})
        req = urllib.request.Request(url, headers={"User-Agent": "ecomostri-map/1.0 (build script)"})
        with urllib.request.urlopen(req, timeout=60) as r:
            data = r.read()
        open(path, "wb").write(data)
        time.sleep(1.1)   # una richiesta al secondo, come chiede Nominatim
    return json.load(open(path, encoding="utf-8"))


def locality_names(loc):
    """La località come la scrive la fonte, e senza il prefisso (località, contrada, frazione...)."""
    out = [loc.strip()]
    bare = re.sub(r"^(in\s+)?(localit[àa]|loc\.|contrada|c\.da|frazione|fraz\.|borgo|zona|area di|area)\s+", "", loc.strip(), flags=re.I)
    if bare and bare not in out:
        out.append(bare)
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--cache", default=os.path.join(HERE, ".cache"))
    a = ap.parse_args()
    os.makedirs(a.cache, exist_ok=True)

    rows = list(csv.DictReader(open(os.path.join(DATA, "demolizioni_documentate.csv"), encoding="utf-8")))
    comuni = build_map.fetch("municipalities", a.cache)["features"]
    by_name = {}
    for f in comuni:
        by_name.setdefault(build_map.key(f["properties"]["name"]), []).append(f)

    errors, feats, seen = [], [], set()
    for r in rows:
        rid = r["id"]
        if rid in seen:
            errors.append("%s: id ripetuto" % rid)
        seen.add(rid)
        if r["stato"] not in STATI:
            errors.append("%s: stato %r" % (rid, r["stato"]))
        if r["ecomostro"] and r["ecomostro"] not in CASI:
            errors.append("%s: ecomostro %r non è nella carta" % (rid, r["ecomostro"]))
        for k in ("data_evento", "data_fonte"):
            if r[k] and not re.fullmatch(r"\d{4}(-\d{2}(-\d{2})?)?", r[k]):
                errors.append("%s: %s %r" % (rid, k, r[k]))
        if not r["data_fonte"]:
            errors.append("%s: manca la data della fonte" % rid)
        if r["edifici"] and not r["edifici"].isdigit():
            errors.append("%s: edifici %r" % (rid, r["edifici"]))
        elif r["edifici"] and int(r["edifici"]) > 1:
            n = int(r["edifici"])
            if not re.search(r"\b(%d|%s)\b" % (n, NUMERI.get(n, str(n))), r["citazione"], re.I):
                errors.append("%s: %d edifici, ma la citazione non dice quanti" % (rid, n))
        if ADDRESS.search(r["citazione"]) or ADDRESS.search(r["localita"]):
            errors.append("%s: un indirizzo nella citazione o nella località" % rid)

        # la citazione, alla lettera, nella pagina della fonte
        try:
            body = norm(page(r, a.cache))
        except Exception as e:
            errors.append("%s: la fonte non si scarica (%s)" % (rid, e))
            body = ""
        if body:
            for frag in norm(r["citazione"]).split(" […] "):
                if frag.strip(" .…") and frag.strip(" .…") not in body:
                    errors.append("%s: citazione non trovata nella fonte: %r" % (rid, frag[:70]))

        # il Comune
        cand = [f for f in by_name.get(build_map.key(r["comune"]), []) if f["properties"]["prov_acr"] == r["provincia"]] \
            or by_name.get(build_map.key(r["comune"]), [])
        if len(cand) != 1:
            errors.append("%s: Comune %s (%s) trovato %d volte" % (rid, r["comune"], r["provincia"], len(cand)))
            continue
        com = cand[0]

        # la località, se la fonte la nomina e OpenStreetMap la mette dentro il Comune
        # (non per gli ecomostri: la pagina non li disegna come punti)
        lon = lat = None
        luogo = ""
        if r["localita"] and not r["ecomostro"]:
            for name in locality_names(r["localita"]):
                for hit in geocode("%s, %s" % (name, r["comune"]), a.cache):
                    if (hit.get("category") or hit.get("class")) not in LUOGHI:
                        continue
                    x, y = float(hit["lon"]), float(hit["lat"])
                    if inside(x, y, com["geometry"]):
                        # il nome dell'oggetto trovato, perché la scheda dica che cosa segna il punto
                        lon, lat, luogo = x, y, hit.get("name") or hit["display_name"].split(",")[0]
                        break
                if lon is not None:
                    break
        precisione = "localita" if lon is not None else "comune"
        if lon is None:
            lon, lat = build_map.label_point(com["geometry"])
            if not inside(lon, lat, com["geometry"]):
                errors.append("%s: il punto del Comune cade fuori dai confini" % rid)

        feats.append({"type": "Feature", "geometry": {"type": "Point", "coordinates": [round(lon, 5), round(lat, 5)]},
                      "properties": {"id": rid, "data": r["data_evento"] or r["data_fonte"], "data_evento": bool(r["data_evento"]),
                                     "regione": r["regione"], "provincia": r["provincia"], "comune": r["comune"],
                                     "codice": com["properties"]["com_istat_code"], "localita": r["localita"],
                                     "luogo": luogo, "precisione": precisione,
                                     "edifici": int(r["edifici"]) if r["edifici"] else None, "tipo": r["tipo"], "stato": r["stato"],
                                     "ecomostro": r["ecomostro"],
                                     "fonte": r["fonte_titolo"], "url": r["fonte_url"], "citazione": r["citazione"],
                                     "altre": r["altre_fonti"].split() if r["altre_fonti"] else []}})

    if errors:
        print("\n".join(errors))
        sys.exit("demolizioni: %d errori" % len(errors))
    feats.sort(key=lambda f: f["properties"]["data"])
    out = os.path.join(DATA, "demolizioni_punti.geojson")
    with open(out, "w", encoding="utf-8") as f:
        json.dump({"type": "FeatureCollection", "features": feats}, f, ensure_ascii=False, separators=(",", ":"))
    pts = [f for f in feats if not f["properties"]["ecomostro"]]
    loc = sum(1 for f in pts if f["properties"]["precisione"] == "localita")
    print("demolizioni: %d righe, %d punti sulla carta (%d alla località, %d al Comune), %d negli ecomostri"
          % (len(rows), len(pts), loc, len(pts) - loc, len(feats) - len(pts)))


if __name__ == "__main__":
    main()
