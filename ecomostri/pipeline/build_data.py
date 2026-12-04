#!/usr/bin/env python3
"""Costruisce i dati di «Ecomostri» (jacopoottaviani.com/ecomostri) dalle fonti ufficiali.

Scarica, se non sono già nella cartella di lavoro (--cache, di default ./cache):
  1. Istat, Rapporto Bes 2024, appendice statistica (zip, novembre-dicembre 2025):
     indicatore 09PAE003 «Abusivismo edilizio», stima Cresme, regioni e ripartizioni, 2004-2022.
     È l'ultima edizione che lo contiene: l'appendice dell'edizione 2026 non lo riporta più.
  2. Istat, rilevazione sui permessi di costruire (SDMX, esploradati.istat.it):
     abitazioni in fabbricati residenziali nuovi, Italia, 2000-2009 e 2010-2025.
  3. Confini delle regioni (Istat, rielaborati da openpolis/geojson-italy, CC BY 4.0),
     proiettati e semplificati in tracciati SVG per la carta.

Scrive in ../data:
  abusivismo.csv   una riga per territorio, una colonna per anno (2004-2022)
  permessi.csv     anno, abitazioni autorizzate (Italia)
  dati.json        tutto ciò che serve alla pagina (serie, unità territoriali, fonti)
  regioni.json     tracciati SVG delle 20 regioni con l'unità di stima a cui appartengono

Uso:  python3 build_data.py [--cache DIR]
Solo libreria standard.
"""
import argparse, csv, io, json, math, os, re, sys, urllib.request, zipfile
import xml.etree.ElementTree as ET

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.normpath(os.path.join(HERE, "..", "data"))
UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36"

BES_ZIP = "https://www.istat.it/wp-content/uploads/2025/11/appendice-statistica-bes-2024-1.zip"
BES_FILE = "Indicatori_per_regione_sesso_REV.xlsx"
SDMX = "https://esploradati.istat.it/SDMXWS/rest/data/IT1,{df},1.0/A.IT.NUMDW.."
PERM_OLD = "1_111_DF_DCSC_PERM_RAP1_SER_INT_1"   # 2000-2009
PERM_NEW = "111_111_DF_DCSC_PERM_RAP1_1"         # dal 2010
PERM_REG = "11_111_DF_DCSC_RESID_CONSTR_1"       # dal 2010, anche Italia
REGIONS = "https://raw.githubusercontent.com/openpolis/geojson-italy/master/geojson/limits_IT_regions.geojson"

YEARS = list(range(2004, 2023))

# Le unità territoriali della stima: Istat pubblica un solo valore per cinque coppie di regioni.
UNITS = [
    ("PIE-VDA", "Piemonte e Valle d'Aosta", ["Piemonte", "Valle d'Aosta/Vallée d'Aoste"]),
    ("LIG", "Liguria", ["Liguria"]),
    ("LOM", "Lombardia", ["Lombardia"]),
    ("TAA-FVG", "Trentino-Alto Adige e Friuli-Venezia Giulia", ["Trentino-Alto Adige/Südtirol", "Friuli-Venezia Giulia"]),
    ("VEN", "Veneto", ["Veneto"]),
    ("EMR", "Emilia-Romagna", ["Emilia-Romagna"]),
    ("TOS", "Toscana", ["Toscana"]),
    ("UMB-MAR", "Umbria e Marche", ["Umbria", "Marche"]),
    ("LAZ", "Lazio", ["Lazio"]),
    ("ABR-MOL", "Abruzzo e Molise", ["Abruzzo", "Molise"]),
    ("CAM", "Campania", ["Campania"]),
    ("PUG", "Puglia", ["Puglia"]),
    ("BAS-CAL", "Basilicata e Calabria", ["Basilicata", "Calabria"]),
    ("SIC", "Sicilia", ["Sicilia"]),
    ("SAR", "Sardegna", ["Sardegna"]),
]
AREAS = ["Italia", "Nord", "Centro", "Mezzogiorno", "Nord-ovest", "Nord-est", "Sud", "Isole"]


def fetch(url, path, accept=None):
    if os.path.exists(path) and os.path.getsize(path) > 0:
        return path
    req = urllib.request.Request(url, headers={"User-Agent": UA, **({"Accept": accept} if accept else {})})
    with urllib.request.urlopen(req, timeout=240) as r, open(path, "wb") as f:
        f.write(r.read())
    return path


