#!/usr/bin/env python3
"""Ricoveri per cirrosi epatica alcol-correlata per area di residenza, dal Programma Nazionale Esiti (PNE) di Agenas,
per la quarta mappa della vista «Italia» di «L'alcol in Italia» (jacopoottaviani.com/alcol/).

Fonte: Agenas, Programma Nazionale Esiti, edizione 2026, indicatore 709 «Ospedalizzazioni per cirrosi epatica
alcol-correlata» (https://pne.agenas.it/ospedaliera/indicatori/709), protocollo:
https://pne.agenas.it/assets/documentation/protocolli/pro_709.pdf
  - ricoveri ordinari di residenti in Italia dai 35 anni in su, con diagnosi principale ICD-9-CM 571.2, oppure 789.5
    (ascite) con 571.2 tra le secondarie; esclusi i trasferiti da un'altra struttura; per 1.000 residenti di 35 anni
    e più, aggiustato per età e genere; per anno, dal 2017;
  - per area di residenza: 119 aree, quasi tutte aziende sanitarie (ASL, ATS in Lombardia, ULSS in Veneto, ASP in
    Calabria e Sicilia), province in Toscana, Marche, Molise, Friuli Venezia Giulia e Sardegna (le otto del 2005-2016).

Lo script legge i dati dalle stesse richieste che fa il sito del PNE, senza chiavi:
  /pne/edizioni, /pne/indicatori, /pne/valori-types, /pne/asl, /pne/regioni,
  /pne/valori/by  con il tipo TERRITORIALE_ASL_TREND_TIPO_4 (la serie storica di ogni area, quella della mappa) e
                  TERRITORIALE_ASL_TIPO_4 (la tabella dei risultati dell'ultimo anno, per controllo),
e i confini delle aree che il PNE usa per le sue mappe: /assets/data/map/asl.json.

Scelte (scritte anche nella pagina, in «Fonti e dati»):
  - la mappa usa la serie storica, fatta per confrontare gli anni; nella tabella dei risultati dell'ultimo anno il
    tasso aggiustato di alcune aree differisce di 0,01 per 1.000: lo script le conta (scarto_tabella), la pagina dice quante;
  - i tassi sono moltiplicati per 100: ricoveri ogni 100.000 residenti di 35 anni e più (0,19 per 1.000 = 19);
  - l'Italia ha solo il tasso grezzo: è il riferimento della classifica, come nel PNE;
  - nessun CSV da scaricare: la pagina mostra i dati e rimanda al sito del PNE.
Nota, non scritta nella pagina: il piè di pagina del sito di Agenas dice che i suoi contenuti «possono essere utilizzati
esclusivamente per le attività di cui al d.lgs 171/2016».

Controlli che fermano lo script senza scrivere nulla:
  - l'edizione in corso deve essere la 2026 e l'indicatore 709 deve avere il nome atteso;
  - 119 aree, ognuna con tutti gli anni dal 2017 al 2025 e con tasso e intervallo aggiustati;
  - i codici delle aree devono essere quelli dei confini, uno per uno;
  - ogni anno la somma dei ricoveri delle aree deve dare quelli dell'Italia, con uno scarto di al più 2;
  - i ricoveri dell'ultimo anno nella serie devono essere quelli della tabella dei risultati, e il tasso aggiustato
    non può differire da quello della tabella per più di 0,01 per 1.000;
  - i valori letti il 9 dicembre 2026 (VALORI_NOTI) non devono essere cambiati.

Uso:  python3 build_agenas.py [--cache DIR]
"""
import argparse, json, os, re, sys, urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from build_data import simplify, bbox, UA   # the same simplification as the provinces and regions

OUT = os.path.normpath(os.path.join(HERE, "..", "data"))
SITE = "https://pne.agenas.it"
API = SITE + "/pne"
PAGE = SITE + "/ospedaliera/indicatori/709"
PROTOCOLLO = SITE + "/assets/documentation/protocolli/pro_709.pdf"
EDIZIONE, INDICATORE, NOME_IND = "2026", 709, "Ospedalizzazioni per cirrosi epatica alcol-correlata"
ANNI = [str(y) for y in range(2017, 2026)]
ITALIA = "000001"
# PNE's region codes (the ministry's) to the keys of the map's regions (Istat's, with 21 and 22 for Bolzano and Trento)
REG = {"010": "01", "020": "02", "030": "03", "041": "21", "042": "22", "050": "05", "060": "06", "070": "07", "080": "08",
       "090": "09", "100": "10", "110": "11", "120": "12", "130": "13", "140": "14", "150": "15", "160": "16", "170": "17",
       "180": "18", "190": "19", "200": "20"}
# read on 2026-12-09 from the PNE site (table and series of indicator 709): if one changes, the script stops
VALORI_NOTI = [
    ("italia", "2025", "n", 7515), ("italia", "2017", "n", 9561), ("italia", "2025", "g", 19),
    ("160115", "2025", "v", 40), ("190209", "2025", "v", 4), ("120201", "2025", "n", 136), ("080106", "2025", "n", 10),
]
# names: Agenas's, with capitals and spaces tidied; a few written out
NOMI = {
    "041201": "Azienda sanitaria di Bolzano",
    "170201": "ASP Potenza", "170202": "ASM Matera",
    "106000": "Provincia del Medio Campidano", "105000": "Provincia dell'Ogliastra",
}
CORTI = {"041201": "Bolzano"}


