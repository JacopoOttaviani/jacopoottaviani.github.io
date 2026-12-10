"""The interventions of Agenas's report «Focus della Mobilità per Patologie Oncologiche e Muscoloscheletriche» (Portale
Statistico), each paired with the Programma Nazionale Esiti indicator that counts the same stays. The pairing is checked
by build_agenas_stat.py: the last year's stays, hospital by hospital, must be the PNE's.

titolo: the page's h1 where "Dove ci si opera" does not fit (stays, not operations); k: the PNE indicator code (the files' key), or a name where no PNE indicator counts the same stays ("pne": None: no
Aree view); "regioni": False where Agenas's counts are not usable (no Regioni view; "perche" says why); sezione and agenas: the report's section and indicator name, as written there
(names may be cut at 60 characters); nome: the page's menu entry; frase: what the stays are for, after "ricoveri";
nota: said in «Come leggere» when the count is not simply hospital stays for an operation.
"""
INTERVENTI = [
    # Oncologia
    {"k": "107", "sezione": "Oncologia", "agenas": "Intervento chirurgico per TM mammella: volume di ricoveri", "nome": "Tumore al seno", "frase": "per un intervento chirurgico per tumore al seno"},
    {"k": "101", "sezione": "Oncologia", "agenas": "Intervento chirurgico per TM polmone: volume di ricoveri", "nome": "Tumore al polmone", "frase": "per un intervento chirurgico per tumore al polmone",
     "regioni": False, "perche": "l'indicatore conta, ospedale per ospedale, circa il doppio dei ricoveri del PNE (2024: 29.418 contro 14.606)"},
    {"k": "104", "sezione": "Oncologia", "agenas": "Intervento chirurgico per TM colon: volume di ricoveri", "nome": "Tumore al colon", "frase": "per un intervento chirurgico per tumore al colon"},
    {"k": "colon-lap", "pne": None, "sezione": "Oncologia", "agenas": "Intervento chirurgico per TM colon: interventi in laparoscopia", "nome": "Tumore al colon, in laparoscopia", "frase": "per un intervento in laparoscopia per tumore al colon"},
    {"k": "120", "sezione": "Oncologia", "agenas": "Intervento chirurgico per TM retto: volume di ricoveri", "nome": "Tumore al retto", "frase": "per un intervento chirurgico per tumore al retto"},
    {"k": "retto-lap", "pne": None, "sezione": "Oncologia", "agenas": "Intervento chirurgico per TM retto: interventi in laparoscopia", "nome": "Tumore al retto, in laparoscopia", "frase": "per un intervento in laparoscopia per tumore al retto"},
    {"k": "109", "sezione": "Oncologia", "agenas": "Intervento chirurgico per TM prostata: volume di ricoveri", "nome": "Tumore alla prostata", "frase": "per un intervento chirurgico per tumore alla prostata"},
    {"k": "134", "sezione": "Oncologia", "agenas": "Intervento chirurgico per TM prostata: volume di ricoveri per", "nome": "Tumore alla prostata, prostatectomia radicale", "frase": "per una prostatectomia radicale per tumore alla prostata"},
    {"k": "110", "sezione": "Oncologia", "agenas": "Intervento chirurgico per TM rene: volume di ricoveri", "nome": "Tumore al rene", "frase": "per un intervento chirurgico per tumore al rene"},
    {"k": "219", "sezione": "Oncologia", "agenas": "Intervento chirurgico per TM tiroide: volume di ricoveri", "nome": "Tumore alla tiroide", "frase": "per un intervento chirurgico per tumore alla tiroide"},
    {"k": "227", "sezione": "Oncologia", "agenas": "Intervento chirurgico per T cerebrale: volume di craniotomie", "nome": "Tumore cerebrale, craniotomie", "frase": "per una craniotomia per tumore cerebrale",
     "nota": "L'indicatore conta le craniotomie, e il suo nome dice «tumore», non «tumore maligno» come gli altri."},
    {"k": "220", "sezione": "Oncologia", "agenas": "Intervento chirurgico per TM utero: volume di ricoveri", "nome": "Tumore all'utero", "frase": "per un intervento chirurgico per tumore all'utero"},
    {"k": "400", "sezione": "Oncologia", "agenas": "Intervento chirurgico per TM laringe (open): volume di ricover", "nome": "Tumore alla laringe, chirurgia aperta", "frase": "per un intervento a cielo aperto per tumore alla laringe",
     "regioni": False, "perche": "l'indicatore conta, in ogni ospedale, esattamente il doppio dei ricoveri del PNE (2024: 6.606 contro 3.303)"},
    {"k": "106", "sezione": "Oncologia", "agenas": "Intervento chirurgico per TM fegato: volume di ricoveri", "nome": "Tumore al fegato", "frase": "per un intervento chirurgico per tumore al fegato"},
    {"k": "111", "sezione": "Oncologia", "agenas": "Intervento chirurgico per TM vescica: volume di ricoveri", "nome": "Tumore alla vescica", "frase": "per un intervento chirurgico per tumore alla vescica"},
    {"k": "102", "sezione": "Oncologia", "agenas": "Intervento chirurgico per TM stomaco: volume di ricoveri", "nome": "Tumore allo stomaco", "frase": "per un intervento chirurgico per tumore allo stomaco"},
    {"k": "150", "sezione": "Oncologia", "agenas": "Intervento chirurgico per TM ovaio: volume di ricoveri", "nome": "Tumore all'ovaio", "frase": "per un intervento chirurgico per tumore all'ovaio"},
    {"k": "103", "sezione": "Oncologia", "agenas": "Intervento chirurgico per TM pancreas: volume di ricoveri", "nome": "Tumore al pancreas", "frase": "per un intervento chirurgico per tumore al pancreas"},
    {"k": "cavo-orale", "pne": None, "sezione": "Oncologia", "agenas": "Intervento chirurgico per TM cavo orale: volume di ricoveri", "nome": "Tumore del cavo orale", "frase": "per un intervento chirurgico per tumore del cavo orale"},
    {"k": "105", "sezione": "Oncologia", "agenas": "Intervento chirurgico per TM esofago: volume di ricoveri", "nome": "Tumore all'esofago", "frase": "per un intervento chirurgico per tumore all'esofago"},
    {"k": "108", "sezione": "Oncologia", "agenas": "Intervento chirurgico per TM colecisti: volume di ricoveri", "nome": "Tumore alla colecisti", "frase": "per un intervento chirurgico per tumore alla colecisti"},
    # Muscolo Scheletrico
    {"k": "124", "sezione": "Muscolo Scheletrico", "agenas": "Intervento di protesi di anca: volume di ricoveri", "nome": "Protesi d'anca", "frase": "per una protesi d'anca"},
    {"k": "135", "sezione": "Muscolo Scheletrico", "agenas": "Intervento di protesi di ginocchio: volume di ricoveri", "nome": "Protesi di ginocchio", "frase": "per una protesi di ginocchio"},
    {"k": "136", "sezione": "Muscolo Scheletrico", "agenas": "Intervento di protesi di spalla: volume di ricoveri", "nome": "Protesi di spalla", "frase": "per una protesi di spalla"},
    {"k": "114", "sezione": "Muscolo Scheletrico", "agenas": "Artroscopia di ginocchio: volume di ricoveri", "nome": "Artroscopia del ginocchio", "frase": "per un'artroscopia del ginocchio"},
    {"k": "166", "sezione": "Muscolo Scheletrico", "agenas": "Artodesi vertebrale: volume di interventi", "nome": "Artrodesi vertebrale", "frase": "per un'artrodesi vertebrale",
     "nota": "Il nome dell'indicatore dice «volume di interventi»: qui, come per gli altri, i numeri sono detti ricoveri."},
    {"k": "128", "titolo": "Dove ci si cura", "sezione": "Muscolo Scheletrico", "agenas": "Frattura del collo del femore: volume di ricoveri", "nome": "Frattura del collo del femore, tutti i ricoveri", "frase": "per frattura del collo del femore",
     "nota": "Gli interventi per frattura del collo del femore sono un indicatore a parte."},
    {"k": "81", "sezione": "Muscolo Scheletrico", "agenas": "Interventi per frattura del collo del femore: volume di ricoveri", "nome": "Frattura del collo del femore, interventi", "frase": "per un intervento per frattura del collo del femore"},
    {"k": "129", "titolo": "Dove ci si cura", "sezione": "Muscolo Scheletrico", "agenas": "Frattura della Tibia e Perone: volume di ricoveri", "nome": "Frattura di tibia e perone", "frase": "per frattura di tibia e perone"},
    # Indicatori in Sperimentazione
    {"k": "741", "sezione": "Indicatori in Sperimentazione", "agenas": "Intervento di sostituzione di valvola aortica: volume totale di ricoveri", "nome": "Sostituzione della valvola aortica", "frase": "per una sostituzione della valvola aortica"},
    {"k": "731", "sezione": "Indicatori in Sperimentazione", "agenas": "Intervento di prostatectomia radicale con tecnica robotica per TM della prostata: volume di ricoveri", "nome": "Tumore alla prostata, prostatectomia robotica", "frase": "per una prostatectomia radicale robotica per tumore alla prostata"},
    # Not in Agenas's report: the PNE only (Jacopo, 2026-12-10, after "sulle leucemie c'è dati?": no indicator counts
    # leukemias; the nearest is bone marrow transplants, any diagnosis, protocol pro_164.pdf, procedures 41.00–41.09)
    {"k": "164", "titolo": "Dove ci si cura", "sezione": "Trapianti", "agenas": "", "nome": "Trapianto di midollo osseo",
     "frase": "per un trapianto di midollo osseo o di cellule staminali del sangue",
     "regioni": False, "perche": "il report di Agenas sulla mobilità, da cui vengono gli anni dal 2018 al 2024 degli altri interventi, non ha i trapianti",
     "nota": "Secondo il protocollo del PNE l'indicatore conta i trapianti di midollo osseo e di cellule staminali del sangue senza condizioni sulla diagnosi: per qualsiasi malattia, leucemie comprese, senza distinguerle."},
]
# Together: sums of the interventions above (Jacopo, 2026-12-10: "la possibilità di vedere tutto insieme, e poi anche
# aggregati i flussi per categoria"). Only the Regioni view: Agenas's flows are complete, while the PNE names in each area
# only the hospitals above its threshold, operation by operation. Members chosen on the PNE protocols (selection rules, read
# 2026-12-10) so that a stay is counted once where it can be: laparoscopy for colon and rectum is inside 104 and 120,
# radical and robotic prostatectomy inside 109 (flow by flow never above them, 2018–2024); femur fracture (81, 128) is left
# out, since its operations include the prosthesis codes 81.51 and 81.52 that define hip replacement (124); lung and larynx
# have no usable Agenas counts. Femur fracture was put in at Jacopo's request ("Mettile dentro") and taken out again the
# same day ("scegli la soluzione più semplice, e togli quello che ritieni che complica le cose"): no stay counted twice on
# that scale, nothing to explain. What cannot be avoided: ovarian cancer with a hysterectomy (183 is among the diagnoses of
# 220 as well as 150) counts in both.
TUMORI = ["107", "104", "120", "109", "110", "219", "227", "220", "106", "111", "102", "150", "103", "cavo-orale", "105", "108"]
OSSA = ["124", "135", "136", "114", "166", "129"]
# how «Come leggere» names them, in the same order
BREVE = {"107": "seno", "104": "colon", "120": "retto", "109": "prostata", "110": "rene", "219": "tiroide", "227": "cervello",
         "220": "utero", "106": "fegato", "111": "vescica", "102": "stomaco", "150": "ovaio", "103": "pancreas", "cavo-orale": "cavo orale",
         "105": "esofago", "108": "colecisti"}