# ---------- xlsx minimale (solo libreria standard) ----------
def read_xlsx_rows(zbytes, inner):
    z = zipfile.ZipFile(io.BytesIO(zbytes))
    x = zipfile.ZipFile(io.BytesIO(z.read(inner)))
    ns = {"m": "http://schemas.openxmlformats.org/spreadsheetml/2006/main"}
    shared = []
    if "xl/sharedStrings.xml" in x.namelist():
        for si in ET.fromstring(x.read("xl/sharedStrings.xml")).findall("m:si", ns):
            shared.append("".join(t.text or "" for t in si.iter("{%s}t" % ns["m"])))
    sheet = sorted(n for n in x.namelist() if n.startswith("xl/worksheets/sheet"))[0]
    rows = []
    for row in ET.fromstring(x.read(sheet)).iter("{%s}row" % ns["m"]):
        cells = {}
        for c in row.findall("m:c", ns):
            ref = re.match(r"([A-Z]+)", c.get("r")).group(1)
            col = 0
            for ch in ref:
                col = col * 26 + ord(ch) - 64
            v = c.find("m:v", ns)
            t = c.get("t")
            if t == "s" and v is not None:
                val = shared[int(v.text)]
            elif t == "inlineStr":
                val = "".join(tt.text or "" for tt in c.iter("{%s}t" % ns["m"]))
            else:
                val = v.text if v is not None else None
            cells[col - 1] = val
        if cells:
            rows.append([cells.get(i) for i in range(max(cells) + 1)])
    return rows


def num(s):
    if s is None:
        return None
    s = str(s).strip().replace(",", ".")
    try:
        return float(s)
    except ValueError:
        return None


