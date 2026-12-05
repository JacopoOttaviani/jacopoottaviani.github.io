#!/usr/bin/env python3
"""Abbatti l'abuso 2023: le tabelle trascritte a mano, rilette nel PDF di Legambiente.

Scarica il rapporto (una volta, nella cache), legge il testo delle sue tabelle con PyMuPDF e lo
confronta con i file scritti a mano in ../data:

  demolizioni.csv            immobili trascritti (p. 17) e pratiche al prefetto (p. 19) delle cinque
                             regioni e del totale;
  province_demolizioni.csv   le province nelle tabelle delle esecuzioni (p. 14), delle trascrizioni
                             (p. 18) e delle pratiche al prefetto (p. 20);
  capoluoghi_demolizioni.csv i Comuni capoluogo nelle stesse tre tabelle (pp. 15, 19 e 21);
  capoluoghi_citazioni.csv   le frasi del rapporto su ogni capoluogo.

Si ferma se un numero non è quello stampato, se una casella vuota nel PDF è piena nel file o il
contrario, se una tabella ha un nome in più o in meno del file, o se una citazione non si trova,
alla lettera, nella sua pagina (i tagli segnati con « […] »), o non nomina il suo Comune.

Nel PDF ogni casella è una riga di testo e le caselle vuote mancano: una riga della tabella comincia
con la regione e il nome (Comune o provincia) e prende i numeri che seguono, fino alla prima riga
che non è un numero. Le righe delle tabelle regionali cominciano con la regione e un numero.

Due righe stampano una popolazione diversa da quella delle altre tabelle, perché vengono dai soli
questionari del 2021 e del 2023: Roma nelle pratiche al prefetto, 1.637.841 abitanti per la
provincia (p. 20) e 1.045.185 per il Comune (p. 21). Lo script le controlla contro quei numeri.

Richiede PyMuPDF (pip install pymupdf). Uso: python3 check_abbatti.py --cache DIR
"""
import argparse, csv, os, re, sys, unicodedata, urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
DATA = os.path.normpath(os.path.join(HERE, "..", "data"))
UA = {"User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36"}
PDF_URL = "https://www.legambiente.it/wp-content/uploads/2023/10/Abbatti-Abuso_report2023.pdf"
PDF_FILE = "Abbatti-Abuso_report2023.pdf"
REGIONI = {"Sicilia", "Lazio", "Campania", "Puglia", "Calabria"}
TOTALE = {"TOTALE", "TOTALI"}
NUM = re.compile(r"^\d{1,3}(\.\d{3})*(,\d+)?$")
TEMI = {"eseguite", "provincia", "trascritti", "prefetto"}
# the two rows that print another population (see above): (page, name) -> population
POP_2021_2023 = {(20, "Roma"): 1637841, (21, "Roma"): 1045185}


def get(url, path):
    if not os.path.exists(path):
        req = urllib.request.Request(url, headers=UA)
        with urllib.request.urlopen(req, timeout=120) as r, open(path, "wb") as f:
            f.write(r.read())
    return path


def num(s):
    return float(s.replace(".", "").replace(",", "."))


def val(s):
    return None if s is None or str(s).strip() == "" else float(s)


def lines_of(doc, page):
    return [l.strip() for l in doc[page - 1].get_text().split("\n")]


def named_rows(lines, names):
    """{name: [numbers]} for the rows that start with a region and a name; blank cells are missing lines.
    A name the PDF breaks over two lines ("Barletta Andria" / "Trani") is joined when the file has it whole."""
    out = {}
    for i, l in enumerate(lines[:-1]):
        nxt = lines[i + 1]
        if l in REGIONI and nxt and not NUM.match(nxt) and nxt not in REGIONI:
            j, cells = i + 2, []
            if i + 2 < len(lines) and f"{nxt} {lines[i + 2]}" in names:
                nxt, j = f"{nxt} {lines[i + 2]}", i + 3
            while j < len(lines) and NUM.match(lines[j]):
                cells.append(num(lines[j])); j += 1
            name = nxt.rstrip("*").strip()
            if name in out:
                sys.exit(f"due righe per {name} nella stessa pagina")
            out[name] = (l, cells)
    return out


