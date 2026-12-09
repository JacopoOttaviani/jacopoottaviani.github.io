#!/usr/bin/env python3
"""Costruisce i dati della pagina «Quanto costa l'alcol» (jacopoottaviani.com/alcol/it/costi/, in inglese /alcol/en/costs/).

Fonti:
  - data/costi_italia.csv: i numeri italiani letti nei documenti ufficiali, ognuno con la fonte, il link e la pagina
    (Istituto superiore di sanità, Rapporti ISTISAN 26/4; ministero della Salute, Relazione al Parlamento 2025; Istat,
    Incidenti stradali 2025 e Conti economici nazionali; OCSE, nota sull'Italia di Preventing Harmful Alcohol Use, 2021;
    OMS, Global Health Observatory). Sono scritti a mano: lo script controlla quelli che può rileggere nelle fonti qui sotto.
  - OMS, Global Health Observatory (API, https://ghoapi.azureedge.net/api/), anno 2019, uomini e donne insieme:
      SA_0000001844  morti attribuibili all'alcol, tutte le cause, tutte le età (numero, stima)
      SA_0000001743  quota dei decessi attribuibile all'alcol, tutte le cause, tutte le età (%, con l'intervallo)
      SA_0000001832  morti attribuibili all'alcol ogni 100.000 abitanti, standardizzate per età (con l'intervallo)
      SA_0000001741, SA_0000001742, SA_0000001808  quote attribuibili per cirrosi, incidenti stradali, tumori
      SA_0000001843, SA_0000001834  DALY attribuibili all'alcol (numero) e loro quota sul totale
    Sempre tutte le età (AGEGROUP_YEARSALL): alcuni indicatori danno anche i 15 anni e più.
  - OCSE, Preventing Harmful Alcohol Use (2021), capitolo 4, i file dei grafici (StatLink, https://stat.link/…):
      fz0htg  Figura 4.7  spesa sanitaria per malattie dovute al bere oltre 1 bicchiere al giorno (donne) o 1,5 (uomini),
                          % della spesa sanitaria, media 2020-2050
      pr9unj  Figura 4.5  morti premature (30-70 anni) ogni 100.000 abitanti, media 2020-2050
      2aim5w  Figura 4.6  anni di speranza di vita persi, media 2020-2050
      8goumy  Figura 4.12 differenza percentuale del Pil, media 2020-2050
    Sono simulazioni (modello SPHeP-NCDs): il bere oltre quella soglia, non tutto l'alcol. La riga «EU» è la media
    dell'Ue a 27 come la dà l'OCSE, che non dice come è pesata: la pagina la riporta, non la moltiplica per niente.
  - Eurostat, morti per disturbi psichici da alcol (F10) nell'Ue, letti da data/europa.json (build_europe.py).

Scelte:
  - L'Europa è l'Ue a 27, l'unità dell'OCSE; l'OMS dà i paesi, la somma dei 27 è un calcolo nostro e la pagina lo dice.
  - OMS e OCSE non vanno nello stesso grafico né nella stessa frase: l'OMS stima il danno di tutto l'alcol nel 2019,
    l'OCSE simula quello del bere oltre una soglia dal 2020 al 2050.

Controlli che fermano lo script (niente viene scritto):
  - i numeri OMS dell'Italia in costi_italia.csv devono essere quelli dell'API;
  - le cifre della nota OCSE sull'Italia (0,7% della spesa sanitaria, Pil più basso dello 0,7%, 0,6 anni di vita) devono
    essere quelle dei file dei grafici, arrotondate;
  - l'OMS deve dare tutti i 27 paesi; l'OCSE la spesa sanitaria di tutti i 27 e il Pil di almeno 24;
  - alcuni valori letti il 9 dicembre 2026 devono essere ancora quelli (VALORI_NOTI).

uso: python3 build_costi.py [--cache CARTELLA]"""
import argparse, csv, json, os, re, sys, urllib.request, zipfile
from xml.etree import ElementTree as ET

HERE = os.path.dirname(os.path.abspath(__file__))
DATA = os.path.join(HERE, "..", "data")
UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36"

UE27 = {"AUT": "AT", "BEL": "BE", "BGR": "BG", "HRV": "HR", "CYP": "CY", "CZE": "CZ", "DNK": "DK", "EST": "EE", "FIN": "FI",
        "FRA": "FR", "DEU": "DE", "GRC": "EL", "HUN": "HU", "IRL": "IE", "ITA": "IT", "LVA": "LV", "LTU": "LT", "LUX": "LU",
        "MLT": "MT", "NLD": "NL", "POL": "PL", "PRT": "PT", "ROU": "RO", "SVK": "SK", "SVN": "SI", "ESP": "ES", "SWE": "SE"}