# ---------- 1. abusivismo ----------
def build_abusivismo(cache):
    zb = open(fetch(BES_ZIP, os.path.join(cache, "bes2024.zip")), "rb").read()
    rows = read_xlsx_rows(zb, BES_FILE)
    hdr = rows[0]
    ycol = {int(float(h)): i for i, h in enumerate(hdr) if h and re.fullmatch(r"\d{4}(\.0)?", str(h))}
    series, note, fonte = {}, None, None
    for r in rows[1:]:
        if len(r) > 1 and r[1] == "09PAE003":
            series[r[4]] = [num(r[ycol[y]]) for y in YEARS]
            note = r[-1]
            fonte = r[6]
    if not series:
        sys.exit("09PAE003 non trovato nell'appendice Bes")
    # controlli: i valori 2022 pubblicati nel capitolo 9 del Rapporto Bes 2024 (tavola regionale)
    expect = {"Italia": 15.1, "Nord": 4.6, "Centro": 14.7, "Mezzogiorno": 40.2, "Campania": 50.4,
              "Basilicata": 54.1, "Sicilia": 48.2, "Lazio": 20.0, "Puglia": 34.8, "Sardegna": 22.5}
    for k, v in expect.items():
        got = series[k][-1]
        if got != v:
            sys.exit(f"controllo fallito: {k} 2022 = {got}, atteso {v}")
    for code, name, members in UNITS:
        vals = [series[m] for m in members]
        if any(v != vals[0] for v in vals):
            sys.exit(f"le regioni di {name} non hanno la stessa serie")
    with open(os.path.join(OUT, "abusivismo.csv"), "w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(["territorio", "tipo", "regioni"] + YEARS)
        for a in AREAS:
            w.writerow([a, "Italia" if a == "Italia" else "ripartizione", ""] + series[a])
        for code, name, members in UNITS:
            w.writerow([name, "unita_di_stima", "; ".join(members)] + series[members[0]])
    return series, note, fonte


# ---------- 2. permessi ----------
def build_permessi(cache):
    out = {}
    for df in (PERM_OLD, PERM_NEW):
        p = fetch(SDMX.format(df=df), os.path.join(cache, df + ".csv"), "application/vnd.sdmx.data+csv;version=1.0.0")
        for r in csv.DictReader(open(p, encoding="utf-8")):
            out[int(r["TIME_PERIOD"])] = int(float(r["OBS_VALUE"]))
    # se la serie dal 2010 è più corta, completa con il dataflow per territorio (stesso dato per l'Italia)
    p = fetch("https://esploradati.istat.it/SDMXWS/rest/data/IT1,%s,1.0/A.IT.NUMDW%s" % (PERM_REG, "." * 11),
              os.path.join(cache, PERM_REG + ".csv"), "application/vnd.sdmx.data+csv;version=1.0.0")
    reg = {}
    for r in csv.DictReader(open(p, encoding="utf-8")):
        if r["REF_AREA"] == "IT" and r["DATA_TYPE"] == "NUMDW":
            reg[int(r["TIME_PERIOD"])] = int(float(r["OBS_VALUE"]))
    for y, v in reg.items():
        if y in out and out[y] != v:
            sys.exit(f"permessi {y}: {out[y]} contro {v} nei due dataflow")
        out.setdefault(y, v)
    years = sorted(out)
    with open(os.path.join(OUT, "permessi.csv"), "w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(["anno", "abitazioni_autorizzate"])
        for y in years:
            w.writerow([y, out[y]])
    return out


# ---------- 3. regioni ----------
LAT0 = 42.0
K = math.cos(math.radians(LAT0))


def proj(lon, lat):
    return lon * K, -lat


def dp(pts, tol):
    if len(pts) < 3:
        return pts
    if pts[0] == pts[-1]:
        # anello chiuso: lo spezza nel punto più lontano dal primo e semplifica le due metà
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


def ring_area(pts):
    return abs(sum(x1 * y2 - x2 * y1 for (x1, y1), (x2, y2) in zip(pts, pts[1:] + pts[:1]))) / 2


def build_regioni(cache):
    gj = json.load(open(fetch(REGIONS, os.path.join(cache, "regions.geojson")), encoding="utf-8"))
    feats = []
    minx = miny = 1e9; maxx = maxy = -1e9
    for f in gj["features"]:
        g = f["geometry"]
        polys = g["coordinates"] if g["type"] == "MultiPolygon" else [g["coordinates"]]
        rings = []
        for poly in polys:
            for ri, ring in enumerate(poly):
                pts = [proj(x, y) for x, y in ring]
                rings.append((ri, pts))
                for x, y in pts:
                    minx, maxx, miny, maxy = min(minx, x), max(maxx, x), min(miny, y), max(maxy, y)
        feats.append((f["properties"]["reg_name"], rings))
    W = 600.0
    s = W / (maxx - minx)
    H = (maxy - miny) * s
    tol = 0.35
    region_to_unit = {m: code for code, _, ms in UNITS for m in ms}
    out = []
    for name, rings in feats:
        d = []
        for ri, pts in rings:
            sp = [((x - minx) * s, (y - miny) * s) for x, y in pts]
            if ri == 0 and ring_area(sp) < 1.2:   # isolotti invisibili alla scala della carta
                continue
            sp = dp(sp, tol)
            if len(sp) < 4:
                continue
            d.append("M" + "L".join("%.1f %.1f" % p for p in sp[:-1]) + "Z")
        out.append({"regione": name, "unita": region_to_unit[name], "d": "".join(d)})
    geo = {"viewBox": [0, 0, round(W, 1), round(H, 1)],
           "proiezione": {"lat0": LAT0, "k": K, "minx": minx, "miny": miny, "scala": s},
           "fonte": "Istat, confini delle regioni al 1° gennaio 2026, rielaborati da openpolis/geojson-italy (CC BY 4.0)",
           "regioni": out}
    with open(os.path.join(OUT, "regioni.json"), "w", encoding="utf-8") as f:
        json.dump(geo, f, ensure_ascii=False, separators=(",", ":"))
    return geo


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--cache", default=os.path.join(HERE, "cache"))
    a = ap.parse_args()
    os.makedirs(a.cache, exist_ok=True)
    os.makedirs(OUT, exist_ok=True)
    series, note, fonte = build_abusivismo(a.cache)
    perm = build_permessi(a.cache)
    geo = build_regioni(a.cache)
    dati = {
        "aggiornato": "2026-12-04",
        "anni": YEARS,
        "abusivismo": {
            "definizione": "Abitazioni abusive realizzate nell'anno per 100 abitazioni autorizzate dai Comuni",
            "codice": "09PAE003",
            "fonte": "Istat, Rapporto Bes 2024, appendice statistica (stima Cresme)",
            "url": BES_ZIP,
            "nota": note,
            "aree": {k: series[k] for k in AREAS},
            "unita": [{"id": c, "nome": n, "regioni": m, "valori": series[m[0]]} for c, n, m in UNITS],
        },
        "permessi": {
            "definizione": "Abitazioni in fabbricati residenziali nuovi, dai permessi di costruire",
            "fonte": "Istat, rilevazione sui permessi di costruire",
            "url": "https://esploradati.istat.it/databrowser/#/it/dw/categories/IT1,Z0400IND,1.0/IND_PERM",
            "anni": sorted(perm),
            "valori": [perm[y] for y in sorted(perm)],
        },
    }
    with open(os.path.join(OUT, "dati.json"), "w", encoding="utf-8") as f:
        json.dump(dati, f, ensure_ascii=False, indent=1)
    size = os.path.getsize(os.path.join(OUT, "regioni.json"))
    print("abusivismo:", len(series), "territori; Italia 2022 =", series["Italia"][-1])
    print("permessi:", min(perm), "-", max(perm), "; 2004 =", perm.get(2004), "2015 =", perm.get(2015), "2022 =", perm.get(2022))
    print("regioni.json:", size, "byte; viewBox", geo["viewBox"])


if __name__ == "__main__":
    main()