e_ = lambda xs: xs[0] if len(xs) == 1 else ", ".join(xs[:-1]) + " e " + xs[-1]
T_TUMORI = e_([BREVE[k] for k in TUMORI])
T_OSSA = "protesi d'anca, di ginocchio e di spalla, artroscopia del ginocchio, artrodesi vertebrale e interventi per frattura di tibia e perone"
DENTRO = "la laparoscopia per colon e retto e la prostatectomia radicale e robotica, già contate negli interventi per quei tumori"
FEMORE = "le fratture del collo del femore, che in parte sono già tra le protesi d'anca"
POLMONE = "polmone e laringe, che non hanno la vista Regioni"
OVAIO = "Un ricovero che rientra in due definizioni conta due volte, per esempio un intervento per tumore all'ovaio con isterectomia, che è anche tra quelli per tumore all'utero"
SENZA_AREE = ("la vista Aree e ospedali c'è solo per i singoli interventi: il PNE nomina in ogni area solo gli ospedali sopra una soglia, "
              "intervento per intervento, e quelle linee non si possono sommare")
INSIEME = [
    {"k": "tutti", "sezione": "Insieme", "somma": TUMORI + OSSA + ["741"], "nome": "Tutti gli interventi",
     "elenco": f"{len(TUMORI)} per tumore ({T_TUMORI}), {len(OSSA)} su ossa e articolazioni ({T_OSSA}) e la sostituzione della valvola aortica",
     "frase": f"per uno dei {len(TUMORI) + len(OSSA) + 1} interventi sommati", "fuori": [DENTRO, FEMORE, POLMONE], "doppi": OVAIO},
    {"k": "tumori", "sezione": "Insieme", "somma": TUMORI, "nome": "Tumori, tutti insieme", "elenco": f"per tumore: {T_TUMORI}",
     "frase": "per un intervento chirurgico per tumore", "fuori": [DENTRO, POLMONE], "doppi": OVAIO},
    {"k": "ossa", "sezione": "Insieme", "somma": OSSA, "nome": "Ossa e articolazioni, tutti insieme", "elenco": T_OSSA,
     "frase": "per un intervento su ossa e articolazioni", "fuori": [FEMORE]},
]
assert list(BREVE) == TUMORI
for I in INSIEME:
    I.update({"pne": None, "agenas": "", "perche_aree": SENZA_AREE})
INTERVENTI = INSIEME + INTERVENTI   # first in the menu; build_tutti.py builds them after their members

SEZIONI = {"Insieme": "Tutti insieme", "Oncologia": "Tumori", "Muscolo Scheletrico": "Ossa e articolazioni", "Indicatori in Sperimentazione": "In sperimentazione", "Trapianti": "Trapianti"}
BY_K = {i["k"]: i for i in INTERVENTI}


def nota_somma(I):
    """«Come leggere» for a sum: what is in it, what is left out and why, what may count twice."""
    sep = " " if I["elenco"].startswith("per ") else ": "
    fuori = "Restano fuori " + "; ".join(I["fuori"])
    return f"Somma i ricoveri di {len(I['somma'])} interventi{sep}{I['elenco']}. {fuori}.{' ' + I['doppi'] + '.' if I.get('doppi') else ''}"
