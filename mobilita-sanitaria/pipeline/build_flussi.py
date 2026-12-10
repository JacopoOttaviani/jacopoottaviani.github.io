"""Mobilità sanitaria: i flussi dei pazienti da ogni azienda sanitaria di residenza agli ospedali, dal Programma
Nazionale Esiti di Agenas (https://pne.agenas.it), un indicatore di volume alla volta. Prototipo, 2026-12-10.

Il PNE pubblica, per ogni indicatore e ogni area di residenza (le 119 aree dei suoi confini, quasi tutte ASL),
gli ospedali principali in cui i residenti sono stati ricoverati, con il numero di ricoveri e la quota sul totale,
e due resti senza nome: «altri ospedali della regione» e «altri ospedali fuori regione». Lo script legge gli stessi
endpoint che usa il sito pne.agenas.it (non documentati), colloca ogni ospedale nel centroide del suo Comune (confini
Istat via openpolis/geojson-italy) e scrive ../data/flussi_<codice>.json.

Si ferma senza scrivere se: l'edizione o l'indicatore cambiano; in un'area le righe non sommano ai ricoveri dei
residenti, o le righe dentro e fuori regione ai ricoverati dentro e fuori; un ospedale non ha Comune o il Comune non
si trova; un'area non è nei confini; il volume dell'ospedale nelle righe non coincide con quello dell'ultimo anno
della serie (è così che si sa a quale anno si riferiscono i flussi).

    python3 build_flussi.py               # tumore della mammella (107)
    python3 build_flussi.py --indicatore 103
"""
import argparse, json, math, os, re, sys, unicodedata, urllib.request
from collections import Counter, defaultdict
from datetime import date

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.normpath(os.path.join(HERE, "..", "data"))
UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36"
SITE = "https://pne.agenas.it"
API = SITE + "/pne"
EDIZIONE = "2026"
COMUNI_URL = "https://raw.githubusercontent.com/openpolis/geojson-italy/master/geojson/limits_IT_municipalities.geojson"
ASL_GEO = os.path.normpath(os.path.join(HERE, "..", "data", "asl.geojson"))
ITALIA = "000001"
NON_CODIFICATA = "Area Territoriale Non Codificata"
# PNE's region codes (the ministry's, three digits) to Istat's, with 21 and 22 for Bolzano and Trento, as in the alcol map
REG = {"010": "01", "020": "02", "030": "03", "041": "21", "042": "22", "050": "05", "060": "06", "070": "07", "080": "08",
       "090": "09", "100": "10", "110": "11", "120": "12", "130": "13", "140": "14", "150": "15", "160": "16", "170": "17",
       "180": "18", "190": "19", "200": "20"}
NOMI_ASL = {"041201": "Azienda sanitaria di Bolzano", "170201": "ASP Potenza", "170202": "ASM Matera",
            "106000": "Provincia del Medio Campidano", "105000": "Provincia dell'Ogliastra"}
# Comuni whose PNE name differs from Istat's
ALIAS = {"Negrar": "Negrar di Valpolicella", "Popoli": "Popoli Terme"}


def get(url, cache, name, accept="application/json"):
    path = os.path.join(cache, name)
    if not os.path.exists(path):
        print("scarico", url)
        req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": accept})
        with urllib.request.urlopen(req, timeout=300) as r, open(path + ".part", "wb") as f:
            f.write(r.read())
        os.replace(path + ".part", path)
    with open(path, encoding="utf-8") as f:
        d = json.load(f)
    return d["content"] if isinstance(d, dict) and "content" in d else d


def key(s):
    s = unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode().upper()
    return "".join(c for c in s if c.isalpha())


def titolo(s):
    """PNE names come in Title Case with odd capitals: tidy the common words."""
    s = re.sub(r"\s+", " ", s).strip().replace("Citta'", "Città")
    s = re.sub(r"\b(Di|Della|Del|Dei|Delle|E|In|Per|Con|Da|Dell)\b", lambda m: m.group(1).lower(), s)
    s = re.sub(r"\b(Irccs|Asl|Ao|Aou|Ausl|Asp|Ats|Ulss|Inrca|Ismett|Idi|Ieo|Iov|Ifo|Cto|Cro)\b", lambda m: m.group(1).upper(), s)
    s = re.sub(r"'([a-z])", lambda m: "'" + m.group(1).upper(), s)
    s = re.sub(r"([aeiou])'(?=\s|$|-|,)", lambda m: "àèìòù"["aeiou".index(m.group(1))], s)   # Forli' → Forlì
    s = re.sub(r"^Ats ", "ATS ", s)
    return s[0].upper() + s[1:]


