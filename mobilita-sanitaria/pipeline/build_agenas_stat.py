"""Mobilità sanitaria: i ricoveri fuori regione per un intervento, da ogni provincia di residenza a ogni ospedale, dal
Portale Statistico di Agenas (https://stat.agenas.it), report «Focus della Mobilità per Patologie Oncologiche e
Muscoloscheletriche». Prototipo, 2026-12-10.

Il report è un Power BI pubblicato sul web. Ne mostra i dati come percentuali («% Pazienti in Fuga») calcolate sulla
colonna `fugares` della sua tabella; lo script legge quella colonna con le stesse interrogazioni che fa la pagina
(endpoint pubblico querydata di Power BI, con la chiave di incorporamento scritta nella pagina di Agenas) e scrive
../data/agenas_stat_<codice>.json. A differenza del PNE non c'è soglia: compaiono anche gli ospedali con un solo
ricovero. Per lo stesso motivo lo script non salva nulla sotto la provincia: il report arriva al Comune di residenza,
qui si somma per provincia.

Scrive: pipeline/dati/agenas_stat_<codice>.json (tutti gli anni, da provincia di residenza a ospedale, con le celle di
un solo ricovero: resta fuori dalla cartella pubblicata); pipeline/dati/agenas_stat_<codice>_regioni.csv (regione ×
regione, per un foglio di calcolo); ../data/regioni_agenas_<codice>_<anno>.json, un file per anno come lo disegna la
pagina; ../data/regioni_agenas_<codice>_anni.json, l'elenco degli anni e i controlli sul PNE. Ha bisogno della cache di
build_flussi.py (anagrafe delle strutture e dei Comuni del PNE, serie dei volumi): lanciare prima quello.

Il modello ha una riga per prospettiva: per la regione di residenza `fugares` (ricoveri fuori regione dei residenti),
`residente` (ricoveri dei residenti nella regione); per la regione dell'ospedale `attrazione`. Ogni ricovero fuori
regione compare quindi due volte, una come fuga e una come attrazione: lo script lo verifica.

Si ferma senza scrivere se: il report o l'intervento cambiano nome; un anno manca; fuga e attrazione non coincidono;
le righe non sommano ai totali; un ospedale non ha regione, o non ha coordinate e il suo Comune non si trova nell'anagrafe
delle strutture del PNE (cache di build_flussi.py) e nei confini Istat; un Comune di residenza non ha provincia nei
confini del sito; i valori letti il 2026-12-10 per la Campania 2024 sono cambiati; un ospedale cade fuori dalla sua
regione; nell'ultimo anno il volume di un ospedale (residenti + attratti + altro, tutti i pagatori) non è quello del PNE.
Il 2026-12-10 il 2024 coincideva ospedale per ospedale: 415 ospedali, 67.442 ricoveri. Stessa fonte, le SDO, stessa
definizione: il report e il PNE sono due viste degli stessi ricoveri.

Due ripieghi: i residenti di Roma il report li registra con il codice della ASL (120201 Roma1, 120202 Roma2, 120203 Roma3)
invece del Comune, e vanno alla provincia di Roma; un ospedale senza coordinate nel report (il Presidio Mater Domini) va
nel centroide del suo Comune secondo l'anagrafe del PNE, come fa build_flussi.py.

    python3 build_agenas_stat.py
"""
import base64, gzip, json, os, re, sys, urllib.parse, urllib.request
from build_flussi import REG as _R, inside, key, label_point, titolo
from interventi import BY_K
from collections import defaultdict
from datetime import date

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.normpath(os.path.join(HERE, "..", "data"))   # what the page loads
DATI = os.path.join(HERE, "dati")                          # the full extract, not served
PROV_GEO = os.path.normpath(os.path.join(HERE, "..", "..", "alcol", "data", "province.geojson"))
REG_GEO = os.path.normpath(os.path.join(HERE, "..", "data", "regioni.geojson"))
CACHE = os.path.join(HERE, "cache")   # build_flussi.py's: PNE registry of hospitals and Comuni, Istat boundaries
UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36"
PAGE = "https://stat.agenas.it/web/index.php?r=public%2Findex&report=15"
CLUSTER = "https://wabi-west-europe-g-primary-api.analysis.windows.net"   # the one the page itself calls
REPORT_NAME = "focus muscolo scheletrico ver 2025"
SSR = "Carico Reg"   # the report's default: stays charged to the regional health service
# region codes in the SDO (three digits) to Istat's, with 21 and 22 for Bolzano and Trento, as in build_flussi.py
REG = {"010": "01", "020": "02", "030": "03", "041": "21", "042": "22", "050": "05", "060": "06", "070": "07", "080": "08",
       "090": "09", "100": "10", "110": "11", "120": "12", "130": "13", "140": "14", "150": "15", "160": "16", "170": "17",
       "180": "18", "190": "19", "200": "20"}
NOMI_REG = {"PIEMONTE": "01", "VALLE D'AOSTA": "02", "LOMBARDIA": "03", "P.A. BOLZANO": "21", "P.A. TRENTO": "22",
            "VENETO": "05", "FRIULI-VENEZIA GIULIA": "06", "LIGURIA": "07", "EMILIA-ROMAGNA": "08", "TOSCANA": "09",
            "UMBRIA": "10", "MARCHE": "11", "LAZIO": "12", "ABRUZZO": "13", "MOLISE": "14", "CAMPANIA": "15", "PUGLIA": "16",
            "BASILICATA": "17", "CALABRIA": "18", "SICILIA": "19", "SARDEGNA": "20"}