OCSE_NOMI = {"Austria": "AT", "Belgium": "BE", "Bulgaria": "BG", "Croatia": "HR", "Cyprus": "CY", "Czech Republic": "CZ",
             "Denmark": "DK", "Estonia": "EE", "Finland": "FI", "France": "FR", "Germany": "DE", "Greece": "EL", "Hungary": "HU",
             "Ireland": "IE", "Italy": "IT", "Latvia": "LV", "Lithuania": "LT", "Luxembourg": "LU", "Malta": "MT",
             "Netherlands": "NL", "Poland": "PL", "Portugal": "PT", "Romania": "RO", "Slovak Republic": "SK", "Slovenia": "SI",
             "Spain": "ES", "Sweden": "SE", "EU": "UE"}
OMS = ["SA_0000001844", "SA_0000001743", "SA_0000001832", "SA_0000001741", "SA_0000001742", "SA_0000001808", "SA_0000001843", "SA_0000001834"]
OCSE = {"spesa": ("fz0htg", 2, 100), "premature": ("pr9unj", 1, 1), "vita": ("2aim5w", 1, -1), "pil": ("8goumy", 1, -100)}
# (file, column of the value, factor: shares become per cent, losses become positive numbers)

VALORI_NOTI = [  # (what, value read on 9 December 2026)
    ("oms morti DE", 46244), ("oms tasso IT", 12.9), ("oms tasso LT", 128.0),
    ("ocse spesa UE", 2.57), ("ocse pil UE", 1.93), ("ocse vita UE", 1.03), ("ocse premature UE", 27.95),
]


def fetch(url, path):
    if not os.path.exists(path):
        req = urllib.request.Request(url, headers={"User-Agent": UA})
        with urllib.request.urlopen(req, timeout=120) as r, open(path, "wb") as f:
            f.write(r.read())
    return path