def get(url, cache, name):
    path = os.path.join(cache, name)
    if not os.path.exists(path):
        print("scarico", url)
        req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "application/json"})
        with urllib.request.urlopen(req, timeout=300) as r, open(path + ".part", "wb") as f:
            f.write(r.read())
        os.replace(path + ".part", path)
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def content(d):
    return d["content"] if isinstance(d, dict) and "content" in d else d


def nome(code, descr):
    if code in NOMI:
        return NOMI[code]
    s = re.sub(r"\s+", " ", descr).strip().replace("Citta'", "Città")
    s = re.sub(r"\b(Di|Della|Del)\b", lambda m: m.group(1).lower(), s).replace(" Dell'", " dell'")
    s = re.sub(r"'([a-z])", lambda m: "'" + m.group(1).upper(), s)   # dell'insubria, L'aquila
    s = re.sub(r"^Ats ", "ATS ", s)
    s = re.sub(r"^Ausl ", "AUSL ", s).replace("Azienda Usl ", "AUSL ")
    s = re.sub(r"^Azienda Ulss N\. ", "ULSS ", s).replace("AUSL Umbria N. ", "AUSL Umbria ")
    s = re.sub(r"^(A\.S\.P\.|Asp)( di)? ", "ASP ", s)
    s = re.sub(r"^ASL ([A-Z][a-z]{1,2}\d?)$", lambda m: "ASL " + m.group(1).upper(), s)   # ASL To3, ASL Ba
    return s


