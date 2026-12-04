#!/usr/bin/env python3
"""Fondo demolizioni del MIT: i Comuni che hanno ricevuto contributi per abbattere opere abusive.

Scarica i sette elenchi di interventi approvati con decreto del ministro delle Infrastrutture
(legge 205/2017, art. 1, comma 26: decreti 565/2020, 349/2021, 537/2021, 285/2022 + 374/2022,
116/2023, 337/2024), ne legge le tabelle e scrive:

  ../data/fondo_interventi.csv  un intervento per riga (decreto, elenco, regione, comune,
                                volumetria, contributo): senza indirizzi, che indicherebbero
                                le case di privati;
  ../data/fondo_comuni.csv      i totali per Comune, con il codice Istat.

Controlli che fermano lo script: la somma dei contributi di ogni elenco deve essere quella scritta
nel decreto; ogni Comune deve trovare il suo codice Istat. L'elenco B del decreto 285/2022 (con
riserva) non è contato, perché il decreto 374/2022 lo sostituisce; l'elenco B del 537/2021 è
contato e segnato «con riserva», perché sul sito del ministero non c'è un decreto che lo sostituisca.

Richiede PyMuPDF (pip install pymupdf). Uso: python3 build_fondo.py --cache DIR
"""
import argparse, csv, io, os, re, sys, unicodedata, urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
DATA = os.path.normpath(os.path.join(HERE, "..", "data"))
UA = {"User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36"}
BASE = "https://trasparenza.mit.gov.it/moduli/downloadFile.php?file=oggetto_allegati/"
ISTAT_COMUNI = "https://www.istat.it/storage/codici-unita-amministrative/Elenco-comuni-italiani.csv"

# decreto, data, pagina di trasparenza.mit.gov.it, file, elenchi: (nome, pagine, totale nel decreto, con riserva)
DECRETI = [
    ("565/2020", "2020-12-09", "archivio28_provvedimenti-amministrativi_0_210702_725_1.html", "203631341020O__ODM_565_ALLEGATO.pdf",
     [("unico", None, 3383272.55, False)]),
    ("349/2021", "2021", "archivio28_provvedimenti-amministrativi_0_212541_725_1.html", "212531143570O__ODM_349_2021_Elenco+allegato+approvati.pdf",
     [("unico", None, 2991167.64, False)]),
    ("537/2021", "2021-12-29", "archivio28_provvedimenti-amministrativi_0_213392_725_1.html", "2261416310O__OM_INFR.GABINETTO.REG_DECRETI%28R%29.0000537.29-12-2021.pdf",
     [("A", (5, 6), 1168663.74, False), ("B", (7, 8), 1154267.74, True)]),
    ("285/2022", "2022-09-16", "archivio28_provvedimenti-amministrativi_0_215956_725_1.html", "223611029040O__OM_INFR.GABINETTO.REG_DECRETI_R_.0000285.16-09-2022.pdf",
     [("A", (5, 6), 1223698.15, False)]),
    ("374/2022", "2022-11-29", "archivio28_provvedimenti-amministrativi_0_215958_725_1.html", "223611032460O__OM_INFR.GABINETTO.REG_DECRETI%28R%29.0000374.29-11-2022.pdf",
     [("B del 285/2022 dopo l'integrazione", "ocr", 936334.30, False)]),
    ("116/2023", "2023-04-27", "archivio28_provvedimenti-amministrativi_0_217167_725_1.html", "231551738130O__ODM_116_27-04-2023.pdf",
     [("unico", None, 2233899.71, False)]),
    # l'elenco A del 337/2024 salta il numero 28 (dal 27 al 29): 37 righe, che sommano il totale del decreto
    ("337/2024", "2024-12-24", "archivio28_provvedimenti-amministrativi_0_223657_725_1.html", "2436410323134571820O__Odm_337_24122024.pdf",
     [("A", (8, 9), 2133909.55, False)]),
]
REGIONI = ["Abruzzo", "Basilicata", "Calabria", "Campania", "Emilia-Romagna", "Friuli-Venezia Giulia", "Lazio", "Liguria",
           "Lombardia", "Marche", "Molise", "Piemonte", "Puglia", "Sardegna", "Sicilia", "Toscana", "Trentino-Alto Adige",
           "Umbria", "Valle d'Aosta", "Veneto"]


