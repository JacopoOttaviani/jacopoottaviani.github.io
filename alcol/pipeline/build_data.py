#!/usr/bin/env python3
"""Costruisce i dati della mappa «L'alcol in Italia» (jacopoottaviani.com/alcol/).

Fonti, tutte Istat, scaricate nella cartella di lavoro (--cache) se non ci sono già:
  - Health for All - Italia, versione di giugno 2026 (HFA_giugno.zip): il database Istat di indicatori sanitari,
    distribuito come programma per Windows. Questo script ne legge i file di dati direttamente (vedi hfa_read.py):
      5660-5662  tasso di mortalità per disturbi psichici da dipendenza o abuso di alcol (per 10.000 abitanti), province
      5666-5667  decessi per dipendenza o abuso di alcol, maschi e femmine, province, 2003-2023
      5630-5632  tasso di dimissioni ospedaliere per disturbi psichici da abuso di alcol (per 10.000), regioni
      5636-5637  dimissioni per disturbi psichici da abuso di alcol, maschi e femmine, regioni, 1999-2024
      0, 10, 20  popolazione residente, totale, maschi, femmine
    I numeri degli indicatori sono quelli della «Lista indicatori» Istat (giugno 2026); lo script controlla che
    ogni numero abbia il nome che la lista gli dà, e si ferma se no.
  - Fattori di rischio per la salute: peso, sedentarietà, fumo e alcol, anno 2025, tavole allegate (xls):
      tavola 12   comportamenti a rischio nel consumo di alcol per sesso e classe d'età
      tavola 13   gli stessi per regione (con le province autonome di Bolzano e Trento)
      tavola 13a  almeno un comportamento a rischio per regione, tassi standardizzati (popolazione europea 2013)
  - Confini: Istat, rielaborati da openpolis/geojson-italy (CC BY 4.0): le 107 province in vigore fino al 2024
    (commit d0df31d, giugno 2023), le regioni dal file corrente; Bolzano e Trento sono le loro province.

Scelte (scritte anche nella pagina, in «Fonti e dati»):
  - Morti: l'Istat dà per provincia il tasso per provincia di RESIDENZA (arrotondato a due decimali, per 10.000) e il
    numero dei decessi per luogo dell'EVENTO. I decessi dei residenti si ricostruiscono dai tassi: i numeri interi di
    morti, maschi e femmine, che arrotondati come l'Istat danno i tre tassi pubblicati.
  - In ogni provincia muoiono per questa causa poche persone l'anno, quindi la carta somma i cinque anni 2019-2023 e
    divide per la popolazione degli stessi anni: morti all'anno ogni milione di abitanti. Il tasso è grezzo: l'Istat
    non dà il tasso standardizzato per età di questo indicatore.
  - Sardegna: dal 2017 l'Istat dà le province di Sassari, Nuoro, Oristano e Cagliari ma non il Sud Sardegna; il
    suo valore è la Sardegna meno le altre quattro.

Controlli che fermano lo script:
  - i nomi degli indicatori letti dal file devono essere quelli attesi;
  - ogni provincia dell'Istat deve corrispondere a una sola provincia dei confini, e tutte le 107 devono avere dati;
  - per ogni provincia e anno ci deve essere una coppia di numeri interi (maschi, femmine) che dia i tre tassi;
  - le province ricostruite di ogni regione devono dare la popolazione e i tassi della regione (uno scarto di un
    decesso è segnalato come avviso), e quelle di tutta Italia i tassi dell'Italia, con lo stesso margine;
  - il tasso di dimissioni dell'Italia deve tornare, entro il 12%, con dimissioni / popolazione (le dimissioni sono
    contate per luogo di ricovero, il tasso per residenza);
  - le tavole del 2025 devono avere tutte le 21 regioni e province autonome e il valore dell'Italia.

Uso:  python3 build_data.py [--cache DIR]
Serve xlrd (pip install xlrd) per le tavole .xls; il resto è libreria standard.
"""
import argparse, csv, io, json, math, os, re, sys, unicodedata, urllib.request, zipfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import hfa_read as hfa

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.normpath(os.path.join(HERE, "..", "data"))
UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36"
URL = {
    "hfa": "https://www.istat.it/wp-content/uploads/2026/04/HFA_giugno.zip",
    "lista": "https://www.istat.it/wp-content/uploads/2026/04/Lista-indicatori_giu2026.zip",
    "tavole": "https://www.istat.it/wp-content/uploads/2026/04/tavole_allegate_Fumo_Alcol_Eccesso-di-peso_Sedentarieta2025.xls",
    "province": "https://raw.githubusercontent.com/openpolis/geojson-italy/d0df31d57b01/geojson/limits_IT_provinces.geojson",
    "regioni": "https://raw.githubusercontent.com/openpolis/geojson-italy/master/geojson/limits_IT_regions.geojson",
}
PAGES = {
    "hfa": "https://www.istat.it/sistema-informativo-6/health-for-all-italia/",
    "tavole": "https://www.istat.it/comunicato-stampa/fattori-di-rischio-per-la-salute-peso-sedentarieta-fumo-e-alcol-anno-2025/",
}
# the indicators read from HFA, with the name the Istat list gives each number
EXPECT = {
    0: "Popolazione residente M+F", 10: "Popolazione residente M", 20: "Popolazione residente F",
    5630: "Tasso dimissioni disturbi psichici abuso di alcol M+F", 5631: "Tasso dimissioni disturbi psichici abuso di alcol M",
    5632: "Tasso dimissioni disturbi psichici abuso di alcol F", 5636: "Dimissioni disturbi psichici abuso di alcol M",
    5637: "Dimissioni disturbi psichici abuso di alcol F",
    5660: "Tasso mortalità dipendenza o abuso di alcol M+F", 5661: "Tasso mortalità dipendenza o abuso di alcol M",
    5662: "Tasso mortalità dipendenza o abuso di alcol F", 5666: "Decessi dipendenza o abuso di alcol M",
    5667: "Decessi dipendenza o abuso di alcol F",
}
PERIODI = [("2019-2023", range(2019, 2024))]
DEATH_YEARS = range(2003, 2024)
RIC_YEARS = range(2010, 2025)
# the region map: 19 regions plus the two autonomous provinces, with the keys the page uses
REG = {1: "Piemonte", 2: "Valle d'Aosta", 3: "Lombardia", 5: "Veneto", 6: "Friuli-Venezia Giulia", 7: "Liguria",
       8: "Emilia-Romagna", 9: "Toscana", 10: "Umbria", 11: "Marche", 12: "Lazio", 13: "Abruzzo", 14: "Molise",
       15: "Campania", 16: "Puglia", 17: "Basilicata", 18: "Calabria", 19: "Sicilia", 20: "Sardegna"}
