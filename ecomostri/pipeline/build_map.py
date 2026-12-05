#!/usr/bin/env python3
"""Costruisce i tre strati della carta di «Ecomostri» (jacopoottaviani.com/ecomostri).

Legge:
  - i confini di regioni, province e comuni (Istat, rielaborati da openpolis/geojson-italy,
    CC BY 4.0), scaricati nella cartella di lavoro (--cache) se non ci sono già;
  - ../data/province_demolizioni.csv, trascritto a mano dalle tabelle provinciali di
    Legambiente, «Abbatti l'abuso» 2023 (pp. 12 e 14; trascrizioni p. 18, pratiche al prefetto p. 20);
  - ../data/demolizioni.csv, le tabelle regionali dello stesso rapporto (pp. 13, 17 e 19);
  - ../data/capoluoghi_demolizioni.csv, le tabelle dei Comuni capoluogo (pp. 15, 19 e 21), e
    ../data/capoluoghi_citazioni.csv, le frasi del rapporto su ciascuno (check_abbatti.py le rilegge
    nel PDF, con le tabelle);
  - ../data/fondo_comuni.csv, scritto da build_fondo.py dai decreti del MIT.

Scrive in ../data, in coordinate geografiche (WGS84), semplificate con Douglas-Peucker:
  mappa_regioni.geojson   le 20 regioni, con l'unità di stima Istat a cui appartengono
  mappa_province.geojson  tutte le province, con i dati di Legambiente dove ci sono
  mappa_comuni.geojson    i Comuni finanziati dal fondo per le demolizioni, con il totale e la parte
                          assegnata con riserva (elenco B del decreto 537/2021)
  mappa_capoluoghi.geojson  i 14 Comuni capoluogo che hanno risposto a Legambiente, come punti

Controlli che fermano lo script:
  - le province di ogni regione devono sommare i Comuni interpellati e le ordinanze emesse
    della tabella regionale; le eseguite devono sommare quelle stampate, salvo il Lazio,
    dove la tabella regionale ha un refuso (3.017 invece di 3.107) e si controlla 3.107;
  - la percentuale di ogni provincia deve essere eseguite/emesse arrotondata;
  - gli immobili trascritti e le pratiche al prefetto delle province devono sommare quelli della
    regione, e le loro percentuali devono essere il numero diviso le ordinanze emesse (salvo una
    riga con la nota che spiega perché non torna: Roma per le pratiche al prefetto);
  - per ogni capoluogo: le percentuali e i cittadini per ordinanza devono tornare con i numeri della
    riga, e ogni numero (abitanti, emesse, eseguite, trascritti, pratiche) non può superare quello
    della sua provincia (per Benevento il rapporto, a p. 14, dice che il dato provinciale non comprende
    il capoluogo, che è a zero); il Comune deve trovarsi una sola volta nella sua provincia;
  - ogni Comune del fondo deve trovarsi tra i confini (per codice Istat o, per i Comuni
    sardi che hanno cambiato codice con le nuove province, per nome nella regione).

Uso:  python3 build_map.py [--cache DIR]
Solo libreria standard.
"""
import argparse, csv, json, math, os, sys, unicodedata, urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.normpath(os.path.join(HERE, "..", "data"))
UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36"
OP = "https://raw.githubusercontent.com/openpolis/geojson-italy/master/geojson/"
FILES = {"regions": "limits_IT_regions.geojson",
         "provinces": "limits_IT_provinces.geojson",
         "municipalities": "limits_IT_municipalities.geojson"}

# l'unità di stima del Bes a cui appartiene ogni regione (come in build_data.py)
UNITA = {"Piemonte": "PIE-VDA", "Valle d'Aosta/Vallée d'Aoste": "PIE-VDA", "Liguria": "LIG",
         "Lombardia": "LOM", "Trentino-Alto Adige/Südtirol": "TAA-FVG", "Friuli-Venezia Giulia": "TAA-FVG",
         "Veneto": "VEN", "Emilia-Romagna": "EMR", "Toscana": "TOS", "Umbria": "UMB-MAR", "Marche": "UMB-MAR",
         "Lazio": "LAZ", "Abruzzo": "ABR-MOL", "Molise": "ABR-MOL", "Campania": "CAM", "Puglia": "PUG",
         "Basilicata": "BAS-CAL", "Calabria": "BAS-CAL", "Sicilia": "SIC", "Sardegna": "SAR"}


