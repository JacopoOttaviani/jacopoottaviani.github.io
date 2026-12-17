#!/usr/bin/env python3
"""Costruisce i dati della vista «Mondo» della mappa «L'alcol in Italia» (jacopoottaviani.com/alcol/it/?vista=mondo).

Fonti, scaricate nella cartella di lavoro (--cache) se non ci sono già:
  - OMS, Global Health Observatory, API https://ghoapi.azureedge.net/api/:
      SA_0000001688  consumo totale di alcol pro capite (15 anni e più), litri di alcol puro, media di tre anni (registrato
                     più non registrato, corretto per il consumo dei turisti), con l'intervallo di incertezza; uomini e
                     donne insieme; con la media mondiale (GLOBAL) e quelle delle sei regioni dell'OMS. È l'indicatore
                     3.5.2 degli obiettivi di sviluppo sostenibile. Se l'ultimo anno ripete in ogni paese i valori
                     dell'anno prima (nel giugno 2026 il 2024 ripete il 2023), si usa l'anno prima, come per l'Europa.
      SA_0000001832  morti attribuibili all'alcol, tutte le cause, ogni 100.000 abitanti, standardizzate per età, 2019
      SA_0000001844  morti attribuibili all'alcol, tutte le cause, tutte le età (numero), 2019
      SA_0000001743  quota dei decessi attribuibile all'alcol, tutte le cause, tutte le età (%), 2019
      SA_0000001739  consumo episodico eccessivo (heavy episodic drinking): per cento delle persone di 15 anni e più che
                     hanno bevuto almeno 60 grammi di alcol puro in una sola occasione negli ultimi 30 giorni,
                     standardizzato per età; l'ultimo anno è il 2020
      DIMENSION/COUNTRY  i nomi inglesi dei paesi e la loro regione dell'OMS
    Gli indicatori del 2019 sono gli stessi della pagina dei costi (build_costi.py): l'Italia deve avere gli stessi numeri.
  - Confini: Eurostat GISCO, Countries 2024, scala 1:20 milioni, WGS84, semplificati.
    «Generalised dataset derived from EuroGeographics, Turkstat and UN-FAO GI data»: si citano EuroGeographics e UN-FAO,
    uso non commerciale (metadati GISCO, countries-2024-metadata.xml).

Scelte (scritte anche nella pagina, in «Fonti e dati»):
  - Sono stime nazionali: l'OMS non le dà per regione.
  - L'OMS non dà un valore mondiale dei morti ogni 100.000 abitanti né del consumo episodico eccessivo: la scheda e la
    classifica di questi due strati usano l'Italia come riferimento, come i ricoveri europei. Per i litri c'è la media
    mondiale dell'OMS.
  - Guadalupa, Guyana francese, Martinica e Riunione, che l'OMS stima a parte per i litri, nei confini GISCO sono parte
    della Francia: non sono sulla mappa. L'Antartide non è disegnata. Le aree contese dei confini GISCO restano grigie,
    senza nome e senza dati.

Controlli che fermano lo script (niente viene scritto):
  - ogni paese con un dato dell'OMS deve essere nei confini, tranne i quattro dipartimenti francesi;
  - l'ultimo anno deve coprire almeno 180 paesi per i litri e per il consumo episodico, 170 per i morti;
  - i litri dell'Italia devono essere quelli della vista «Europa» (data/europa.json), e i morti dell'Italia quelli della
    pagina dei costi (data/costi.json);
  - alcuni valori letti il 17 dicembre 2026 devono essere ancora quelli (se l'OMS rivede i dati, lo script si ferma:
    controllare i nuovi numeri e aggiornare VALORI_NOTI).

Il CSV mondo_oms_paesi.csv ha una riga per paese, indicatore, anno e sesso (T tutti, M uomini, F donne). Indicatori:
  litri               litri di alcol puro pro capite, 15 anni e più, media di tre anni (SA_0000001688)
  morti_ogni_100000   morti attribuibili all'alcol ogni 100.000 abitanti, standardizzate per età (SA_0000001832)
  morti               morti attribuibili all'alcol, numero (SA_0000001844)
  quota_decessi       quota dei decessi attribuibile all'alcol, per cento (SA_0000001743)
  consumo_episodico   per cento delle persone di 15 anni e più con almeno 60 grammi di alcol puro in un'occasione negli
                      ultimi 30 giorni, standardizzato per età (SA_0000001739)

Uso:  python3 build_world.py [--cache DIR]
Solo libreria standard (e le funzioni di geometria di build_data.py).
"""
import argparse, csv, json, os, sys, urllib.request

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from build_data import UA, simplify  # noqa: E402

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.normpath(os.path.join(HERE, "..", "data"))
GHO = "https://ghoapi.azureedge.net/api/"
URL = {
    "litri": GHO + "SA_0000001688",
    "morti_tasso": GHO + "SA_0000001832",
    "morti_n": GHO + "SA_0000001844",
    "morti_quota": GHO + "SA_0000001743",
    "hed": GHO + "SA_0000001739",
    "paesi": GHO + "DIMENSION/COUNTRY/DimensionValues",
    "confini": "https://gisco-services.ec.europa.eu/distribution/v2/countries/geojson/CNTR_RG_20M_2024_4326.geojson",
}
# nei confini GISCO sono parte della Francia
FUORI = {"GLP": "Guadalupa", "GUF": "Guyana francese", "MTQ": "Martinica", "REU": "Riunione"}
REGIONI_OMS = ["AFR", "AMR", "EMR", "EUR", "SEAR", "WPR"]
SESSI = {"SEX_BTSX": "T", "SEX_MLE": "M", "SEX_FMLE": "F"}
# (strato, paese o area, anno, sesso) -> valore, come letti il 17 dicembre 2026
VALORI_NOTI = [
    ("litri", "GLOBAL", 2023, "T", 4.86), ("litri", "ITA", 2023, "T", 8.44), ("litri", "FRA", 2023, "T", 11.19),
    ("morti", "ITA", 2019, "T", 12.92), ("morti", "BLR", 2019, "T", 164.34), ("morti", "KWT", 2019, "T", 1.02),
    ("hed", "ITA", 2020, "T", 30.01), ("hed", "LUX", 2020, "T", 48.05),
]