def corto(code, n):
    if code in CORTI:
        return CORTI[code]
    n = re.sub(r"^Provincia (di |del |dell')", "", n)
    return re.sub(r"^ATS (della |dell'|di )", "ATS ", n).replace("Città Metropolitana di ", "")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--cache", default=os.path.join(HERE, "cache", "agenas"))
    a = ap.parse_args()
    os.makedirs(a.cache, exist_ok=True)
    err = []

    ed = [e for e in content(get(API + "/edizioni?unpaged=true", a.cache, "edizioni.json")) if e.get("stato") == "IN_CORSO"]
    if len(ed) != 1 or ed[0]["descr"] != EDIZIONE:
        sys.exit(f"edizione in corso: {[e['descr'] for e in ed]}, attesa {EDIZIONE}: controllare l'indicatore e i valori noti")
    E = ed[0]["id"]
    q = f"edizione={E}&unpaged=true"
    ind = [i for i in content(get(f"{API}/indicatori?{q}", a.cache, "indicatori.json")) if i.get("codice") == INDICATORE]
    if len(ind) != 1 or ind[0]["descr"] != NOME_IND:
        sys.exit(f"indicatore {INDICATORE}: {[i.get('descr') for i in ind]}")
    I = ind[0]["id"]
    vt = {t["codice"]: t["id"] for t in content(get(API + "/valori-types?unpaged=true", a.cache, "valori-types.json"))}
    asl = {x["id"]: x for x in content(get(f"{API}/asl?{q}", a.cache, "asl.json"))}
    reg = {x["id"]: x["codice"] for x in content(get(f"{API}/regioni?{q}", a.cache, "regioni.json"))}
    serie = content(get(f"{API}/valori/by?{q}&indicatore={I}&type={vt['TERRITORIALE_ASL_TREND_TIPO_4']}", a.cache, "serie.json"))
    tabella = content(get(f"{API}/valori/by?{q}&indicatore={I}&type={vt['TERRITORIALE_ASL_TIPO_4']}", a.cache, "tabella.json"))
    geo = get(SITE + "/assets/data/map/asl.json", a.cache, "confini_asl.json")

    def code(v): return asl[v["asl"]["id"]]["codice"]
    S = {code(v): {r["anno"]: r for r in v["valore"]} for v in serie}
    T = {code(v): v["valore"] for v in tabella}
    G = {f["properties"]["COD_ASL"]: f for f in geo["features"]}
    aree = sorted(c for c in S if c != ITALIA)

    # ── checks ──
    if ITALIA not in S: err.append("manca l'Italia nella serie")
    if len(aree) != 119: err.append(f"{len(aree)} aree, attese 119")
    if set(aree) != set(G): err.append(f"codici diversi dai confini: dati senza confini {sorted(set(aree) - set(G))}, confini senza dati {sorted(set(G) - set(aree))}")
    num = lambda x: x not in (None, "", "666")
    for c in aree + [ITALIA]:
        ys = sorted(S.get(c, {}))
        if ys != ANNI: err.append(f"{c}: anni {ys}")
        for y in ys:
            r = S[c][y]
            if not num(r.get("n")) or not num(r.get("tasso_grezzo")): err.append(f"{c} {y}: manca n o tasso grezzo")
            if c != ITALIA and not all(num(r.get(f)) for f in ("tasso_adj", "inf_adj", "sup_adj")): err.append(f"{c} {y}: manca il tasso aggiustato")
    for c in aree:
        if c not in T or T[c].get("n") != S[c][ANNI[-1]]["n"]: err.append(f"{c}: ricoveri {ANNI[-1]} diversi dalla tabella dei risultati")
        r = asl[next(v["asl"]["id"] for v in serie if code(v) == c)].get("regione") or {}
        if REG.get(reg.get(r.get("id"))) is None: err.append(f"{c}: regione sconosciuta")
    diff = [c for c in aree if c in T and num(T[c].get("tasso_adj")) and T[c]["tasso_adj"] != S[c][ANNI[-1]]["tasso_adj"]]
    for c in diff:
        if abs(float(T[c]["tasso_adj"]) - float(S[c][ANNI[-1]]["tasso_adj"])) > 0.0100001:
            err.append(f"{c}: tasso {ANNI[-1]} della serie {S[c][ANNI[-1]]['tasso_adj']}, della tabella {T[c]['tasso_adj']}")
    if not err:
        for y in ANNI:
            s, it = sum(int(S[c][y]["n"]) for c in aree), int(S[ITALIA][y]["n"])
            if abs(s - it) > 2: err.append(f"{y}: le aree sommano {s} ricoveri, l'Italia {it}")
    if err:
        print("\n".join(err)); sys.exit(f"{len(err)} controlli non superati: niente è stato scritto")

    # ── data: rates per 100,000 residents aged 35+ (Agenas's per 1,000 × 100, two decimals: whole numbers) ──
    h = lambda x: round(float(x) * 100)
    italia = {y: {"n": int(S[ITALIA][y]["n"]), "g": h(S[ITALIA][y]["tasso_grezzo"])} for y in ANNI}
    out_aree = {}
    for c in aree:
        rid = asl[next(v["asl"]["id"] for v in serie if code(v) == c)]["regione"]["id"]
        n = nome(c, asl[next(v["asl"]["id"] for v in serie if code(v) == c)]["descr"])
        out_aree[c] = {"nome": n, "corto": corto(c, n), "reg": REG[reg[rid]],
                       "y": {y: {"n": int(S[c][y]["n"]), "g": h(S[c][y]["tasso_grezzo"]), "v": h(S[c][y]["tasso_adj"]),
                                 "lo": h(S[c][y]["inf_adj"]), "hi": h(S[c][y]["sup_adj"])} for y in ANNI}}
    for c, y, f, want in VALORI_NOTI:
        got = (italia[y] if c == "italia" else out_aree[c]["y"][y])[f]
        if got != want: err.append(f"{c} {y} {f}: {got}, letto il 2026-12-09 {want}")
    names = [o["nome"] for o in out_aree.values()]
    if len(set(names)) != len(names): err.append("due aree con lo stesso nome")
    if err:
        print("\n".join(err)); sys.exit(f"{len(err)} controlli non superati: niente è stato scritto")

    feats = []
    for c in aree:
        g = simplify(G[c]["geometry"], 0.0025, 4, 4e-5)   # as the provinces
        o = out_aree[c]
        feats.append({"type": "Feature", "id": int(c), "properties": {"k": c, "nome": o["nome"], "reg": o["reg"], "bbox": bbox(g)}, "geometry": g})
    dati = {
        "fonte": {"pagina": PAGE, "protocollo": PROTOCOLLO, "api": API, "confini": SITE + "/assets/data/map/asl.json", "edizione": EDIZIONE},
        "anni": ANNI, "italia": italia, "aree": out_aree,
        # areas whose adjusted rate in the last year differs (by 0.01 per 1,000) between the series and the results table
        "scarto_tabella": {"anno": ANNI[-1], "aree": len(diff)},
    }
    with open(os.path.join(OUT, "agenas.json"), "w", encoding="utf-8") as fo:
        json.dump(dati, fo, ensure_ascii=False, separators=(",", ":"))
    with open(os.path.join(OUT, "asl.geojson"), "w", encoding="utf-8") as fo:
        json.dump({"type": "FeatureCollection", "features": feats}, fo, ensure_ascii=False, separators=(",", ":"))

    last = ANNI[-1]
    top = sorted(aree, key=lambda c: -out_aree[c]["y"][last]["v"])
    print(f"Agenas PNE {EDIZIONE}, indicatore {INDICATORE}: {len(aree)} aree, {ANNI[0]}-{last}; Italia {last}: {italia[last]['n']} ricoveri, {italia[last]['g']} per 100.000 (35+)")
    print("più alti:", [(out_aree[c]["corto"], out_aree[c]["y"][last]["v"]) for c in top[:4]], " più bassi:", [(out_aree[c]["corto"], out_aree[c]["y"][last]["v"]) for c in top[-3:]])
    for n in ("agenas.json", "asl.geojson"):
        print(n, os.path.getsize(os.path.join(OUT, n)) // 1024, "KB")


if __name__ == "__main__":
    main()