def region_rows(lines):
    """{region or 'Totale': [numbers]} for the regional tables, whose rows start with a region and a number."""
    out = {}
    for i, l in enumerate(lines[:-1]):
        if (l in REGIONI or l in TOTALE) and NUM.match(lines[i + 1]):
            j, cells = i + 1, []
            while j < len(lines) and NUM.match(lines[j]):
                cells.append(num(lines[j])); j += 1
            out["Totale" if l in TOTALE else l] = cells
    return out


def same(printed, expected):
    """printed: numbers read in the PDF; expected: values from the file, None for a blank cell (always the last ones)."""
    exp = list(expected)
    while exp and exp[-1] is None:
        exp.pop()
    if None in exp:
        return False
    return len(printed) == len(exp) and all(e == "*" or abs(p - e) < 1e-9 for p, e in zip(printed, exp))


def check_table(errors, label, page, rows, expect, optional=()):
    """rows from the PDF, expect {name: (region, [values])}; names in `optional` (no data at all) may be absent."""
    for name, (reg, values) in expect.items():
        if name not in rows:
            if name not in optional:
                errors.append(f"p. {page}, {label}: {name} non c'è nel PDF")
            continue
        preg, printed = rows[name]
        if preg != reg:
            errors.append(f"p. {page}, {label}: {name} è in {preg} nel PDF, in {reg} nel file")
        if not same(printed, values):
            errors.append(f"p. {page}, {label}: {name} stampa {printed}, il file ha {values}")
    for name in rows:
        if name not in expect:
            errors.append(f"p. {page}, {label}: {name} è nel PDF e non nel file")


def norm(s):
    s = s.replace("­\n", "").replace("­", "").replace("’", "'").replace("‘", "'")
    return re.sub(r"\s+", " ", s).strip()


def key(s):
    s = unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode().upper()
    return re.sub(r"[^A-Z]", "", s)


