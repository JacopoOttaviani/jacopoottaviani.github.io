#!/usr/bin/env python3
"""Costruisce i dati della vista «Europa» della mappa «L'alcol in Italia» (jacopoottaviani.com/alcol/?vista=europa).

Fonti, scaricate nella cartella di lavoro (--cache) se non ci sono già:
  - Eurostat, API di diffusione (JSON-stat), https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/:
      hlth_rinpat2_reg  ricoveri (dimissioni di residenti, ricoveri ordinari) per diagnosi e regione NUTS 2 di residenza,
                        ogni 100.000 abitanti: K70, malattia alcolica del fegato, 2022-2024
      hlth_rinpat1_reg  gli stessi, in numero
      hlth_rinpat2      gli stessi per paese (per il valore nazionale di ogni paese)
      hlth_rinpat1      gli stessi per paese, in numero (per il controllo sull'Italia)
      hlth_cd_ysdr2     tasso standardizzato di mortalità per regione NUTS 2 di residenza, media di tre anni:
                        F10, disturbi psichici e comportamentali dovuti all'alcol
      hlth_cd_yro       decessi per regione NUTS 2 di residenza, media di tre anni (TOT_RESID: i residenti, morti in
                        patria o all'estero): F10
      hlth_cd_asdr2     lo stesso tasso, anno per anno: solo per leggere il segno «d» (definizione diversa) della Turchia
  - OMS, Global Health Observatory, indicatore SA_0000001688: consumo totale di alcol pro capite (15 anni e più), in
    litri di alcol puro, media di tre anni, con l'intervallo di incertezza (stime): https://ghoapi.azureedge.net/api/SA_0000001688
    Se l'ultimo anno ripete in ogni paese i valori dell'anno prima (nel giugno 2026 il 2024 ripete il 2023), si usa l'anno prima.
  - Confini: Eurostat GISCO, NUTS 2024, livello 2, scala 1:20 milioni, WGS84.
    © EuroGeographics per i confini amministrativi.

Scelte (scritte anche nella pagina, in «Fonti e dati»):
  - La regione NUTS 2 è il livello più fine dei dati europei sull'alcol: in Italia sono le 19 regioni e le due province
    autonome di Bolzano e Trento. Nessuna tabella Eurostat sull'alcol arriva alle province (NUTS 3).
  - Morti: la media di tre anni pubblicata da Eurostat (l'anno indicato e i due prima: «2023» è 2021-2023), perché in
    una regione i morti di un anno solo sono pochi. Tasso standardizzato per età sulla popolazione europea standard 2013.
    Sulla mappa solo l'ultimo periodo: prima del 2020-2022 Paesi Bassi e Portogallo usano codici NUTS di versioni
    precedenti, che non stanno sui confini del 2024. Gli anni prima restano nella serie dell'UE e di ogni paese.
    La Valle d'Aosta (ITC2) non ha un valore pubblicato dal 2018-2020: resta senza dato.
  - Ricoveri: K70, malattia alcolica del fegato, una malattia dovuta tutta all'alcol. Eurostat non dà un totale UE.
  - Turchia: esclusa. Nella serie annuale Eurostat segna i suoi tassi «definizione diversa»; non ha dati sui ricoveri.
  - I numeri non si confrontano con quelli Istat della vista «Italia»: definizioni, codici e calcoli sono diversi.

Controlli che fermano lo script (niente viene scritto):
  - ogni regione dei dati deve esistere nei confini NUTS 2024;
  - nei ricoveri, il paese della regione di residenza deve essere il paese che dà il dato;
  - l'ultimo anno deve coprire almeno 250 regioni per i ricoveri e 240 per i morti, e le 21 italiane (per i morti
    tutte tranne la Valle d'Aosta, che Eurostat non dà);
  - alcuni valori letti il 9 dicembre 2026 devono essere ancora quelli (se Eurostat rivede i dati, lo script si ferma:
    controllare i nuovi numeri e aggiornare VALORI_NOTI);
  - i ricoveri delle 21 regioni italiane devono sommare quelli dell'Italia, entro l'1%.

Uso:  python3 build_europe.py [--cache DIR]
Solo libreria standard (e le funzioni di geometria di build_data.py).
"""
import argparse, csv, json, os, sys, urllib.request

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from build_data import UA, simplify, bbox  # noqa: E402

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.normpath(os.path.join(HERE, "..", "data"))
ES = "https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/"
URL = {
    "ric_reg": ES + "hlth_rinpat2_reg?format=JSON&lang=EN&icd10=K70&age=TOTAL&hospcare=INPAT",
    "ric_reg_n": ES + "hlth_rinpat1_reg?format=JSON&lang=EN&icd10=K70&age=TOTAL&hospcare=INPAT",
    "ric_paesi": ES + "hlth_rinpat2?format=JSON&lang=EN&icd10=K70&age=TOTAL&hospcare=INPAT",
    "ric_paesi_n": ES + "hlth_rinpat1?format=JSON&lang=EN&icd10=K70&age=TOTAL&hospcare=INPAT",
    "morti": ES + "hlth_cd_ysdr2?format=JSON&lang=EN&icd10=F10&age=TOTAL",
    "morti_n": ES + "hlth_cd_yro?format=JSON&lang=EN&icd10=F10&age=TOTAL&resid=TOT_RESID",
    "morti_annui_tr": ES + "hlth_cd_asdr2?format=JSON&lang=EN&icd10=F10&age=TOTAL&sex=T&geo=TR",
    "oms": "https://ghoapi.azureedge.net/api/SA_0000001688",
    "nuts": "https://gisco-services.ec.europa.eu/distribution/v2/nuts/geojson/NUTS_RG_20M_2024_4326_LEVL_2.geojson",
}
ESCLUSI = {"TR"}
PAESI = {
    "AT": "Austria", "BE": "Belgio", "BG": "Bulgaria", "CH": "Svizzera", "CY": "Cipro", "CZ": "Cechia", "DE": "Germania",
    "DK": "Danimarca", "EE": "Estonia", "EL": "Grecia", "ES": "Spagna", "FI": "Finlandia", "FR": "Francia", "HR": "Croazia",
    "HU": "Ungheria", "IE": "Irlanda", "IS": "Islanda", "IT": "Italia", "LI": "Liechtenstein", "LT": "Lituania",
    "LU": "Lussemburgo", "LV": "Lettonia", "MT": "Malta", "NL": "Paesi Bassi", "NO": "Norvegia", "PL": "Polonia",
    "PT": "Portogallo", "RO": "Romania", "RS": "Serbia", "SE": "Svezia", "SI": "Slovenia", "SK": "Slovacchia",
    "AL": "Albania", "BA": "Bosnia ed Erzegovina", "ME": "Montenegro", "MK": "Macedonia del Nord", "XK": "Kosovo",
}
# (tabella, sesso, regione o paese, anno) -> valore, come letti il 9 dicembre 2026
VALORI_NOTI = [
    ("morti", "T", "IT", "2023", 0.44), ("morti", "T", "EU27_2020", "2023", 3.5),
    ("ric_reg", "T", "ITC2", "2024", 30.97), ("ric_reg", "T", "ITG1", "2024", 11.0), ("ric_reg", "T", "RO21", "2024", 124.78),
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


def jsonstat(d):
    """Le righe di un dataset JSON-stat 2.0 di Eurostat: un dict per valore, con le dimensioni, «v» e il segno «flag»."""
    if "error" in d:
        sys.exit(f"Eurostat: {d['error']}")
    ids, size = d["id"], d["size"]
    idx = {k: sorted(d["dimension"][k]["category"]["index"], key=lambda c: d["dimension"][k]["category"]["index"][c]) for k in ids}
    st = d.get("status", {})
    rows = []
    for key, v in d["value"].items():
        flat, pos = int(key), []
        for s in reversed(size):
            pos.append(flat % s); flat //= s
        rows.append({**{k: idx[k][p] for k, p in zip(ids, reversed(pos))}, "v": v, "flag": st.get(key, "")})
    return rows


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--cache", default=os.path.join(HERE, "cache", "europa"))
    a = ap.parse_args()
    os.makedirs(a.cache, exist_ok=True)
    raw = {k: fetch(k, a.cache) for k in URL}
    aggiornato = {k: raw[k]["updated"][:10] for k in raw if isinstance(raw[k], dict) and "updated" in raw[k]}
    err = []

    # ── confini ──
    nuts = {f["properties"]["NUTS_ID"]: f for f in raw["nuts"]["features"] if f["properties"]["CNTR_CODE"] not in ESCLUSI}
    for k, f in nuts.items():
        if f["properties"]["CNTR_CODE"] not in PAESI:
            err.append(f"confini: paese senza nome italiano {f['properties']['CNTR_CODE']} ({k})")
    iso3 = {f["properties"]["CNTR_CODE"]: f["properties"]["ISO3_CODE"] for f in nuts.values()}

    # ── ricoveri, K70 ──
    rr = [r for r in jsonstat(raw["ric_reg"]) if len(r["c_resid"]) == 4 and r["c_resid"][:2] not in ESCLUSI]
    rn = {(r["sex"], r["time"], r["c_resid"]): r["v"] for r in jsonstat(raw["ric_reg_n"]) if len(r["c_resid"]) == 4}
    for r in rr:
        if r["c_resid"][:2] != r["geo"]:
            err.append(f"ricoveri: {r['c_resid']} dato da {r['geo']}")
    RIC_ANNI = sorted({r["time"] for r in rr})
    ric = {s: {y: {} for y in RIC_ANNI} for s in "TMF"}
    for r in rr:
        rec = {"v": r["v"]}
        n = rn.get((r["sex"], r["time"], r["c_resid"]))
        if n is not None: rec["n"] = int(round(n))
        ric[r["sex"]][r["time"]][r["c_resid"]] = rec
    ric_paesi = {s: {y: {} for y in RIC_ANNI} for s in "TMF"}
    for r in jsonstat(raw["ric_paesi"]):
        if len(r["geo"]) == 2 and r["geo"] not in ESCLUSI and r["time"] in RIC_ANNI:
            ric_paesi[r["sex"]][r["time"]][r["geo"]] = r["v"]
    ric_paesi_n = {s: {y: {} for y in RIC_ANNI} for s in "TMF"}
    for r in jsonstat(raw["ric_paesi_n"]):
        if len(r["geo"]) == 2 and r["geo"] not in ESCLUSI and r["time"] in RIC_ANNI:
            ric_paesi_n[r["sex"]][r["time"]][r["geo"]] = int(round(r["v"]))
    ric_it_n = {(s, y): ric_paesi_n[s][y].get("IT") for s in "TMF" for y in RIC_ANNI}

    # ── morti, F10, media di tre anni ──
    mr = jsonstat(raw["morti"])
    MORTI_ANNI = sorted({r["time"] for r in mr})
    ML = MORTI_ANNI[-1]                     # sulla mappa solo l'ultimo periodo (vedi sopra)
    mn = {(r["sex"], r["time"], r["geo"]): r["v"] for r in jsonstat(raw["morti_n"])}
    morti = {s: {ML: {}} for s in "TMF"}
    morti_paesi = {s: {y: {} for y in MORTI_ANNI} for s in "TMF"}
    morti_paesi_n = {s: {y: {} for y in MORTI_ANNI} for s in "TMF"}
    morti_ue = {s: {} for s in "TMF"}
    for r in mr:
        g = r["geo"]
        if g[:2] in ESCLUSI: continue
        rec = {"v": r["v"]}
        n = mn.get((r["sex"], r["time"], g))
        if n is not None: rec["n"] = int(round(n))
        if len(g) == 4 and g[:2] in PAESI:
            if r["time"] == ML: morti[r["sex"]][ML][g] = rec
        elif len(g) == 2 and g in PAESI:
            morti_paesi[r["sex"]][r["time"]][g] = r["v"]
            if n is not None: morti_paesi_n[r["sex"]][r["time"]][g] = int(round(n))
        elif g == "EU27_2020": morti_ue[r["sex"]][r["time"]] = rec
    tr_flag = sorted({r["time"] for r in jsonstat(raw["morti_annui_tr"]) if r["flag"] == "d"})
    print("Turchia, anni segnati «definizione diversa» nella serie annuale:", ", ".join(tr_flag) or "nessuno", "(esclusa comunque)")

    # ── controlli ──
    for lab, tab in (("ricoveri", ric), ("morti", morti)):
        for s in tab:
            for y in tab[s]:
                for k in tab[s][y]:
                    if k not in nuts: err.append(f"{lab}: la regione {k} ({y}, {s}) non è nei confini NUTS 2024")
    RL = RIC_ANNI[-1]
    it21 = sorted(k for k in nuts if k.startswith("IT"))
    if len(it21) != 21: err.append(f"confini: {len(it21)} regioni italiane, non 21")
    for lab, d, lo, ok in (("ricoveri " + RL, ric["T"][RL], 250, set()), ("morti " + ML, morti["T"][ML], 240, {"ITC2"})):
        if len(d) < lo: err.append(f"{lab}: solo {len(d)} regioni (almeno {lo})")
        miss = [k for k in it21 if k not in d and k not in ok]
        if miss: err.append(f"{lab}: mancano le regioni italiane {miss}")
    look = {"morti": lambda s, g, y: (morti[s][y].get(g) or {}).get("v") if len(g) == 4 else (morti_paesi[s][y].get(g) if len(g) == 2 else (morti_ue[s].get(y) or {}).get("v")),
            "ric_reg": lambda s, g, y: (ric[s][y].get(g) or {}).get("v")}
    for tab, s, g, y, v in VALORI_NOTI:
        got = look[tab](s, g, y)
        if got != v: err.append(f"valore noto cambiato: {tab} {g} {y} {s} = {got}, non {v}")
    for s in "TMF":
        for y in RIC_ANNI:
            tot = sum((ric[s][y].get(k) or {}).get("n", 0) for k in it21)
            nat = ric_it_n.get((s, y))
            if nat and abs(tot - nat) > 0.01 * nat: err.append(f"ricoveri Italia {y} {s}: regioni {tot}, Italia {nat}")
    if err:
        print("\n".join(err)); sys.exit(f"{len(err)} controlli non superati: niente è stato scritto")

    # ── OMS: l'ultimo anno, per i paesi della mappa e la regione europea dell'OMS ──
    oms_rows = [r for r in raw["oms"]["value"] if r.get("Dim1") == "SEX_BTSX" and r.get("NumericValue") is not None]
    # l'ultimo anno con stime nuove: nel giugno 2026 l'OMS dà per il 2024 gli stessi valori del 2023, in ogni paese
    oy = {}
    for r in oms_rows: oy.setdefault(r["TimeDim"], {})[r["SpatialDim"]] = r["NumericValue"]
    OY = max(oy)
    oms_copia = []
    while OY - 1 in oy and all(abs(v - oy[OY - 1].get(c, -1)) < 1e-9 for c, v in oy[OY].items()):
        oms_copia.append(OY); OY -= 1
    if oms_copia: print(f"OMS: {', '.join(map(str, oms_copia))} uguale all'anno prima in ogni paese, uso il {OY}")
    by3 = {r["SpatialDim"]: r for r in oms_rows if r["TimeDim"] == OY}
    oms = {}
    for c, i3 in sorted(iso3.items()):
        r = by3.get(i3)
        if r: oms[c] = {"v": round(r["NumericValue"], 2), "lo": round(r["Low"], 2), "hi": round(r["High"], 2)}
    eur = by3.get("EUR")
    oms_eur = {"v": round(eur["NumericValue"], 2), "lo": round(eur["Low"], 2), "hi": round(eur["High"], 2)} if eur else None
    oms_date = max(r.get("Date", "")[:10] for r in oms_rows)

    # ── scrive ──
    nome = lambda f: f["properties"]["NAME_LATN"].strip()
    regioni = {k: {"nome": nome(f), "paese": f["properties"]["CNTR_CODE"]} for k, f in sorted(nuts.items())}
    feats = []
    for k, f in sorted(nuts.items()):
        g = simplify(f["geometry"], 0.006, 3, 2e-4)
        feats.append({"type": "Feature", "id": len(feats), "properties": {"k": k, "nome": nome(f), "paese": f["properties"]["CNTR_CODE"], "bbox": bbox(g)}, "geometry": g})
    with open(os.path.join(OUT, "nuts2.geojson"), "w", encoding="utf-8") as fo:
        json.dump({"type": "FeatureCollection", "features": feats}, fo, ensure_ascii=False, separators=(",", ":"))
    out = {
        "aggiornato": aggiornato, "oms_aggiornato": oms_date,
        "paesi": {c: PAESI[c] for c in sorted({r["paese"] for r in regioni.values()})},
        "regioni": regioni,
        "ricoveri": {"anni": [int(y) for y in RIC_ANNI], "regioni": ric, "paesi": ric_paesi, "paesi_n": ric_paesi_n},
        "morti": {"anno": int(ML), "serie": [int(y) for y in MORTI_ANNI], "regioni": morti, "paesi": morti_paesi, "paesi_n": morti_paesi_n, "ue": morti_ue},
        "oms": {"anno": OY, "anni_copia": oms_copia, "paesi": oms, "eur": oms_eur},
        "esclusi": sorted(ESCLUSI), "turchia_definizione_diversa": tr_flag,
    }
    with open(os.path.join(OUT, "europa.json"), "w", encoding="utf-8") as fo:
        json.dump(out, fo, ensure_ascii=False, separators=(",", ":"))
    with open(os.path.join(OUT, "europa_ricoveri_fegato_nuts2.csv"), "w", newline="", encoding="utf-8") as fo:
        w = csv.writer(fo); w.writerow(["anno", "codice_nuts", "regione", "paese", "sesso", "ricoveri_per_100000_residenti", "ricoveri"])
        for y in RIC_ANNI:
            for s in "TMF":
                for k, x in sorted(ric[s][y].items()):
                    w.writerow([y, k, regioni[k]["nome"], PAESI[regioni[k]["paese"]], s, x["v"], x.get("n", "")])
                for c, v in sorted(ric_paesi[s][y].items()):        # il valore nazionale di ogni paese
                    w.writerow([y, c, "", PAESI[c], s, v, ric_paesi_n[s][y].get(c, "")])
    with open(os.path.join(OUT, "europa_morti_alcol_nuts2.csv"), "w", newline="", encoding="utf-8") as fo:
        w = csv.writer(fo); w.writerow(["periodo", "codice_nuts", "regione", "paese", "sesso", "tasso_standardizzato_per_100000", "morti_l_anno_media"])
        for y in MORTI_ANNI:
            per = f"{int(y) - 2}-{y}"
            for s in "TMF":
                for k, x in sorted(morti[s].get(y, {}).items()):
                    w.writerow([per, k, regioni[k]["nome"], PAESI[regioni[k]["paese"]], s, x["v"], x.get("n", "")])
                for c, v in sorted(morti_paesi[s][y].items()):
                    w.writerow([per, c, "", PAESI[c], s, v, morti_paesi_n[s][y].get(c, "")])
                x = morti_ue[s].get(y)
                if x: w.writerow([per, "EU27_2020", "Unione europea (27 paesi)", "", s, x["v"], x.get("n", "")])
    with open(os.path.join(OUT, "europa_consumo_oms_paesi.csv"), "w", newline="", encoding="utf-8") as fo:
        w = csv.writer(fo); w.writerow(["anno", "paese", "litri_alcol_puro_pro_capite_15_anni_e_piu", "minimo", "massimo"])
        for c, x in sorted(oms.items(), key=lambda kv: PAESI[kv[0]]):
            w.writerow([OY, PAESI[c], x["v"], x["lo"], x["hi"]])
        if oms_eur: w.writerow([OY, "Regione europea dell'OMS", oms_eur["v"], oms_eur["lo"], oms_eur["hi"]])

    print(f"ricoveri K70 {RL}: {len(ric['T'][RL])} regioni in {len({k[:2] for k in ric['T'][RL]})} paesi; "
          f"Italia {sum(ric['T'][RL][k].get('n', 0) for k in it21)} ricoveri")
    print(f"morti F10 {int(ML) - 2}-{ML}: {len(morti['T'][ML])} regioni in {len({k[:2] for k in morti['T'][ML]})} paesi "
          f"(donne {len(morti['F'][ML])}); UE {morti_ue['T'][ML]}, Italia {morti_paesi['T'][ML].get('IT')}")
    print(f"OMS {OY}: {len(oms)} paesi, Italia {oms.get('IT')}, regione europea {oms_eur}")
    for n in ("europa.json", "nuts2.geojson"):
        print(n, os.path.getsize(os.path.join(OUT, n)) // 1024, "KB")


if __name__ == "__main__":
    main()