def key(s):
    s = unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode().upper()
    return re.sub(r"[^A-Z]", "", s)


REG = {key(r): r for r in REGIONI}
NUM = re.compile(r"^\d{1,3}(\.\d{3})*(,\d+)?$|^\d+(,\d+)?$")


def num(s):
    return float(s.replace(".", "").replace(",", "."))


def get(url, path):
    if not os.path.exists(path):
        req = urllib.request.Request(url, headers=UA)
        with urllib.request.urlopen(req, timeout=120) as r, open(path, "wb") as f:
            f.write(r.read())
    return path


def region_of(cell):
    # a region, also when the PDF splits it ("CAL" / "ABR" / "IA") or repeats it on the next line ("LAZI O LAZI O")
    k = key(re.sub(r"^0\s+", "", cell))
    hits = [rk for rk in REG if k.startswith(rk)]
    return REG[max(hits, key=len)] if hits else None


def rows_from_tables(doc, pages):
    """One row per intervention. A row of the table is a new intervention when it holds the money columns;
    the lines below it (a long description, a name split in two) are merged into it column by column."""
    out = []
    for pn, pg in enumerate(doc, 1):
        if pages and pn not in range(pages[0], pages[1] + 1):
            continue
        for t in pg.find_tables().tables:
            merged = []
            for r in t.extract():
                cells = [re.sub(r"\s+", " ", (c or "")).strip() for c in r]
                money = [x for c in cells for x in c.split() if re.match(r"^\d{1,3}(\.\d{3})*,\d{2}$", x)]
                first = next((c for c in cells if c), "")
                if len(money) >= 2 and re.match(r"^\d{1,3}$", first.split()[0] if first else ""):
                    merged.append(cells)
                elif merged and not money and len(cells) == len(merged[-1]):  # never the totals row
                    merged[-1] = [(a + " " + b).strip() if b else a for a, b in zip(merged[-1], cells)]
            for cells in merged:
                cells = [c for c in cells if c]
                ri = next((i for i, c in enumerate(cells) if region_of(c)), None)
                if ri is None:
                    continue  # the totals row
                reg = region_of(cells[ri])
                rk = key(reg)
                rest = [c for c in cells[ri + 1:] if key(c) not in (rk, rk + rk)]  # the region again, split over two lines
                comune = rest[0]
                nums = [x for c in rest[1:] for x in c.split() if NUM.match(x)]
                if len(nums) < 3:
                    sys.exit(f"riga incompleta: {cells}")
                out.append((reg, comune, num(nums[-3]), num(nums[-1])))
    return out


def rows_from_ocr(doc):
    # 374/2022 is a scan with a text layer: one cell per line; a row is REGIONE, Comune (one or more lines), volume, total, contribution
    lines = [l.strip() for pg in doc for l in pg.get_text().split("\n") if l.strip()]
    out, i = [], 0
    while i < len(lines):
        if lines[i].endswith("-") and i + 1 < len(lines) and key(lines[i] + lines[i + 1]) in REG:  # "EMILIA-" / "ROMAGNA"
            lines[i:i + 2] = [lines[i] + lines[i + 1]]
        if key(lines[i]) in REG and lines[i].isupper():
            reg, j, name = REG[key(lines[i])], i + 1, []
            while j < len(lines) and not NUM.match(lines[j].replace(" ", "")):
                name.append(lines[j]); j += 1
            vals = [lines[k].replace(" ", "") for k in range(j, min(j + 3, len(lines)))]
            if len(vals) == 3 and all(NUM.match(v) for v in vals):
                out.append((reg, " ".join(name), num(vals[0]), num(vals[2])))
                i = j + 3; continue
        i += 1
    return out