def fetch(name, cache):
    path = os.path.join(cache, name + ".geojson")
    if not os.path.exists(path):
        req = urllib.request.Request(OP + FILES[name], headers={"User-Agent": UA})
        with urllib.request.urlopen(req, timeout=180) as r, open(path, "wb") as f:
            f.write(r.read())
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def key(s):
    s = unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode().upper()
    return "".join(c for c in s if c.isalpha())


def dp(pts, tol):
    """Douglas-Peucker; un anello chiuso viene spezzato nel punto più lontano dal primo."""
    if len(pts) < 3:
        return pts
    if pts[0] == pts[-1]:
        x0, y0 = pts[0]
        m = max(range(len(pts)), key=lambda i: (pts[i][0] - x0) ** 2 + (pts[i][1] - y0) ** 2)
        if 0 < m < len(pts) - 1:
            return dp(pts[: m + 1], tol)[:-1] + dp(pts[m:], tol)
    keep = [False] * len(pts)
    keep[0] = keep[-1] = True
    stack = [(0, len(pts) - 1)]
    while stack:
        a, b = stack.pop()
        ax, ay = pts[a]; bx, by = pts[b]
        dx, dy = bx - ax, by - ay
        L = math.hypot(dx, dy) or 1e-12
        best, bi = -1, -1
        for i in range(a + 1, b):
            px, py = pts[i]
            d = abs(dy * px - dx * py + bx * ay - by * ax) / L
            if d > best:
                best, bi = d, i
        if best > tol:
            keep[bi] = True
            stack += [(a, bi), (bi, b)]
    return [p for p, k in zip(pts, keep) if k]


def area(ring):
    return sum(x1 * y2 - x2 * y1 for (x1, y1), (x2, y2) in zip(ring, ring[1:])) / 2


def simplify(geom, tol, nd, min_area):
    """Semplifica un (Multi)Polygon in gradi; scarta gli anelli più piccoli di min_area (gradi²)."""
    polys = geom["coordinates"] if geom["type"] == "MultiPolygon" else [geom["coordinates"]]
    out = []
    for poly in polys:
        rings = []
        for ri, ring in enumerate(poly):
            ring = [tuple(p[:2]) for p in ring]
            if abs(area(ring)) < min_area:
                if ri == 0:
                    break          # isolotto: via con i suoi buchi
                continue
            sp = dp(ring, tol)
            sp = [(round(x, nd), round(y, nd)) for x, y in sp]
            if len(sp) < 4:
                if ri == 0:
                    break
                continue
            if sp[0] != sp[-1]:
                sp.append(sp[0])
            rings.append([list(p) for p in sp])
        if rings:
            out.append(rings)
    if not out:
        return None
    return {"type": "MultiPolygon", "coordinates": out} if len(out) > 1 else {"type": "Polygon", "coordinates": out[0]}


def label_point(geom):
    """Baricentro dell'anello esterno più grande (basta per un cerchio sulla carta)."""
    polys = geom["coordinates"] if geom["type"] == "MultiPolygon" else [geom["coordinates"]]
    ring = max((p[0] for p in polys), key=lambda r: abs(area([tuple(q[:2]) for q in r])))
    pts = [tuple(q[:2]) for q in ring]
    A = area(pts)
    cx = sum((x1 + x2) * (x1 * y2 - x2 * y1) for (x1, y1), (x2, y2) in zip(pts, pts[1:])) / (6 * A)
    cy = sum((y1 + y2) * (x1 * y2 - x2 * y1) for (x1, y1), (x2, y2) in zip(pts, pts[1:])) / (6 * A)
    return round(cx, 4), round(cy, 4)


