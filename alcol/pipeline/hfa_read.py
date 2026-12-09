"""Lettura dei file di dati di Istat «Health for All - Italia» (cartella HFA/Data dello zip), senza il programma Windows.

Come sono fatti (ricavato dai file della versione di giugno 2026 e controllato con la «Lista indicatori» Istat,
che dà a ogni indicatore il suo numero: build_data.py verifica nome e numero di ogni indicatore che usa):
  mainlist.ind    l'elenco degli indicatori: un'intestazione «MIF», poi i nomi in campi da 128 byte, nell'ordine dei
                  numeri; dopo il primo nome di ogni gruppo ci sono 2 byte (quanti nomi seguono). Il numero di un
                  indicatore è quindi la posizione del suo campo da 128 byte.
  <blocco>.ind    gli indicatori presenti nel blocco: 2 byte con quanti sono, poi i loro numeri (2 byte ciascuno)
  <blocco>.rid    i codici delle aree del blocco; <blocco>.par i loro nomi
  <blocco>.<anno> i valori dell'anno: float32 little-endian, indicatore per indicatore e, per ciascuno, area per
                  area, nell'ordine di .ind e .rid; -1e8 = dato mancante.
I blocchi: 10000 le regioni (e le ripartizioni, e l'Italia per ultima); 10100 ... 12000 le province di ciascuna
regione, nell'ordine dei codici Istat (10100 Piemonte ... 12000 Sardegna), con la regione per ultima.
"""
import glob, os, re, struct

MISSING = -1e8


def names(D):
    b = open(os.path.join(D, "mainlist.ind"), "rb").read()
    if b[:3] != b"MIF":
        raise ValueError("mainlist.ind: intestazione inattesa")
    toks = [(m.start() + 7, m.group()) for m in re.finditer(rb"[^\x00]+", b[7:])]
    toks = [(s, t.decode("latin1")) for s, t in toks if len(t) >= 2 or t == b"*"]
    out, cur, prev = {}, 0, None
    for s, t in toks:
        if prev is not None:
            cur += (s - prev) // 128
        out[cur] = t.strip()
        prev = s
    return out


def block_ids(D, blk):
    b = open(os.path.join(D, f"{blk}.ind"), "rb").read()
    n = int.from_bytes(b[:2], "little")
    if len(b) != 2 + 2 * n:
        raise ValueError(f"{blk}.ind: lunghezza inattesa")
    return [int.from_bytes(b[2 + 2 * i:4 + 2 * i], "little") for i in range(n)]


def areas(D, blk):
    r = open(os.path.join(D, f"{blk}.rid"), "rb").read()
    p = open(os.path.join(D, f"{blk}.par"), "rb").read()
    codes = [t.decode("latin1").strip() for t in re.findall(rb"[^\x00]+", r)]
    return codes, p


def area_names(D, blk):
    _, p = areas(D, blk)
    return [t.decode("latin1").strip() for t in re.findall(rb"[A-Za-z][^\x00]{2,}", p)][1:]   # [0] is the «CIF@» header


def years(D, blk):
    return sorted(int(f.rsplit(".", 1)[1]) for f in glob.glob(os.path.join(D, f"{blk}.[12][0-9][0-9][0-9]")))


def values(D, blk, year, ids, n_areas):
    b = open(os.path.join(D, f"{blk}.{year}"), "rb").read()
    v = struct.unpack("<%df" % (len(b) // 4), b)
    IDS = block_ids(D, blk)
    if len(v) != len(IDS) * n_areas:
        raise ValueError(f"{blk}.{year}: {len(v)} valori per {len(IDS)} indicatori e {n_areas} aree")
    out = {}
    for i in ids:
        if i not in IDS:
            raise KeyError(f"indicatore {i} assente dal blocco {blk}")
        s = IDS.index(i)
        row = v[s * n_areas:(s + 1) * n_areas]
        out[i] = [None if (x <= MISSING / 10 or x != x) else x for x in row]
    return out