PA = {"21": "Provincia autonoma di Bolzano", "22": "Provincia autonoma di Trento"}
# province names: Istat HFA spelling -> boundaries spelling, where they differ
ALIAS = {"AOSTA": "VALLEDAOSTAVALLEEDAOSTE", "BOLZANO": "BOLZANOBOZEN", "MASSACARRARA": "MASSACARRARA",
         "REGGIONELLEMILIA": "REGGIONELLEMILIA", "REGGIODICALABRIA": "REGGIODICALABRIA"}


def key(s):
    s = unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode().upper()
    return "".join(c for c in s if c.isalpha())


def fetch(name, cache):
    path = os.path.join(cache, os.path.basename(URL[name].split("?")[0]))
    if not os.path.exists(path):
        print("scarico", URL[name])
        req = urllib.request.Request(URL[name], headers={"User-Agent": UA})
        with urllib.request.urlopen(req, timeout=300) as r, open(path + ".part", "wb") as f:
            f.write(r.read())
        os.replace(path + ".part", path)
    return path


def hfa_dir(cache):
    d = os.path.join(cache, "HFA", "Data")
    if not os.path.isdir(d):
        with zipfile.ZipFile(fetch("hfa", cache)) as z:
            for n in z.namelist():
                if "/Data/" in n.replace("\\", "/") or n.startswith("HFA/Data/"):
                    z.extract(n, cache)
    if not os.path.isdir(d):
        found = [r for r, _, fs in os.walk(cache) if "mainlist.ind" in fs]
        if not found:
            sys.exit("HFA: non trovo Data/mainlist.ind nello zip")
        d = found[0]
    return d


# ── geometry (as in ../../ecomostri/pipeline/build_map.py) ──
def dp(pts, tol):
    if len(pts) < 3:
        return pts
    if pts[0] == pts[-1]:
        x0, y0 = pts[0]
        m = max(range(len(pts)), key=lambda i: (pts[i][0] - x0) ** 2 + (pts[i][1] - y0) ** 2)
        if 0 < m < len(pts) - 1:
            return dp(pts[: m + 1], tol)[:-1] + dp(pts[m:], tol)
    keep = [False] * len(pts); keep[0] = keep[-1] = True
    stack = [(0, len(pts) - 1)]
    while stack:
        a, b = stack.pop()
        ax, ay = pts[a]; bx, by = pts[b]; dx, dy = bx - ax, by - ay
        L = math.hypot(dx, dy) or 1e-12
        best, bi = -1, -1
        for i in range(a + 1, b):
            px, py = pts[i]
            d = abs(dy * px - dx * py + bx * ay - by * ax) / L
            if d > best: best, bi = d, i
        if best > tol:
            keep[bi] = True; stack += [(a, bi), (bi, b)]
    return [p for p, k in zip(pts, keep) if k]