def main():
    ap = argparse.ArgumentParser(); ap.add_argument("--cache", required=True); a = ap.parse_args()
    os.makedirs(a.cache, exist_ok=True)
    try:
        import pymupdf
    except ImportError:
        import fitz as pymupdf
    # Istat codes of the comuni
    raw = open(get(ISTAT_COMUNI, os.path.join(a.cache, "Elenco-comuni-italiani.csv")), "rb").read().decode("latin-1")
    rd = list(csv.reader(io.StringIO(raw), delimiter=";"))
    h = rd[0]
    ci = next(i for i, x in enumerate(h) if "Codice Comune formato alfanumerico" in x)
    ni = next(i for i, x in enumerate(h) if x.startswith("Denominazione in italiano"))
    ri = next(i for i, x in enumerate(h) if x.startswith("Denominazione Regione"))
    si = next(i for i, x in enumerate(h) if "Sigla automobilistica" in x)
    ISTAT = {}
    for r in rd[1:]:
        if len(r) > max(ci, ni, ri, si):
            ISTAT[(key(r[ri].split("/")[0]), key(r[ni]))] = (r[ci], r[ni], r[si])
    ALIAS = {}  # name in a decree -> name in the Istat list, added only when a check fails and the match is certain

    rows = []
    for dec, data, page, fname, lists in DECRETI:
        pdf = get(BASE + fname, os.path.join(a.cache, re.sub(r"[^A-Za-z0-9._-]", "_", fname)))
        doc = pymupdf.open(pdf)
        for nome, pages, tot, ris in lists:
            rr = rows_from_ocr(doc) if pages == "ocr" else rows_from_tables(doc, pages)
            s = round(sum(r[3] for r in rr), 2)
            if abs(s - tot) > 0.05:
                sys.exit(f"{dec} elenco {nome}: contributi {s:,.2f} contro {tot:,.2f} nel decreto ({len(rr)} righe)")
            print(f"{dec} elenco {nome}: {len(rr)} interventi, {s:,.2f} euro, come nel decreto")
            for reg, com, vol, eur in rr:
                k = (key(reg), key(ALIAS.get(com, com)))
                if k not in ISTAT:
                    # a name the PDF split or repeated: the longest comune of that region whose name starts the cell
                    hits = [c for (r_, c) in ISTAT if r_ == k[0] and k[1].startswith(c)]
                    if not hits:
                        sys.exit(f"Comune non trovato nell'elenco Istat: {com} ({reg}, decreto {dec})")
                    k = (k[0], max(hits, key=len))
                cod, nome_istat, sigla = ISTAT[k]
                rows.append(dict(decreto=dec, data=data, elenco=nome, con_riserva="sì" if ris else "", regione=reg,
                                 comune=nome_istat, provincia=sigla, codice_istat=cod, volumetria_mc=f"{vol:.2f}", contributo_euro=f"{eur:.2f}",
                                 fonte="https://trasparenza.mit.gov.it/" + page))
    with open(os.path.join(DATA, "fondo_interventi.csv"), "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=list(rows[0])); w.writeheader(); w.writerows(rows)
    agg = {}
    for r in rows:
        g = agg.setdefault(r["codice_istat"], dict(codice_istat=r["codice_istat"], comune=r["comune"], provincia=r["provincia"], regione=r["regione"],
                                                   interventi=0, volumetria_mc=0.0, contributo_euro=0.0, decreti=set()))
        g["interventi"] += 1; g["volumetria_mc"] += float(r["volumetria_mc"]); g["contributo_euro"] += float(r["contributo_euro"]); g["decreti"].add(r["decreto"])
    out = sorted(agg.values(), key=lambda g: -g["contributo_euro"])
    for g in out:
        g["volumetria_mc"] = f"{g['volumetria_mc']:.2f}"; g["contributo_euro"] = f"{g['contributo_euro']:.2f}"; g["decreti"] = " ".join(sorted(g["decreti"], key=lambda d: (d[-4:], int(d.split("/")[0]))))
    with open(os.path.join(DATA, "fondo_comuni.csv"), "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=list(out[0])); w.writeheader(); w.writerows(out)
    print(f"{len(rows)} interventi in {len(out)} Comuni, {sum(float(r['contributo_euro']) for r in rows):,.2f} euro")


if __name__ == "__main__":
    main()