# breast cancer (107) only, read on the site on 2026-12-10 (Campania, 2024, «Carico Reg»): if they change, the data were revised
# OPBG: the code of the Bambino Gesù as a destination and point of arrival of its own (not "BG", Bergamo's sigla)
BG_REGIONE, BG_ISTITUTO, BG, BG_NOME = "OSPEDALE BAMBINO GESÙ", "BAMBINO GESU", "OPBG", "Ospedale Pediatrico Bambino Gesù"
ATTESI = {("2024", "15", "tot"): 428, ("2024", "15", "03"): 147, ("2024", "15", "12"): 139, ("2024", "15", "euro"): 1116678}
ASL_ROMA = {"120201": "058", "120202": "058", "120203": "058"}


def pne_punto(codice):
    """Centroid of the Comune where the PNE registry puts a hospital, by its code (column stru_24)."""
    def load(name):
        d = json.load(open(os.path.join(CACHE, name), encoding="utf-8"))
        return d["content"] if isinstance(d, dict) and "content" in d else d
    stru = [x for x in load("strutture.json") if x["codice"] == codice]
    if len(stru) != 1 or not stru[0].get("comune"):
        return None
    com = {c["id"]: c for c in load("comuni.json")}.get(stru[0]["comune"]["id"])
    if not com:
        return None
    feats = [f for f in json.load(open(os.path.join(CACHE, "limits_IT_municipalities.geojson"), encoding="utf-8"))["features"]
             if key(f["properties"]["name"].split("/")[0]) == key(com["descr"])]
    if len(feats) != 1:
        return None
    lon, lat = label_point(feats[0]["geometry"])
    return com["descr"], round(lat, 5), round(lon, 5)


def http(url, body=None, headers=None):
    h = {"User-Agent": UA, "Accept": "application/json", **(headers or {})}
    data = None
    if body is not None:
        data = json.dumps(body).encode(); h["Content-Type"] = "application/json;charset=UTF-8"
    with urllib.request.urlopen(urllib.request.Request(url, data=data, headers=h, method="POST" if data else "GET"), timeout=120) as r:
        b = r.read()
    if b[:2] == b"\x1f\x8b":
        b = gzip.decompress(b)
    return b


def embed_key():
    html = http(PAGE, headers={"Accept": "text/html"}).decode("utf-8")
    m = re.search(r"app\.powerbi\.com/view\?r=([^\"&]+)", html)
    if not m:
        sys.exit("la pagina del report non incorpora più un Power BI pubblico")
    r = urllib.parse.unquote(m.group(1)); r += "=" * (-len(r) % 4)
    return json.loads(base64.b64decode(r))["k"]


class Report:
    def __init__(self, key):
        self.h = {"X-PowerBI-ResourceKey": key}
        m = json.loads(http(f"{CLUSTER}/public/reports/{key}/modelsAndExploration?preferReadOnlySession=true", headers=self.h))
        self.model, self.ds = m["models"][0]["id"], m["models"][0]["dbName"]
        self.rep = m["exploration"]["report"]["objectId"]
        self.name = m["exploration"]["report"]["displayName"]
        self.refreshed = m["models"][0].get("LastRefreshTime") or m["models"][0].get("lastRefreshTime")

    def query(self, select, where=()):
        q = {"Version": 2, "From": [{"Name": "m", "Entity": "muscolo", "Type": 0}], "Select": select, "Where": list(where)}
        body = {"version": "1.0.0", "queries": [{"Query": {"Commands": [{"SemanticQueryDataShapeCommand": {"Query": q,
                "Binding": {"Primary": {"Groupings": [{"Projections": list(range(len(select)))}]},
                            "DataReduction": {"DataVolume": 4, "Primary": {"Window": {"Count": 30000}}}, "Version": 1}}}]},
                "QueryId": "", "ApplicationContext": {"DatasetId": self.ds, "Sources": [{"ReportId": self.rep, "VisualId": "x"}]}}],
                "cancelQueries": [], "modelId": self.model}
        r = json.loads(http(f"{CLUSTER}/public/reports/querydata?synchronous=true", body, self.h))
        return decode(r, len(select))


class Troncata(Exception):
    pass


def decode(r, n):
    dsr = r["results"][0]["result"]["data"]["dsr"]
    if "DS" not in dsr:
        sys.exit("risposta inattesa dal report: " + json.dumps(dsr)[:400])
    ds = dsr["DS"][0]
    if ds.get("RT"):
        raise Troncata("risposta troncata: più righe della finestra di 30.000")
    vd, rows, prev, schema = ds.get("ValueDicts", {}), [], [None] * n, None
    for ph in ds["PH"]:
        for row in ph.get("DM0", []):
            if "S" in row:
                schema = row["S"]
            if "C" not in row:
                out = [row.get(schema[i]["N"], prev[i]) for i in range(n)]
            else:
                vals, rep, nul, out = list(row["C"]), row.get("R", 0), row.get("Ø", 0), []
                for i in range(n):
                    out.append(prev[i] if rep >> i & 1 else None if nul >> i & 1 else vals.pop(0))
            out = [vd[schema[i]["DN"]][v] if schema[i].get("DN") and isinstance(v, int) else v for i, v in enumerate(out)]
            prev = out; rows.append(out)
    return rows


def col(p): return {"Column": {"Expression": {"SourceRef": {"Source": "m"}}, "Property": p}, "Name": "m." + p}
def tot(p): return {"Aggregation": {"Expression": {"Column": {"Expression": {"SourceRef": {"Source": "m"}}, "Property": p}}, "Function": 0}, "Name": f"Sum(m.{p})"}
def is_in(p, vals): return {"Condition": {"In": {"Expressions": [{"Column": {"Expression": {"SourceRef": {"Source": "m"}}, "Property": p}}],
                                                  "Values": [[{"Literal": {"Value": "'" + v.replace("'", "''") + "'"}}] for v in vals]}}}