def area(ring):
    return sum(x1 * y2 - x2 * y1 for (x1, y1), (x2, y2) in zip(ring, ring[1:])) / 2


def simplify(geom, tol, nd, min_area):
    polys = geom["coordinates"] if geom["type"] == "MultiPolygon" else [geom["coordinates"]]
    out = []
    for poly in polys:
        rings = []
        for ri, ring in enumerate(poly):
            ring = [tuple(p[:2]) for p in ring]
            if abs(area(ring)) < min_area:
                if ri == 0: break
                continue
            sp = [(round(x, nd), round(y, nd)) for x, y in dp(ring, tol)]
            if len(sp) < 4:
                if ri == 0: break
                continue
            if sp[0] != sp[-1]: sp.append(sp[0])
            rings.append([list(p) for p in sp])
        if rings: out.append(rings)
    return {"type": "MultiPolygon", "coordinates": out} if len(out) > 1 else {"type": "Polygon", "coordinates": out[0]}


def bbox(geom):
    polys = geom["coordinates"] if geom["type"] == "MultiPolygon" else [geom["coordinates"]]
    xs = [p[0] for poly in polys for p in poly[0]]; ys = [p[1] for poly in polys for p in poly[0]]
    return [round(min(xs), 3), round(min(ys), 3), round(max(xs), 3), round(max(ys), 3)]


