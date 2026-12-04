#!/usr/bin/env python3
"""Confronta le cifre scritte nel testo di index.html con i file dei dati.

Ogni cifra nel testo è in uno <span data-k="TERRITORIO:ANNO"> (abusivismo, una cifra decimale),
data-k="permessi:ANNO" (abitazioni autorizzate, intero con il punto delle migliaia)
o data-k="dem:REGIONE:CAMPO" (tabella di Legambiente in demolizioni.csv: CAMPO è una colonna;
la percentuale con una cifra decimale, i conteggi con il punto delle migliaia).
Esce con errore se una cifra non corrisponde. Uso: python3 check_text.py
"""
import csv, html, os, re, sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, ".."))
page = open(os.path.join(ROOT, "index.html"), encoding="utf-8").read()
ab = {}
for r in csv.DictReader(open(os.path.join(ROOT, "data", "abusivismo.csv"), encoding="utf-8")):
    for k, v in r.items():
        if k.isdigit() and v:
            ab[(r["territorio"], int(k))] = float(v)
pe = {int(r["anno"]): int(r["abitazioni_autorizzate"]) for r in csv.DictReader(open(os.path.join(ROOT, "data", "permessi.csv"), encoding="utf-8"))}
dem = {r["regione"]: r for r in csv.DictReader(open(os.path.join(ROOT, "data", "demolizioni.csv"), encoding="utf-8"))}

def it1(v):
    return ("%.1f" % v).replace(".", ",")

def itint(v):
    return "{:,}".format(v).replace(",", ".")

bad = n = 0
for key, shown in re.findall(r'<span data-k="([^"]+)">([^<]*)</span>', page):
    n += 1
    if key.startswith("dem:"):
        _, reg, col = key.split(":")
        if reg not in dem or col not in dem[reg]:
            print("chiave sconosciuta:", key); bad += 1; continue
        v = dem[reg][col]
        want = it1(float(v)) if col == "percentuale_eseguite" else itint(int(v))
        if shown != want:
            print(f"{key}: nel testo {shown!r}, nei dati {want!r}"); bad += 1
        continue
    name, year = key.rsplit(":", 1)
    name = html.unescape(name)
    if name == "permessi":
        want = itint(pe[int(year)])
    else:
        if (name, int(year)) not in ab:
            print("chiave sconosciuta:", key); bad += 1; continue
        want = it1(ab[(name, int(year))])
    if shown != want:
        print(f"{key}: nel testo {shown!r}, nei dati {want!r}"); bad += 1
print(f"{n} cifre controllate, {bad} errori")
sys.exit(1 if bad else 0)