def positive(p): return {"Condition": {"Comparison": {"ComparisonKind": 1, "Left": {"Column": {"Expression": {"SourceRef": {"Source": "m"}}, "Property": p}},
                                                      "Right": {"Literal": {"Value": "0L"}}}}}


def main(codice="107", rp=None):
    err = []
    rp = rp or Report(embed_key())
    if rp.name != REPORT_NAME:
        sys.exit(f"il report si chiama ora «{rp.name}», non «{REPORT_NAME}»")
    I = BY_K[codice]
    if I.get("somma"):
        return aggrega(codice, rp)
    ind, SECTION = I["agenas"], I["sezione"]
    have = {r[0] for r in rp.query([col("desc_indi")], [is_in("report", [SECTION])])}
    if ind not in have:
        sys.exit(f"intervento non trovato nel report: {ind}")
    base = [is_in("report", [SECTION]), is_in("desc_indi", [ind])]
    ANNI = sorted(r[0] for r in rp.query([col("ANNO")], base))   # this indicator's years: the page offers all of them

    # totals by year, region (seen from that region) and payer
    totali = {}
    # «Regione - Copia» is the region each row is seen from: of residence for residente and fugares, of the hospital for
    # attrazione and altro (stays of patients with no Italian region of residence in the data; their counterpart is «ND»)
    # The Ospedale Pediatrico Bambino Gesù (Rome and Palidoro) is a «region» of its own in the report: patients from other
    # regions arrive there, not in Lazio (their flows lead to «ND» or to the hospital's name), while residents of Lazio
    # treated there count among Lazio's stays in the region. Kept apart as the report does, under the code OPBG (Jacopo,
    # 2026-12-10: "Tienilo a parte"): a destination of its own, with no residents and no polygon
    for anno, nome, spesa, res, fuga, attr, alt in rp.query([col("ANNO"), col("Regione - Copia"), col("tipospesa"), tot("residente"), tot("fugares"), tot("attrazione"), tot("altro")], base):
        k = NOMI_REG.get(nome)
        if nome == BG_REGIONE:
            if int(res or 0) or int(fuga or 0):
                err.append(f"{anno}: residenti attribuiti al Bambino Gesù: {res}, {fuga}")
            k = BG
        if not k:
            err.append(f"regione sconosciuta: {nome}"); continue
        t = totali.setdefault(anno, {}).setdefault(k, {"res": [0, 0], "out": [0, 0], "arr": [0, 0], "alt": [0, 0]})
        for key, v in (("res", res), ("out", fuga), ("arr", attr), ("alt", alt)):
            v = int(v or 0); t[key][0] += v
            if spesa == SSR: t[key][1] += v

    # the stays out of region, by Comune of residence and hospital, one year at a time
    prov = {f["properties"]["k"]: f["properties"] for f in json.load(open(PROV_GEO, encoding="utf-8"))["features"]}
    osp, flussi, senza_prov = {}, defaultdict(lambda: [0, 0, 0.0]), defaultdict(int)
    sel = [col("PRO_COM_T"), col("reg_ressdo2"), col("regfione2upp"), col("DESCRIZIONE_ISTITUTO"), col("RAPPORTO_SSN"), col("tipospesa"),
           col("LATITUDINE struttura"), col("LONGITUDINE struttura"), col("stru_24"), tot("fugares"), tot("costo_fuga")]
    for anno in ANNI:
        try:
            rows = rp.query(sel, base + [is_in("ANNO", [anno]), positive("fugares")])
        except Troncata:   # too many rows for one query: one region of residence at a time
            rows = [r for nome in NOMI_REG for r in rp.query(sel, base + [is_in("ANNO", [anno]), positive("fugares"), is_in("Regione - Copia", [nome])])]
        somma = 0
        for pc, rr, rd, nome, ssn, spesa, lat, lon, cod, n, costo in rows:
            n = int(n or 0); somma += n
            g, d = REG.get(str(rr).zfill(3)), NOMI_REG.get(rd)
            if not d and BG_ISTITUTO in str(nome).upper() and (rd == "ND" or BG_ISTITUTO in str(rd).upper()):
                d = BG   # the Bambino Gesù (see above)
            if not g or not d:
                err.append(f"{anno}: regione {rr} → {rd} senza codice"); continue
            if g == d:
                err.append(f"{anno}: ricovero «fuori regione» nella stessa regione ({rd}, {nome})")
            hid = str(cod or "").zfill(8)   # the PNE hospital code; the report drops its leading zero
            if hid == "00000000":
                err.append(f"ospedale senza codice: {nome}"); continue
            posto = None
            try:
                lat, lon = round(float(lat), 5), round(float(lon), 5)
            except (TypeError, ValueError):
                pp = pne_punto(hid)
                if not pp:
                    err.append(f"ospedale senza coordinate e senza Comune nel PNE: {nome} ({hid})"); continue
                posto, lat, lon = pp
            if hid in osp and osp[hid]["reg"] != d:
                err.append(f"ospedale {hid} in due regioni: {nome}")
            # years run in order, so name, type and place are the latest year's
            osp[hid] = {"codice": hid, "nome": re.sub(r"\s+", " ", nome).strip(), "reg": d, "tipo": ssn, "lat": lat, "lon": lon,
                        "ultimo": anno}
            if posto:
                osp[hid]["posto"] = f"centroide del Comune di {posto} (anagrafe PNE): nel report mancano le coordinate"
            p = ASL_ROMA.get(str(pc), str(pc or "")[:3])
            if p and p not in prov:   # no Comune at all ("") is allowed: those stays have a region, not a province
                senza_prov[(anno, p, str(pc))] += n
            f = flussi[(anno, p, g, hid)]
            f[0] += n
            if spesa == SSR:
                f[1] += n
                f[2] += float(costo or 0)
        attesi = sum(t["out"][0] for t in totali.get(anno, {}).values())
        if somma != attesi:
            err.append(f"{anno}: le righe sommano a {somma}, i totali di fuga a {attesi}")
        arr = sum(t["arr"][0] for t in totali.get(anno, {}).values())
        if arr != attesi:
            err.append(f"{anno}: fuga {attesi} e attrazione {arr} non coincidono")
    # every hospital inside its region's box (Istat boundaries of the site), with 3 km of slack for the coast
    box = {f["properties"]["k"]: f["properties"]["bbox"] for f in json.load(open(REG_GEO, encoding="utf-8"))["features"]}
    for o in osp.values():
        b = box["12" if o["reg"] == BG else o["reg"]]   # the Bambino Gesù stands in Lazio
        if not (b[0] - .04 <= o["lon"] <= b[2] + .04 and b[1] - .03 <= o["lat"] <= b[3] + .03):
            err.append(f"ospedale fuori dalla sua regione: {o['nome']} ({o['reg']}) {o['lat']}, {o['lon']}")

    # the hospitals' volumes are compared with the PNE's every year (same SDO, same definition: all payers, residence in
    # Italy, abroad or unknown), as read in build_flussi.py's cache: recorded for the page, and the pairing is refused
    # if more than a few hospitals differ (interventi.py pairs only indicators that matched on 2026-12-10)
    ultimo = ANNI[-1]
    vol = volumi(rp, base, ultimo)
    pne_k = BY_K[codice].get("pne", codice)
    trend = os.path.join(CACHE, f"{pne_k}_ospedaliera_stru_trend_tipo_5.json") if pne_k else ""
    if pne_k and not os.path.exists(trend):
        err.append(f"manca {trend}: lancia prima build_flussi.py --indicatore {pne_k}")
    pne_it, pne_y = {}, defaultdict(dict)   # the PNE's Italy total for each year (its pseudo-hospital 00000001), and each hospital's
    if os.path.exists(trend):
        def load(name):
            d = json.load(open(os.path.join(CACHE, name), encoding="utf-8"))
            return d["content"] if isinstance(d, dict) and "content" in d else d
        sid = {x["id"]: x["codice"] for x in load("strutture.json")}
        pne = {sid[v["struttura"]["id"]]: int(r["n"]) for v in load(os.path.basename(trend)) if v.get("struttura")
               for r in v["valore"] if str(r.get("anno")) == ultimo and r.get("n") not in (None, "")}
        pne_it = {str(r["anno"]): int(r["n"]) for v in load(os.path.basename(trend)) if v.get("struttura") and sid[v["struttura"]["id"]] == "00000001"
                  for r in v["valore"] if r.get("n") not in (None, "")}
        for v in load(os.path.basename(trend)):
            if v.get("struttura") and sid[v["struttura"]["id"]] != "00000001":
                for r in v["valore"]:
                    if r.get("n") not in (None, ""):
                        pne_y[str(r["anno"])][sid[v["struttura"]["id"]]] = int(r["n"])
        pne.pop("00000001", None)   # the PNE's own Italy total

    if senza_prov:
        err.append(f"{len(senza_prov)} Comuni senza provincia nei confini: " + ", ".join(f"{a} {c} ({n})" for (a, p, c), n in list(senza_prov.items())[:12]))

    # the figures read on the site
    for (anno, g, d), v in (ATTESI.items() if codice == "107" else ()):
        got = totali[anno][g]["out"][1] if d == "tot" else \
            round(sum(f[2] for (a, p, gg, h), f in flussi.items() if a == anno and gg == g)) if d == "euro" else sum(f[1] for (a, p, gg, h), f in flussi.items() if a == anno and gg == g and osp[h]["reg"] == d)
        if got != v:
            err.append(f"{anno} regione {g} → {d}: {got}, sul sito il 2026-12-10 {v}")

    mappe, confronto = {}, {}
    for anno in ANNI:
        if err:
            break
        v_ = vol if anno == ultimo else volumi(rp, base, anno)
        mappe[anno] = per_la_mappa(rp, base, anno, totali[anno], flussi, osp, v_, prov, err)
        # Italy's stays and every hospital code found in both sources, against the PNE
        if pne_y:
            P = pne_y[anno]; com = set(v_) & set(P); diff = sorted(c for c in com if v_[c] != P[c])
            sa, sp = set(v_) - set(P), set(P) - set(v_)
            confronto[anno] = {"tot_a": mappe[anno]["italia"]["tot"], "tot_p": pne_it.get(anno), "comuni": len(com), "diversi": len(diff),
                               "diversi_ricoveri": sum(abs(v_[c] - P[c]) for c in diff), "solo_a": len(sa), "solo_a_ricoveri": sum(v_[c] for c in sa),
                               "solo_p": len(sp), "solo_p_ricoveri": sum(P[c] for c in sp)}
            # refused beyond 5% of the common hospitals, or 0.1% of the stays
            if len(diff) > max(3, len(com) // 20) or confronto[anno]["diversi_ricoveri"] > max(10, mappe[anno]["italia"]["tot"] // 1000):
                err.append(f"{anno}: {len(diff)} ospedali su {len(com)} con volume diverso dal PNE {pne_k}, es. " + ", ".join(f"{c} {v_[c]} / {P[c]}" for c in diff[:5]))

    if err:
        sys.exit("non scrivo:\n  " + "\n  ".join(err[:40]))

    ids = {h: i for i, h in enumerate(sorted(osp, key=lambda h: (osp[h]["reg"], osp[h]["nome"], h)))}
    out = {
        "meta": {"fonte": "Agenas, Portale Statistico, «Focus della Mobilità per Patologie Oncologiche e Muscoloscheletriche»",
                 "pagina": PAGE, "report": rp.name, "aggiornato": rp.refreshed, "letto": date.today().isoformat(),
                 "intervento": ind, "codice_pne": pne_k, "anni": ANNI,
                 "note": "Ricoveri fuori regione (colonna fugares): n tutti i pagatori, s solo a carico del servizio sanitario regionale "
                         "(«Carico Reg», il filtro predefinito del report). Province di residenza dai primi tre caratteri del codice "
                         "Istat del Comune. Euro: colonna costo_fuga, solo ricoveri a carico del servizio sanitario regionale, come nel report."},
        "regioni": totali,
        "ospedali": [{"id": ids[h], **osp[h]} for h in sorted(ids, key=ids.get)],
        "flussi": sorted([[a, p, g, ids[h], n, s, round(c)] for (a, p, g, h), (n, s, c) in flussi.items()], key=lambda f: (f[0], f[2], f[1], -f[4])),
    }
    os.makedirs(DATI, exist_ok=True)
    path = os.path.join(DATI, f"agenas_stat_{codice}.json")
    with open(path, "w", encoding="utf-8") as fh:
        json.dump(out, fh, ensure_ascii=False, separators=(",", ":"))
    print(f"{path}: {len(osp)} ospedali, {len(out['flussi'])} flussi, {os.path.getsize(path) // 1024} KB")

    # the same, region to region, for a spreadsheet
    nomi = {**{v: k.title() for k, v in NOMI_REG.items()}, BG: BG_NOME}
    mat = defaultdict(lambda: [0, 0, 0.0])
    for (a, p, g, h), (n, s_, c) in flussi.items():
        m = mat[(a, g, osp[h]["reg"])]; m[0] += n; m[1] += s_; m[2] += c
    csv = os.path.join(DATI, f"agenas_stat_{codice}_regioni.csv")
    with open(csv, "w", encoding="utf-8") as fh:
        fh.write("anno,cod_residenza,regione_residenza,cod_ospedale,regione_ospedale,ricoveri,ricoveri_ssr,euro_ssr,"
                 "quota_ssr_sui_fuori_regione\n")
        for (a, g, d), (n, s_, c) in sorted(mat.items(), key=lambda x: (x[0][0], x[0][1], -x[1][1])):
            q = s_ / totali[a][g]["out"][1] if totali[a][g]["out"][1] else 0
            fh.write(f"{a},{g},{nomi[g]},{d},{nomi[d]},{n},{s_},{round(c)},{q:.4f}\n")
    print(f"{csv}: {len(mat)} righe")

    # the years the page offers, and what was checked against the PNE
    indice = {"anni": ANNI, "ultimo": ultimo, "pne": {"k": pne_k, "per_anno": confronto} if confronto else None}
    with open(os.path.join(OUT, f"regioni_agenas_{codice}_anni.json"), "w", encoding="utf-8") as fh:
        json.dump(indice, fh, ensure_ascii=False, separators=(",", ":"))
    print(f"regioni_agenas_{codice}_anni.json: {indice}")
    for anno, mappa in mappe.items():
        mappa["meta"] = {"fonte": out["meta"]["fonte"], "pagina": PAGE, "report": rp.name, "aggiornato": rp.refreshed,
                         "letto": out["meta"]["letto"], "intervento": ind, "codice_pne": pne_k, "anno": anno, "anni": ANNI}
        path = os.path.join(OUT, f"regioni_agenas_{codice}_{anno}.json")
        with open(path, "w", encoding="utf-8") as fh:
            json.dump(mappa, fh, ensure_ascii=False, separators=(",", ":"))
        I = mappa["italia"]
        print(f"{os.path.basename(path)}: {len(mappa['province'])} province, {len(mappa['ospedali'])} ospedali "
              f"({sum(1 for o in mappa['ospedali'] if o.get('fuori_anagrafe'))} fuori anagrafe PNE), {len(mappa['rp'])} + {len(mappa['rh'])} frecce, "
              f"{os.path.getsize(path) // 1024} KB; fuori {I['out']}, altro {I['altro']}, senza Comune {I['senza_comune']}, {I['out_mob']}")
    for anno in ANNI:
        t = totali[anno]
        print(anno, "fuori regione", sum(v["out"][0] for v in t.values()), "di cui a carico SSR", sum(v["out"][1] for v in t.values()),
              "ricoveri nella propria regione", sum(v["res"][0] for v in t.values()))


def volumi(rp, base, anno):
    """Stays in each hospital in a year, all payers, by PNE code (the report drops its leading zero)."""
    vol = defaultdict(int)
    for cod, res, att, alt in rp.query([col("stru_24"), tot("residente"), tot("attrazione"), tot("altro")], base + [is_in("ANNO", [anno])]):
        vol[str(cod).zfill(8)] += int(res or 0) + int(att or 0) + int(alt or 0)
    return vol


_COMUNI = None
def comune_di(lon, lat):
    """The Istat Comune (openpolis boundaries, build_flussi.py's cache) a point falls in."""
    global _COMUNI
    if _COMUNI is None:
        g = json.load(open(os.path.join(CACHE, "limits_IT_municipalities.geojson"), encoding="utf-8"))
        _COMUNI = []
        for f in (g["features"] if isinstance(g, dict) else g):
            polys = f["geometry"]["coordinates"] if f["geometry"]["type"] == "MultiPolygon" else [f["geometry"]["coordinates"]]
            xs = [p[0] for poly in polys for p in poly[0]]; ys = [p[1] for poly in polys for p in poly[0]]
            _COMUNI.append(((min(xs), min(ys), max(xs), max(ys)), polys, f["properties"]))
    for (x0, y0, x1, y1), polys, props in _COMUNI:
        if x0 <= lon <= x1 and y0 <= lat <= y1:
            for poly in polys:
                if inside((lon, lat), poly[0]) and not any(inside((lon, lat), hole) for hole in poly[1:]):
                    return props
    return None


def per_la_mappa(rp, base, anno, T, flussi, osp, vol, prov, err):
    """One year, as the page draws it: regions (the PNE file's keys), provinces of residence, the hospitals that
    received patients from other regions (named and placed in their province by the PNE registry, at the report's
    coordinates; hospitals no longer in the registry by the Istat Comune their coordinates fall in), arcs region →
    province of the hospital and region → hospital. All payers, as in the PNE."""
    def load(name):
        d = json.load(open(os.path.join(CACHE, name), encoding="utf-8"))
        return d["content"] if isinstance(d, dict) and "content" in d else d
    stru = {x["codice"]: x for x in load("strutture.json")}
    comuni = {x["id"]: x for x in load("comuni.json")}
    province = {x["id"]: x for x in load("province.json")}
    tipi = {x["id"]: x["descr"] for x in load("strutture-types.json")}

    # regions
    regioni, dest, orig = {}, defaultdict(lambda: defaultdict(int)), defaultdict(lambda: defaultdict(int))
    for (a, p, g, h), (n, s_, c) in flussi.items():
        if a == anno:
            dest[g][osp[h]["reg"]] += n; orig[osp[h]["reg"]][g] += n
    punti = {f["properties"]["k"]: label_point(f["geometry"]) for f in json.load(open(REG_GEO, encoding="utf-8"))["features"]}
    tot_osp = defaultdict(int)
    for c, v in vol.items():
        tot_osp[REG[c[:3]]] += v
    # the Bambino Gesù's codes start with Lazio's: its residents of Lazio are Lazio's stays, its arrivals and stays of
    # patients with no Italian region are its own
    bg = None
    if BG in T:
        t = T[BG]
        tot_osp["12"] -= t["arr"][0] + t["alt"][0]
        bg = {"k": BG, "nome": BG_NOME, "attivi": t["arr"][0], "attivi_ssr": t["arr"][1], "altro": t["alt"][0],
              "orig": sorted(([g, n] for g, n in orig[BG].items()), key=lambda x: -x[1])}
        if sum(n for _, n in bg["orig"]) != bg["attivi"]:
            err.append(f"{anno} Bambino Gesù: le provenienze non sommano agli arrivi")
    for k, t in sorted(T.items()):
        if k == BG:
            continue
        r = {"k": k, "res": t["res"][0] + t["out"][0], "in": t["res"][0], "out": t["out"][0], "out_ssr": t["out"][1], "attivi": t["arr"][0], "altro": t["alt"][0],
             "tot": t["res"][0] + t["arr"][0] + t["alt"][0],
             "dest": sorted(([d, n] for d, n in dest[k].items()), key=lambda x: -x[1]),
             "orig": sorted(([g, n] for g, n in orig[k].items()), key=lambda x: -x[1])}
        if sum(n for _, n in r["dest"]) != r["out"] or sum(n for _, n in r["orig"]) != r["attivi"]:
            err.append(f"{anno} regione {k}: destinazioni o provenienze non sommano ai totali")
        if r["tot"] != tot_osp[k]:
            err.append(f"{anno} regione {k}: {r['tot']} ricoveri negli ospedali, la somma degli ospedali fa {tot_osp[k]}")
        if k not in punti:
            err.append(f"regione {k} senza confini"); continue
        r["lon"], r["lat"] = round(punti[k][0], 4), round(punti[k][1], 4)
        regioni[k] = r

    # provinces of residence: residents' stays in the region and outside it
    pr, senza, senza_f = defaultdict(lambda: [0, 0]), defaultdict(int), defaultdict(int)
    sel_ = [col("PRO_COM_T"), col("Regione - Copia"), tot("residente"), tot("fugares")]
    try:
        righe = rp.query(sel_, base + [is_in("ANNO", [anno])])
    except Troncata:   # too many rows for one query (all the interventions together): one region at a time
        righe = [r for nome in [*NOMI_REG, BG_REGIONE] for r in rp.query(sel_, base + [is_in("ANNO", [anno]), is_in("Regione - Copia", [nome])])]
    for pc, nome, res, fuga in righe:
        if not (res or fuga):
            continue
        if not str(pc or "").strip() and NOMI_REG.get(nome):   # no Comune of residence (breast, 2024: 10 in Lombardy and 24 in Veneto)
            senza[NOMI_REG[nome]] += int(res or 0); senza_f[NOMI_REG[nome]] += int(fuga or 0); continue
        p = ASL_ROMA.get(str(pc), str(pc or "")[:3])
        if p not in prov:
            err.append(f"{anno}: residenza {pc} senza provincia"); continue
        if prov[p]["reg"] != NOMI_REG.get(nome):
            err.append(f"{anno}: provincia {prov[p]['nome']} vista dalla regione {nome}"); continue
        pr[p][0] += int(res or 0); pr[p][1] += int(fuga or 0)
    for k, r in regioni.items():
        ps = [v for p, v in pr.items() if prov[p]["reg"] == k]
        if sum(v[0] for v in ps) + senza[k] != r["in"] or sum(v[1] for v in ps) + senza_f[k] != r["out"]:
            err.append(f"{anno} regione {k}: le province non sommano alla regione")
        if senza[k]:
            r["senza_comune"] = senza[k]   # residents operated in their region with no Comune of residence
        if senza_f[k]:
            r["senza_comune_fuori"] = senza_f[k]   # the same, operated in another region
    province_res = {p: {"nome": prov[p]["nome"], "sigla": prov[p]["sigla"], "reg": prov[p]["reg"], "res": i + o, "out": o}
                    for p, (i, o) in sorted(pr.items())}

    # hospitals that received patients from other regions, with the PNE registry's name, Comune and province
    ricevuti, rh, rp_ = defaultdict(int), defaultdict(int), defaultdict(int)
    for (a, p, g, h), (n, s_, c) in flussi.items():
        if a == anno:
            ricevuti[h] += n; rh[(g, h)] += n
    ospedali, sig_of, prov_nomi = [], {}, {}
    for h in sorted(ricevuti, key=lambda h: -ricevuti[h]):
        x = stru.get(h)
        com = comuni.get(((x or {}).get("comune") or {}).get("id"))
        pv = province.get(((com or {}).get("provincia") or {}).get("id"))
        extra = {}
        if x and com and pv:
            nome, comune, sigla, tipo_ = titolo(x["descr"]), titolo(com["descr"]), pv["sigla"], tipi.get((x.get("type") or {}).get("id"), "")
        else:   # closed or renumbered since: the report's name, the Istat Comune under its coordinates
            m = comune_di(osp[h]["lon"], osp[h]["lat"])
            if not m:
                err.append(f"ospedale {h} ({osp[h]['nome']}) né nell'anagrafe del PNE né in un Comune Istat"); continue
            nome, comune, sigla, tipo_ = titolo(osp[h]["nome"].title()), m["name"], m["prov_acr"], ""
            extra = {"fuori_anagrafe": 1}
            if REG[h[:3]] != osp[h]["reg"] or (m["reg_istat_code"] not in (osp[h]["reg"], "04")):
                err.append(f"ospedale {h} ({nome}): il Comune {comune} è in un'altra regione")
            prov_nomi.setdefault(sigla, m["prov_name"])
        sig_of[h] = sigla
        ospedali.append({"c": h, "nome": nome, "comune": re.sub(r"\b(A|Ed|Nell')(?=\s|[A-Z])", lambda m_: m_.group(1).lower(), comune), "sigla": sigla, "reg": osp[h]["reg"],
                         "tipo": tipo_, "lon": osp[h]["lon"], "lat": osp[h]["lat"], "n": ricevuti[h], "vol": vol[h],
                         **({"posto": osp[h]["posto"]} if osp[h].get("posto") else {}), **extra})
    nomi_pv = {**prov_nomi, **{x["sigla"]: x["descr"].strip() for x in province.values()}, BG: BG_NOME}
    nodo = lambda o: BG if o["reg"] == BG else o["sigla"]   # the Bambino Gesù is a point of arrival of its own
    for o in ospedali:
        sig_of[o["c"]] = nodo(o)
    arrivo = {}
    for o in ospedali:
        a_ = arrivo.setdefault(nodo(o), {"nome": nomi_pv[nodo(o)], "reg": o["reg"], "n": 0, "x": 0.0, "y": 0.0})
        if a_["reg"] != o["reg"]:
            err.append(f"provincia {o['sigla']} in due regioni")
        a_["n"] += o["n"]; a_["x"] += o["n"] * o["lon"]; a_["y"] += o["n"] * o["lat"]
    for a_ in arrivo.values():
        a_["lon"], a_["lat"] = round(a_.pop("x") / a_["n"], 4), round(a_.pop("y") / a_["n"], 4)
    for (g, h), n in rh.items():
        if h in sig_of:
            rp_[(g, sig_of[h])] += n
    rp_l = sorted(([g, s_, n] for (g, s_), n in rp_.items()), key=lambda f: -f[2])
    rh_l = sorted(([g, h, n] for (g, h), n in rh.items()), key=lambda f: -f[2])
    for nome, arr, dreg in (("province", rp_l, lambda f: arrivo[f[1]]["reg"]), ("ospedali", rh_l, lambda f: osp[f[1]]["reg"])):
        for k, r in [*regioni.items(), *([(BG, {"out": 0, **bg})] if bg else [])]:
            if sum(f[2] for f in arr if f[0] == k) != r["out"] or sum(f[2] for f in arr if dreg(f) == k) != r["attivi"]:
                err.append(f"{anno} frecce verso {nome}: la regione {k} non torna con partenze o arrivi")

    # Agenas's own split of the stays out of region, «Effettiva» and «Apparente» (column MOB; the report does not define them)
    mob = defaultdict(lambda: defaultdict(int))
    for nome, tipo, fuga in rp.query([col("Regione - Copia"), col("MOB"), tot("fugares")], base + [is_in("ANNO", [anno])]):
        if fuga:
            mob[NOMI_REG[nome]][str(tipo).strip()] += int(fuga)
    for k, r in regioni.items():
        r["out_mob"] = dict(sorted(mob[k].items()))
        if sum(mob[k].values()) != r["out"]:
            err.append(f"{anno} regione {k}: i tipi di mobilità non sommano ai ricoveri fuori regione")

    R = list(regioni.values())
    italia = {k: sum(r[k] for r in R) for k in ("res", "in", "out", "out_ssr", "attivi", "altro", "tot")}
    if bg:   # all of Italy's stays and arrivals, the Bambino Gesù's included
        italia["attivi"] += bg["attivi"]; italia["altro"] += bg["altro"]; italia["tot"] += bg["attivi"] + bg["altro"]
    italia["senza_comune"] = sum(senza.values())
    italia["out_mob"] = {t: sum(r["out_mob"].get(t, 0) for r in R) for t in sorted({t for r in R for t in r["out_mob"]})}
    italia["ospedali"] = sum(1 for v in vol.values() if v)
    italia["ospedali_fuori"] = len(ospedali)
    return {"italia": italia, "regioni": R, **({"bambino_gesu": bg} if bg else {}), "province": province_res, "arrivo": arrivo,
            "ospedali": ospedali, "rp": rp_l, "rh": rh_l}


def aggrega(codice, rp):
    """A sum of interventions (interventi.py, «somma»): their extracts in dati/ merged (totals by region, stays out of
    region by Comune and hospital, hospitals), then the same yearly maps as for one, with residence, Agenas's mobility type
    and the hospitals' volumes queried for all of them at once. Every check of per_la_mappa runs on the sum."""
    err = []
    I = BY_K[codice]
    membri = I["somma"]
    coppie = {(BY_K[m]["sezione"], BY_K[m]["agenas"]) for m in membri}
    base = [is_in("report", sorted({c[0] for c in coppie})), is_in("desc_indi", sorted({c[1] for c in coppie}))]
    presi = {(r[0], r[1]) for r in rp.query([col("report"), col("desc_indi")], base)}
    if presi != coppie:   # the two filters together must take exactly the members
        sys.exit(f"il filtro non prende esattamente gli interventi della somma: {sorted(presi ^ coppie)}")

    ANNI, totali, osp, flussi = None, {}, {}, defaultdict(lambda: [0, 0, 0.0])
    for m in membri:
        d = json.load(open(os.path.join(DATI, f"agenas_stat_{m}.json"), encoding="utf-8"))
        if d["meta"]["report"] != rp.name or d["meta"]["aggiornato"] != rp.refreshed:
            err.append(f"{m}: estratto da un'altra versione del report ({d['meta']['aggiornato']}, ora {rp.refreshed}): rilancialo")
        ANNI = ANNI or d["meta"]["anni"]
        if d["meta"]["anni"] != ANNI:
            err.append(f"{m}: anni {d['meta']['anni']}, non {ANNI}")
        for anno, regs in d["regioni"].items():
            for g, t in regs.items():
                T = totali.setdefault(anno, {}).setdefault(g, {"res": [0, 0], "out": [0, 0], "arr": [0, 0], "alt": [0, 0]})
                for key in T:
                    T[key][0] += t[key][0]; T[key][1] += t[key][1]
        cod = {o["id"]: o["codice"] for o in d["ospedali"]}
        for o in d["ospedali"]:
            o = {k: v for k, v in o.items() if k != "id"}
            h = o["codice"]
            if h in osp and osp[h]["reg"] != o["reg"]:
                err.append(f"ospedale {h} in due regioni: {osp[h]['reg']}, {o['reg']} ({m})")
            if h not in osp or o["ultimo"] > osp[h]["ultimo"]:   # name and place of the latest year
                osp[h] = o
        for a, p_, g, i, n, s_, c in d["flussi"]:
            f = flussi[(a, p_, g, cod[i])]
            f[0] += n; f[1] += s_; f[2] += c
    if err:
        sys.exit("non scrivo:\n  " + "\n  ".join(err[:40]))
    prov = {f["properties"]["k"]: f["properties"] for f in json.load(open(PROV_GEO, encoding="utf-8"))["features"]}
    mappe = {}
    for anno in ANNI:
        fuori = sum(f[0] for (a, *_), f in flussi.items() if a == anno)
        if fuori != sum(t["out"][0] for t in totali[anno].values()):
            err.append(f"{anno}: le righe sommano a {fuori}, i totali di fuga no")
        mappe[anno] = per_la_mappa(rp, base, anno, totali[anno], flussi, osp, volumi(rp, base, anno), prov, err)
        if err:
            break
    if err:
        sys.exit("non scrivo:\n  " + "\n  ".join(err[:40]))

    indice = {"anni": ANNI, "ultimo": ANNI[-1], "pne": None, "somma": membri}
    with open(os.path.join(OUT, f"regioni_agenas_{codice}_anni.json"), "w", encoding="utf-8") as fh:
        json.dump(indice, fh, ensure_ascii=False, separators=(",", ":"))
    for anno, mappa in mappe.items():
        mappa["meta"] = {"fonte": "Agenas, Portale Statistico, «Focus della Mobilità per Patologie Oncologiche e Muscoloscheletriche»",
                         "pagina": PAGE, "report": rp.name, "aggiornato": rp.refreshed, "letto": date.today().isoformat(),
                         "intervento": I["nome"], "somma": [BY_K[m]["agenas"] for m in membri], "codice_pne": None, "anno": anno, "anni": ANNI}
        path = os.path.join(OUT, f"regioni_agenas_{codice}_{anno}.json")
        with open(path, "w", encoding="utf-8") as fh:
            json.dump(mappa, fh, ensure_ascii=False, separators=(",", ":"))
        J = mappa["italia"]
        print(f"{os.path.basename(path)}: {len(membri)} interventi, {J['tot']} ricoveri, fuori {J['out']}, {len(mappa['ospedali'])} ospedali, "
              f"{len(mappa['rp'])} + {len(mappa['rh'])} frecce, {os.path.getsize(path) // 1024} KB")


if __name__ == "__main__":
    for c in sys.argv[1:] or ["107"]:
        main(c)