def r1(x, nd=2):
    return None if x is None else round(x, nd)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--cache", default=os.path.join(HERE, "cache"))
    a = ap.parse_args()
    os.makedirs(a.cache, exist_ok=True); os.makedirs(OUT, exist_ok=True)
    err = []

    # ── boundaries ──
    with open(fetch("province", a.cache), encoding="utf-8") as f:
        GP = json.load(f)["features"]
    with open(fetch("regioni", a.cache), encoding="utf-8") as f:
        GR = json.load(f)["features"]
    assert len(GP) == 107, len(GP)
    PROV = {}
    for f in GP:
        p = f["properties"]
        PROV[p["prov_istat_code"]] = {"nome": p["prov_name"], "sigla": p["prov_acr"], "reg": p["reg_istat_code_num"], "geom": f["geometry"]}

    # ── HFA ──
    D = hfa_dir(a.cache)
    names = hfa.names(D)
    for i, n in EXPECT.items():
        if names.get(i) != n:
            sys.exit(f"HFA: l'indicatore {i} si chiama {names.get(i)!r}, non {n!r}: il formato è cambiato?")
    IT = 28   # the last area of block 10000 is ITALIA
    nat_codes, _ = hfa.areas(D, 10000)
    assert len(nat_codes) == 29
    nat_names = hfa.area_names(D, 10000)
    assert nat_names[IT] == "Italia" and nat_names[0] == "Piemonte" and nat_names[19] == "Sardegna", nat_names

    # Deaths. HFA gives two things per province and year: the rate by province of RESIDENCE (5660-5662, per 10.000,
    # rounded to two decimals) and the count by place of DEATH (5666-5667, "area geografica di evento" in the HFA
    # notes). The map wants residence, so the deaths of each province's residents are rebuilt from the rates: the
    # integers d_M, d_F whose rates, rounded as Istat rounds them, give the published male, female and total rates;
    # where more than one pair fits (only in the largest provinces), the one closest to the count by place of death.
    def fits(d, pop, rate):
        return abs(d / pop * 1e4 - rate) <= 0.005 + 2e-6
    def cands(rate, pop):
        mid = rate * pop / 1e4
        return [d for d in range(max(0, int(mid - pop / 1e6 - 2)), int(mid + pop / 1e6 + 3)) if fits(d, pop, rate)]
    def rebuild(v, i, where):
        rT, rM, rF = v[5660][i], v[5661][i], v[5662][i]
        pT, pM, pF = v[0][i], v[10][i], v[20][i]
        cM, cF = v[5666][i], v[5667][i]
        if None in (rT, rM, rF, pT, pM, pF):
            return None
        if abs(pM + pF - pT) > 2:
            err.append(f"{where}: popolazione M+F {pM + pF} diversa dal totale {pT}")
        pairs = [(m, f) for m in cands(rM, pM) for f in cands(rF, pF) if fits(m + f, pT, rT)]
        if not pairs:
            err.append(f"{where}: nessun numero intero di decessi torna con i tassi {rM}, {rF}, {rT}")
            return None
        m, f = min(pairs, key=lambda q: abs(q[0] - (cM or 0)) + abs(q[1] - (cF or 0)))
        # every pair that fits: the range of the count, kept to say how far the choice could be off
        RANGE[where] = (min(a + b for a, b in pairs), max(a + b for a, b in pairs), min(a for a, _ in pairs), max(a for a, _ in pairs),
                        min(b for _, b in pairs), max(b for _, b in pairs))
        GAP[where] = (m + f) - ((cM or 0) + (cF or 0))
        return (m, f, pM, pF, pT)
    stats = {"amb": 0, "diff": 0, "n": 0}
    RANGE, GAP, spread, reg_rng = {}, {}, {}, {}
    warn = []
    DEATH_IDS = [5660, 5661, 5662, 5666, 5667, 0, 10, 20]
    deaths, reg_res = {}, {}
    used_years = sorted({y for _, ys in PERIODI for y in ys})
    for r in range(1, 21):
        blk = 10000 + 100 * r
        codes, _ = hfa.areas(D, blk)
        nm = hfa.area_names(D, blk)
        assert len(nm) == len(codes), (blk, nm, codes)
        regp = {key(v["nome"]): c for c, v in PROV.items() if v["reg"] == r}
        idx = {}
        for ai, n in enumerate(nm[:-1]):
            k = ALIAS.get(key(n), key(n))
            if k in regp:
                if regp[k] in idx.values(): err.append(f"provincia {n} trovata due volte")
                idx[ai] = regp[k]
            elif r == 20 and n in ("Olbia-Tempio", "Ogliastra", "Medio-Campidano", "Carbonia-Iglesias"):
                continue          # the 2005-2016 Sardinian provinces: no counterpart on the 2017-2024 map
            else:
                err.append(f"provincia Istat senza confini: {n} (regione {r})")
        last = len(codes) - 1
        for y in used_years:
            v = hfa.values(D, blk, y, DEATH_IDS, len(codes))
            reg_res.setdefault(r, {})[y] = rebuild(v, last, f"{y} {nm[last]}")
            for ai, c in idx.items():
                if r == 20 and y < 2017:
                    continue      # Sassari, Nuoro, Oristano, Cagliari had other borders before 2017
                row = rebuild(v, ai, f"{y} {nm[ai]}")
                if row is not None:
                    deaths.setdefault(c, {})[y] = row; stats["n"] += 1
                    spread.setdefault(c, {})[y] = RANGE[f"{y} {nm[ai]}"]
                    stats["amb"] += RANGE[f"{y} {nm[ai]}"][0] != RANGE[f"{y} {nm[ai]}"][1] or RANGE[f"{y} {nm[ai]}"][2] != RANGE[f"{y} {nm[ai]}"][3]
                    stats["diff"] += row[0] + row[1] != (v[5666][ai] or 0) + (v[5667][ai] or 0)
            reg_rng.setdefault(r, {})[y] = RANGE.get(f"{y} {nm[last]}")
    # Sud Sardegna from 2017: Sardinia minus the other four (Istat gives no row for it)
    SUD = [c for c, v in PROV.items() if key(v["nome"]) == "SUDSARDEGNA"][0]
    four = [c for c, v in PROV.items() if v["reg"] == 20 and c != SUD]
    for y in used_years:
        if y < 2019: continue
        tot = reg_res[20][y]
        parts = [deaths[c][y] for c in four]
        row = tuple(tot[k] - sum(p[k] for p in parts) for k in range(5))
        if not 250000 < row[4] < 420000 or min(row[:2]) < 0:
            err.append(f"Sud Sardegna {y}: differenza implausibile {row}")
        deaths.setdefault(SUD, {})[y] = row
        rr, ps = reg_rng[20][y], [spread[c][y] for c in four]
        spread.setdefault(SUD, {})[y] = (rr[0] - sum(p[1] for p in ps), rr[1] - sum(p[0] for p in ps), rr[2] - sum(p[3] for p in ps),
                                         rr[3] - sum(p[2] for p in ps), rr[4] - sum(p[5] for p in ps), rr[5] - sum(p[4] for p in ps))
    missing = [PROV[c]["nome"] for c in PROV if 2023 not in deaths.get(c, {})]
    if missing: err.append("province senza dati 2023: " + ", ".join(missing))
    # the provinces of each region must give the region's own rates (and population)
    for r in range(1, 21):
        for y in used_years:
            if r == 20 and y < 2019: continue
            miss = [PROV[c]["nome"] for c in PROV if PROV[c]["reg"] == r and y not in deaths.get(c, {})]
            if miss:
                err.append(f"{y} regione {r}: province senza decessi ricostruiti: {miss}"); continue
            ps = [deaths[c][y] for c in PROV if PROV[c]["reg"] == r]
            t = reg_res[r][y]
            if t is None:
                err.append(f"{y} regione {r}: tassi regionali mancanti"); continue
            sm = [sum(p[k] for p in ps) for k in range(5)]
            if abs(sm[4] - t[4]) > max(2, t[4] * 1e-4):
                err.append(f"{y} regione {r}: popolazione delle province {sm[4]} contro {t[4]}")
            v = hfa.values(D, 10000 + 100 * r, y, DEATH_IDS, len(hfa.areas(D, 10000 + 100 * r)[0]))
            last = len(hfa.areas(D, 10000 + 100 * r)[0]) - 1
            for k, rid, pk in ((0, 5661, 2), (1, 5662, 3)):
                if not fits(sm[k], t[pk], v[rid][last]):
                    near = any(fits(sm[k] + d, t[pk], v[rid][last]) for d in (-1, 1))
                    (warn if near else err).append(f"{y} regione {r} {'MF'[k]}: le province ricostruite ({sm[k]} decessi) non danno il tasso regionale {v[rid][last]}"
                                                   + (" (scarto di un decesso)" if near else ""))
    if err:
        print("\n".join(err)); sys.exit(f"{len(err)} controlli non superati sui decessi: niente è stato scritto")
    for w_ in warn: print("avviso:", w_)
    print(f"decessi per residenza ricostruiti: {stats['n']} province-anno, {stats['amb']} con più soluzioni, "
          f"{stats['diff']} diversi dal conteggio per luogo del decesso")
    gaps = sorted(((abs(g), w, g) for w, g in GAP.items() if not w.split(" ", 1)[1].isupper()), reverse=True)[:8]
    print("scarti maggiori, ricostruiti meno per luogo:", [(w, g) for _, w, g in gaps])
    print("Italia, residenti ricostruiti contro decessi per luogo:", {y: (sum(deaths[c][y][0] + deaths[c][y][1] for c in deaths if y in deaths[c]),
          int(hfa.values(D, 10000, y, [5666, 5667], 29)[5666][IT] + hfa.values(D, 10000, y, [5666, 5667], 29)[5667][IT])) for y in used_years})

    # national series (chart): deaths that happened in Italy, the count by place of death
    IT = 28
    nat_rows = {}
    for y in DEATH_YEARS:
        nat = hfa.values(D, 10000, y, [5666, 5667, 0, 10, 20], 29)
        nat_rows[y] = tuple(nat[i][IT] for i in (5666, 5667, 10, 20, 0))

    def pool(rows, years, s):
        ys = [y for y in years if y in rows and rows[y] is not None]
        if len(ys) != len(years): return None
        n = sum(rows[y][0] + rows[y][1] if s == "T" else rows[y][0 if s == "M" else 1] for y in ys)
        pop = sum(rows[y][4 if s == "T" else 2 if s == "M" else 3] for y in ys)
        out = {"v": round(n / pop * 1e6, 1), "n": int(round(n)), "pop": int(round(pop / len(ys)))}
        return out
    def with_range(o, c, years, s):
        # the lowest and highest five-year count the published rates allow, where they differ from the chosen one
        if o is None or c not in spread: return o
        k = {"T": (0, 1), "M": (2, 3), "F": (4, 5)}[s]
        lo, hi = sum(spread[c][y][k[0]] for y in years), sum(spread[c][y][k[1]] for y in years)
        if (lo, hi) != (o["n"], o["n"]): o["nmin"], o["nmax"] = lo, hi
        return o

    def total(codes, y):
        rows = [deaths[c][y] for c in codes if y in deaths.get(c, {})]
        return tuple(sum(p[k] for p in rows) for k in range(5)) if len(rows) == len(codes) else None
    morti = {s: {} for s in "TMF"}
    morti_reg = {s: {} for s in "TMF"}
    morti_it = {s: {} for s in "TMF"}
    REGKEY = lambda c: "21" if c == "021" else "22" if c == "022" else str(PROV[c]["reg"]).zfill(2)
    reg_keys = sorted({REGKEY(c) for c in PROV})
    for per, years in PERIODI:
        for s in "TMF":
            morti[s][per] = {c: with_range(pool(deaths.get(c, {}), years, s), c, years, s) for c in sorted(PROV)}
            morti_reg[s][per] = {k: pool({y: total([c for c in PROV if REGKEY(c) == k], y) for y in years}, years, s) for k in reg_keys}
            # Italy: the provinces' residents summed; they must give Italy's own published rates
            it_rows = {}
            for y in years:
                rows = [deaths[c][y] for c in PROV if y in deaths.get(c, {})]
                it_rows[y] = tuple(sum(p[k] for p in rows) for k in range(5))
                if abs(it_rows[y][4] - nat_rows[y][4]) > max(5, nat_rows[y][4] * 1e-4):
                    err.append(f"{y}: la popolazione sommata {it_rows[y][4]} non torna con l'Italia {nat_rows[y][4]}")
                if s == "T":
                    nv = hfa.values(D, 10000, y, [5660, 5661, 5662], 29)
                    for k, rid, pk in ((0, 5661, 2), (1, 5662, 3), (None, 5660, 4)):
                        d = it_rows[y][0] + it_rows[y][1] if k is None else it_rows[y][k]
                        if not any(fits(d + e, it_rows[y][pk], nv[rid][IT]) for e in (-1, 0, 1)):
                            err.append(f"{y} Italia: {d} decessi ricostruiti non danno il tasso {nv[rid][IT]}")
            morti_it[s][per] = pool(it_rows, years, s)
    if any(v is None for v in morti["T"]["2019-2023"].values()):
        err.append("2019-2023: province senza dato")

    # ── hospital discharges, regions + autonomous provinces ──
    ricoveri = {s: {} for s in "TMF"}
    ric_it = {s: {} for s in "TMF"}
    for y in RIC_YEARS:
        v = hfa.values(D, 10000, y, [5630, 5631, 5632, 5636, 5637, 0, 10, 20], 29)
        t = hfa.values(D, 10400, y, [5630, 5631, 5632, 5636, 5637, 0, 10, 20], 3)
        areas = [(str(r).zfill(2), v, r - 1) for r in REG] + [("21", t, 0), ("22", t, 1), ("IT", v, IT)]
        for k, src, i in areas:
            for s_, rate in (("T", 5630), ("M", 5631), ("F", 5632)):
                if src[rate][i] is None:
                    err.append(f"ricoveri {y} {k} {s_}: manca il tasso"); continue
                rec = {"v": round(src[rate][i] * 10, 1)}          # per 10.000 -> per 100.000
                if k == "IT":
                    # the counts are by place of discharge, the rates by residence: for Italy they must be close
                    n = src[5636][i] + src[5637][i] if s_ == "T" else src[5636 if s_ == "M" else 5637][i]
                    p = src[{"T": 0, "M": 10, "F": 20}[s_]][i]
                    if abs(n / p * 1e5 - rec["v"]) > 0.12 * rec["v"]:
                        err.append(f"ricoveri {y} Italia {s_}: tasso {rec['v']} contro dimissioni/popolazione {n / p * 1e5:.1f}")
                    rec["n"] = int(round(n))
                    ric_it[s_][str(y)] = rec
                else:
                    ricoveri[s_].setdefault(str(y), {})[k] = rec

    # ── ISTAT 2025 survey tables ──
    import xlrd
    book = xlrd.open_workbook(fetch("tavole", a.cache))
    def regrows(sheet):
        out = {}
        for i in range(sheet.nrows):
            lab = str(sheet.cell_value(i, 0)).strip()
            k = key(lab)
            hit = None
            for r, n in REG.items():
                if key(n) == k or (r == 2 and k.startswith("VALLEDAOSTA")): hit = str(r).zfill(2)
            if k.startswith("BOLZANO"): hit = "21"
            if k == "TRENTO": hit = "22"
            if k == "ITALIA": hit = "IT"
            if hit and hit not in out: out[hit] = sheet.row_values(i)
        return out
    t13a = regrows(book.sheet_by_name("tavola13a"))
    t13 = regrows(book.sheet_by_name("tavola13"))
    want = [str(r).zfill(2) for r in REG] + ["21", "22", "IT"]
    for nm, t in (("13a", t13a), ("13", t13)):
        miss = [k for k in want if k not in t]
        if miss: err.append(f"tavola {nm}: mancano {miss}")
    h13 = book.sheet_by_name("tavola13")
    if "Binge" not in str(h13.cell_value(4, 9)) or "eccedentario" not in str(h13.cell_value(4, 5)) or "rischio" not in str(h13.cell_value(3, 3)):
        err.append("tavola 13: le colonne non sono quelle attese")
    rischio = {k: t13a[k][1] for k in want if k in t13a}
    rischio_grezzo = {k: t13[k][3] for k in want if k in t13}
    eccedentario = {k: t13[k][5] for k in want if k in t13}
    binge = {k: t13[k][9] for k in want if k in t13}
    # age and sex (tavola 12)
    t12 = book.sheet_by_name("tavola12")
    if "Binge" not in str(t12.cell_value(4, 9)) or "rischio" not in str(t12.cell_value(3, 3)):
        err.append("tavola 12: le colonne non sono quelle attese")
    CLASSI = ["11-15", "16-17", "18-24", "25-44", "45-64", "65-74", "75 e più"]
    eta = {"classi": CLASSI}
    sexblock = None
    for i in range(t12.nrows):
        lab = str(t12.cell_value(i, 0)).strip()
        if lab in ("MASCHI", "FEMMINE", "MASCHI E FEMMINE"):
            sexblock = {"MASCHI": "M", "FEMMINE": "F", "MASCHI E FEMMINE": "T"}[lab]; continue
        c = re.sub(r"\s*\(\*\)\s*|\s+$", "", lab).replace("16-17(*)", "16-17")
        c = re.sub(r"\(\*\)", "", c).strip()
        if sexblock and c in CLASSI:
            eta.setdefault("rischio_" + sexblock, [None] * len(CLASSI))[CLASSI.index(c)] = t12.cell_value(i, 3)
            b = t12.cell_value(i, 9)
            eta.setdefault("binge_" + sexblock, [None] * len(CLASSI))[CLASSI.index(c)] = b if isinstance(b, float) else None
        if sexblock and c == "Totale":
            eta.setdefault("totale_" + sexblock, t12.cell_value(i, 3))
    for k in ("rischio_M", "rischio_F", "rischio_T"):
        if None in eta.get(k, [None]): err.append(f"tavola 12: {k} incompleto {eta.get(k)}")

    if err:
        print("\n".join(err)); sys.exit(f"{len(err)} controlli non superati: niente è stato scritto")

    # ── write ──
    regname = lambda k: PA.get(k) or REG[int(k)]
    def pname(c):
        n = PROV[c]["nome"]
        return {"Valle d'Aosta/Vallée d'Aoste": "Aosta", "Bolzano/Bozen": "Bolzano"}.get(n, n)
    feats_p, feats_r = [], []
    for c, v in sorted(PROV.items()):
        g = simplify(v["geom"], 0.0025, 4, 4e-5)
        feats_p.append({"type": "Feature", "id": int(c), "properties": {"k": c, "nome": pname(c), "sigla": v["sigla"],
                        "reg": "21" if c == "021" else "22" if c == "022" else str(v["reg"]).zfill(2)}, "geometry": g})
    for f in GR:
        r = f["properties"]["reg_istat_code_num"]
        if r == 4: continue
        feats_r.append({"type": "Feature", "id": r, "properties": {"k": str(r).zfill(2), "nome": REG[r]},
                        "geometry": simplify(f["geometry"], 0.0025, 4, 4e-5)})
    for k, c in (("21", "021"), ("22", "022")):
        feats_r.append({"type": "Feature", "id": int(k), "properties": {"k": k, "nome": PA[k]}, "geometry": simplify(PROV[c]["geom"], 0.0025, 4, 4e-5)})
    for name, feats in (("province.geojson", feats_p), ("regioni.geojson", feats_r)):
        for f in feats: f["properties"]["bbox"] = bbox(f["geometry"])
        with open(os.path.join(OUT, name), "w", encoding="utf-8") as fo:
            json.dump({"type": "FeatureCollection", "features": feats}, fo, ensure_ascii=False, separators=(",", ":"))

    prov_meta = {c: {"nome": pname(c), "sigla": PROV[c]["sigla"], "reg": "21" if c == "021" else "22" if c == "022" else str(PROV[c]["reg"]).zfill(2)} for c in sorted(PROV)}
    reg_meta = {k: regname(k) for k in [str(r).zfill(2) for r in REG] + ["21", "22"]}
    serie_morti = {"anni": list(DEATH_YEARS), "M": [int(nat_rows[y][0]) for y in DEATH_YEARS], "F": [int(nat_rows[y][1]) for y in DEATH_YEARS]}
    serie_ric = {"anni": list(RIC_YEARS), "M": [ric_it["M"][str(y)]["n"] for y in RIC_YEARS], "F": [ric_it["F"][str(y)]["n"] for y in RIC_YEARS],
                 "tasso_T": [ric_it["T"][str(y)]["v"] for y in RIC_YEARS]}
    dati = {
        "fonti": {"hfa": URL["hfa"], "hfa_pagina": PAGES["hfa"], "lista": URL["lista"], "tavole": URL["tavole"], "tavole_pagina": PAGES["tavole"]},
        "province": prov_meta, "regioni": reg_meta,
        "morti": {"periodi": [p for p, _ in PERIODI], "province": morti, "regioni": morti_reg, "italia": morti_it},
        "ricoveri": {"anni": [str(y) for y in RIC_YEARS], "regioni": ricoveri, "italia": ric_it},
        "consumo": {"anno": "2025", "rischio": rischio, "rischio_grezzo": rischio_grezzo, "eccedentario": eccedentario, "binge": binge},
        "eta": eta, "serie_morti": serie_morti, "serie_ricoveri": serie_ric,
    }
    with open(os.path.join(OUT, "dati.json"), "w", encoding="utf-8") as fo:
        json.dump(dati, fo, ensure_ascii=False, separators=(",", ":"))

    # CSV for download
    with open(os.path.join(OUT, "morti_province.csv"), "w", newline="", encoding="utf-8") as fo:
        w = csv.writer(fo)
        w.writerow(["codice_istat", "provincia", "regione", "periodo", "sesso", "decessi_residenti_ricostruiti", "decessi_minimo_possibile",
                    "decessi_massimo_possibile", "popolazione_media", "morti_annue_per_milione"])
        for per, _ in PERIODI:
            for s in "TMF":
                for c in sorted(PROV):
                    x = morti[s][per][c]
                    w.writerow([c, pname(c), reg_meta[prov_meta[c]["reg"]] if prov_meta[c]["reg"] in reg_meta else "", per, s,
                                x and x["n"], x and x.get("nmin", x["n"]), x and x.get("nmax", x["n"]), x and x["pop"], x and x["v"]])
    with open(os.path.join(OUT, "morti_italia_anni.csv"), "w", newline="", encoding="utf-8") as fo:
        w = csv.writer(fo); w.writerow(["anno", "decessi_maschi_in_italia", "decessi_femmine_in_italia", "popolazione"])
        for y in DEATH_YEARS: w.writerow([y, int(nat_rows[y][0]), int(nat_rows[y][1]), int(nat_rows[y][4])])
    with open(os.path.join(OUT, "ricoveri_regioni.csv"), "w", newline="", encoding="utf-8") as fo:
        w = csv.writer(fo); w.writerow(["anno", "codice", "regione", "sesso", "dimissioni_per_100000_residenti"])
        for y in RIC_YEARS:
            for s in "TMF":
                for k in reg_meta:
                    x = ricoveri[s][str(y)][k]; w.writerow([y, k, reg_meta[k], s, x["v"]])
                x = ric_it[s][str(y)]; w.writerow([y, "IT", "Italia", s, x["v"]])
    with open(os.path.join(OUT, "consumo_regioni_2025.csv"), "w", newline="", encoding="utf-8") as fo:
        w = csv.writer(fo); w.writerow(["codice", "regione", "almeno_un_comportamento_a_rischio_std", "almeno_un_comportamento_a_rischio", "consumo_abituale_eccedentario", "binge_drinking"])
        for k in list(reg_meta) + ["IT"]:
            w.writerow([k, reg_meta.get(k, "Italia"), rischio[k], rischio_grezzo[k], eccedentario[k], binge[k]])

    # summary
    it = morti_it["T"]["2019-2023"]
    print(f"morti 2019-2023: {it['n']} in Italia, {it['v']} all'anno per milione; province {sum(1 for v in morti['T']['2019-2023'].values() if v)}")
    vals = sorted(v["n"] for v in morti["T"]["2019-2023"].values())
    print("decessi per provincia in 5 anni: mediana", vals[len(vals) // 2], "min", vals[:3], "max", vals[-3:])
    print("ricoveri 2024 Italia:", ric_it["T"]["2024"], " consumo a rischio Italia 2025:", rischio["IT"])
    for n in ("dati.json", "province.geojson", "regioni.geojson"):
        print(n, os.path.getsize(os.path.join(OUT, n)) // 1024, "KB")


if __name__ == "__main__":
    main()
