"""Every intervention of interventi.py through both pipelines, then ../data/interventi.json, the page's menu: for each, what
it can show. «aree»: build_flussi.py wrote ../data/flussi_<k>.json (PNE, last year, areas → hospitals); «regioni»:
build_agenas_stat.py wrote the yearly ../data/regioni_agenas_<k>_*.json (Agenas's Portale Statistico, complete flows);
«pne_ok»: the Agenas stays matched the PNE's hospital by hospital in the last year (else the page does not say the two
sources hold the same stays). An intervention with neither view is left out of the menu. One line per intervention.

    python3 build_tutti.py            # all
    python3 build_tutti.py 124 135    # some (the others keep their last state)
"""
import json, math, os, subprocess, sys
from interventi import INTERVENTI, SEZIONI, nota_somma

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.normpath(os.path.join(HERE, "..", "data"))
INDICE = os.path.join(OUT, "interventi.json")


def run(args):
    p = subprocess.run([sys.executable] + args, cwd=HERE, capture_output=True, text=True)
    lines = (p.stdout + p.stderr).strip().splitlines()
    why = " / ".join(l.strip() for l in lines if l.strip().startswith(("ERRORE", "non scrivo", "edizione", "indicatore", "intervento", "anni", "il report"))
                     or l.startswith("  ")) or (lines[-1] if lines else "")
    return p.returncode == 0, why[:400]


# the map's five colour classes: a window of the doubling ladder, the one whose middle class is nearest (log scale) the
# median out-of-region share of the regions in the latest Agenas year, or, with no Regioni view, of the PNE areas with at
# least 20 residents' stays; fixed per operation, so the classes do not change with the year shown
LADDERS = [[1.5, 3, 6, 12], [3, 6, 12, 25], [6, 12, 25, 50]]


def classi(k, regioni, aree):
    if regioni:
        ix = json.load(open(os.path.join(OUT, f"regioni_agenas_{k}_anni.json"), encoding="utf-8"))
        units = json.load(open(os.path.join(OUT, f"regioni_agenas_{k}_{ix['ultimo']}.json"), encoding="utf-8"))["regioni"]
        units = [u for u in units if u["res"]]
    else:
        units = [u for u in json.load(open(os.path.join(OUT, f"flussi_{k}.json"), encoding="utf-8"))["aree"] if u["res"]]
        units = [u for u in units if u["res"] >= 20] or units
    sh = sorted(100 * u["out"] / u["res"] for u in units)
    med = (sh[len(sh) // 2] if sh else 0) or 0.1
    far = lambda w: abs(math.log(med) - math.log(math.sqrt(w[1] * w[2])))
    return min(LADDERS, key=lambda w: (far(w), w != LADDERS[1]))


def main(only):
    old = {x["k"]: x for x in json.load(open(INDICE, encoding="utf-8"))} if os.path.exists(INDICE) else {}
    ind = json.load(open(os.path.join(HERE, "cache", "indicatori.json"), encoding="utf-8"))
    ind = {str(i["codice"]): i["descr"].strip() for i in (ind["content"] if isinstance(ind, dict) else ind)}
    ind[None] = ""
    fatti = {}
    # the sums («somma», interventi.py) read their members' extracts: built last, listed where interventi.py puts them
    for I in sorted(INTERVENTI, key=lambda I: bool(I.get("somma"))):
        k = I["k"]
        if only and k not in only:
            if k in old:
                fatti[k] = old[k]
            continue
        pk = I.get("pne", k)
        aree, why_a = run(["build_flussi.py", "--indicatore", pk]) if pk else (False, I.get("perche_aree", "nessun indicatore del PNE conta gli stessi ricoveri"))
        regioni, why_r = run(["build_agenas_stat.py", k]) if I.get("regioni", True) else (False, I["perche"])
        x = {"k": k, "sezione": SEZIONI[I["sezione"]], "nome": I["nome"], "frase": I["frase"], "agenas": I["agenas"], "pne": ind.get(I.get("pne", k), ""),
             **({"nota": I["nota"]} if I.get("nota") else {}), **({"somma": [m for m in I["somma"]], "nota": nota_somma(I)} if I.get("somma") else {}), **({"titolo": I["titolo"]} if I.get("titolo") else {}), "aree": aree, "regioni": regioni,
             # the page states why a view is missing only when it was left out on purpose; a failed run is the log's business
             **({"senza_aree": why_a} if not aree and not pk else {}), **({"senza_regioni": why_r} if not regioni and I.get("regioni", True) is False else {})}
        if regioni:
            ix = json.load(open(os.path.join(OUT, f"regioni_agenas_{k}_anni.json"), encoding="utf-8"))
            x["anni"], x["pne_ok"] = ix["anni"], bool(ix.get("pne"))
        if aree:
            x["anno_aree"] = json.load(open(os.path.join(OUT, f"flussi_{k}.json"), encoding="utf-8"))["meta"]["anno"]
        if aree or regioni:
            x["classi"] = classi(k, regioni, aree)
        print(f"{k:>4} {I['nome'][:44]:44} {x.get('classi')} aree {'sì' if aree else 'NO'}  regioni {'sì' if regioni else 'NO'}"
              f"{'' if not regioni else '  PNE ' + ('confrontato' if x['pne_ok'] else 'non confrontato')}"
              f"{'' if aree else '  [aree: ' + why_a + ']'}{'' if regioni else '  [regioni: ' + why_r + ']'}", flush=True)
        if aree or regioni:
            fatti[k] = x
    out = [fatti[I["k"]] for I in INTERVENTI if I["k"] in fatti]
    with open(INDICE, "w", encoding="utf-8") as fh:
        json.dump(out, fh, ensure_ascii=False, indent=0)
    print(f"{INDICE}: {len(out)} interventi")


if __name__ == "__main__":
    main(set(sys.argv[1:]))