def nome_asl(code, descr):
    if code in NOMI_ASL:
        return NOMI_ASL[code]
    s = titolo(descr)
    s = re.sub(r"^Ausl ", "AUSL ", s).replace("Azienda Usl ", "AUSL ")
    s = re.sub(r"^Azienda ULSS N\. ", "ULSS ", s, flags=re.I).replace("AUSL Umbria N. ", "AUSL Umbria ")
    s = re.sub(r"^(A\.S\.P\.|Asp|ASP)( di)? ", "ASP ", s)
    s = re.sub(r"^(ASL|Asl) ([A-Za-z]{1,3}\d?)$", lambda m: "ASL " + m.group(2).upper(), s)
    return s


def ring_centroid(ring):
    a = cx = cy = 0.0
    for (x0, y0), (x1, y1) in zip(ring, ring[1:]):
        c = x0 * y1 - x1 * y0
        a += c; cx += (x0 + x1) * c; cy += (y0 + y1) * c
    if abs(a) < 1e-12:
        xs = [p[0] for p in ring]; ys = [p[1] for p in ring]
        return (sum(xs) / len(xs), sum(ys) / len(ys)), 0.0
    return (cx / (3 * a), cy / (3 * a)), abs(a) / 2


def inside(pt, ring):
    x, y = pt; ins = False
    for (x0, y0), (x1, y1) in zip(ring, ring[1:]):
        if (y0 > y) != (y1 > y) and x < (x1 - x0) * (y - y0) / (y1 - y0) + x0:
            ins = not ins
    return ins