def write(name, feats):
    path = os.path.join(OUT, name)
    with open(path, "w", encoding="utf-8") as f:
        json.dump({"type": "FeatureCollection", "features": feats}, f, ensure_ascii=False, separators=(",", ":"))
    return os.path.getsize(path)


def intval(s):
    return int(s) if s not in ("", None) else None


def numval(s):
    return float(s) if s not in ("", None) else None


def check_pct(errors, label, num, den, printed, digits=1):
    """La percentuale stampata deve essere num/den arrotondata."""
    if printed in ("", None):
        return
    pc = round(100 * int(num) / int(den), digits)
    if abs(pc - float(printed)) > 0.51 * 10 ** -digits:
        errors.append("%s: %s%% stampato, %.*f%% calcolato" % (label, printed, digits, pc))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--cache", default=os.path.join(HERE, "cache"))
    a = ap.parse_args()
    os.makedirs(a.cache, exist_ok=True)
    errors = []

    # --- Legambiente: province contro regioni ---
    prov = list(csv.DictReader(open(os.path.join(OUT, "province_demolizioni.csv"), encoding="utf-8")))
    reg = {r["regione"]: r for r in csv.DictReader(open(os.path.join(OUT, "demolizioni.csv"), encoding="utf-8"))}
    for rn in ["Sicilia", "Lazio", "Campania", "Puglia", "Calabria"]:
        ps = [p for p in prov if p["regione"] == rn]
        com = sum(int(p["comuni"]) for p in ps)
        risp = sum(int(p["comuni_risposte_complete"]) for p in ps)
        em = sum(int(p["ordinanze_emesse"] or 0) for p in ps)
        es = sum(int(p["ordinanze_eseguite"] or 0) for p in ps)
        want_es = 3107 if rn == "Lazio" else int(reg[rn]["ordinanze_eseguite"])
        for lab, got, want in [("comuni", com, int(reg[rn]["comuni_interpellati"])),
                               ("risposte", risp, int(reg[rn]["comuni_risposte_complete"])),
                               ("emesse", em, int(reg[rn]["ordinanze_emesse"])),
                               ("eseguite", es, want_es)]:
            if got != want:
                errors.append("%s, %s: le province sommano %d, la regione %d" % (rn, lab, got, want))
        for col in ["trascritti", "pratiche_prefetto"]:
            got = sum(int(p[col] or 0) for p in ps)
            if got != int(reg[rn][col]):
                errors.append("%s, %s: le province sommano %d, la regione %s" % (rn, col, got, reg[rn][col]))
    for r in reg.values():
        check_pct(errors, "%s, trascritti" % r["regione"], r["trascritti"], r["ordinanze_emesse"], r["percentuale_trascritti"])
        check_pct(errors, "%s, pratiche al prefetto" % r["regione"], r["pratiche_prefetto"], r["ordinanze_emesse"], r["percentuale_pratiche"])
    for p in prov:
        if p["ordinanze_emesse"]:
            check_pct(errors, p["provincia"], p["ordinanze_eseguite"], p["ordinanze_emesse"], p["percentuale_eseguite"])
            check_pct(errors, "%s, trascritti" % p["provincia"], p["trascritti"], p["ordinanze_emesse"], p["percentuale_trascritti"])
            if not p["nota_pratiche"]:
                check_pct(errors, "%s, pratiche al prefetto" % p["provincia"], p["pratiche_prefetto"], p["ordinanze_emesse"], p["percentuale_pratiche"])
        elif p["trascritti"] or p["pratiche_prefetto"]:
            errors.append("%s: trascritti o pratiche senza ordinanze emesse" % p["provincia"])

    # --- Legambiente: capoluoghi contro le loro province ---
    capo = list(csv.DictReader(open(os.path.join(OUT, "capoluoghi_demolizioni.csv"), encoding="utf-8")))
    byacr = {p["sigla"]: p for p in prov}
    for c in capo:
        pr = byacr.get(c["sigla"])
        if pr is None or pr["regione"] != c["regione"]:
            errors.append("%s: la provincia %s non è nel CSV delle province, o è in un'altra regione" % (c["comune"], c["sigla"]))
            continue
        check_pct(errors, c["comune"], c["ordinanze_eseguite"], c["ordinanze_emesse"], c["percentuale_eseguite"])
        check_pct(errors, "%s, trascritti" % c["comune"], c["trascritti"] or 0, c["ordinanze_emesse"], c["percentuale_trascritti"])
        check_pct(errors, "%s, pratiche al prefetto" % c["comune"], c["pratiche_prefetto"] or 0, c["ordinanze_emesse"], c["percentuale_pratiche"])
        cpo = round(int(c["popolazione"]) / int(c["ordinanze_emesse"]), 1)
        if abs(cpo - float(c["cittadini_per_ordinanza"])) > 0.051:
            errors.append("%s: %s cittadini per ordinanza stampati, %.1f calcolati" % (c["comune"], c["cittadini_per_ordinanza"], cpo))
        for cc, pc in [("popolazione", "popolazione_risposte"), ("ordinanze_emesse", "ordinanze_emesse"),
                       ("ordinanze_eseguite", "ordinanze_eseguite"), ("trascritti", "trascritti"), ("pratiche_prefetto", "pratiche_prefetto")]:
            if c[cc] and int(c[cc]) > int(pr[pc] or 0):
                errors.append("%s: %s %s, più della sua provincia (%s)" % (c["comune"], cc, c[cc], pr[pc]))
    cits = {}
    for q in csv.DictReader(open(os.path.join(OUT, "capoluoghi_citazioni.csv"), encoding="utf-8")):
        if q["sigla"] not in {c["sigla"] for c in capo}:
            errors.append("citazione per %s, che non è tra i capoluoghi" % q["sigla"])
        cits.setdefault(q["sigla"], []).append({"pagina": int(q["pagina"]), "tema": q["tema"], "testo": q["citazione"]})

    # --- regioni ---
    feats = []
    for f in fetch("regions", a.cache)["features"]:
        n = f["properties"]["reg_name"]
        g = simplify(f["geometry"], 0.002, 4, 2e-5)
        feats.append({"type": "Feature", "properties": {"regione": n, "unita": UNITA[n]}, "geometry": g})
    sr = write("mappa_regioni.geojson", feats)

    # --- province ---
    feats = []
    seen = set()
    for f in fetch("provinces", a.cache)["features"]:
        pr = f["properties"]
        d = byacr.get(pr["prov_acr"])
        props = {"provincia": pr["prov_name"], "sigla": pr["prov_acr"], "regione": pr["reg_name"]}
        if d:
            seen.add(d["sigla"])
            if pr["reg_name"] != d["regione"]:
                errors.append("%s: regione %s nei confini, %s nel CSV" % (d["sigla"], pr["reg_name"], d["regione"]))
            props.update({"comuni": int(d["comuni"]), "risposte": int(d["comuni_risposte_complete"]),
                          "emesse": intval(d["ordinanze_emesse"]), "eseguite": intval(d["ordinanze_eseguite"]),
                          "pct": numval(d["percentuale_eseguite"]),
                          "trascritti": intval(d["trascritti"]), "pct_tr": numval(d["percentuale_trascritti"]),
                          "pratiche": intval(d["pratiche_prefetto"]), "pct_pr": numval(d["percentuale_pratiche"]),
                          "nota": d["nota"] or None, "nota_pr": d["nota_pratiche"] or None})
        g = simplify(f["geometry"], 0.002, 4, 1e-5)
        feats.append({"type": "Feature", "properties": props, "geometry": g})
    for s in set(byacr) - seen:
        errors.append("provincia %s non trovata tra i confini" % s)
    sp = write("mappa_province.geojson", feats)

    # --- comuni del fondo ---
    fondo = list(csv.DictReader(open(os.path.join(OUT, "fondo_comuni.csv"), encoding="utf-8")))
    # la parte assegnata «con riserva» (elenco B del 537/2021), dagli interventi; i totali devono tornare
    riserva, somma = {}, {}
    for r in csv.DictReader(open(os.path.join(OUT, "fondo_interventi.csv"), encoding="utf-8")):
        e = float(r["contributo_euro"])
        somma[r["codice_istat"]] = somma.get(r["codice_istat"], 0) + e
        if r["con_riserva"]:
            riserva[r["codice_istat"]] = riserva.get(r["codice_istat"], 0) + e
    for r in fondo:
        if abs(somma.get(r["codice_istat"], 0) - float(r["contributo_euro"])) > 0.005:
            errors.append("%s: gli interventi sommano %.2f, il Comune %s" % (r["comune"], somma.get(r["codice_istat"], 0), r["contributo_euro"]))
    mun = fetch("municipalities", a.cache)["features"]
    bycode = {f["properties"]["com_istat_code"]: f for f in mun}
    byname = {}
    for f in mun:
        byname.setdefault((key(f["properties"]["reg_name"]), key(f["properties"]["name"])), []).append(f)
    feats = []
    for r in fondo:
        f = bycode.get(r["codice_istat"])
        if f is None or key(f["properties"]["name"]) != key(r["comune"]):
            c = byname.get((key(r["regione"]), key(r["comune"])), [])
            f = c[0] if len(c) == 1 else None
        if f is None:
            errors.append("Comune %s %s non trovato tra i confini" % (r["codice_istat"], r["comune"]))
            continue
        g = simplify(f["geometry"], 0.0004, 4, 0)
        lon, lat = label_point(f["geometry"])
        feats.append({"type": "Feature", "properties": {
            "codice": r["codice_istat"], "comune": r["comune"], "sigla": r["provincia"], "regione": r["regione"],
            "interventi": int(r["interventi"]), "mc": round(float(r["volumetria_mc"])),
            "euro": round(float(r["contributo_euro"]), 2), "euro_riserva": round(riserva.get(r["codice_istat"], 0), 2),
            "decreti": r["decreti"],
            "lon": lon, "lat": lat}, "geometry": g})
    sc = write("mappa_comuni.geojson", feats)
    nfondo, tot = len(feats), sum(f["properties"]["euro"] for f in feats)

    # --- capoluoghi di Legambiente: un punto nel Comune, come quelli del fondo ---
    byprov = {}
    for f in mun:
        byprov.setdefault((f["properties"]["prov_acr"], key(f["properties"]["name"])), []).append(f)
    feats = []
    for c in capo:
        fs = byprov.get((c["sigla"], key(c["comune"])), [])
        if len(fs) != 1:
            errors.append("capoluogo %s (%s): %d Comuni con quel nome nella provincia" % (c["comune"], c["sigla"], len(fs)))
            continue
        f = fs[0]
        lon, lat = label_point(f["geometry"])
        feats.append({"type": "Feature", "properties": {
            "codice": f["properties"]["com_istat_code"], "comune": c["comune"], "sigla": c["sigla"], "regione": c["regione"],
            "provincia": f["properties"]["prov_name"], "popolazione": int(c["popolazione"]),
            "emesse": int(c["ordinanze_emesse"]), "eseguite": int(c["ordinanze_eseguite"]), "pct": float(c["percentuale_eseguite"]),
            "cpo": float(c["cittadini_per_ordinanza"]),
            "trascritti": intval(c["trascritti"]), "pct_tr": numval(c["percentuale_trascritti"]),
            "pratiche": intval(c["pratiche_prefetto"]), "pct_pr": numval(c["percentuale_pratiche"]),
            "pagine": c["pagine"], "citazioni": cits.get(c["sigla"], []),
            "nota": c["nota"] or None}, "geometry": {"type": "Point", "coordinates": [lon, lat]}})
    sk = write("mappa_capoluoghi.geojson", feats)

    if errors:
        print("\n".join(errors))
        sys.exit(1)
    print("regioni %d byte, province %d byte, comuni %d byte, capoluoghi %d byte" % (sr, sp, sc, sk))
    print("%d Comuni del fondo sulla carta, %.2f euro; %d capoluoghi" % (nfondo, tot, len(feats)))


if __name__ == "__main__":
    main()