def main():
    ap = argparse.ArgumentParser(); ap.add_argument("--cache", required=True); a = ap.parse_args()
    os.makedirs(a.cache, exist_ok=True)
    try:
        import pymupdf
    except ImportError:
        import fitz as pymupdf
    doc = pymupdf.open(get(PDF_URL, os.path.join(a.cache, PDF_FILE)))
    rd = lambda f: list(csv.DictReader(open(os.path.join(DATA, f), encoding="utf-8")))
    reg, prov, capo, cit = rd("demolizioni.csv"), rd("province_demolizioni.csv"), rd("capoluoghi_demolizioni.csv"), rd("capoluoghi_citazioni.csv")
    errors = []

    # regions: p. 17 [popolazione, risposte, emesse, cittadini per ordinanza, trascritti, %],
    #          p. 19 [popolazione, risposte, emesse, pratiche, %]; population and ratio are not in the file
    for page, cols in ((17, ["*", "comuni_risposte_complete", "ordinanze_emesse", "*", "trascritti", "percentuale_trascritti"]),
                       (19, ["*", "comuni_risposte_complete", "ordinanze_emesse", "pratiche_prefetto", "percentuale_pratiche"])):
        rows = region_rows(lines_of(doc, page))
        for r in reg:
            name = r["regione"]
            if name not in rows:
                errors.append(f"p. {page}, tabella regionale: {name} non c'è nel PDF"); continue
            exp = [c if c == "*" else val(r[c]) for c in cols]
            if not same(rows[name], exp):
                errors.append(f"p. {page}, tabella regionale: {name} stampa {rows[name]}, il file ha {exp}")
        for name in rows:
            if name not in {r["regione"] for r in reg}:
                errors.append(f"p. {page}, tabella regionale: {name} è nel PDF e non nel file")

    # provinces: p. 14 [popolazione, risposte, emesse, cittadini per ordinanza, eseguite, %],
    #            p. 18 [popolazione, trascritti, %], p. 20 [popolazione, pratiche, %]
    empty = {p["provincia"] for p in prov if not p["comuni_risposte_complete"].strip() or p["comuni_risposte_complete"] == "0"}
    for page, label, cols in ((14, "esecuzioni per provincia", ["popolazione_risposte", "comuni_risposte_complete", "ordinanze_emesse", "*", "ordinanze_eseguite", "percentuale_eseguite"]),
                              (18, "trascrizioni per provincia", ["popolazione_risposte", "trascritti", "percentuale_trascritti"]),
                              (20, "pratiche al prefetto per provincia", ["popolazione_risposte", "pratiche_prefetto", "percentuale_pratiche"])):
        expect = {}
        for p in prov:
            exp = [c if c == "*" else val(p[c]) for c in cols]
            if (page, p["provincia"]) in POP_2021_2023:
                exp[0] = POP_2021_2023[(page, p["provincia"])]
            if p["provincia"] in empty:
                exp = [None] * len(cols)
            expect[p["provincia"]] = (p["regione"], exp)
        check_table(errors, label, page, named_rows(lines_of(doc, page), set(expect)), expect, optional=empty)

    # capitals: p. 15 [popolazione, emesse, cittadini per ordinanza, eseguite, %],
    #           p. 19 [popolazione, trascritti, %], p. 21 [popolazione, pratiche, %]
    for page, label, cols in ((15, "esecuzioni nei capoluoghi", ["popolazione", "ordinanze_emesse", "cittadini_per_ordinanza", "ordinanze_eseguite", "percentuale_eseguite"]),
                              (19, "trascrizioni nei capoluoghi", ["popolazione", "trascritti", "percentuale_trascritti"]),
                              (21, "pratiche al prefetto nei capoluoghi", ["popolazione", "pratiche_prefetto", "percentuale_pratiche"])):
        expect = {}
        for c in capo:
            exp = [val(c[k]) for k in cols]
            if (page, c["comune"]) in POP_2021_2023:
                exp[0] = POP_2021_2023[(page, c["comune"])]
            expect[c["comune"]] = (c["regione"], exp)
        # p. 19 also holds the regional table of the prefetto figures: its rows start with a number, so named_rows skips them
        check_table(errors, label, page, named_rows(lines_of(doc, page), set(expect)), expect)
    for c in capo:
        if c["pagine"] != "15, 19, 21":
            errors.append(f"{c['comune']}: pagine «{c['pagine']}», le tabelle dei capoluoghi sono alle pagine 15, 19 e 21")

    # quotes: verbatim on their page, cuts marked […], naming their capital
    by_sigla = {c["sigla"]: c for c in capo}
    pages = {}
    for q in cit:
        c = by_sigla.get(q["sigla"])
        if not c:
            errors.append(f"citazione per {q['sigla']}, che non è tra i capoluoghi"); continue
        if q["tema"] not in TEMI:
            errors.append(f"citazione di {c['comune']}: tema «{q['tema']}» (ammessi: {', '.join(sorted(TEMI))})")
        p = int(q["pagina"])
        if p not in pages:
            pages[p] = norm(doc[p - 1].get_text())
        text, at = pages[p], 0
        for part in (norm(s) for s in q["citazione"].split("[…]")):
            if not part:
                continue
            i = text.find(part, at)
            if i < 0:
                errors.append(f"citazione di {c['comune']}: «{part[:70]}…» non è alla lettera a p. {p}"); break
            at = i + len(part)
        if key(c["comune"]) not in key(q["citazione"]):
            errors.append(f"citazione di {c['comune']} (p. {p}): non nomina {c['comune']}")

    if errors:
        sys.exit("\n".join(errors))
    print(f"ok: {len(reg)} righe regionali (pp. 17, 19), {len(prov)} province (pp. 14, 18, 20), "
          f"{len(capo)} capoluoghi (pp. 15, 19, 21) e {len(cit)} citazioni corrispondono al PDF")


if __name__ == "__main__":
    main()