def label_point(geom):
    """The centroid of the largest polygon; if it falls outside (a crescent, a coast), the inner point of a scanline."""
    polys = geom["coordinates"] if geom["type"] == "MultiPolygon" else [geom["coordinates"]]
    best = max(polys, key=lambda p: ring_centroid(p[0])[1])
    (cx, cy), _ = ring_centroid(best[0])
    if inside((cx, cy), best[0]):
        return cx, cy
    xs = []
    ring = best[0]
    for (x0, y0), (x1, y1) in zip(ring, ring[1:]):
        if (y0 > cy) != (y1 > cy):
            xs.append((x1 - x0) * (cy - y0) / (y1 - y0) + x0)
    xs.sort()
    seg = max(((xs[i], xs[i + 1]) for i in range(0, len(xs) - 1, 2)), key=lambda s: s[1] - s[0])
    return (seg[0] + seg[1]) / 2, cy


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--indicatore", type=int, default=107)
    ap.add_argument("--cache", default=os.path.join(HERE, "cache"))
    a = ap.parse_args()
    os.makedirs(a.cache, exist_ok=True)
    err = []

    ed = [e for e in get(API + "/edizioni?unpaged=true", a.cache, "edizioni.json") if e.get("stato") == "IN_CORSO"]
    if len(ed) != 1 or ed[0]["descr"] != EDIZIONE:
        sys.exit(f"edizione in corso: {[e['descr'] for e in ed]}, attesa {EDIZIONE}")
    E = ed[0]["id"]
    q = f"edizione={E}&unpaged=true"
    ind = [i for i in get(f"{API}/indicatori?{q}", a.cache, "indicatori.json") if i.get("codice") == a.indicatore]
    if len(ind) != 1:
        sys.exit(f"indicatore {a.indicatore}: {len(ind)} trovati")
    I, NOME_IND = ind[0]["id"], ind[0]["descr"].strip()
    vt = {t["codice"]: t["id"] for t in get(API + "/valori-types?unpaged=true", a.cache, "valori-types.json")}
    asl = {x["id"]: x for x in get(f"{API}/asl?{q}", a.cache, "asl.json")}
    regioni = {x["id"]: x for x in get(f"{API}/regioni?{q}", a.cache, "regioni.json")}
    strutture = {x["id"]: x for x in get(f"{API}/strutture?{q}", a.cache, "strutture.json")}
    tipi_str = {x["id"]: x["descr"] for x in get(API + "/strutture-types?unpaged=true", a.cache, "strutture-types.json")}
    comuni = {x["id"]: x for x in get(f"{API}/comuni?{q}", a.cache, "comuni.json")}
    province = {x["id"]: x for x in get(f"{API}/province?{q}", a.cache, "province.json")}

    def valori(tipo):
        return get(f"{API}/valori/by?{q}&indicatore={I}&type={vt[tipo]}", a.cache, f"{a.indicatore}_{tipo.lower()}.json")
    tot_asl = valori("OSPEDALIERA_FLUSSI_STRU1")
    righe = valori("OSPEDALIERA_FLUSSI_STRU2")
    tot_reg = valori("OSPEDALIERA_FLUSSI_STRU1_REG")
    righe_reg = valori("OSPEDALIERA_FLUSSI_STRU2_REG")
    volumi = valori("OSPEDALIERA_STRU_TREND_TIPO_5")

    # ── Comuni: Istat boundaries (openpolis) → a point for each ──
    geo_com = get(COMUNI_URL, a.cache, "limits_IT_municipalities.geojson", accept="*/*")
    feats = geo_com["features"] if isinstance(geo_com, dict) else geo_com
    by_name, by_bare = {}, {}
    for f in feats:
        p = f["properties"]
        for n in {p["name"], p["name"].split("/")[0]}:   # bilingual names: "Bolzano/Bozen"
            by_name.setdefault((key(n), p["prov_acr"]), f)
            by_bare.setdefault(key(n), []).append(f)

    def punto_comune(cid):
        c = comuni.get(cid)
        if not c:
            return None, None
        sig = province[c["provincia"]["id"]]["sigla"]
        nome = ALIAS.get(c["descr"], c["descr"])
        f = by_name.get((key(nome), sig))
        if not f and len(by_bare.get(key(nome), [])) == 1:   # Sardinia's provinces changed: the name alone, if unique
            f = by_bare[key(nome)][0]
        if not f:
            return c["descr"], None
        return f["properties"]["name"], (f["properties"]["prov_acr"], label_point(f["geometry"]))

    # ── volumes by hospital and year: the series, whose last year must match the volume quoted in the flows ──
    serie = {}
    for v in volumi:
        if not v.get("struttura"):
            continue
        serie[v["struttura"]["id"]] = {r["anno"]: int(r["n"]) for r in v["valore"] if r.get("n") not in (None, "")}
    anni = sorted({y for s in serie.values() for y in s})
    ULTIMO = anni[-1]

    # ── areas: totals ──
    def asl_code(v): return asl[v["asl"]["id"]]["codice"]
    T = {}
    for v in tot_asl:
        r = v["valore"][0] if isinstance(v["valore"], list) else v["valore"]
        T[asl_code(v)] = {k: int(r[k]) for k in ("ric_residenti", "ricoveri_regione", "ricoveri_mob")}
    aree_geo = {f["properties"]["k"]: f["properties"] for f in json.load(open(ASL_GEO, encoding="utf-8"))["features"]}

    # ── flows ──
    osp, aree, unmatched, vol_mismatch = {}, {}, set(), []
    for v in righe:
        code = asl_code(v)
        descr = asl[v["asl"]["id"]]["descr"]
        if code == ITALIA:
            continue
        r = v["valore"]
        n, tipo = int(r["n"]), r["tipo"]
        a_ = aree.setdefault(code, {"k": code, "descr": descr, "f": [], "altri_in": 0, "altri_out": 0})
        if not v.get("struttura"):
            a_["altri_in" if tipo == "1" else "altri_out"] += n
            continue
        s = strutture[v["struttura"]["id"]]
        sc = s["codice"]
        if sc not in osp:
            nome_c, pt = punto_comune((s.get("comune") or {}).get("id"))
            if not pt:
                unmatched.add(f"{sc} {s['descr']} — comune {nome_c}")
                continue
            sig, (lon, lat) = pt
            ser = serie.get(s["id"], {})
            osp[sc] = {"c": sc, "nome": titolo(s["descr"]), "comune": nome_c, "sigla": sig,
                       "reg": REG.get(sc[:3]), "tipo": tipi_str.get((s.get("type") or {}).get("id"), ""),
                       "lon": round(lon, 4), "lat": round(lat, 4), "vol": ser.get(ULTIMO, 0),
                       "serie": [ser.get(y) for y in anni]}
            if osp[sc]["reg"] is None:
                err.append(f"ospedale {sc}: regione {sc[:3]} sconosciuta")
        if r.get("perc_adj") not in (None, "") and int(float(r["perc_adj"])) != osp[sc]["vol"]:
            vol_mismatch.append((sc, r["perc_adj"], osp[sc]["vol"]))
        a_["f"].append([sc, n, 1 if tipo == "2" else 0])

    # ── checks ──
    if unmatched:
        err.append(f"{len(unmatched)} ospedali senza Comune trovato: " + "; ".join(sorted(unmatched)[:8]))
    if vol_mismatch:
        err.append(f"{len(vol_mismatch)} righe con volume diverso dal {ULTIMO}: {vol_mismatch[:5]}")
    for code, a_ in aree.items():
        t = T.get(code)
        if not t:
            err.append(f"area {code}: manca il totale"); continue
        n_in = a_["altri_in"] + sum(f[1] for f in a_["f"] if not f[2])
        n_out = a_["altri_out"] + sum(f[1] for f in a_["f"] if f[2])
        if n_in != t["ricoveri_regione"] or n_out != t["ricoveri_mob"] or n_in + n_out != t["ric_residenti"]:
            err.append(f"area {code}: righe {n_in}+{n_out}, totali {t}")
        if a_["descr"] != NON_CODIFICATA and code not in aree_geo:
            err.append(f"area {code} {a_['descr']} non è nei confini")
    for code, a_ in aree.items():   # the flows' destinations are in or out of the area's region, as the PNE says
        for sc, n, out in a_["f"]:
            reg_a = aree_geo.get(code, {}).get("reg")
            if reg_a and osp[sc]["reg"] and (osp[sc]["reg"] != reg_a) != bool(out):
                err.append(f"area {code} → {sc}: tipo {out} ma regioni {reg_a}/{osp[sc]['reg']}")
    # areas with no flows: for the rarer operations some areas have no residents' stays in the year (the page greys them)
    missing = sorted(k for k in aree_geo if k not in aree)
    if any(k in T and T[k]["ric_residenti"] for k in missing):
        err.append(f"aree con ricoveri ma senza flussi: {[k for k in missing if k in T and T[k]['ric_residenti']]}")
    if err:
        print("\n".join("ERRORE " + e for e in err))
        sys.exit(1)

    # ── output ──
    out_aree = []
    nc = None
    for code in sorted(aree):
        a_ = aree[code]; t = T[code]
        rec = {"k": code, "nome": nome_asl(code, a_["descr"]), "res": t["ric_residenti"], "in": t["ricoveri_regione"],
               "out": t["ricoveri_mob"], "altri_in": a_["altri_in"], "altri_out": a_["altri_out"],
               "f": sorted(a_["f"], key=lambda f: -f[1])}
        if a_["descr"] == NON_CODIFICATA:
            nc = rec
            continue
        g = aree_geo[code]
        rec["reg"] = g["reg"]
        out_aree.append(rec)
    # label points of the areas, from the same boundaries the page draws
    for f in json.load(open(ASL_GEO, encoding="utf-8"))["features"]:
        for rec in out_aree:
            if rec["k"] == f["properties"]["k"]:
                x, y = label_point(f["geometry"]); rec["lon"], rec["lat"] = round(x, 4), round(y, 4)
    italia = {"res": sum(r["res"] for r in out_aree), "in": sum(r["in"] for r in out_aree),
              "out": sum(r["out"] for r in out_aree)}
    italia["out_nominati"] = sum(f[1] for r in out_aree for f in r["f"] if f[2])
    italia["nominati"] = sum(f[1] for r in out_aree for f in r["f"])
    ospedali_attivi = [s for s, ser in serie.items() if ser.get(ULTIMO, 0) > 0 and strutture[s]["codice"] != "00000001"]
    italia["ospedali"] = len(ospedali_attivi)
    italia["ospedali_nei_flussi"] = len(osp)
    italia["aree_senza_ricoveri"] = missing
    # the smallest share of an area's residents that a named hospital has: the PNE's naming threshold, as seen in the data
    italia["soglia_aree"] = round(min(100 * f[1] / r["res"] for r in out_aree for f in r["f"] if r["res"]), 2)
    italia["ricoveri_ospedali"] = sum(serie[s][ULTIMO] for s in ospedali_attivi)
    regioni_out = []
    for v in tot_reg:
        r = v["valore"]; rc = regioni[v["regione"]["id"]]["codice"]
        if rc not in REG:
            continue
        num = lambda x: None if str(x).strip() == "." else int(x)
        x = {"k": REG[rc], "nome": regioni[v["regione"]["id"]]["descr"].strip(), "res": num(r["ric_residenti"]), "in": num(r["ricoveri_regione"]),
             "out": num(r["ricoveri_mob"]), "tot": num(r["ricoveri_all"]), "attivi": num(r["mob_attiva"])}
        # "." where there is nothing to count: no hospital of the region did the operation (no stays in the region, no
        # arrivals) or no resident had it. Residents' figures then come from the region's areas, and the checks below
        # hold them to the areas and to the arrivals; stays in the region with no number are none
        vuoti = [f for f in ("res", "in", "out", "tot", "attivi") if x[f] is None]
        if vuoti:
            mine = [a for a in out_aree if a["reg"] == x["k"]]
            for f in ("res", "in", "out"):
                if x[f] is None:
                    x[f] = sum(a[f] for a in mine)
            if x["tot"] is None:
                x["tot"] = 0
            if x["attivi"] is None:
                x["attivi"] = x["tot"] - x["in"]
            x["dedotti"] = vuoti
        if None in x.values():
            err.append(f"regione {x['k']}: valori mancanti {r}"); continue
        regioni_out.append(x)
    # ── regions: totals must agree with their areas, and arrivals with departures ──
    by_k = {r["k"]: r for r in regioni_out}
    for g, r in by_k.items():
        mine = [x for x in out_aree if x["reg"] == g]
        for f in ("res", "in", "out"):
            if sum(x[f] for x in mine) != r[f]:
                err.append(f"regione {g}: {f} delle aree {sum(x[f] for x in mine)}, della regione {r[f]}")
        if r["tot"] - r["in"] != r["attivi"]:
            err.append(f"regione {g}: ricoveri {r['tot']} - della regione {r['in']} != arrivi {r['attivi']}")
    arrivi_extra = sum(r["attivi"] for r in regioni_out) - sum(r["out"] for r in regioni_out)
    if not nc or arrivi_extra != nc["res"]:
        err.append(f"arrivi meno partenze = {arrivi_extra}, ricoveri senza residenza codificata = {nc and nc['res']}")

    # ── where the leavers go, region by region: lower bounds from the named hospitals ──
    # The PNE names, for each area and for each region, only the hospitals with at least 5% of the residents' stays.
    # For an (origin region, hospital) pair the regional row, when there is one, counts all the region's residents and
    # must be at least the sum of its areas' rows; otherwise the areas' rows are what we know. Never added together.
    da_aree = defaultdict(int)
    for x in out_aree:
        for sc, n, o in x["f"]:
            if o:
                da_aree[(x["reg"], sc)] += n
    da_reg, perc_min = {}, 100.0
    for v in righe_reg:
        rc = regioni[v["regione"]["id"]]["codice"]
        if rc not in REG or not v.get("struttura"):
            continue
        g, r = REG[rc], v["valore"]
        sc = strutture[v["struttura"]["id"]]["codice"]
        dg = REG.get(sc[:3])
        perc_min = min(perc_min, float(r["perc"]))
        if dg is None:
            err.append(f"riga regionale {g} → {sc}: regione dell'ospedale sconosciuta"); continue
        if (dg != g) != (r["tipo"] == "2"):
            err.append(f"riga regionale {g} → {sc}: tipo {r['tipo']} ma regioni {g}/{dg}")
        if r["tipo"] == "2":
            da_reg[(g, sc)] = int(r["n"])
    for key_, n in da_aree.items():
        if key_ in da_reg and da_reg[key_] < n:
            err.append(f"{key_}: riga regionale {da_reg[key_]} < somma delle aree {n}")
    coppie = {k: max(da_reg.get(k, 0), da_aree.get(k, 0)) for k in set(da_reg) | set(da_aree)}
    dest, orig = defaultdict(Counter), defaultdict(Counter)
    for (g, sc), n in coppie.items():
        dest[g][REG[sc[:3]]] += n
        orig[REG[sc[:3]]][g] += n
    for g, r in by_k.items():
        r["dest"] = sorted(dest[g].items(), key=lambda x: -x[1])
        r["orig"] = sorted(orig[g].items(), key=lambda x: -x[1])
        if sum(n for _, n in r["dest"]) > r["out"] or sum(n for _, n in r["orig"]) > r["attivi"]:
            err.append(f"regione {g}: destinazioni o provenienze nominate oltre il totale")
    italia["out_regione_nota"] = sum(coppie.values())

    # ── the same pairs grouped for the map: origin region → province of the hospital ──
    # Hospitals named only in the regional rows are not among the areas' destinations: they get a point here, from
    # their Comune, and stay out of the hospital layer and of its count.
    per_codice = {x["codice"]: x for x in strutture.values()}
    punti = {}
    for (g, sc) in coppie:
        if sc in punti:
            continue
        if sc in osp:
            o = osp[sc]; punti[sc] = (o["sigla"], o["lon"], o["lat"], o["comune"])
            continue
        x = per_codice.get(sc)
        nome_c, pt = punto_comune(((x or {}).get("comune") or {}).get("id"))
        if not pt:
            err.append(f"ospedale {sc} (solo nelle righe regionali): comune {nome_c} non trovato"); continue
        sig, (lon, lat) = pt
        punti[sc] = (sig, round(lon, 4), round(lat, 4), nome_c)
    nomi_prov = {x["sigla"]: x["descr"].strip() for x in province.values()}
    gruppi, peso = defaultdict(int), defaultdict(lambda: [0, 0.0, 0.0, Counter()])
    for (g, sc), n in coppie.items():
        if sc not in punti:
            continue
        sig, lon, lat, com = punti[sc]
        gruppi[(g, sig)] += n
        w = peso[sig]; w[0] += n; w[1] += n * lon; w[2] += n * lat; w[3][com] += n
    province_arrivo = {}
    for sig, (n, sx, sy, com) in peso.items():
        province_arrivo[sig] = {"nome": nomi_prov.get(sig) or com.most_common(1)[0][0], "reg": REG.get(next(sc for (g, sc) in coppie if punti.get(sc, ("",))[0] == sig)[:3]),
                                "lon": round(sx / n, 4), "lat": round(sy / n, 4), "n": n}
    flussi_reg = sorted(([g, sig, n] for (g, sig), n in gruppi.items()), key=lambda f: -f[2])
    if sum(f[2] for f in flussi_reg) != italia["out_regione_nota"]:
        err.append(f"flussi raggruppati {sum(f[2] for f in flussi_reg)} != {italia['out_regione_nota']}")
    for g, r in by_k.items():
        if sum(f[2] for f in flussi_reg if f[0] == g) != sum(n for _, n in r["dest"]):
            err.append(f"regione {g}: flussi raggruppati diversi dalle destinazioni note")
    for f in json.load(open(os.path.join(OUT, "regioni.geojson"), encoding="utf-8"))["features"]:
        r = by_k.get(f["properties"]["k"])
        if r:
            x, y = label_point(f["geometry"]); r["lon"], r["lat"] = round(x, 4), round(y, 4)
    if any("lon" not in r for r in regioni_out):
        err.append("regioni senza punto: " + ", ".join(r["k"] for r in regioni_out if "lon" not in r))
    italia["arrivi"] = sum(r["attivi"] for r in regioni_out)
    italia["soglia_regionale"] = perc_min
    if err:
        print("\n".join("ERRORE " + e for e in err))
        sys.exit(1)

    data = {
        "meta": {"indicatore": a.indicatore, "nome": NOME_IND, "edizione": EDIZIONE, "anno": ULTIMO, "anni": anni,
                 "letto": date.today().isoformat(), "fonte": f"{SITE}/ospedaliera/indicatori/{a.indicatore}",
                 "protocollo": f"{SITE}/assets/documentation/protocolli/pro_{a.indicatore}.pdf"},
        "italia": italia, "non_codificata": nc, "aree": out_aree, "regioni": sorted(regioni_out, key=lambda r: r["k"]),
        "ospedali": sorted(osp.values(), key=lambda o: -o["vol"]),
        "flussi_regioni": flussi_reg, "province_arrivo": province_arrivo,
    }
    os.makedirs(OUT, exist_ok=True)
    path = os.path.join(OUT, f"flussi_{a.indicatore}.json")
    with open(path, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, separators=(",", ":"))
    print(f"{path}: {len(out_aree)} aree, {len(osp)} ospedali, anno {ULTIMO}, {os.path.getsize(path)//1024} KB")
    print(f"Italia: {italia}")


if __name__ == "__main__":
    main()