def xlsx_rows(path):
    """the first sheet of an .xlsx, as lists of cells (strings or floats), with the standard library only"""
    ns = {"m": "http://schemas.openxmlformats.org/spreadsheetml/2006/main"}
    with zipfile.ZipFile(path) as z:
        strings = []
        if "xl/sharedStrings.xml" in z.namelist():
            for si in ET.fromstring(z.read("xl/sharedStrings.xml")).findall("m:si", ns):
                strings.append("".join(t.text or "" for t in si.iter("{%s}t" % ns["m"])))
        rows = []
        for row in ET.fromstring(z.read("xl/worksheets/sheet1.xml")).iter("{%s}row" % ns["m"]):
            cells = {}
            for c in row.findall("m:c", ns):
                col = re.match(r"[A-Z]+", c.get("r")).group(0)
                v = c.find("m:v", ns)
                if v is None:
                    continue
                cells[col] = strings[int(v.text)] if c.get("t") == "s" else float(v.text)
            if cells:
                width = max(ord(k[-1]) - 64 for k in cells)
                rows.append([cells.get(chr(65 + i)) for i in range(width)])
        return rows


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--cache", default=os.path.join(HERE, "cache", "costi"))
    a = ap.parse_args()
    os.makedirs(a.cache, exist_ok=True)
    bad = []

    # ── the Italian figures, typed from the documents ──
    IT = {r["id"]: r for r in csv.DictReader(open(os.path.join(DATA, "costi_italia.csv"), encoding="utf-8"))}
    num = lambda k: float(IT[k]["valore"])

    # ── WHO ──
    oms = {}
    for code in OMS:
        v = json.load(open(fetch(f"https://ghoapi.azureedge.net/api/{code}", os.path.join(a.cache, code + ".json")), encoding="utf-8"))["value"]
        # all ages (AGEGROUP_YEARSALL; the counts have no age group): the indicators also give 15 and over
        oms[code] = {x["SpatialDim"]: x for x in v if x["TimeDim"] == 2019 and x.get("Dim1") == "SEX_BTSX" and x.get("Dim2") in (None, "AGEGROUP_YEARSALL")}
    paesi = {}
    for iso3, c in UE27.items():
        g = lambda code: oms[code].get(iso3)
        if not all(g(k) for k in ("SA_0000001844", "SA_0000001743", "SA_0000001832")):
            bad.append(f"OMS: manca {iso3}")
            continue
        q, t = g("SA_0000001743"), g("SA_0000001832")
        paesi[c] = {"morti": round(g("SA_0000001844")["NumericValue"]),
                    "quota": round(q["NumericValue"], 1), "quota_lo": round(q["Low"], 1), "quota_hi": round(q["High"], 1),
                    "tasso": round(t["NumericValue"], 1), "tasso_lo": round(t["Low"], 1), "tasso_hi": round(t["High"], 1)}
    ita = lambda code: oms[code]["ITA"]
    for k, code, nd in [("oms_morti", "SA_0000001844", 0), ("oms_quota_morti", "SA_0000001743", 1), ("oms_quota_cirrosi", "SA_0000001741", 1),
                        ("oms_quota_strada", "SA_0000001742", 1), ("oms_quota_tumori", "SA_0000001808", 1), ("oms_daly", "SA_0000001843", 0),
                        ("oms_quota_daly", "SA_0000001834", 1)]:
        if round(ita(code)["NumericValue"], nd) != num(k):
            bad.append(f"OMS {code}: l'API dà {ita(code)['NumericValue']}, costi_italia.csv {num(k)}")
    quote = [{"k": k, "v": round(ita(code)["NumericValue"], 1), "lo": round(ita(code)["Low"], 1), "hi": round(ita(code)["High"], 1)}
             for k, code in [("cirrosi", "SA_0000001741"), ("strada", "SA_0000001742"), ("tumori", "SA_0000001808"), ("tutte", "SA_0000001743")]]

    # ── OECD ──
    ocse, mancano = {}, {}
    for k, (link, col, f) in OCSE.items():
        rows = xlsx_rows(fetch(f"https://stat.link/{link}", os.path.join(a.cache, f"oecd_{link}.xlsx")))
        vals = {OCSE_NOMI[r[0]]: round(r[col] * f, 2) for r in rows if r and isinstance(r[0], str) and r[0] in OCSE_NOMI
                and len(r) > col and isinstance(r[col], float)}
        ocse[k] = vals
        mancano[k] = sorted(c for c in UE27.values() if c not in vals)
    if mancano["spesa"]:
        bad.append(f"OCSE spesa sanitaria: mancano {mancano['spesa']}")
    if len(UE27) - len(mancano["pil"]) < 24:
        bad.append(f"OCSE Pil: mancano {mancano['pil']}")
    for k, note in [("spesa", "ocse_spesa_sanitaria"), ("pil", "ocse_pil"), ("vita", "ocse_vita")]:
        if round(ocse[k]["IT"], 1) != num(note):
            bad.append(f"OCSE {k}: il file dà {ocse[k]['IT']} per l'Italia, la nota {num(note)}")

    # the counts behind Istat's share of road crashes linked to alcohol, and the causes adding up to ISS's total
    if round(num("strada_incidenti_alcol_2025") / num("strada_incidenti_pscc_2025") * 100, 1) != num("strada_quota_2025"):
        bad.append("Istat incidenti: 4.495 su 58.607 non dà la quota scritta")
    if sum(num(k) for k in IT if k.startswith("causa_")) != num("morti_solo_alcol"):
        bad.append("ISS: le cause non sommano al totale")
    if sum(num(k) for k in IT if k.startswith("eta_")) != num("morti_solo_alcol") or num("morti_solo_alcol_M") + num("morti_solo_alcol_F") != num("morti_solo_alcol"):
        bad.append("ISS: età o sesso non sommano al totale")

    for what, v in VALORI_NOTI:
        src, k, c = what.split()
        got = paesi.get(c, {}).get(k) if src == "oms" else ocse[k].get(c)
        if got is None or abs(got - v) > (0.6 if k == "morti" else 0.011):
            bad.append(f"valore cambiato: {what} era {v}, ora {got}")

    E = json.load(open(os.path.join(DATA, "europa.json"), encoding="utf-8"))
    if bad:
        print("\n".join(bad))
        sys.exit("build_costi: niente scritto")

    out = {
        "aggiornato": "2026-12-09",
        "italia": {k: {"v": num(k), "anno": r["anno"]} for k, r in IT.items()},
        "quote": quote,
        "oms": {"anno": 2019, "paesi": paesi, "ue27_somma_morti": sum(p["morti"] for p in paesi.values())},
        "ocse": {**ocse, "mancano": mancano, "periodo": "2020-2050"},
        "eurostat": {"morti_ue": E["morti"]["ue"]["T"][str(E["morti"]["anno"])]["n"], "anno": E["morti"]["anno"]},
    }
    json.dump(out, open(os.path.join(DATA, "costi.json"), "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
    # the download carries WHO's estimates only: the OECD's numbers are shown on the page with their source, and its own
    # files are linked there (stat.link), as its terms could not be read on 9 December 2026
    with open(os.path.join(DATA, "costi_europa_paesi.csv"), "w", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        w.writerow(["paese", "oms_morti_attribuibili_2019", "oms_quota_decessi_pct", "oms_quota_min", "oms_quota_max",
                    "oms_morti_100mila_std", "oms_morti_100mila_min", "oms_morti_100mila_max"])
        for c in sorted(paesi):
            p = paesi[c]
            w.writerow([c, p["morti"], p["quota"], p["quota_lo"], p["quota_hi"], p["tasso"], p["tasso_lo"], p["tasso_hi"]])
        w.writerow(["UE27 (somma nostra dei 27 paesi)", out["oms"]["ue27_somma_morti"], "", "", "", "", "", ""])
    print(f"costi.json: OMS {len(paesi)} paesi, somma {out['oms']['ue27_somma_morti']} morti; OCSE spesa {len(ocse['spesa']) - 1}, "
          f"Pil {len(ocse['pil']) - 1} (mancano {mancano['pil']}); Eurostat F10 UE {out['eurostat']['morti_ue']}")


if __name__ == "__main__":
    main()