def fetch(name, cache):
    path = os.path.join(cache, name + ".json")
    if not os.path.exists(path):
        print("scarico", URL[name])
        req = urllib.request.Request(URL[name], headers={"User-Agent": UA})
        with urllib.request.urlopen(req, timeout=300) as r, open(path + ".part", "wb") as f:
            f.write(r.read())
        os.replace(path + ".part", path)
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def r2(x):
    return None if x is None else round(x, 2)


def ultimo_anno(rows):
    """L'ultimo anno con stime nuove, e gli anni dopo che ripetono in ogni paese l'anno prima."""
    by = {}
    for r in rows: by.setdefault(r["TimeDim"], {})[(r["SpatialDim"], r.get("Dim1"), r.get("Dim2"))] = r["NumericValue"]
    y, copia = max(by), []
    while y - 1 in by and all(abs(v - by[y - 1].get(k, -1)) < 1e-9 for k, v in by[y].items()):
        copia.append(y); y -= 1
    return y, sorted(copia)


def semplifica(g):
    """La geometria semplificata; un'isola troppo piccola per la soglia d'area resta comunque, con la soglia a zero."""
    try:
        return simplify(g, 0.04, 2, 1e-2)
    except IndexError:
        return simplify(g, 0.005, 3, 0)


def bbox_mondo(geom):
    """Il riquadro di un paese: se attraversa l'antimeridiano (Russia, Figi, Kiribati…), con le longitudini a ovest portate
    oltre 180, così che la mappa inquadri il paese e non tutto il mondo."""
    polys = geom["coordinates"] if geom["type"] == "MultiPolygon" else [geom["coordinates"]]
    pts = [p for poly in polys for p in poly[0]]
    xs, ys = [p[0] for p in pts], [p[1] for p in pts]
    a = [min(xs), min(ys), max(xs), max(ys)]
    xs2 = [x + 360 if x < 0 else x for x in xs]
    b = [min(xs2), min(ys), max(xs2), max(ys)]
    return [round(v, 3) for v in (b if b[2] - b[0] < a[2] - a[0] - 1 else a)]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--cache", default=os.path.join(HERE, "cache", "mondo"))
    a = ap.parse_args()
    os.makedirs(a.cache, exist_ok=True)
    raw = {k: fetch(k, a.cache) for k in URL}
    err = []

    # ── confini: un elemento per paese, con il codice ISO a tre lettere come chiave ──
    oms_paesi = {r["Code"]: r for r in raw["paesi"]["value"]}
    feats = {}
    for f in raw["confini"]["features"]:
        p = f["properties"]
        if p["CNTR_ID"] == "AQ": continue
        feats[p["ISO3_CODE"]] = f

    # ── litri ──
    lr = [r for r in raw["litri"]["value"] if r.get("Dim1") == "SEX_BTSX" and r.get("NumericValue") is not None]
    LY, litri_copia = ultimo_anno(lr)
    if litri_copia: print(f"litri: {', '.join(map(str, litri_copia))} uguale all'anno prima in ogni paese e area, uso il {LY}")
    L_ANNI = sorted({r["TimeDim"] for r in lr if r["TimeDim"] <= LY})
    lit = {}
    for r in lr:
        if r["TimeDim"] > LY: continue
        lit.setdefault(r["SpatialDim"], {})[r["TimeDim"]] = r
    serie = lambda c: {k: [r2((lit[c].get(y) or {}).get(f)) for y in L_ANNI] for k, f in (("v", "NumericValue"), ("lo", "Low"), ("hi", "High"))}
    litri_paesi = {c: serie(c) for c, d in lit.items() if c in oms_paesi and any(r["SpatialDimType"] == "COUNTRY" for r in d.values())}
    litri_mondo = serie("GLOBAL")
    litri_reg = {c: serie(c) for c in REGIONI_OMS}

    # ── morti, 2019 ──
    tutte = lambda r: r.get("Dim2") in (None, "AGEGROUP_YEARSALL")
    morti = {}
    for r in raw["morti_tasso"]["value"]:
        if r["SpatialDimType"] != "COUNTRY" or not tutte(r) or r["NumericValue"] is None: continue
        morti.setdefault(r["SpatialDim"], {})[SESSI[r["Dim1"]]] = {"v": r2(r["NumericValue"]), "lo": r2(r["Low"]), "hi": r2(r["High"])}
    MY = {r["TimeDim"] for r in raw["morti_tasso"]["value"]}
    if MY != {2019}: err.append(f"morti: anni {sorted(MY)}, non solo il 2019 (aggiornare la pagina)")
    MY = 2019
    for r in raw["morti_n"]["value"]:
        if r["SpatialDimType"] == "COUNTRY" and r["NumericValue"] is not None and r["TimeDim"] == MY and r["SpatialDim"] in morti:
            morti[r["SpatialDim"]].setdefault("n", {})[SESSI[r["Dim1"]]] = round(r["NumericValue"])
    for r in raw["morti_quota"]["value"]:
        if r["SpatialDimType"] == "COUNTRY" and tutte(r) and r["Dim1"] == "SEX_BTSX" and r["NumericValue"] is not None and r["SpatialDim"] in morti:
            morti[r["SpatialDim"]]["quota"] = {"v": round(r["NumericValue"], 1), "lo": round(r["Low"], 1), "hi": round(r["High"], 1)}

    # ── consumo episodico eccessivo ──
    hr = [r for r in raw["hed"]["value"] if r["SpatialDimType"] == "COUNTRY" and r.get("NumericValue") is not None]
    HY, hed_copia = ultimo_anno(hr)
    if hed_copia: print(f"consumo episodico: {hed_copia} uguale all'anno prima, uso il {HY}")
    hed = {}
    for r in hr:
        if r["TimeDim"] == HY:
            hed.setdefault(r["SpatialDim"], {})[SESSI[r["Dim1"]]] = {"v": r2(r["NumericValue"]), "lo": r2(r["Low"]), "hi": r2(r["High"])}

    # ── controlli ──
    for lab, d in (("litri", litri_paesi), ("morti", morti), ("consumo episodico", hed)):
        for c in d:
            if c not in feats and c not in FUORI: err.append(f"{lab}: {c} ({oms_paesi.get(c, {}).get('Title')}) non è nei confini")
            if c not in oms_paesi: err.append(f"{lab}: {c} non è tra i paesi dell'OMS")
    sulla = lambda d: [c for c in d if c in feats]
    nL = len([c for c in sulla(litri_paesi) if litri_paesi[c]["v"][-1] is not None])
    for lab, n, lo in (("litri " + str(LY), nL, 180), ("morti 2019", len(sulla(morti)), 170), ("consumo episodico " + str(HY), len(sulla(hed)), 180)):
        if n < lo: err.append(f"{lab}: solo {n} paesi sulla mappa (almeno {lo})")
    look = {"litri": lambda c, y, s: (litri_mondo if c == "GLOBAL" else litri_paesi[c])["v"][L_ANNI.index(y)],
            "morti": lambda c, y, s: morti[c][s]["v"], "hed": lambda c, y, s: hed[c][s]["v"] if y == HY else None}
    for lay, c, y, s, v in VALORI_NOTI:
        got = look[lay](c, y, s)
        if got != v: err.append(f"valore noto cambiato: {lay} {c} {y} {s} = {got}, non {v}")
    with open(os.path.join(OUT, "europa.json"), encoding="utf-8") as f:
        eu = json.load(f)["oms"]
    if eu["anno"] != LY or abs(eu["paesi"]["IT"]["v"] - litri_paesi["ITA"]["v"][-1]) > 1e-9:
        err.append(f"litri dell'Italia: Europa {eu['anno']} {eu['paesi']['IT']['v']}, Mondo {LY} {litri_paesi['ITA']['v'][-1]}")
    with open(os.path.join(OUT, "costi.json"), encoding="utf-8") as f:
        co = json.load(f)["oms"]["paesi"]["IT"]
    if co["morti"] != morti["ITA"]["n"]["T"] or co["tasso"] != round(morti["ITA"]["T"]["v"], 1) or co["quota"] != morti["ITA"]["quota"]["v"]:
        err.append(f"morti dell'Italia: costi {co}, Mondo {morti['ITA']}")
    if err:
        print("\n".join(err)); sys.exit(f"{len(err)} controlli non superati: niente è stato scritto")

    # ── scrive ──
    dati = set(litri_paesi) | set(morti) | set(hed)
    i2 = lambda p: {"EL": "GR", "UK": "GB"}.get(p["CNTR_ID"], p["CNTR_ID"])
    out_feats, paesi = [], {}
    for c, f in sorted(feats.items()):
        p = f["properties"]
        # interattivi i paesi e i territori dell'OMS, anche senza dati (la Groenlandia); le aree contese restano senza chiave
        # (nessuna proprietà «k»: un filtro della mappa sul valore vuoto non le prende)
        k = c if c in oms_paesi else ""
        g = semplifica(f["geometry"])
        props = {"k": k, "bbox": bbox_mondo(g)} if k else {"bbox": bbox_mondo(g)}
        out_feats.append({"type": "Feature", "id": len(out_feats), "properties": props, "geometry": g})
        if k: paesi[k] = {"i2": i2(p), "en": oms_paesi[k]["Title"], "reg": oms_paesi[k].get("ParentCode")}
    with open(os.path.join(OUT, "paesi.geojson"), "w", encoding="utf-8") as fo:
        json.dump({"type": "FeatureCollection", "features": out_feats}, fo, ensure_ascii=False, separators=(",", ":"))
    data_oms = {k: max(r.get("Date", "")[:10] for r in raw[k]["value"]) for k in ("litri", "morti_tasso", "morti_n", "morti_quota", "hed")}
    out = {
        "aggiornato": data_oms,
        "paesi": paesi,
        "litri": {"anni": L_ANNI, "anni_copia": litri_copia, "paesi": {c: v for c, v in litri_paesi.items() if c in feats},
                  "mondo": litri_mondo, "regioni": litri_reg},
        "morti": {"anno": MY, "paesi": {c: v for c, v in morti.items() if c in feats}},
        "hed": {"anno": HY, "paesi": {c: v for c, v in hed.items() if c in feats}},
        "fuori": sorted(FUORI),
    }
    with open(os.path.join(OUT, "mondo.json"), "w", encoding="utf-8") as fo:
        json.dump(out, fo, ensure_ascii=False, separators=(",", ":"))
    with open(os.path.join(OUT, "mondo_oms_paesi.csv"), "w", newline="", encoding="utf-8") as fo:
        w = csv.writer(fo)
        w.writerow(["codice_iso3", "paese_nome_oms", "regione_oms", "sulla_mappa", "indicatore", "codice_oms", "anno", "sesso", "valore", "minimo", "massimo"])
        for c in sorted(dati, key=lambda c: oms_paesi[c]["Title"]):
            base = [c, oms_paesi[c]["Title"], oms_paesi[c].get("ParentCode") or "", "no" if c in FUORI else "sì"]
            if c in litri_paesi:
                s = litri_paesi[c]
                for i, y in enumerate(L_ANNI):
                    if s["v"][i] is not None:
                        w.writerow(base + ["litri", "SA_0000001688", y, "T", s["v"][i], s["lo"][i], s["hi"][i]])
            for s, x in sorted((morti.get(c) or {}).items()):
                if s in "TMF": w.writerow(base + ["morti_ogni_100000", "SA_0000001832", MY, s, x["v"], x["lo"], x["hi"]])
            for s, n in sorted(((morti.get(c) or {}).get("n") or {}).items()):
                w.writerow(base + ["morti", "SA_0000001844", MY, s, n, "", ""])
            q = (morti.get(c) or {}).get("quota")
            if q: w.writerow(base + ["quota_decessi", "SA_0000001743", MY, "T", q["v"], q["lo"], q["hi"]])
            for s, x in sorted((hed.get(c) or {}).items()):
                w.writerow(base + ["consumo_episodico", "SA_0000001739", HY, s, x["v"], x["lo"], x["hi"]])
        for c in ["GLOBAL"] + REGIONI_OMS:
            s = litri_mondo if c == "GLOBAL" else litri_reg[c]
            for i, y in enumerate(L_ANNI):
                w.writerow([c, "Mondo" if c == "GLOBAL" else "", c if c != "GLOBAL" else "", "", "litri", "SA_0000001688", y, "T", s["v"][i], s["lo"][i], s["hi"][i]])

    print(f"litri {LY}: {nL} paesi sulla mappa; mondo {litri_mondo['v'][-1]}, Italia {litri_paesi['ITA']['v'][-1]}")
    print(f"morti {MY}: {len(sulla(morti))} paesi; Italia {morti['ITA']}")
    print(f"consumo episodico {HY}: {len(sulla(hed))} paesi; Italia {hed['ITA']}")
    print(f"confini: {len(out_feats)} aree, {len(paesi)} con chiave; senza chiave: {sorted(c for c in feats if c not in oms_paesi)}")
    print("paesi OMS senza confini:", sorted(c for c in dati if c not in feats))
    for n in ("mondo.json", "paesi.geojson", "mondo_oms_paesi.csv"):
        print(n, os.path.getsize(os.path.join(OUT, n)) // 1024, "KB")


if __name__ == "__main__":
    main()
