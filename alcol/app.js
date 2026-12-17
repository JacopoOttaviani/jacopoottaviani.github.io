/* L'alcol in Italia e in Europa: a map of the official data on alcohol, with a sidebar of filters and charts.
   Italia: three indicators, one at a time: deaths from alcohol dependence or abuse by province (Istat, Health for All), hospital
   discharges for alcohol-related mental disorders by region (same source) and risky drinking by region (Istat survey, 2025).
   Europa (the switch on the map, ?vista=europa): Eurostat's NUTS 2 regions, hospital stays for alcoholic liver disease and
   deaths from mental disorders due to alcohol, with WHO's estimates of how much each country drinks.
   Mondo (?vista=mondo): WHO's estimates by country, litres of pure alcohol per head, deaths due to alcohol and heavy
   episodic drinking.
   Every figure on screen is read from the files in data/, written by pipeline/build_data.py, build_europe.py and
   build_world.py; none is typed here (the one exception is the Ministry of Health's count of people treated, written and cited in index.html).
   Two pages share this file, it/index.html and en/index.html (written by pipeline/make_en_page.py): the page's lang picks the
   words (tr(italian, english)), the number format, the names of regions and countries and the basemap's labels. */

/* light/dark button in the menu bar: the choice is remembered (localStorage "theme", shared with the site's other projects)
   and applied before paint by the script in <head>; without a choice the page follows the system */
(function () {
  const btn = document.getElementById("theme-btn");
  if (!btn) return;
  const root = document.documentElement, sys = matchMedia("(prefers-color-scheme: dark)");
  const isDark = () => root.dataset.theme === "dark" || (root.dataset.theme !== "light" && sys.matches);
  const en = root.lang === "en";
  const sync = () => { btn.setAttribute("aria-pressed", isDark()); btn.setAttribute("aria-label", isDark() ? (en ? "Light theme" : "Tema chiaro") : (en ? "Dark theme" : "Tema scuro")); btn.title = btn.getAttribute("aria-label"); };
  btn.addEventListener("click", () => {
    const t = isDark() ? "light" : "dark";
    root.dataset.theme = t;
    try { localStorage.setItem("theme", t); } catch (e) {}
    sync();
  });
  sys.addEventListener("change", sync);
  sync();
})();

/* the sources dialog */
(function () {
  const dlg = document.getElementById("fonti");
  const open = () => { if (!dlg.open) dlg.showModal(); };
  document.getElementById("fonti-btn").addEventListener("click", open);
  document.getElementById("fonti-close").addEventListener("click", () => dlg.close());
  dlg.addEventListener("click", (e) => { if (e.target === dlg) dlg.close(); });
  document.addEventListener("click", (e) => { if (e.target.closest("[data-open-fonti]")) { e.preventDefault(); open(); } });
  if (location.hash === "#fonti") open();
})();

(async function () {
  const V = "2026-12-17c";
  const EN = document.documentElement.lang === "en", LOC = EN ? "en" : "it";
  const tr = (it, en) => (EN ? en : it);
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const fInt = (v) => String(Math.round(v)).replace(/\B(?=(\d{3})+(?!\d))/g, EN ? "," : ".");   // "7.816": it-IT drops the dot below 10.000
  const f1 = (v) => (v == null ? "–" : (Math.round(v * 10) / 10).toFixed(1).replace(".", EN ? "." : ","));
  const f2 = (v) => (v == null ? "–" : (Math.round(v * 100) / 100).toFixed(2).replace(".", EN ? "." : ","));
  // a rank: 3ª (a province, a region), 3º (a country); 3rd in English
  const ord = (n, masc) => { if (!EN) return n + (masc ? "º" : "ª"); const x = ["th", "st", "nd", "rd"], v = n % 100; return n + (x[(v - 20) % 10] || x[v] || x[0]); };
  // English names: the regions, the provinces English writes otherwise, the countries (the data keep Istat's and Eurostat's Italian)
  const REG_EN = { "01": "Piedmont", "02": "Aosta Valley", "03": "Lombardy", "05": "Veneto", "06": "Friuli-Venezia Giulia", "07": "Liguria", "08": "Emilia-Romagna",
    "09": "Tuscany", "10": "Umbria", "11": "Marche", "12": "Lazio", "13": "Abruzzo", "14": "Molise", "15": "Campania", "16": "Apulia", "17": "Basilicata", "18": "Calabria",
    "19": "Sicily", "20": "Sardinia", "21": "Autonomous Province of Bolzano", "22": "Autonomous Province of Trento" };
  const PROV_EN = { Firenze: "Florence", Genova: "Genoa", Mantova: "Mantua", Milano: "Milan", Napoli: "Naples", Padova: "Padua", Roma: "Rome",
    Siracusa: "Syracuse", "Sud Sardegna": "South Sardinia", Torino: "Turin", Venezia: "Venice" };
  const PAESI_EN = { AL: "Albania", AT: "Austria", BA: "Bosnia and Herzegovina", BE: "Belgium", BG: "Bulgaria", CH: "Switzerland", CY: "Cyprus", CZ: "Czechia",
    DE: "Germany", DK: "Denmark", EE: "Estonia", EL: "Greece", ES: "Spain", FI: "Finland", FR: "France", HR: "Croatia", HU: "Hungary", IE: "Ireland", IS: "Iceland",
    IT: "Italy", LI: "Liechtenstein", LT: "Lithuania", LU: "Luxembourg", LV: "Latvia", ME: "Montenegro", MK: "North Macedonia", MT: "Malta", NL: "Netherlands",
    NO: "Norway", PL: "Poland", PT: "Portugal", RO: "Romania", RS: "Serbia", SE: "Sweden", SI: "Slovenia", SK: "Slovakia", XK: "Kosovo" };
  const IT_NAME = tr("Italia", "Italy");
  // the world's countries: the names the browser gives (Unicode's CLDR) in the page's language, from the two-letter code,
  // except a few that read oddly in a list ("Congo - Kinshasa", "RAS di Hong Kong"); WHO's English name if the browser has none
  const DN = (() => { try { return new Intl.DisplayNames([LOC], { type: "region" }); } catch (e) { return null; } })();
  const NOMI = EN ? { CD: "DR Congo", CG: "Congo", HK: "Hong Kong", MO: "Macao", MM: "Myanmar", PS: "Palestine", PM: "Saint Pierre and Miquelon", TC: "Turks and Caicos Islands" }
    : { CD: "Rep. Democratica del Congo", CG: "Congo", HK: "Hong Kong", MO: "Macao", MM: "Myanmar", PS: "Palestina" };
  const wName = (c) => {
    const p = W.paesi[c];
    if (!p) return c;
    let n = NOMI[p.i2];
    if (!n && DN) try { n = DN.of(p.i2); } catch (e) { n = null; }
    return n && n !== p.i2 ? n : p.en;
  };
  const wShort = (c) => { const n = wName(c); return n.length > 18 ? n.slice(0, 17).trimEnd() + "…" : n; };
  const REG_OMS = { AFR: "Africa", AMR: tr("Americhe", "Americas"), EMR: tr("Mediterraneo orientale", "Eastern Mediterranean"), EUR: tr("Europa", "Europe"),
    SEAR: tr("Asia sud-orientale", "South-East Asia"), WPR: tr("Pacifico occidentale", "Western Pacific") };
  const fT = (v) => (Math.round(v * 10) % 10 ? f1(v) : fInt(v));   // an axis tick: 10, not 10,0
  const css = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  const BASE = new URL(".", document.currentScript.src);   // /alcol/: the data sit beside app.js, whatever the page's folder
  const get = (u) => fetch(new URL(u, BASE) + "?v=" + V).then((r) => { if (!r.ok) throw new Error(u + " " + r.status); return r.json(); });

  let D, GP, GR;
  try { [D, GP, GR] = await Promise.all([get("data/dati.json"), get("data/province.geojson"), get("data/regioni.geojson")]); }
  catch (e) { console.error(e); $("map-error").hidden = false; return; }

  // Europe: data/europa.json and data/nuts2.geojson, loaded at the first switch to Europe (or at once with ?vista=europa)
  let E = null, GE = null, NUTSB = {}, E_RY = [], E_MY = null, E_PER_T = "", euP = null;
  const loadEU = () => (euP ||= readEU().then((ok) => { if (!ok) euP = null; return ok; }));
  async function readEU() {
    try { [E, GE] = await Promise.all([get("data/europa.json"), get("data/nuts2.geojson")]); }
    catch (e) { console.error(e); E = GE = null; return false; }
    NUTSB = Object.fromEntries(GE.features.map((f) => [f.properties.k, f.properties]));
    E_RY = E.ricoveri.anni; E_MY = E.morti.anno; E_PER_T = `${E_MY - 2}–${E_MY}`;
    if (state.eanno == null) state.eanno = E_RY[E_RY.length - 1];
    fact("e-per", E_PER_T);
    fact("ue-morti-n", fInt(E.morti.ue.T[E_MY].n));
    fact("ue-morti-v", f1(E.morti.ue.T[E_MY].v));
    fact("it-morti-v", f2(E.morti.paesi.T[E_MY].IT));
    const ly = E_RY[E_RY.length - 1];
    fact("e-ric-y", String(ly));
    fact("it-ric-n", fInt(E.ricoveri.paesi_n.T[ly].IT));
    fact("oms-y", String(E.oms.anno));
    fact("e-ric-y0", String(E_RY[0]));
    fact("e-serie0", `${E.morti.serie[0] - 2}–${E.morti.serie[0]}`);
    fact("oms-copia", E.oms.anni_copia.join(", "));
    $("oms-copia-s").hidden = !E.oms.anni_copia.length;
    fact("oms-it", f1(E.oms.paesi.IT.v));
    return true;
  }

  // World: data/mondo.json and data/paesi.geojson, loaded at the first switch to the world (or at once with ?vista=mondo)
  let W = null, GW = null, CNTRB = {}, W_Y = [], wP = null;
  const loadW = () => (wP ||= readW().then((ok) => { if (!ok) wP = null; return ok; }));
  async function readW() {
    try { [W, GW] = await Promise.all([get("data/mondo.json"), get("data/paesi.geojson")]); }
    catch (e) { console.error(e); W = GW = null; return false; }
    CNTRB = Object.fromEntries(GW.features.filter((f) => f.properties.k).map((f) => [f.properties.k, f.properties]));
    W_Y = W.litri.anni;
    if (state.wanno == null) state.wanno = W_Y[W_Y.length - 1];
    const ly = W_Y.length - 1, it = W.litri.paesi.ITA.v[ly], lv = Object.values(W.litri.paesi).map((o) => o.v[ly]).filter((v) => v != null);
    const r = 1 + lv.filter((v) => v > it).length;
    fact("w-y", String(W_Y[ly])); fact("w-y0", String(W_Y[0]));
    fact("w-mondo", f1(W.litri.mondo.v[ly]));
    fact("w-it", f1(it));
    fact("w-it-rank", tr(`${ord(r, true)} su ${lv.length} paesi`, `${ord(r)} of ${lv.length} countries`));
    fact("w-copia", W.litri.anni_copia.join(", "));
    $("w-copia-s").hidden = !W.litri.anni_copia.length;
    fact("w-my", String(W.morti.anno));
    fact("w-it-morti", fInt(W.morti.paesi.ITA.n.T));
    fact("w-it-quota", f1(W.morti.paesi.ITA.quota.v));
    fact("w-hy", String(W.hed.anno));
    fact("w-n-litri", String(lv.length));
    fact("w-n-morti", String(Object.keys(W.morti.paesi).length));
    fact("w-n-hed", String(Object.keys(W.hed.paesi).length));
    return true;
  }

  // Agenas: data/agenas.json and data/asl.geojson, loaded at the first switch to the cirrhosis map (or when the sources open)
  let A = null, GA = null, ASLB = {}, AYEARS = [], aslP = null;
  const loadASL = () => (aslP ||= readASL().then((ok) => { if (!ok) aslP = null; return ok; }));
  async function readASL() {
    try { [A, GA] = await Promise.all([get("data/agenas.json"), get("data/asl.geojson")]); }
    catch (e) { console.error(e); A = GA = null; return false; }
    ASLB = Object.fromEntries(GA.features.map((f) => [f.properties.k, f.properties]));
    AYEARS = A.anni.map(Number);
    if (state.canno == null) state.canno = AYEARS[AYEARS.length - 1];
    fact("a-y0", String(AYEARS[0]));
    fact("a-y", String(AYEARS[AYEARS.length - 1]));
    fact("a-diff", String(A.scarto_tabella.aree));
    return true;
  }

  /* ── data ── */
  const PER = D.morti.periodi[0];                       // "2019-2023"
  const PER_T = PER.replace("-", "–");
  const PER_N = PER.split("-").map(Number), NYEARS = PER_N[1] - PER_N[0] + 1;
  const RYEARS = D.ricoveri.anni.map(Number), RFIRST = RYEARS[0], RLAST = RYEARS[RYEARS.length - 1];
  const CY = D.consumo.anno;
  const PROV = Object.fromEntries(GP.features.map((f) => [f.properties.k, f.properties]));
  const REGB = Object.fromEntries(GR.features.map((f) => [f.properties.k, f.properties]));
  // Bolzano and Trento are provinces and, for the regional data, areas of their own (keys 21 and 22)
  const regOf = (k) => (k === "021" ? "21" : k === "022" ? "22" : PROV[k].reg);
  const regName = (k) => (EN ? REG_EN[k] || D.regioni[k] : D.regioni[k]);
  const regShort = (k) => regName(k).replace(/^(Provincia autonoma di|Autonomous Province of) /, "");
  const provName = (k) => (EN ? PROV_EN[PROV[k].nome] || PROV[k].nome : PROV[k].nome);
  const SEX = { T: "", M: tr("uomini", "men"), F: tr("donne", "women") };
  const TIPI = {
    rischio: { key: "rischio_grezzo", nome: tr("Almeno un comportamento a rischio", "At least one risky behaviour"),
      what: tr("persone dagli 11 anni in su che bevono in almeno un modo a rischio", "people aged 11 and over who drink in at least one risky way"),
      note: tr("Almeno uno dei due comportamenti: il consumo abituale oltre i limiti (più di due unità alcoliche al giorno per gli uomini, più di una per donne e anziani, qualsiasi consumo sotto i 18 anni) o il binge drinking (sei o più bicchieri in un'unica occasione).",
        "At least one of the two behaviours: habitual drinking above the limits (more than two units of alcohol a day for men, more than one for women and older people, any drinking under 18) or binge drinking (six or more drinks on one occasion).") },
    binge: { key: "binge", nome: "Binge drinking",
      what: tr("persone dagli 11 anni in su che fanno binge drinking", "people aged 11 and over who binge drink"),
      note: tr("Binge drinking: sei o più bicchieri di bevande alcoliche in un'unica occasione, almeno una volta nell'anno.", "Binge drinking: six or more alcoholic drinks on one occasion, at least once in the year.") },
    eccedentario: { key: "eccedentario", nome: tr("Consumo abituale eccedentario", "Habitual excess drinking"),
      what: tr("persone dagli 11 anni in su che bevono ogni giorno oltre i limiti", "people aged 11 and over who drink above the limits every day"),
      note: tr("Consumo abituale eccedentario: più di due unità alcoliche al giorno per gli uomini, più di una per le donne e per chi ha 65 anni o più, qualsiasi bevanda alcolica nell'anno sotto i 18 anni.",
        "Habitual excess drinking: more than two units of alcohol a day for men, more than one for women and for people aged 65 and over, any alcoholic drink in the year under 18.") }
  };

  // ind: morti, ricoveri, cirrosi, consumo (Italia), e_ric, e_morti (Europa) or w_litri, w_morti, w_hed (Mondo);
  // last: the indicator to go back to in each area
  const state = { ind: "morti", sesso: "T", tipo: "rischio", anno: RLAST, canno: null, eanno: null, wanno: null, sel: null, last: { it: "morti", eu: "e_ric", w: "w_litri" } };
  const isEU = () => state.ind.startsWith("e_");
  const isW = () => state.ind.startsWith("w_");
  // the risky drinking by region, Agenas's stays and WHO's litres are not split by sex
  const sex = () => (state.ind === "consumo" || state.ind === "cirrosi" || state.ind === "w_litri" ? "T" : state.sesso);
  const level = () => (isW() ? "cntr" : isEU() ? "nuts" : state.ind === "morti" ? "prov" : state.ind === "cirrosi" ? "asl" : "reg");
  // the year of the world's current map: the slider's for the litres, the one year WHO gives for the other two
  const wYear = () => (state.ind === "w_litri" ? state.wanno : state.ind === "w_morti" ? W.morti.anno : W.hed.anno);
  // Agenas's areas: the health authorities' names stay as they are; its provinces get the English name
  const aslName = (k) => {
    const n = A.aree[k].nome;
    if (!EN) return n;
    if (k === "041201") return "Bolzano health authority";
    const p = n.match(/^Provincia (?:di |del |dell')(.+)$/);
    return p ? `Province of ${PROV_EN[p[1]] || p[1]}` : n;
  };
  const aslShort = (k) => {
    const c = A.aree[k].corto, n = EN ? PROV_EN[c] || c : c;
    return n.length > 23 ? n.slice(0, 22).trimEnd() + "…" : n;
  };
  const cName = (c) => (EN ? PAESI_EN[c] || E.paesi[c] : E.paesi[c]);
  const paese = (k) => cName(E.regioni[k].paese);
  // a region's short name, for the ranking: the first of its names, at most 15 letters, and its country's code
  const nutsShort = (k) => {
    let n = E.regioni[k].nome.split("/")[0].replace(/^Provincia Autonoma di /, "").trim();   // Eurostat's names, in the regions' languages
    if (n.length > 16) n = n.slice(0, 15).trimEnd() + "…";
    return `${n} (${E.regioni[k].paese})`;
  };

  // the values of the current view: { key: number }, and Italy's
  function values() {
    const s = sex();
    if (state.ind === "w_litri") { const i = W_Y.indexOf(state.wanno); return Object.fromEntries(Object.entries(W.litri.paesi).map(([c, o]) => [c, o.v[i]])); }
    if (state.ind === "w_morti" || state.ind === "w_hed") return Object.fromEntries(Object.entries((state.ind === "w_morti" ? W.morti : W.hed).paesi).map(([c, o]) => [c, (o[s] || {}).v ?? null]));
    if (state.ind === "e_ric") return Object.fromEntries(Object.entries(E.ricoveri.regioni[s][state.eanno] || {}).map(([k, o]) => [k, o.v]));
    if (state.ind === "e_morti") return Object.fromEntries(Object.entries(E.morti.regioni[s][E_MY] || {}).map(([k, o]) => [k, o.v]));
    if (state.ind === "morti") return Object.fromEntries(Object.entries(D.morti.province[s][PER]).map(([k, o]) => [k, o.v]));
    if (state.ind === "ricoveri") return Object.fromEntries(Object.entries(D.ricoveri.regioni[s][state.anno]).map(([k, o]) => [k, o.v]));
    if (state.ind === "cirrosi") return Object.fromEntries(Object.entries(A.aree).map(([k, o]) => [k, o.y[state.canno].v]));
    const t = D.consumo[TIPI[state.tipo].key];
    return Object.fromEntries(Object.entries(t).filter(([k]) => k !== "IT"));
  }
  // the reference: Italy (on the European maps, Italy's national value; on the world's litres, WHO's world average, the
  // only world value WHO gives for these three measures)
  function italy() {
    const s = sex();
    if (state.ind === "w_litri") return W.litri.mondo.v[W_Y.indexOf(state.wanno)];
    if (state.ind === "w_morti") return W.morti.paesi.ITA[s].v;
    if (state.ind === "w_hed") return W.hed.paesi.ITA[s].v;
    if (state.ind === "e_ric") return E.ricoveri.paesi[s][state.eanno].IT;
    if (state.ind === "e_morti") return E.morti.paesi[s][E_MY].IT;
    if (state.ind === "morti") return D.morti.italia[s][PER].v;
    if (state.ind === "ricoveri") return D.ricoveri.italia[s][state.anno].v;
    if (state.ind === "cirrosi") return A.italia[state.canno].g;   // Agenas gives Italy's crude rate only
    return D.consumo[TIPI[state.tipo].key].IT;
  }
  const refName = () => (state.ind === "w_litri" ? tr("Media mondiale", "World average") : IT_NAME);
  const nameOf = (k) => (level() === "cntr" ? wName(k) : level() === "nuts" ? E.regioni[k].nome : level() === "prov" ? provName(k) : level() === "asl" ? aslName(k) : regName(k));
  const shortOf = (k) => (level() === "cntr" ? wShort(k) : level() === "nuts" ? nutsShort(k) : level() === "prov" ? provName(k) : level() === "asl" ? aslShort(k) : regShort(k));

  // five classes, quintiles: of the 107 provinces, of the 21 regions, and for the discharges of every year at once, so that a
  // colour means the same rate in 2010 and in 2024 (the regions grow lighter as the rate falls)
  const quant = (a, q) => { const s = [...a].sort((x, y) => x - y), i = (s.length - 1) * q, lo = Math.floor(i); return s[lo] + (s[Math.ceil(i)] - s[lo]) * (i - lo); };
  const nice = (v) => (v >= 10 ? Math.round(v) : Math.round(v * 10) / 10);
  function breaks() {
    let all;
    if (state.ind === "ricoveri") all = RYEARS.flatMap((y) => Object.values(D.ricoveri.regioni[sex()][y]).map((o) => o.v));
    else if (state.ind === "cirrosi") all = AYEARS.flatMap((y) => Object.values(A.aree).map((o) => o.y[y].v));
    else if (state.ind === "w_litri") all = Object.values(W.litri.paesi).flatMap((o) => o.v);
    else if (state.ind === "e_ric") all = E_RY.flatMap((y) => Object.values(E.ricoveri.regioni[sex()][y] || {}).map((o) => o.v));
    else all = Object.values(values());
    all = all.filter((v) => v != null);
    // many zeros (the women's deaths: a fifth of the provinces had none) make the first class "none", the others quartiles
    const pos = all.filter((v) => v > 0);
    const b = quant(all, 0.2) > 0 ? [0.2, 0.4, 0.6, 0.8].map((q) => nice(quant(all, q))) : [Math.min(...pos), ...[0.25, 0.5, 0.75].map((q) => nice(quant(pos, q)))];
    for (let i = 1; i < b.length; i++) if (b[i] <= b[i - 1]) b[i] = b[i - 1] + (b[i - 1] >= 10 ? 1 : 0.1);
    return { b, min: Math.min(...all), max: Math.max(...all) };
  }
  const cls = (v, b) => (v == null ? -1 : b.filter((x) => v >= x).length);

  /* ── words ── */
  function unit(short) {
    if (state.ind === "w_litri") return short ? tr("litri a testa", "litres per head") : tr("litri di alcol puro a testa, dai 15 anni in su", "litres of pure alcohol per head, aged 15 and over");
    if (state.ind === "w_morti") return short ? tr("morti per 100.000", "deaths per 100,000") : tr("morti ogni 100.000 abitanti, a parità di età", "deaths per 100,000 people, age-standardised");
    if (state.ind === "e_ric" || state.ind === "ricoveri") return short ? tr("ricoveri per 100.000", "stays per 100,000") : tr("ricoveri ogni 100.000 abitanti", "hospital stays per 100,000 people");
    if (state.ind === "e_morti") return short ? tr("morti l'anno per 100.000", "deaths a year per 100,000") : tr("morti l'anno ogni 100.000 abitanti", "deaths a year per 100,000 people");
    if (state.ind === "morti") return short ? tr("morti l'anno per milione", "deaths a year per million") : tr("morti l'anno ogni milione di abitanti", "deaths a year per million people");
    if (state.ind === "cirrosi") return short ? tr("ricoveri per 100.000 (35+)", "stays per 100,000 (35+)") : tr("ricoveri ogni 100.000 residenti di 35 anni e più", "hospital stays per 100,000 residents aged 35 and over");
    return short ? "%" : tr("per cento", "per cent");
  }
  // the European deaths go down to 0,12 per 100.000: two decimals, or the Italian regions would tie
  const fv = (v) => (state.ind === "consumo" || state.ind === "w_hed" ? (v == null ? "–" : f1(v) + "%") : state.ind === "cirrosi" ? (v == null ? "–" : fInt(v)) : state.ind === "e_morti" && v != null && v < 10 ? f2(v) : f1(v));
  function title() {
    const s = SEX[sex()];
    const w = s ? `, ${s}` : "";
    if (state.ind === "w_litri") return { t: tr("Quanto si beve", "How much people drink"), sub: tr(`Litri di alcol puro bevuti in un anno a testa, dai 15 anni in su, nel ${state.wanno} (media di tre anni), per paese.`, `Litres of pure alcohol drunk in a year per head, aged 15 and over, in ${state.wanno} (three-year average), by country.`) };
    if (state.ind === "w_morti") return { t: tr("Morti dovuti all'alcol", "Deaths due to alcohol") + w, sub: tr(`Morti attribuibili all'alcol ogni 100.000 abitanti nel ${W.morti.anno}, a parità di età, per paese.`, `Deaths attributable to alcohol per 100,000 people in ${W.morti.anno}, age-standardised, by country.`) };
    if (state.ind === "w_hed") return { t: tr("Consumo episodico eccessivo", "Heavy episodic drinking") + w, sub: tr(`Per cento delle persone dai 15 anni in su che hanno bevuto almeno 60 grammi di alcol puro in un'occasione negli ultimi 30 giorni, ${W.hed.anno}, per paese.`, `Per cent of people aged 15 and over who drank at least 60 grams of pure alcohol on one occasion in the past 30 days, ${W.hed.anno}, by country.`) };
    if (state.ind === "e_ric") return { t: tr("Ricoveri per malattia alcolica del fegato", "Hospital stays for alcoholic liver disease") + w, sub: tr(`Ricoveri ogni 100.000 abitanti nel ${state.eanno}, per regione di residenza (NUTS 2).`, `Hospital stays per 100,000 people in ${state.eanno}, by region of residence (NUTS 2).`) };
    if (state.ind === "e_morti") return { t: tr("Morti per disturbi psichici da alcol", "Deaths from mental disorders due to alcohol") + w, sub: tr(`Morti l'anno ogni 100.000 abitanti, media ${E_PER_T}, a parità di età (tasso standardizzato), per regione di residenza (NUTS 2).`, `Deaths a year per 100,000 people, average ${E_PER_T}, age-standardised, by region of residence (NUTS 2).`) };
    if (state.ind === "morti") return { t: tr("Morti per dipendenza o abuso di alcol", "Deaths from alcohol dependence or abuse") + w, sub: tr(`Morti l'anno ogni milione di abitanti, media ${PER_T}, per provincia di residenza.`, `Deaths a year per million people, average ${PER_T}, by province of residence.`) };
    if (state.ind === "ricoveri") return { t: tr("Ricoveri per disturbi psichici da alcol", "Hospital stays for mental disorders due to alcohol") + w, sub: tr(`Ricoveri ogni 100.000 abitanti nel ${state.anno}, per regione di residenza.`, `Hospital stays per 100,000 people in ${state.anno}, by region of residence.`) };
    if (state.ind === "cirrosi") return { t: tr("Ricoveri per cirrosi epatica alcolica", "Hospital stays for alcoholic cirrhosis of the liver"), sub: tr(`Ricoveri ogni 100.000 residenti di 35 anni e più nel ${state.canno}, a parità di età e sesso, per area sanitaria di residenza.`, `Hospital stays per 100,000 residents aged 35 and over in ${state.canno}, adjusted for age and sex, by health area of residence.`) };
    return { t: TIPI[state.tipo].nome, sub: tr(`Per cento delle ${TIPI[state.tipo].what}, per regione, ${CY}.`, `Per cent of ${TIPI[state.tipo].what}, by region, ${CY}.`) };
  }

  /* ── the four national figures and the dialog's median ── */
  const fact = (k, v) => document.querySelectorAll(`[data-fact="${k}"]`).forEach((e) => { e.textContent = v; });
  fact("per", PER_T);
  // the deaths that happened in Italy, as Istat counts them (the chart below); the map's residents are a reconstruction
  const SM = D.serie_morti, inPer = SM.anni.map((y, i) => (y >= PER_N[0] && y <= PER_N[1] ? i : -1)).filter((i) => i >= 0);
  const PLACE = inPer.reduce((a, i) => a + SM.M[i] + SM.F[i], 0);
  fact("morti", fInt(PLACE / NYEARS));
  fact("morti-luogo", fInt(PLACE));
  fact("morti-res", fInt(D.morti.italia.T[PER].n));
  const RANGED = Object.entries(D.morti.province.T[PER]).filter(([, o]) => o.nmin != null);
  if (RANGED.length) fact("ambigue", RANGED.map(([k, o]) => tr(`tra ${fInt(o.nmin)} e ${fInt(o.nmax)} a ${provName(k)}`, `between ${fInt(o.nmin)} and ${fInt(o.nmax)} in ${provName(k)}`)).join(", ").replace(/, ([^,]*)$/, tr(" e $1", " and $1")));
  fact("ric-y", String(RLAST));
  fact("ricoveri", fInt(D.ricoveri.italia.T[RLAST].n));
  fact("cons-y", CY);
  fact("rischio", f1(D.consumo.rischio_grezzo.IT) + "%");
  const nsorted = Object.values(D.morti.province.T[PER]).map((o) => o.n).sort((a, b) => a - b);
  fact("mediana", fInt(nsorted[Math.floor(nsorted.length / 2)]));

  /* ── charts: plain SVG, drawn at the width of their box ── */
  const openTables = new Set();
  function niceStep(max, n) {
    const raw = max / n, p = Math.pow(10, Math.floor(Math.log10(raw))), m = raw / p;
    return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 5 ? 5 : 10) * p;
  }
  function tableBlock(el, id, head, rows, rowHead) {
    const open = openTables.has(id);
    return `<button type="button" class="tbl-toggle" aria-expanded="${open}" aria-controls="${id}">${open ? tr("Nascondi la tabella", "Hide the table") : tr("Mostra la tabella", "Show the table")}</button>
      <table class="ch-table" id="${id}"${open ? "" : " hidden"}><thead><tr>${head.map((h) => `<th scope="col">${h}</th>`).join("")}</tr></thead>
      <tbody>${rows.map((r) => `<tr>${r.map((c, i) => (i === 0 && rowHead !== false ? `<th scope="row">${c}</th>` : `<td>${c}</td>`)).join("")}</tr>`).join("")}</tbody></table>`;
  }
  function wireTable(el) {
    const b = el.querySelector(".tbl-toggle");
    if (!b) return;
    b.addEventListener("click", () => {
      const t = $(b.getAttribute("aria-controls")), open = t.hidden;
      t.hidden = !open; b.setAttribute("aria-expanded", open); b.textContent = open ? tr("Nascondi la tabella", "Hide the table") : tr("Mostra la tabella", "Show the table");
      open ? openTables.add(t.id) : openTables.delete(t.id);
    });
  }
  const tip = (el) => el.querySelector(".ch-tip");
  function showTip(el, x, y, html) { const t = tip(el); t.innerHTML = html; t.hidden = false; const W = el.clientWidth, w = t.offsetWidth; t.style.left = Math.max(w / 2, Math.min(W - w / 2, x)) + "px"; t.style.top = y + "px"; }
  const hideTip = (el) => { tip(el).hidden = true; };

  // a line chart, one or two series; the second one dashed in the neutral ink
  function lineChart(el, o) {
    const W = Math.max(260, el.clientWidth), H = o.h || 168, m = { l: 36, r: 86, t: 12, b: 24 };
    const n = o.x.length, vals = o.series.flatMap((s) => s.v.filter((v) => v != null));
    const step = niceStep(Math.max(...vals), 4), max = Math.ceil(Math.max(...vals) / step) * step;
    const X = (i) => m.l + (i * (W - m.l - m.r)) / (n - 1), Y = (v) => m.t + (1 - v / max) * (H - m.t - m.b);
    let g = "";
    for (let v = 0; v <= max + 1e-9; v += step) g += `<line class="${v ? "grid" : "base"}" x1="${m.l}" x2="${W - m.r}" y1="${Y(v)}" y2="${Y(v)}"/><text class="ax" x="${m.l - 6}" y="${Y(v) + 3.5}" text-anchor="end">${o.fmtAx ? o.fmtAx(v) : fT(v)}</text>`;
    const every = n > 16 ? 5 : n > 8 ? 2 : 1;
    o.x.forEach((x, i) => { if ((n - 1 - i) % every === 0) g += `<text class="ax" x="${X(i)}" y="${H - 6}" text-anchor="middle">${o.tick ? o.tick(i) : x}</text>`; });
    const path = (v) => v.map((y, i) => (y == null ? "" : `${i && v[i - 1] != null ? "L" : "M"}${X(i).toFixed(1)},${Y(y).toFixed(1)}`)).join("");
    // direct labels at the line ends, pushed apart if they would touch
    const ends = o.series.map((s, i) => ({ i, y: Y(s.v[n - 1]), txt: `${s.name} ${o.fmt(s.v[n - 1])}` })).sort((a, b) => a.y - b.y);
    for (let i = 1; i < ends.length; i++) if (ends[i].y - ends[i - 1].y < 13) ends[i].y = ends[i - 1].y + 13;
    const lines = o.series.map((s, i) => `<path class="ln ln-${s.cls}" d="${path(s.v)}"/>`).join("");
    const labs = ends.map((e) => `<text class="${e.i && o.series[1].cls === "b" ? "lab-2" : "lab"}" x="${X(n - 1) + 7}" y="${e.y + 4}">${esc(e.txt)}</text>`).join("");
    const pts = o.series.map((s, i) => `<circle class="pt-${s.cls}" r="4" cx="-99" cy="-99" data-s="${i}"/>`).join("");
    el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${esc(o.label)}">${g}${lines}${labs}
        <line class="cross" x1="-99" x2="-99" y1="${m.t}" y2="${H - m.b}" visibility="hidden"/>${pts}
        <rect class="hit" x="${m.l}" y="${m.t}" width="${W - m.l - m.r}" height="${H - m.t - m.b}"/></svg>
      <div class="ch-tip" hidden></div>
      <div class="ch-key">${o.series.map((s) => `<span><i class="${s.cls === "a" ? "" : s.cls}"></i>${esc(s.name)}</span>`).join("")}</div>
      <p class="ch-cap">${o.cap}</p>${tableBlock(el, el.id + "-t", o.head, o.x.map((x, i) => [x, ...o.series.map((s) => o.fmt(s.v[i])), ...(o.extra ? [o.extra(i)] : [])]))}`;
    const svg = el.querySelector("svg"), cross = svg.querySelector(".cross"), dots = svg.querySelectorAll("circle");
    const at = (ev) => { const r = svg.getBoundingClientRect(); return Math.max(0, Math.min(n - 1, Math.round(((ev.clientX - r.left) * (W / r.width) - m.l) / ((W - m.l - m.r) / (n - 1))))); };
    const move = (ev) => {
      const i = at(ev), x = X(i);
      cross.setAttribute("x1", x); cross.setAttribute("x2", x); cross.setAttribute("visibility", "visible");
      dots.forEach((d) => { const v = o.series[d.dataset.s].v[i]; d.setAttribute("cx", v == null ? -99 : x); d.setAttribute("cy", v == null ? -99 : Y(v)); });
      showTip(el, x, Math.min(...o.series.map((s) => Y(s.v[i] ?? 0))), `<b>${o.x[i]}</b><br>${o.series.map((s) => `${esc(s.name)}: ${o.fmt(s.v[i])}`).join("<br>")}`);
    };
    const leave = () => { cross.setAttribute("visibility", "hidden"); dots.forEach((d) => d.setAttribute("cx", -99)); hideTip(el); };
    svg.querySelector(".hit").addEventListener("pointermove", move);
    svg.querySelector(".hit").addEventListener("pointerdown", move);
    svg.querySelector(".hit").addEventListener("pointerleave", leave);
    wireTable(el);
  }

  // grouped vertical bars, two series side by side, 2px apart
  function groupChart(el, o) {
    const W = Math.max(260, el.clientWidth), H = o.h || 176, m = { l: 34, r: 4, t: 12, b: 24 };
    const vals = o.series.flatMap((s) => s.v), step = niceStep(Math.max(...vals), 4), max = Math.ceil(Math.max(...vals) / step) * step;
    const n = o.cats.length, gw = (W - m.l - m.r) / n, bw = Math.min(14, (gw - 10) / 2);
    const Y = (v) => m.t + (1 - v / max) * (H - m.t - m.b);
    let g = "";
    for (let v = 0; v <= max + 1e-9; v += step) g += `<line class="${v ? "grid" : "base"}" x1="${m.l}" x2="${W - m.r}" y1="${Y(v)}" y2="${Y(v)}"/><text class="ax" x="${m.l - 6}" y="${Y(v) + 3.5}" text-anchor="end">${fT(v)}${v === max ? "%" : ""}</text>`;
    const bar = (x, v, c) => { const y = Y(v), h = Y(0) - y, r = Math.min(3, h); return `<path class="bar-${c}" d="M${x},${Y(0)}V${y + r}Q${x},${y} ${x + r},${y}H${x + bw - r}Q${x + bw},${y} ${x + bw},${y + r}V${Y(0)}Z"/>`; };
    let bars = "", hits = "";
    o.cats.forEach((c, i) => {
      const cx = m.l + gw * i + gw / 2;
      o.series.forEach((s, j) => { bars += bar(cx - bw - 1 + j * (bw + 2), s.v[i], s.cls); });
      g += `<text class="ax" x="${cx}" y="${H - 6}" text-anchor="middle">${esc(c)}</text>`;
      hits += `<rect class="hit" data-i="${i}" x="${m.l + gw * i}" y="${m.t}" width="${gw}" height="${H - m.t - m.b}"/>`;
    });
    el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${esc(o.label)}">${g}${bars}${hits}</svg>
      <div class="ch-tip" hidden></div>
      <div class="ch-key">${o.series.map((s) => `<span><i class="sq ${s.cls === "a" ? "" : s.cls}"></i>${esc(s.name)}</span>`).join("")}</div>
      <p class="ch-cap">${o.cap}</p>${tableBlock(el, el.id + "-t", o.head, o.cats.map((c, i) => [c, ...o.series.map((s) => o.fmt(s.v[i]))]))}`;
    el.querySelectorAll("rect.hit").forEach((r) => {
      const i = +r.dataset.i, on = () => showTip(el, m.l + gw * i + gw / 2, Y(Math.max(...o.series.map((s) => s.v[i]))), `<b>${tr(`${esc(o.cats[i])} anni`, `Aged ${esc(o.cats[i])}`)}</b><br>${o.series.map((s) => `${esc(s.name)}: ${o.fmt(s.v[i])}`).join("<br>")}`);
      r.addEventListener("pointerenter", on); r.addEventListener("pointerdown", on); r.addEventListener("pointerleave", () => hideTip(el));
    });
    wireTable(el);
  }

  // the ranking: horizontal bars, highest first; the dashed line is Italy. With the provinces, the first 15 (and the selected one)
  function rankChart() {
    const el = $("ch-rank"), vals = values(), it = italy();
    const all = Object.entries(vals).filter(([, v]) => v != null).sort((a, b) => b[1] - a[1] || shortOf(a[0]).localeCompare(shortOf(b[0]), LOC));
    const many = level() !== "reg", TOP = many ? 15 : all.length;
    let rows = all.slice(0, TOP);
    const selIn = state.sel && vals[state.sel] != null && !rows.some(([k]) => k === state.sel);
    if (selIn) rows = [...rows, null, all.find(([k]) => k === state.sel)];
    const W = Math.max(260, el.clientWidth), lw = level() === "nuts" || level() === "asl" ? 150 : level() === "cntr" ? 136 : 122, vw = 46, rh = 17, m = { t: 6, b: 22 };
    const H = m.t + rows.length * rh + m.b, max = Math.max(...all.map(([, v]) => v), it);
    const step = niceStep(max, 3), top = Math.ceil(max / step) * step;
    const X = (v) => lw + (v / top) * (W - lw - vw);
    const rankOf = (k) => 1 + all.filter(([, v]) => v > vals[k]).length;
    let g = "";
    for (let v = 0; v <= top + 1e-9; v += step) g += `<line class="${v ? "grid" : "base"}" x1="${X(v)}" x2="${X(v)}" y1="${m.t}" y2="${H - m.b}"/><text class="ax" x="${X(v)}" y="${H - 7}" text-anchor="middle">${fT(v)}</text>`;
    rows.forEach((r, i) => {
      const y = m.t + i * rh;
      if (!r) { g += `<text class="ax" x="${lw - 8}" y="${y + 12}" text-anchor="end">…</text>`; return; }
      const [k, v] = r, sel = k === state.sel, x1 = X(v), bh = 11, by = y + (rh - bh) / 2, rr = Math.min(3, x1 - lw);
      g += `<text class="row-txt${sel ? " on" : ""}" x="${lw - 8}" y="${y + 12}" text-anchor="end">${esc(shortOf(k))}</text>`;
      g += `<path class="${sel ? "bar-sel" : "bar-a"}" d="M${lw},${by}H${x1 - rr}Q${x1},${by} ${x1},${by + rr}V${by + bh - rr}Q${x1},${by + bh} ${x1 - rr},${by + bh}H${lw}Z"/>`;
      if (i === 0 || sel) g += `<text class="lab" x="${x1 + 5}" y="${y + 12}">${fv(v)}</text>`;
      g += `<rect class="row-hit" data-k="${k}" x="0" y="${y}" width="${W}" height="${rh}"/>`;
    });
    g += `<line class="bar-it" x1="${X(it)}" x2="${X(it)}" y1="${m.t - 2}" y2="${H - m.b}"/>`;
    const n = all.length, what = level() === "cntr" ? tr("paesi", "countries") : level() === "nuts" ? tr("regioni europee", "European regions") : level() === "prov" ? tr("province", "provinces") : level() === "asl" ? tr("aree sanitarie", "health areas") : tr("regioni e province autonome", "regions and autonomous provinces");
    const areaName = level() === "cntr" ? tr("Paese", "Country") : level() === "prov" ? tr("Provincia", "Province") : level() === "asl" ? tr("Area", "Area") : tr("Regione", "Region");
    const then = selIn ? (level() === "cntr" ? tr(", poi quello scelto", ", then the one picked") : tr(", poi quella scelta", ", then the one picked")) : "";
    const cap = level() === "cntr" ? tr(`I ${TOP} paesi con il valore più alto su ${n}${then}; tutti nella tabella. La linea tratteggiata è ${state.ind === "w_litri" ? "la media mondiale dell'OMS" : "l'Italia: per questa misura l'OMS non dà un valore mondiale"}.`, `The ${TOP} countries with the highest value of ${n}${then}; all of them in the table. The dashed line is ${state.ind === "w_litri" ? "WHO's world average" : "Italy: WHO gives no world value for this measure"}.`)
      : level() === "nuts" ? tr(`Le ${TOP} regioni con il valore più alto su ${n}${then}; tutte nella tabella. La linea tratteggiata è il valore nazionale dell'Italia.`, `The ${TOP} regions with the highest value of ${n}${then}; all of them in the table. The dashed line is Italy's national value.`)
      : level() === "prov" ? tr(`Le ${TOP} province con il valore più alto su ${n}${then}; tutte nella tabella.`, `The ${TOP} provinces with the highest value of ${n}${then}; all of them in the table.`)
      : level() === "asl" ? tr(`Le ${TOP} aree con il valore più alto su ${n}${then}; tutte nella tabella. La linea tratteggiata è l'Italia, che ha solo il tasso grezzo.`, `The ${TOP} areas with the highest value of ${n}${then}; all of them in the table. The dashed line is Italy, which has only the crude rate.`) : tr(`Tutte le ${n} regioni e province autonome.`, `All ${n} regions and autonomous provinces.`);
    const head = level() === "nuts" ? ["#", tr("Regione", "Region"), tr("Paese", "Country"), unit(true)] : ["#", areaName, unit(true).replace(/^%$/, tr("per cento", "per cent"))];
    el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${esc(tr(`Classifica delle ${what}: ${title().t}. Al primo posto ${nameOf(all[0][0])}, ${fv(all[0][1])}; ${refName()} ${fv(it)}.`, `Ranking of the ${what}: ${title().t}. First, ${nameOf(all[0][0])}, ${fv(all[0][1])}; ${refName()} ${fv(it)}.`))}">${g}</svg>
      <div class="ch-tip" hidden></div>
      <div class="ch-key"><span><i class="sq"></i>${areaName}</span><span><i class="it"></i>${refName()}, ${fv(it)}</span></div>
      <p class="ch-cap">${cap} ${tr("Tocca una barra per vederla sulla mappa.", "Tap a bar to see it on the map.")}</p>
      ${tableBlock(el, "ch-rank-t", head,
        all.map(([k, v]) => [String(rankOf(k)), `<button type="button" class="linklike" data-pick="${k}">${esc(nameOf(k))}</button>`, ...(level() === "nuts" ? [esc(paese(k))] : []), fv(v)]), false)}`;
    el.querySelectorAll(".row-hit").forEach((r) => {
      const k = r.dataset.k, y = +r.getAttribute("y");
      r.addEventListener("pointerenter", () => showTip(el, X(vals[k]), y + 2, `<b>${esc(nameOf(k))}</b>${level() === "nuts" ? ` · ${esc(paese(k))}` : ""}<br>${fv(vals[k])} ${esc(unit(true).replace(/^%$/, ""))}<br>${tr(`${ord(rankOf(k), level() === "cntr")} su ${n}`, `${ord(rankOf(k))} of ${n}`)}`));
      r.addEventListener("pointerleave", () => hideTip(el));
      r.addEventListener("click", () => pick(k, true));
    });
    el.querySelectorAll("[data-pick]").forEach((b) => b.addEventListener("click", () => pick(b.dataset.pick, true)));
    wireTable(el);
    $("rank-sub").textContent = level() === "cntr" ? `${tr("paesi", "countries")}, ${wYear()}` : level() === "nuts" ? `${tr("regioni", "regions")}, ${state.ind === "e_ric" ? state.eanno : E_PER_T}` : level() === "prov" ? `${tr("province", "provinces")}, ${PER_T}` : level() === "asl" ? `${tr("aree", "areas")}, ${state.canno}` : `${tr("regioni", "regions")}, ${state.ind === "ricoveri" ? state.anno : CY}`;
  }

  const MEN = tr("Uomini", "Men"), WOMEN = tr("Donne", "Women");
  function nationalCharts() {
    const sm = D.serie_morti;
    lineChart($("ch-morti"), {
      x: sm.anni, series: [{ name: MEN, v: sm.M, cls: "m" }, { name: WOMEN, v: sm.F, cls: "f" }], fmt: (v) => fInt(v),
      label: tr(`Morti per dipendenza o abuso di alcol in Italia, dal ${sm.anni[0]} al ${sm.anni[sm.anni.length - 1]}: nel ${sm.anni[sm.anni.length - 1]} ${fInt(sm.M[sm.M.length - 1])} uomini e ${fInt(sm.F[sm.F.length - 1])} donne.`,
        `Deaths from alcohol dependence or abuse in Italy, ${sm.anni[0]} to ${sm.anni[sm.anni.length - 1]}: in ${sm.anni[sm.anni.length - 1]}, ${fInt(sm.M[sm.M.length - 1])} men and ${fInt(sm.F[sm.F.length - 1])} women.`),
      cap: tr("Decessi avvenuti in Italia con causa iniziale la dipendenza o l'abuso di alcol. Fonte: Istat, Health for All.", "Deaths in Italy with alcohol dependence or abuse as the underlying cause. Source: Istat, Health for All."),
      head: [tr("Anno", "Year"), MEN, WOMEN, tr("Totale", "Total")], extra: (i) => fInt(sm.M[i] + sm.F[i])
    });
    const sr = D.serie_ricoveri;
    lineChart($("ch-ricoveri"), {
      x: sr.anni, series: [{ name: MEN, v: sr.M, cls: "m" }, { name: WOMEN, v: sr.F, cls: "f" }], fmt: (v) => fInt(v),
      label: tr(`Ricoveri per disturbi psichici da alcol in Italia, dal ${sr.anni[0]} al ${sr.anni[sr.anni.length - 1]}: nel ${sr.anni[sr.anni.length - 1]} ${fInt(sr.M[sr.M.length - 1])} ricoveri di uomini e ${fInt(sr.F[sr.F.length - 1])} di donne.`,
        `Hospital stays for mental disorders due to alcohol in Italy, ${sr.anni[0]} to ${sr.anni[sr.anni.length - 1]}: in ${sr.anni[sr.anni.length - 1]}, ${fInt(sr.M[sr.M.length - 1])} stays of men and ${fInt(sr.F[sr.F.length - 1])} of women.`),
      cap: tr(`Dimissioni dagli ospedali italiani, ricoveri ordinari e day hospital. Ogni 100.000 abitanti erano ${f1(sr.tasso_T[0])} nel ${sr.anni[0]} e ${f1(sr.tasso_T[sr.tasso_T.length - 1])} nel ${sr.anni[sr.anni.length - 1]}. Fonte: Istat, Health for All, su dati del ministero della Salute.`,
        `Discharges from Italian hospitals, in-patients and day cases. Per 100,000 people they were ${f1(sr.tasso_T[0])} in ${sr.anni[0]} and ${f1(sr.tasso_T[sr.tasso_T.length - 1])} in ${sr.anni[sr.anni.length - 1]}. Source: Istat, Health for All, from Ministry of Health data.`),
      head: [tr("Anno", "Year"), MEN, WOMEN, tr("Ogni 100.000", "Per 100,000")], extra: (i) => f1(sr.tasso_T[i])
    });
    const e = D.eta;
    groupChart($("ch-eta"), {
      cats: e.classi.map((c) => c.replace(" e più", "+")), series: [{ name: MEN, v: e.rischio_M, cls: "m" }, { name: WOMEN, v: e.rischio_F, cls: "f" }], fmt: (v) => f1(v) + "%",
      label: tr(`Persone con almeno un comportamento a rischio nel bere, per età e sesso, ${CY}: in tutto ${f1(e.totale_M)}% degli uomini e ${f1(e.totale_F)}% delle donne dagli 11 anni in su.`,
        `People with at least one risky drinking behaviour, by age and sex, ${CY}: overall ${f1(e.totale_M)}% of men and ${f1(e.totale_F)}% of women aged 11 and over.`),
      cap: tr(`Per cento delle persone della stessa età e sesso, ${CY}: in tutto ${f1(e.totale_M)}% degli uomini e ${f1(e.totale_F)}% delle donne. Sotto i 18 anni è a rischio chi beve qualsiasi bevanda alcolica nell'anno: per questo il valore dei 16-17enni è così alto. Fonte: Istat, Aspetti della vita quotidiana.`,
        `Per cent of people of the same age and sex, ${CY}: overall ${f1(e.totale_M)}% of men and ${f1(e.totale_F)}% of women. Under 18, anyone who has any alcoholic drink in the year counts as at risk, which is why the value for 16-17-year-olds is so high. Source: Istat, survey on everyday life (Aspetti della vita quotidiana).`),
      head: [tr("Età", "Age"), MEN, WOMEN]
    });
  }

  // Europe: deaths in the EU and in Italy over time (three-year averages), and WHO's litres per head by country
  function euCharts() {
    if (!E) return;
    const s = sex(), ys = E.morti.serie, sx = SEX[s] ? `, ${SEX[s]}` : "";
    const per = (y) => `${y - 2}–${y}`;
    const ue = ys.map((y) => (E.morti.ue[s][y] || {}).v ?? null), it = ys.map((y) => (E.morti.paesi[s][y] || {}).IT ?? null);
    lineChart($("ch-ue"), {
      x: ys.map(per), tick: (i) => String(ys[i]), series: [{ name: tr("UE", "EU"), v: ue, cls: "a" }, { name: IT_NAME, v: it, cls: "b" }], fmt: f2,
      label: tr(`Morti per disturbi psichici da alcol ogni 100.000 abitanti, a parità di età${sx}, nell'Unione europea e in Italia, medie di tre anni dal ${per(ys[0])} al ${per(ys[ys.length - 1])}: nell'ultimo periodo ${f2(ue[ue.length - 1])} nell'UE e ${f2(it[it.length - 1])} in Italia.`,
        `Deaths from mental disorders due to alcohol per 100,000 people, age-standardised${sx}, in the European Union and in Italy, three-year averages from ${per(ys[0])} to ${per(ys[ys.length - 1])}: in the last period ${f2(ue[ue.length - 1])} in the EU and ${f2(it[it.length - 1])} in Italy.`),
      cap: tr(`Morti l'anno ogni 100.000 abitanti, a parità di età${sx}. Ogni punto è la media dei tre anni che finiscono quell'anno: il ${ys[ys.length - 1]} è la media ${E_PER_T}. Fonte: Eurostat.`,
        `Deaths a year per 100,000 people, age-standardised${sx}. Each point is the average of the three years ending that year: ${ys[ys.length - 1]} is the average for ${E_PER_T}. Source: Eurostat.`),
      head: [tr("Periodo", "Period"), tr("UE", "EU"), IT_NAME]
    });
    omsChart();
  }
  function omsChart() {
    const el = $("ch-oms"), O = E.oms;
    const rows = Object.entries(O.paesi).sort((a, b) => b[1].v - a[1].v || cName(a[0]).localeCompare(cName(b[0]), LOC));
    const W = Math.max(260, el.clientWidth), lw = 128, vw = 34, rh = 16, m = { t: 6, b: 22 };
    const H = m.t + rows.length * rh + m.b, max = Math.max(...rows.map(([, o]) => o.hi), O.eur ? O.eur.hi : 0);
    const step = niceStep(max, 3), top = Math.ceil(max / step) * step, X = (v) => lw + (v / top) * (W - lw - vw);
    let g = "";
    for (let v = 0; v <= top + 1e-9; v += step) g += `<line class="${v ? "grid" : "base"}" x1="${X(v)}" x2="${X(v)}" y1="${m.t}" y2="${H - m.b}"/><text class="ax" x="${X(v)}" y="${H - 7}" text-anchor="middle">${fT(v)}</text>`;
    rows.forEach(([c, o], i) => {
      const y = m.t + i * rh, on = c === "IT", x1 = X(o.v), bh = 10, by = y + (rh - bh) / 2, rr = Math.min(3, x1 - lw);
      g += `<text class="row-txt${on ? " on" : ""}" x="${lw - 8}" y="${y + 11.5}" text-anchor="end">${esc(cName(c))}</text>`;
      g += `<path class="${on ? "bar-sel" : "bar-a"}" d="M${lw},${by}H${x1 - rr}Q${x1},${by} ${x1},${by + rr}V${by + bh - rr}Q${x1},${by + bh} ${x1 - rr},${by + bh}H${lw}Z"/>`;
      g += `<line class="ci" x1="${X(o.lo)}" x2="${X(o.hi)}" y1="${y + rh / 2}" y2="${y + rh / 2}"/>`;
      if (on || i === 0) g += `<text class="lab" x="${X(o.hi) + 5}" y="${y + 11.5}">${f1(o.v)}</text>`;
      g += `<rect class="row-hit" data-c="${c}" x="0" y="${y}" width="${W}" height="${rh}"/>`;
    });
    if (O.eur) g += `<line class="bar-it" x1="${X(O.eur.v)}" x2="${X(O.eur.v)}" y1="${m.t - 2}" y2="${H - m.b}"/>`;
    const it = O.paesi.IT, rIt = 1 + rows.filter(([, o]) => o.v > it.v).length;
    el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${esc(tr(`Litri di alcol puro a testa per paese, stime dell'OMS per il ${O.anno}: al primo posto ${cName(rows[0][0])}, ${f1(rows[0][1].v)}; Italia ${f1(it.v)}, ${ord(rIt, true)} su ${rows.length}.`, `Litres of pure alcohol per head by country, WHO estimates for ${O.anno}: first, ${cName(rows[0][0])}, ${f1(rows[0][1].v)}; Italy ${f1(it.v)}, ${ord(rIt, true)} of ${rows.length}.`))}">${g}</svg>
      <div class="ch-tip" hidden></div>
      <div class="ch-key"><span><i class="sq"></i>${tr("Paese", "Country")}</span>${O.eur ? `<span><i class="it"></i>${tr("Regione europea dell'OMS", "WHO European Region")}, ${f1(O.eur.v)}</span>` : ""}</div>
      <p class="ch-cap">${tr(`Litri di alcol puro a testa in un anno, dai 15 anni in su: consumo totale, stimato dall'OMS per il ${O.anno} come media di tre anni. La riga sottile è l'intervallo di incertezza della stima. Fonte: OMS, Global Health Observatory.`, `Litres of pure alcohol per head in a year, aged 15 and over: total consumption, estimated by WHO for ${O.anno} as a three-year average. The thin line is the estimate's uncertainty range. Source: WHO, Global Health Observatory.`)}</p>
      ${tableBlock(el, "ch-oms-t", [tr("Paese", "Country"), tr("Litri", "Litres"), tr("Minimo", "Low"), tr("Massimo", "High")], rows.map(([c, o]) => [esc(cName(c)), f1(o.v), f1(o.lo), f1(o.hi)]))}`;
    el.querySelectorAll(".row-hit").forEach((r) => {
      const c = r.dataset.c, o = O.paesi[c], y = +r.getAttribute("y");
      r.addEventListener("pointerenter", () => showTip(el, X(o.v), y + 2, `<b>${esc(cName(c))}</b><br>${tr(`${f1(o.v)} litri a testa<br>tra ${f1(o.lo)} e ${f1(o.hi)}`, `${f1(o.v)} litres per head<br>between ${f1(o.lo)} and ${f1(o.hi)}`)}`));
      r.addEventListener("pointerleave", () => hideTip(el));
    });
    wireTable(el);
    $("oms-sub").textContent = `${tr("litri a testa", "litres per head")}, ${O.anno}`;
  }

  // the world: WHO's litres per head in its six regions, with the world average as the dashed line (the slider's year)
  function wCharts() {
    if (!W) return;
    const el = $("ch-wreg"), i = W_Y.indexOf(state.wanno), R = W.litri.regioni, m = W.litri.mondo, y = state.wanno;
    const rows = Object.keys(R).map((c) => [c, { v: R[c].v[i], lo: R[c].lo[i], hi: R[c].hi[i] }]).sort((a, b) => b[1].v - a[1].v);
    const W0 = Math.max(260, el.clientWidth), lw = 150, vw = 34, rh = 18, mg = { t: 6, b: 22 };
    const H = mg.t + rows.length * rh + mg.b, max = Math.max(...rows.map(([, o]) => o.hi), m.hi[i]);
    const step = niceStep(max, 3), top = Math.ceil(max / step) * step, X = (v) => lw + (v / top) * (W0 - lw - vw);
    let g = "";
    for (let v = 0; v <= top + 1e-9; v += step) g += `<line class="${v ? "grid" : "base"}" x1="${X(v)}" x2="${X(v)}" y1="${mg.t}" y2="${H - mg.b}"/><text class="ax" x="${X(v)}" y="${H - 7}" text-anchor="middle">${fT(v)}</text>`;
    rows.forEach(([c, o], j) => {
      const yy = mg.t + j * rh, on = c === "EUR", x1 = X(o.v), bh = 11, by = yy + (rh - bh) / 2, rr = Math.min(3, x1 - lw);
      g += `<text class="row-txt${on ? " on" : ""}" x="${lw - 8}" y="${yy + 12.5}" text-anchor="end">${esc(REG_OMS[c])}</text>`;
      g += `<path class="${on ? "bar-sel" : "bar-a"}" d="M${lw},${by}H${x1 - rr}Q${x1},${by} ${x1},${by + rr}V${by + bh - rr}Q${x1},${by + bh} ${x1 - rr},${by + bh}H${lw}Z"/>`;
      g += `<line class="ci" x1="${X(o.lo)}" x2="${X(o.hi)}" y1="${yy + rh / 2}" y2="${yy + rh / 2}"/>`;
      g += `<text class="lab" x="${X(o.hi) + 5}" y="${yy + 12.5}">${f1(o.v)}</text>`;
      g += `<rect class="row-hit" data-c="${c}" x="0" y="${yy}" width="${W0}" height="${rh}"/>`;
    });
    g += `<line class="bar-it" x1="${X(m.v[i])}" x2="${X(m.v[i])}" y1="${mg.t - 2}" y2="${H - mg.b}"/>`;
    el.innerHTML = `<svg viewBox="0 0 ${W0} ${H}" width="${W0}" height="${H}" role="img" aria-label="${esc(tr(`Litri di alcol puro a testa nelle sei regioni dell'OMS nel ${y}: al primo posto ${REG_OMS[rows[0][0]]}, ${f1(rows[0][1].v)}; media mondiale ${f1(m.v[i])}.`, `Litres of pure alcohol per head in WHO's six regions in ${y}: first, ${REG_OMS[rows[0][0]]}, ${f1(rows[0][1].v)}; world average ${f1(m.v[i])}.`))}">${g}</svg>
      <div class="ch-tip" hidden></div>
      <div class="ch-key"><span><i class="sq"></i>${tr("Regione dell'OMS", "WHO region")}</span><span><i class="it"></i>${tr("Media mondiale", "World average")}, ${f1(m.v[i])}</span></div>
      <p class="ch-cap">${tr(`Litri di alcol puro a testa in un anno, dai 15 anni in su, nel ${y}: le medie dell'OMS per le sue sei regioni, che non sono i continenti (l'Europa dell'OMS arriva all'Asia centrale). La riga sottile è l'intervallo di incertezza. Fonte: OMS, Global Health Observatory.`, `Litres of pure alcohol per head in a year, aged 15 and over, in ${y}: WHO's averages for its six regions, which are not the continents (WHO's Europe reaches Central Asia). The thin line is the uncertainty range. Source: WHO, Global Health Observatory.`)}</p>
      ${tableBlock(el, "ch-wreg-t", [tr("Regione", "Region"), tr("Litri", "Litres"), tr("Minimo", "Low"), tr("Massimo", "High")], [...rows, ["", { v: m.v[i], lo: m.lo[i], hi: m.hi[i] }]].map(([c, o]) => [c ? esc(REG_OMS[c]) : tr("Mondo", "World"), f1(o.v), f1(o.lo), f1(o.hi)]))}`;
    el.querySelectorAll(".row-hit").forEach((h) => {
      const c = h.dataset.c, o = rows.find((x) => x[0] === c)[1], yy = +h.getAttribute("y");
      h.addEventListener("pointerenter", () => showTip(el, X(o.v), yy + 2, `<b>${esc(REG_OMS[c])}</b><br>${tr(`${f1(o.v)} litri a testa<br>tra ${f1(o.lo)} e ${f1(o.hi)}`, `${f1(o.v)} litres per head<br>between ${f1(o.lo)} and ${f1(o.hi)}`)}`));
      h.addEventListener("pointerleave", () => hideTip(el));
    });
    wireTable(el);
    $("wreg-sub").textContent = `${tr("litri a testa", "litres per head")}, ${y}`;
  }

  /* ── the card: Italy, or the selected area ── */
  function card() {
    const el = $("card"), k = state.sel, s = sex(), sx = SEX[s] ? ` · ${SEX[s][0].toUpperCase() + SEX[s].slice(1)}` : "";
    const row = (a, b) => `<dt>${a}</dt><dd>${b}</dd>`;
    const vals = values(), n = Object.values(vals).filter((v) => v != null).length;
    const rankOf = (key) => 1 + Object.values(vals).filter((v) => v > vals[key]).length;
    let place, sub, big, small, rows = "", note = "", spark = false, sparkA = false, sparkW = false;
    if (isW()) {
      const L = state.ind, yi = W_Y.indexOf(state.wanno), when = String(wYear()), last = W_Y.length - 1;
      const T = L === "w_morti" ? W.morti : L === "w_hed" ? W.hed : null;
      const what = L === "w_litri" ? tr(`litri di alcol puro a testa, dai 15 anni in su, nel ${when}`, `litres of pure alcohol per head, aged 15 and over, in ${when}`)
        : L === "w_morti" ? tr(`morti dovuti all'alcol ogni 100.000 abitanti nel ${when}, a parità di età`, `deaths due to alcohol per 100,000 people in ${when}, age-standardised`)
        : tr(`delle persone dai 15 anni in su: almeno 60 grammi di alcol puro in un'occasione negli ultimi 30 giorni (${when})`, `of people aged 15 and over: at least 60 grams of pure alcohol on one occasion in the past 30 days (${when})`);
      const range = (o) => (o && o.lo != null ? row(tr("Intervallo della stima", "Range of the estimate"), tr(`tra ${fv(o.lo)} e ${fv(o.hi)}`, `${fv(o.lo)} to ${fv(o.hi)}`)) : "");
      const lit = (c, i) => { const o = W.litri.paesi[c]; return o && o.v[i] != null ? { v: o.v[i], lo: o.lo[i], hi: o.hi[i] } : null; };
      // the country's other two measures, so that the card holds all three
      const others = (c) => {
        let x = "";
        const li = lit(c, last), mo = W.morti.paesi[c], he = W.hed.paesi[c];
        if (L !== "w_litri" && li) x += row(tr(`Litri a testa, ${W_Y[last]}`, `Litres per head, ${W_Y[last]}`), f1(li.v));
        if (L !== "w_morti" && mo && mo.T) x += row(tr(`Morti dovuti all'alcol, ${W.morti.anno}`, `Deaths due to alcohol, ${W.morti.anno}`), `${f1(mo.T.v)} ${tr("per 100.000", "per 100,000")}${mo.n ? ` <span class="c-range">(${fInt(mo.n.T)})</span>` : ""}`);
        if (L !== "w_hed" && he && he.T) x += row(tr(`Consumo episodico eccessivo, ${W.hed.anno}`, `Heavy episodic drinking, ${W.hed.anno}`), f1(he.T.v) + "%");
        return x;
      };
      const rank = (c) => tr(`${ord(rankOf(c), true)} su ${n} paesi`, `${ord(rankOf(c))} of ${n} countries`);
      if (k) {
        const o = L === "w_litri" ? lit(k, yi) : (T.paesi[k] || {})[s], reg = W.paesi[k].reg;
        place = esc(wName(k)); sub = `${reg ? `${tr("Regione OMS", "WHO region")}: ${esc(REG_OMS[reg])} · ` : ""}${when}${sx}`;
        big = o ? fv(o.v) : "–"; small = o ? what : tr("L'OMS non dà il dato di questo paese", "WHO gives no value for this country");
        if (o) {
          rows += range(o) + row(tr("Posizione", "Rank"), rank(k));
          if (L === "w_morti" && W.morti.paesi[k].n) rows += row(tr(`Morti nel ${when}`, `Deaths in ${when}`), fInt(W.morti.paesi[k].n[s]) + (s === "T" && W.morti.paesi[k].quota ? ` <span class="c-range">(${f1(W.morti.paesi[k].quota.v)}% ${tr("dei decessi", "of all deaths")})</span>` : ""));
          if (L === "w_litri" && yi > 0 && lit(k, 0)) rows += row(tr(`Nel ${W_Y[0]}`, `In ${W_Y[0]}`), f1(lit(k, 0).v));
        }
        if (L === "w_litri" || k !== "ITA") rows += row(refName(), fv(italy()));
        rows += others(k);
        sparkW = L === "w_litri" && !!W.litri.paesi[k];
      } else if (L === "w_litri") {
        const m = W.litri.mondo;
        place = tr("Mondo", "World"); sub = `${tr("Media mondiale dell'OMS", "WHO world average")} · ${when}`;
        big = f1(m.v[yi]); small = what;
        rows += range({ v: m.v[yi], lo: m.lo[yi], hi: m.hi[yi] }) + (yi > 0 ? row(tr(`Nel ${W_Y[0]}`, `In ${W_Y[0]}`), f1(m.v[0])) : "")
          + row(IT_NAME, `${f1(W.litri.paesi.ITA.v[yi])} <span class="c-range">(${rank("ITA")})</span>`) + row(tr("Regione europea dell'OMS", "WHO European Region"), f1(W.litri.regioni.EUR.v[yi]));
        sparkW = true;
      } else {
        const o = T.paesi.ITA[s];
        place = IT_NAME; sub = `${tr("Valore dell'Italia", "Italy's value")} · ${when}${sx}`;
        big = fv(o.v); small = what;
        rows += range(o);
        if (L === "w_morti") rows += row(tr(`Morti nel ${when}`, `Deaths in ${when}`), fInt(W.morti.paesi.ITA.n[s]));
        rows += row(MEN, fv(T.paesi.ITA.M.v)) + row(WOMEN, fv(T.paesi.ITA.F.v)) + row(tr("Posizione dell'Italia", "Italy's rank"), rank("ITA"));
        note = tr("Per questa misura l'OMS non dà un valore mondiale: la scheda mostra l'Italia, per confronto. Tocca un paese per i suoi numeri.", "WHO gives no world value for this measure: the card shows Italy, for comparison. Tap a country for its figures.");
      }
    } else if (isEU()) {
      const eRic = state.ind === "e_ric", y = eRic ? state.eanno : E_MY, when = eRic ? String(y) : E_PER_T;
      const T = eRic ? E.ricoveri : E.morti, reg = T.regioni[s][y] || {}, nat = T.paesi[s][y] || {}, natN = T.paesi_n[s][y] || {};
      const nv = Object.values(nat).filter((v) => v != null);
      const natRank = (c) => tr(`${ord(1 + nv.filter((v) => v > nat[c]).length, true)} su ${nv.length} paesi`, `${ord(1 + nv.filter((v) => v > nat[c]).length)} of ${nv.length} countries`);
      const nLab = eRic ? tr(`Ricoveri nel ${y}`, `Stays in ${y}`) : tr("Morti l'anno, in media", "Deaths a year, on average");
      if (k) {
        const r = E.regioni[k], o = reg[k], c = r.paese, w = E.oms.paesi[c];
        place = esc(r.nome); sub = `${tr("Regione", "Region")} · ${esc(cName(c))} · ${when}${sx}`;
        big = o ? fv(o.v) : "–";
        small = o ? (eRic ? tr(`ricoveri ogni 100.000 abitanti nel ${y}`, `hospital stays per 100,000 people in ${y}`) : tr(`morti l'anno ogni 100.000 abitanti, media ${E_PER_T}, a parità di età`, `deaths a year per 100,000 people, average ${E_PER_T}, age-standardised`)) : tr("Eurostat non dà il dato di questa regione", "Eurostat gives no value for this region");
        if (o) rows += (o.n != null ? row(nLab, fInt(o.n)) : "") + row(tr("Posizione", "Rank"), tr(`${ord(rankOf(k))} su ${n}`, `${ord(rankOf(k))} of ${n}`));
        if (nat[c] != null) rows += row(esc(cName(c)), fv(nat[c]));
        if (c !== "IT" && nat.IT != null) rows += row(IT_NAME, fv(nat.IT));
        if (!eRic) rows += row(tr("Unione europea", "European Union"), fv(E.morti.ue[s][y].v));
        if (w) rows += row(tr(`Alcol a testa, ${esc(cName(c))} (OMS, ${E.oms.anno})`, `Alcohol per head, ${esc(cName(c))} (WHO, ${E.oms.anno})`), `${f1(w.v)} ${tr("litri", "litres")}`);
      } else if (eRic) {
        place = IT_NAME; sub = `${tr("Valore nazionale", "National value")} · ${y}${sx}`;
        big = fv(nat.IT); small = tr(`ricoveri ogni 100.000 abitanti nel ${y}`, `hospital stays per 100,000 people in ${y}`);
        rows += row(tr(`Ricoveri nel ${y}`, `Stays in ${y}`), fInt(natN.IT)) + row(MEN, fv(E.ricoveri.paesi.M[y].IT)) + row(WOMEN, fv(E.ricoveri.paesi.F[y].IT))
          + row(tr("Posizione dell'Italia", "Italy's rank"), natRank("IT"));
        note = tr("Eurostat non dà un valore per l'Unione europea: la scheda mostra l'Italia, per confronto. Tocca una regione per i suoi numeri.", "Eurostat gives no value for the European Union: the card shows Italy, for comparison. Tap a region for its figures.");
      } else {
        const u = E.morti.ue[s][y];
        place = tr("Unione europea", "European Union"); sub = `${tr("27 paesi", "27 countries")} · ${E_PER_T}${sx}`;
        big = fv(u.v); small = tr(`morti l'anno ogni 100.000 abitanti, media ${E_PER_T}, a parità di età`, `deaths a year per 100,000 people, average ${E_PER_T}, age-standardised`);
        rows += row(nLab, fInt(u.n)) + row(MEN, fv(E.morti.ue.M[y].v)) + row(WOMEN, fv(E.morti.ue.F[y].v))
          + row(IT_NAME, fv(nat.IT)) + row(tr("Posizione dell'Italia", "Italy's rank"), natRank("IT"));
      }
    } else if (state.ind === "morti") {
      const o = k ? D.morti.province[s][PER][k] : D.morti.italia[s][PER];
      place = k ? `${esc(provName(k))} <span class="c-sigla">(${esc(PROV[k].sigla)})</span>` : IT_NAME;
      sub = k ? (regOf(k) === "21" || regOf(k) === "22" ? tr("Provincia autonoma", "Autonomous province") : `${tr("Provincia", "Province")} · ${esc(regName(regOf(k)))}`) + sx : tr(`Tutte le province${sx}`, `All provinces${sx}`);
      big = f1(o.v); small = tr(`morti l'anno ogni milione di abitanti, media ${PER_T}`, `deaths a year per million people, average ${PER_T}`);
      rows += row(k ? tr(`Morti in ${NYEARS} anni`, `Deaths in ${NYEARS} years`) : tr(`Morti di residenti in ${NYEARS} anni`, `Deaths of residents in ${NYEARS} years`), fInt(o.n) + (o.nmin != null ? ` <span class="c-range">(${tr(`tra ${fInt(o.nmin)} e ${fInt(o.nmax)}`, `between ${fInt(o.nmin)} and ${fInt(o.nmax)}`)})</span>` : ""))
        + row(tr("Abitanti, in media", "Population, average"), fInt(o.pop));
      if (k) {
        rows += row(tr("Posizione", "Rank"), tr(`${ord(rankOf(k))} su ${n}`, `${ord(rankOf(k))} of ${n}`));
        if (regOf(k) !== "21" && regOf(k) !== "22") rows += row(esc(regName(regOf(k))), f1(D.morti.regioni[s][PER][regOf(k)].v));
        rows += row(IT_NAME, f1(D.morti.italia[s][PER].v));
        if (o.n < 10) note = tr(`Sono pochi casi: un decesso in più o in meno in cinque anni sposterebbe il valore di ${f1(1e6 / (NYEARS * o.pop))}.`, `These are few cases: one death more or less in five years would move the value by ${f1(1e6 / (NYEARS * o.pop))}.`);
      } else {
        rows += row(MEN, f1(D.morti.italia.M[PER].v)) + row(WOMEN, f1(D.morti.italia.F[PER].v));
        if (s === "T") rows += row(tr(`Decessi avvenuti in Italia, ${PER_T}`, `Deaths that happened in Italy, ${PER_T}`), fInt(PLACE));
      }
    } else if (state.ind === "ricoveri") {
      const y = state.anno, o = k ? D.ricoveri.regioni[s][y][k] : D.ricoveri.italia[s][y];
      const kind = k ? (k > "20" ? tr("Provincia autonoma", "Autonomous province") : tr("Regione", "Region")) : tr("Tutte le regioni", "All regions");
      place = k ? esc(regName(k)) : IT_NAME; sub = kind + ` · ${y}${sx}`;
      big = f1(o.v); small = tr(`ricoveri ogni 100.000 abitanti nel ${y}`, `hospital stays per 100,000 people in ${y}`);
      const first = k ? D.ricoveri.regioni[s][RFIRST][k].v : D.ricoveri.italia[s][RFIRST].v;
      rows += row(tr(`Nel ${RFIRST}`, `In ${RFIRST}`), f1(first));
      if (k) rows += row(tr("Posizione", "Rank"), tr(`${ord(rankOf(k))} su ${n}`, `${ord(rankOf(k))} of ${n}`)) + row(tr(`Italia nel ${y}`, `Italy in ${y}`), f1(D.ricoveri.italia[s][y].v));
      else rows += row(tr(`Ricoveri nel ${y}`, `Stays in ${y}`), fInt(o.n)) + row(MEN, f1(D.ricoveri.italia.M[y].v)) + row(WOMEN, f1(D.ricoveri.italia.F[y].v));
      spark = true;
    } else if (state.ind === "cirrosi") {
      const y = state.canno, it = A.italia[y], y0 = AYEARS[0];
      const small1 = tr(`ricoveri ogni 100.000 residenti di 35 anni e più nel ${y}`, `hospital stays per 100,000 residents aged 35 and over in ${y}`);
      if (k) {
        const a = A.aree[k], o = a.y[y];
        place = esc(aslName(k)); sub = `${tr("Area sanitaria", "Health area")} · ${esc(regName(a.reg))} · ${y}`;
        big = fInt(o.v); small = small1 + tr(", a parità di età e sesso", ", adjusted for age and sex");
        rows += row(tr("Intervallo di confidenza al 95%", "95% confidence interval"), tr(`tra ${fInt(o.lo)} e ${fInt(o.hi)}`, `${fInt(o.lo)} to ${fInt(o.hi)}`))
          + row(tr(`Ricoveri nel ${y}`, `Stays in ${y}`), fInt(o.n)) + row(tr("Tasso grezzo", "Crude rate"), fInt(o.g))
          + row(tr("Posizione", "Rank"), tr(`${ord(rankOf(k))} su ${n}`, `${ord(rankOf(k))} of ${n}`))
          + row(tr(`Italia nel ${y}, tasso grezzo`, `Italy in ${y}, crude rate`), fInt(it.g));
        if (o.n < 20) note = tr(`Sono pochi ricoveri, e il valore è incerto: l'intervallo di Agenas va da ${fInt(o.lo)} a ${fInt(o.hi)}.`, `These are few stays, and the value is uncertain: Agenas's interval runs from ${fInt(o.lo)} to ${fInt(o.hi)}.`);
      } else {
        place = IT_NAME; sub = `${tr("Tutte le aree", "All areas")} · ${y}`;
        big = fInt(it.g); small = small1 + tr(" (tasso grezzo)", " (crude rate)");
        rows += row(tr(`Ricoveri nel ${y}`, `Stays in ${y}`), fInt(it.n)) + row(tr(`Nel ${y0}`, `In ${y0}`), `${fInt(A.italia[y0].g)} <span class="c-range">(${fInt(A.italia[y0].n)} ${tr("ricoveri", "stays")})</span>`);
      }
      sparkA = true;
    } else {
      const C = D.consumo, key = k || "IT", t = TIPI[state.tipo];
      place = k ? esc(regName(k)) : IT_NAME; sub = (k ? (k > "20" ? tr("Provincia autonoma", "Autonomous province") : tr("Regione", "Region")) : tr("Tutte le regioni", "All regions")) + ` · ${CY}`;
      big = f1(C[t.key][key]) + "%"; small = t.what;
      rows += row(TIPI.rischio.nome, f1(C.rischio_grezzo[key]) + "%") + row(tr("… standardizzato per età", "… age-standardised"), f1(C.rischio[key]) + "%")
        + row("Binge drinking", f1(C.binge[key]) + "%") + row(TIPI.eccedentario.nome, f1(C.eccedentario[key]) + "%");
      if (k) rows += row(tr("Posizione", "Rank"), tr(`${ord(rankOf(k))} su ${n}`, `${ord(rankOf(k))} of ${n}`)) + row(IT_NAME, f1(C[t.key].IT) + "%");
    }
    el.innerHTML = `<h2 class="c-place" id="c-place">${place}</h2><p class="c-sub">${sub}</p>
      <p class="c-big">${big}<small>${small}</small></p>
      <dl class="c-rows">${rows}</dl>${note ? `<p class="c-note">${note}</p>` : ""}
      ${spark || sparkA || sparkW ? `<div class="chart" id="ch-card"></div>` : ""}
      ${k ? `<button type="button" class="c-back" id="c-back">${isW() ? tr("Torna al mondo", "Back to the world") : isEU() ? tr("Torna all'Europa", "Back to Europe") : tr("Torna all'Italia", "Back to Italy")}</button>` : ""}`;
    if (sparkW) {
      const ys = W_Y, wv = W.litri.mondo.v, y0 = ys[0], y1 = ys[ys.length - 1], WN = tr("Mondo", "World");
      const other = k || "ITA", on = k ? wShort(k) : IT_NAME;
      const series = [{ name: on, v: W.litri.paesi[other].v, cls: "a" }, { name: WN, v: wv, cls: "b" }];
      lineChart($("ch-card"), { x: ys, series, fmt: f1, h: 130,
        label: tr(`Litri di alcol puro a testa, ${k ? wName(k) : IT_NAME} e media mondiale, dal ${y0} al ${y1}.`, `Litres of pure alcohol per head, ${k ? wName(k) : IT_NAME} and the world average, ${y0} to ${y1}.`),
        cap: tr(`Litri a testa, dai 15 anni in su, dal ${y0} al ${y1}; ogni anno è una media di tre.`, `Litres per head, aged 15 and over, ${y0} to ${y1}; each year is a three-year average.`),
        head: [tr("Anno", "Year"), on, WN] });
    }
    if (spark) {
      const ys = RYEARS, it = ys.map((y) => D.ricoveri.italia[s][y].v);
      const series = k ? [{ name: regShort(k), v: ys.map((y) => D.ricoveri.regioni[s][y][k].v), cls: "a" }, { name: IT_NAME, v: it, cls: "b" }] : [{ name: IT_NAME, v: it, cls: "a" }];
      lineChart($("ch-card"), { x: ys, series, fmt: f1, h: 130, label: tr(`Ricoveri ogni 100.000 abitanti, ${k ? regName(k) + " e Italia" : "Italia"}, dal ${RFIRST} al ${RLAST}.`, `Hospital stays per 100,000 people, ${k ? regName(k) + " and Italy" : "Italy"}, ${RFIRST} to ${RLAST}.`),
        cap: tr(`Ricoveri ogni 100.000 abitanti, dal ${RFIRST} al ${RLAST}.`, `Hospital stays per 100,000 people, ${RFIRST} to ${RLAST}.`), head: [tr("Anno", "Year"), ...series.map((x) => x.name)] });
    }
    if (sparkA) {
      const ys = AYEARS, it = ys.map((y) => A.italia[y].g), y0 = ys[0], y1 = ys[ys.length - 1];
      const series = k ? [{ name: aslShort(k), v: ys.map((y) => A.aree[k].y[y].v), cls: "a" }, { name: IT_NAME, v: it, cls: "b" }] : [{ name: IT_NAME, v: it, cls: "a" }];
      lineChart($("ch-card"), { x: ys, series, fmt: fInt, h: 130,
        label: tr(`Ricoveri per cirrosi epatica alcolica ogni 100.000 residenti di 35 anni e più, ${k ? aslName(k) + " e Italia" : "Italia"}, dal ${y0} al ${y1}.`, `Hospital stays for alcoholic cirrhosis per 100,000 residents aged 35 and over, ${k ? aslName(k) + " and Italy" : "Italy"}, ${y0} to ${y1}.`),
        cap: k ? tr(`Ogni 100.000 residenti di 35 anni e più, dal ${y0} al ${y1}: l'area a parità di età e sesso, l'Italia con il tasso grezzo.`, `Per 100,000 residents aged 35 and over, ${y0} to ${y1}: the area adjusted for age and sex, Italy at the crude rate.`)
          : tr(`Ogni 100.000 residenti di 35 anni e più, tasso grezzo, dal ${y0} al ${y1}.`, `Per 100,000 residents aged 35 and over, crude rate, ${y0} to ${y1}.`),
        head: [tr("Anno", "Year"), ...series.map((x) => x.name)] });
    }
    if (k) $("c-back").addEventListener("click", () => pick(null, true));
  }

  /* ── the filters ── */
  function controls() {
    document.querySelectorAll("[data-sesso]").forEach((b) => {
      const dis = (state.ind === "consumo" || state.ind === "cirrosi" || state.ind === "w_litri") && b.dataset.sesso !== "T";
      b.disabled = dis; b.setAttribute("aria-pressed", b.dataset.sesso === sex());
    });
    document.querySelectorAll("[data-tipo]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.tipo === state.tipo));
    $("g-tipo").hidden = state.ind !== "consumo";
    $("g-anno").hidden = !["ricoveri", "cirrosi", "e_ric", "w_litri"].includes(state.ind);
    const ys = years();
    $("anno").min = ys[0]; $("anno").max = ys[ys.length - 1]; $("anno").value = yGet(); $("anno-out").textContent = yGet();
    if (isW()) {
      $("f-note").textContent = state.ind === "w_litri"
        ? tr("Stime dell'OMS per paese, dai 15 anni in su: l'alcol registrato (produzione, commercio, vendite, tasse) più quello che sfugge alle tasse e ai controlli, corretto per quello bevuto dai turisti, in media di tre anni. Solo per uomini e donne insieme.",
          "WHO estimates by country, aged 15 and over: recorded alcohol (production, trade, sales, taxes) plus alcohol outside taxes and controls, adjusted for what tourists drink, as a three-year average. Men and women together only.")
        : state.ind === "w_morti"
          ? tr(`Morti per tutte le cause che l'OMS attribuisce all'alcol, dalla cirrosi ai tumori agli incidenti stradali, nel ${W.morti.anno}, a parità di età: il tasso standardizzato, che confronta paesi più giovani e più vecchi.`,
            `Deaths from every cause WHO attributes to alcohol, from cirrhosis to cancers to road crashes, in ${W.morti.anno}, age-standardised: the standardised rate, which compares younger and older countries.`)
          : tr(`Ogni 100 persone dai 15 anni in su, astemi compresi, quante hanno bevuto almeno 60 grammi di alcol puro in una sola occasione negli ultimi 30 giorni, a parità di età (${W.hed.anno}). Non è il binge drinking dell'Istat della vista «Italia»: soglia, periodo ed età sono diversi.`,
            `Of every 100 people aged 15 and over, abstainers included, how many drank at least 60 grams of pure alcohol on a single occasion in the past 30 days, age-standardised (${W.hed.anno}). It is not Istat's binge drinking on the “Italy” view: threshold, period and ages differ.`);
      return;
    }
    if (isEU()) {
      const nT = Object.keys(E.morti.regioni.T[E_MY]).length, nF = Object.keys(E.morti.regioni.F[E_MY]).length;
      $("f-note").textContent = state.ind === "e_ric"
        ? tr(`Ricoveri ordinari, per regione di residenza (NUTS 2): in Italia le 19 regioni e le province autonome di Bolzano e Trento. La tabella regionale di Eurostat parte dal ${E_RY[0]}.`, `In-patient stays, by region of residence (NUTS 2): in Italy the 19 regions and the autonomous provinces of Bolzano and Trento. Eurostat's regional table starts in ${E_RY[0]}.`)
        : tr(`Per regione di residenza (NUTS 2), media dei tre anni ${E_PER_T} e a parità di età: il tasso standardizzato di Eurostat, che confronta regioni più giovani e più vecchie. Eurostat dà ${nT} regioni, ${nF} per le donne.`, `By region of residence (NUTS 2), average of the three years ${E_PER_T}, age-standardised: Eurostat's standardised rate, which compares younger and older regions. Eurostat gives ${nT} regions, ${nF} for women.`);
      return;
    }
    $("f-note").textContent = state.ind === "morti"
      ? tr(`Per provincia di residenza, somma dei cinque anni ${PER_T}: in ogni provincia i morti sono pochi, la scheda dice quanti.`, `By province of residence, the five years ${PER_T} added up: each province has few deaths, and the card says how many.`)
      : state.ind === "ricoveri" ? tr("Per regione di residenza; Bolzano e Trento sono separate. Health for All non li dà per provincia.", "By region of residence; Bolzano and Trento are separate. Health for All does not give them by province.")
      : state.ind === "cirrosi" ? tr("Per area sanitaria di residenza, quelle del Programma Nazionale Esiti di Agenas: quasi sempre le aziende sanitarie (ASL), le province in Toscana, Marche, Molise, Friuli Venezia Giulia e Sardegna. Per area, Agenas non li divide tra uomini e donne.", "By health area of residence, those of Agenas's National Outcomes Programme: mostly the local health authorities (ASL), the provinces in Tuscany, Marche, Molise, Friuli-Venezia Giulia and Sardinia. By area, Agenas does not split them between men and women.")
      : TIPI[state.tipo].note + tr(" Le tavole regionali dell'Istat non distinguono uomini e donne.", " Istat's regional tables do not separate men and women.");
  }
  function legend() {
    const { b, min, max } = breaks(), t = title();
    $("what").innerHTML = `${esc(t.t)}<small>${esc(t.sub)}</small>`;
    const ticks = [min, ...b, max], pos = [0, 20, 40, 60, 80, 100];
    const f = (v) => (v === 0 ? "0" : state.ind === "consumo" ? f1(v) : state.ind === "cirrosi" || v >= 10 ? fInt(v) : f1(v));
    const zero = !isW() && min === 0 && b[0] > 0 && !Object.values(values()).some((v) => v > 0 && v < b[0]);
    $("lg-ticks").innerHTML = ticks.map((v, i) => `<span style="left:${pos[i]}%">${i === 0 ? f(Math.floor(v * 10) / 10) : i === 5 ? f(Math.ceil(v * 10) / 10) : f(v)}</span>`).join("");
    // on phones the legend drops the long subtitle and shows only the unit
    $("lg-unit").textContent = unit(true) === "%" ? tr("Per cento", "Per cent") : unit(true)[0].toUpperCase() + unit(true).slice(1);
    $("lg-text").textContent = zero
      ? tr(`Cinque classi, dal più chiaro al più scuro: nessun decesso, poi da ${f(b[0])} a ${f(b[1])}, fino a ${f(b[2])}, fino a ${f(b[3])}, oltre ${f(b[3])} ${unit(true)}.`, `Five classes, from lightest to darkest: no deaths, then ${f(b[0])} to ${f(b[1])}, up to ${f(b[2])}, up to ${f(b[3])}, over ${f(b[3])} ${unit(true)}.`)
      : tr(`Cinque classi, dal più chiaro al più scuro: fino a ${f(b[0])}, poi fino a ${f(b[1])}, ${f(b[2])}, ${f(b[3])}, oltre ${f(b[3])} ${unit(true)}.`, `Five classes, from lightest to darkest: up to ${f(b[0])}, then up to ${f(b[1])}, ${f(b[2])}, ${f(b[3])}, over ${f(b[3])} ${unit(true)}.`);
    $("lg-nd").hidden = !isEU() && !isW();
    if (isEU() || isW()) $("lg-text").textContent += tr(" In grigio le aree senza dati.", " Areas with no data are grey.");
    $("src").innerHTML = (isW() ? tr("Fonte: OMS, Global Health Observatory. Confini © EuroGeographics, UN-FAO.", "Source: WHO, Global Health Observatory. Boundaries © EuroGeographics, UN-FAO.") : isEU() ? tr("Fonte: Eurostat. Confini © EuroGeographics.", "Source: Eurostat. Boundaries © EuroGeographics.") : state.ind === "consumo" ? tr("Fonte: Istat, Aspetti della vita quotidiana, 2025.", "Source: Istat, survey on everyday life, 2025.") : state.ind === "cirrosi" ? tr("Fonte: Agenas, Programma Nazionale Esiti, edizione 2026.", "Source: Agenas, National Outcomes Programme (PNE), 2026 edition.") : tr("Fonte: Istat, Health for All - Italia, giugno 2026.", "Source: Istat, Health for All - Italia, June 2026."))
      + ` <button type="button" data-open-fonti>${tr("Come sono calcolati", "How they are calculated")}</button>`;
  }

  /* ── map ── */
  if (!window.maplibregl) { $("map-error").hidden = false; }
  let map = null, popup = null, hoverK = null;
  const sys = matchMedia("(prefers-color-scheme: dark)");
  const isDark = () => document.documentElement.dataset.theme === "dark" || (document.documentElement.dataset.theme !== "light" && sys.matches);
  const ITALY = [[6.6, 35.45], [18.55, 47.1]]; // down to Lampedusa, so the legend box never hides it
  // from Iceland to Cyprus, from Crete to the North Cape; the outermost regions (Canaries, Azores, Réunion…) are off the frame
  const EUROPE = [[-24.6, 34.5], [34.6, 71.2]];
  // the world, one turn of the globe from the middle of the Pacific, Europe and Africa in the middle; Antarctica is not drawn
  const WORLD = [[-168, -56], [192, 76]];
  const AREA = {
    it: { b: ITALY, max: [[-4, 31], [28, 52]], min: 3.5, home: tr("Tutta l'Italia", "All of Italy"), back: tr("Torna a tutta l'Italia", "Back to all of Italy") },
    eu: { b: EUROPE, max: null, min: 1.5, home: tr("Tutta l'Europa", "All of Europe"), back: tr("Torna a tutta l'Europa", "Back to all of Europe") },
    w: { b: WORLD, max: null, min: 0, home: tr("Tutto il mondo", "The whole world"), back: tr("Torna a tutto il mondo", "Back to the whole world") }
  };
  const area = () => (isW() ? "w" : isEU() ? "eu" : "it");
  // the world's least zoom: a little below the one that fits the world in the map, whatever its size (below 0 on a phone)
  const wMin = () => { const c = map.cameraForBounds(WORLD, { padding: 0 }); return Math.max(-2, Math.min(AREA.eu.min, (c ? c.zoom : 0) - 0.4)); };
  const homeB = () => AREA[area()].b;

  // OpenFreeMap (OpenStreetMap data, no key): positron in light mode, dark in dark mode, with no labels and the
  // land in the page's --paper-2, the surface the ramp was checked against (app.css)
  const LIGHT = {
    background: { "background-color": "#ECEAE4" }, road_area_pier: { "fill-color": "#ECEAE4" }, road_pier: { "line-color": "#ECEAE4" },
    water: { "fill-color": "#E1DED6" }, waterway: { "line-color": "#D7D4CB" }, building: { "fill-color": "#E4E2DB" },
    highway_path: { "line-color": "#E3E0D8" }, highway_minor: { "line-color": "#DEDBD3" },
    boundary_2: { "line-color": "#C4C0B6" }, boundary_disputed: { "line-color": "#C4C0B6" }
  };
  const DARK = {
    background: { "background-color": "#1B1E22" }, road_area_pier: { "fill-color": "#1B1E22" }, road_pier: { "line-color": "#1B1E22" },
    water: { "fill-color": "#12151A" }, waterway: { "line-color": "#12151A" }, building: { "fill-color": "#16191D", "fill-outline-color": "#23262B" },
    highway_path: { "line-color": "#23262B" }, highway_minor: { "line-color": "#1F2227" }, highway_major_inner: { "line-color": "#1F2227" },
    highway_major_subtle: { "line-color": "#272A2F" }, highway_motorway_subtle: { "line-color": "#1F2227" },
    railway: { "line-color": "#272A2F" }, railway_minor: { "line-color": "#272A2F" }, railway_transit: { "line-color": "#272A2F" },
    railway_dashline: { "line-color": "#1B1E22" }, railway_minor_dashline: { "line-color": "#1B1E22" }, railway_transit_dashline: { "line-color": "#1B1E22" },
    "boundary_country_z0-4": { "line-color": "#383E45" }, "boundary_country_z5-": { "line-color": "#383E45" }
  };
  function tidy(style, dark) {
    const out = [];
    for (const l of style.layers) {
      // no labels at all, not even the names of cities: they crowded the map (Jacopo, 2026-12-10); the data layers,
      // added before the first label layer, now simply go on top
      if (l.type === "symbol") continue;
      if (/^(park|landcover_|landuse_|boundary_3$|boundary_state$)/.test(l.id)) continue;
      const T = dark ? DARK : LIGHT;
      if (T[l.id]) l.paint = { ...l.paint, ...T[l.id] };
      else if (/casing/.test(l.id) && l.type === "line") l.paint = { ...l.paint, "line-color": dark ? "#272A2F" : "#DEDBD3" };
      out.push(l);
    }
    style.layers = out;
    return style;
  }
  const styleURL = (dark) => `https://tiles.openfreemap.org/styles/${dark ? "dark" : "positron"}`;
  const STYLES = {};
  const baseStyle = (dark) => (STYLES[dark] ||= fetch(styleURL(dark)).then((r) => { if (!r.ok) throw new Error(styleURL(dark) + " " + r.status); return r.json(); })
    .then((s) => tidy(s, dark)).catch((e) => { console.error(e); delete STYLES[dark]; return styleURL(dark); }));
  const clone = (s) => (typeof s === "string" ? s : structuredClone(s));

  function fillExpr(lvl) {
    const vals = values(), { b } = breaks(), R = ["--r1", "--r2", "--r3", "--r4", "--r5"].map(css);
    const pairs = Object.entries(vals).flatMap(([k, v]) => (v == null ? [] : [k, R[Math.min(4, cls(v, b))]]));
    return lvl === level() && pairs.length ? ["match", ["get", "k"], ...pairs, css("--nodata")] : css("--nodata");
  }
  function addEU() {
    if (!GE || map.getLayer("eu-fill")) return;
    if (!map.getSource("eu")) map.addSource("eu", { type: "geojson", data: GE });
    const before = (map.getStyle().layers.find((l) => l.type === "symbol") || {}).id, ink = css("--ink");
    map.addLayer({ id: "eu-fill", type: "fill", source: "eu", paint: { "fill-color": fillExpr("nuts") } }, before);
    map.addLayer({ id: "eu-line", type: "line", source: "eu", paint: { "line-color": css("--edge"), "line-width": ["interpolate", ["linear"], ["zoom"], 2, 0.3, 5, 0.7, 9, 1.6] } }, before);
    map.addLayer({ id: "hov-e", type: "line", source: "eu", filter: ["==", ["get", "k"], ""], paint: { "line-color": ink, "line-width": 1.5 } }, before);
    map.addLayer({ id: "sel-e", type: "line", source: "eu", filter: ["==", ["get", "k"], ""], paint: { "line-color": ink, "line-width": 2.4 } }, before);
  }
  function addLayers() {
    if (!map.getSource("prov")) {
      map.addSource("prov", { type: "geojson", data: GP });
      map.addSource("reg", { type: "geojson", data: GR });
    }
    const before = (map.getStyle().layers.find((l) => l.type === "symbol") || {}).id;
    const edge = css("--edge"), ink = css("--ink");
    const W = (a, b) => ["interpolate", ["linear"], ["zoom"], 4, a, 9, b];
    map.addLayer({ id: "prov-fill", type: "fill", source: "prov", paint: { "fill-color": fillExpr("prov") } }, before);
    map.addLayer({ id: "prov-line", type: "line", source: "prov", paint: { "line-color": edge, "line-width": W(0.4, 1.2) } }, before);
    map.addLayer({ id: "reg-fill", type: "fill", source: "reg", paint: { "fill-color": fillExpr("reg") } }, before);
    map.addLayer({ id: "reg-line", type: "line", source: "reg", paint: { "line-color": edge, "line-width": W(1.1, 2.6) } }, before);
    map.addLayer({ id: "hov", type: "line", source: "prov", filter: ["==", ["get", "k"], ""], paint: { "line-color": ink, "line-width": 1.5 } }, before);
    map.addLayer({ id: "hov-r", type: "line", source: "reg", filter: ["==", ["get", "k"], ""], paint: { "line-color": ink, "line-width": 1.5 } }, before);
    map.addLayer({ id: "sel", type: "line", source: "prov", filter: ["==", ["get", "k"], ""], paint: { "line-color": ink, "line-width": 2.6 } }, before);
    map.addLayer({ id: "sel-r", type: "line", source: "reg", filter: ["==", ["get", "k"], ""], paint: { "line-color": ink, "line-width": 2.6 } }, before);
    addEU(); addASL(); addW();
    paintMap();
  }
  // the world's countries, once their file is read; the disputed areas of the boundaries have no key, and stay grey
  function addW() {
    if (!GW || !map || !map.getLayer("prov-fill") || map.getLayer("w-fill")) return;
    if (!map.getSource("w")) map.addSource("w", { type: "geojson", data: GW });
    const ink = css("--ink");
    map.addLayer({ id: "w-fill", type: "fill", source: "w", paint: { "fill-color": fillExpr("cntr") } });
    map.addLayer({ id: "w-line", type: "line", source: "w", paint: { "line-color": css("--edge"), "line-width": ["interpolate", ["linear"], ["zoom"], 0, 0.25, 3, 0.5, 6, 1.2] } });
    map.addLayer({ id: "hov-w", type: "line", source: "w", filter: ["==", ["get", "k"], ""], paint: { "line-color": ink, "line-width": 1.5 } });
    map.addLayer({ id: "sel-w", type: "line", source: "w", filter: ["==", ["get", "k"], ""], paint: { "line-color": ink, "line-width": 2.4 } });
  }
  // Agenas's areas, under the regional boundaries, once their file is read
  function addASL() {
    if (!GA || !map || !map.getLayer("reg-line") || map.getLayer("asl-fill")) return;
    if (!map.getSource("asl")) map.addSource("asl", { type: "geojson", data: GA });
    const top = (map.getStyle().layers.find((l) => l.type === "symbol") || {}).id, ink = css("--ink");
    map.addLayer({ id: "asl-fill", type: "fill", source: "asl", paint: { "fill-color": fillExpr("asl") } }, "reg-line");
    map.addLayer({ id: "asl-line", type: "line", source: "asl", paint: { "line-color": css("--edge"), "line-width": ["interpolate", ["linear"], ["zoom"], 4, 0.4, 9, 1.2] } }, "reg-line");
    map.addLayer({ id: "hov-a", type: "line", source: "asl", filter: ["==", ["get", "k"], ""], paint: { "line-color": ink, "line-width": 1.5 } }, top);
    map.addLayer({ id: "sel-a", type: "line", source: "asl", filter: ["==", ["get", "k"], ""], paint: { "line-color": ink, "line-width": 2.6 } }, top);
  }
  function paintMap() {
    if (!map || !map.getLayer("prov-fill")) return;
    const L = level(), p = L === "prov", e = L === "nuts", a = L === "asl", w = L === "cntr", has = !!map.getLayer("eu-fill"), hasA = !!map.getLayer("asl-fill"), hasW = !!map.getLayer("w-fill");
    const vis = (on, ...ids) => ids.forEach((id) => { if (map.getLayer(id)) map.setLayoutProperty(id, "visibility", on ? "visible" : "none"); });
    vis(p, "prov-fill", "prov-line", "hov", "sel");
    vis(L === "reg", "reg-fill");
    vis(!e && !w, "reg-line", "hov-r", "sel-r");
    vis(e, "eu-fill", "eu-line", "hov-e", "sel-e");
    vis(a, "asl-fill", "asl-line", "hov-a", "sel-a");
    vis(w, "w-fill", "w-line", "hov-w", "sel-w");
    if ((!e || has) && (!a || hasA) && (!w || hasW)) map.setPaintProperty(w ? "w-fill" : e ? "eu-fill" : p ? "prov-fill" : a ? "asl-fill" : "reg-fill", "fill-color", fillExpr(L));
    map.setPaintProperty("reg-line", "line-width", p || a ? ["interpolate", ["linear"], ["zoom"], 4, 1.1, 9, 2.6] : ["interpolate", ["linear"], ["zoom"], 4, 0.7, 9, 1.6]);
    const f = (k) => ["==", ["get", "k"], k || ""];
    map.setFilter("hov", f(p ? hoverK : null)); map.setFilter("hov-r", f(L === "reg" ? hoverK : null));
    map.setFilter("sel", f(p ? state.sel : null)); map.setFilter("sel-r", f(L === "reg" ? state.sel : null));
    if (has) { map.setFilter("hov-e", f(e ? hoverK : null)); map.setFilter("sel-e", f(e ? state.sel : null)); }
    if (hasA) { map.setFilter("hov-a", f(a ? hoverK : null)); map.setFilter("sel-a", f(a ? state.sel : null)); }
    if (hasW) { map.setFilter("hov-w", f(w ? hoverK : null)); map.setFilter("sel-w", f(w ? state.sel : null)); }
    const lv = document.querySelector(".map-level");
    if (lv) lv.textContent = w ? `${tr("Paesi", "Countries")} · ${wYear()}` : e ? `${tr("Regioni NUTS 2", "NUTS 2 regions")} · ${state.ind === "e_ric" ? state.eanno : E_PER_T}` : p ? `${tr("Province", "Provinces")} · ${PER_T}` : a ? `${tr("Aree sanitarie", "Health areas")} · ${state.canno}` : `${tr("Regioni", "Regions")} · ${state.ind === "ricoveri" ? state.anno : CY}`;
  }
  const tipHTML = (k) => {
    const v = values()[k];
    if (level() === "cntr") {
      const mo = W.morti.paesi[k], one = mo && mo.n && mo.n[sex()] === 1;
      const extra = state.ind === "w_morti" && v != null && mo.n ? `<br>${fInt(mo.n[sex()])} ${one ? tr("morto", "death") : tr("morti", "deaths")} ${tr(`nel ${W.morti.anno}`, `in ${W.morti.anno}`)}` : "";
      return `<b>${esc(wName(k))}</b><br>${v == null ? tr("Nessun dato", "No data") : `${fv(v)} ${esc(unit(true).replace(/^%$/, ""))}`}${extra}`;
    }
    if (level() === "nuts") {
      const r = E.regioni[k];
      if (!r) return "";
      const o = ((state.ind === "e_ric" ? E.ricoveri.regioni[sex()][state.eanno] : E.morti.regioni[sex()][E_MY]) || {})[k];
      const one = o && o.n === 1, what = state.ind === "e_ric" ? (one ? tr("ricovero", "stay") : tr("ricoveri", "stays")) : (one ? tr("morto l'anno, in media", "death a year, on average") : tr("morti l'anno, in media", "deaths a year, on average"));
      const extra = o && o.n != null ? `<br>${fInt(o.n)} ${what}` : "";
      return `<b>${esc(r.nome)}</b> · ${esc(cName(r.paese))}<br>${v == null ? tr("Nessun dato", "No data") : `${fv(v)} ${esc(unit(true))}`}${extra}`;
    }
    let extra = "";
    if (state.ind === "morti") extra = `<br>${tr(`${fInt(D.morti.province[sex()][PER][k].n)} morti in ${NYEARS} anni`, `${fInt(D.morti.province[sex()][PER][k].n)} deaths in ${NYEARS} years`)}`;
    if (state.ind === "cirrosi") { const o = A.aree[k].y[state.canno]; extra = `<br>${tr(`intervallo al 95%: ${fInt(o.lo)}-${fInt(o.hi)}`, `95% interval: ${fInt(o.lo)}-${fInt(o.hi)}`)}<br>${fInt(o.n)} ${o.n === 1 ? tr("ricovero", "stay") : tr("ricoveri", "stays")} ${tr(`nel ${state.canno}`, `in ${state.canno}`)}`; }
    return `<b>${esc(nameOf(k))}</b><br>${fv(v)} ${esc(state.ind === "consumo" ? "" : unit(true))}${extra}`;
  };
  const bboxOf = (k) => (level() === "cntr" ? CNTRB[k] : level() === "nuts" ? NUTSB[k] : level() === "prov" ? PROV[k] : level() === "asl" ? ASLB[k] : REGB[k]).bbox;
  const pad = () => (matchMedia("(max-width: 860px)").matches ? 24 : 36);
  // a framing leaves room for the legend box (bottom left) and for the switch and level boxes (top left): beside both, or
  // above the legend and below or beside the switch, whichever keeps the area larger
  const boxPad = (bounds, n) => {
    const lg = $("legend"), tl = $("map-tl"), base = { top: n, right: n, bottom: n, left: n };
    if (!map) return base;
    const above = lg.offsetParent.clientHeight - lg.offsetTop + 12, tlR = tl.offsetLeft + tl.offsetWidth + 12, tlB = tl.offsetTop + tl.offsetHeight + 8;
    const c = [{ ...base, left: Math.max(lg.offsetLeft + lg.offsetWidth + 12, tlR) }, { ...base, bottom: above, top: Math.max(n, tlB) }, { ...base, bottom: above, left: Math.max(n, tlR) }];
    const z = c.map((p) => { const cam = map.cameraForBounds(bounds, { padding: p }); return cam ? cam.zoom : -1; });
    return c[z.indexOf(Math.max(...z))];
  };
  const homePad = () => boxPad(homeB(), 20);
  // Europe on a wide screen: the frame is centred on the map and moved right only as far as the legend (bottom left), the
  // switch (top left) and the zoom buttons (top right) need to clear every region inside Europe's box. The corners of the
  // box are mostly sea, so keeping a whole legend's width free on the left pushed Europe to the right and showed Greenland.
  // Null when it cannot be done at the zoom that fits the box: boxPad's framing is used then.
  const euHome = () => {
    if (!GE || matchMedia("(max-width: 860px)").matches) return null;
    const box = map.getContainer(), W = box.clientWidth, H = box.clientHeight, n = 20;
    const cam = map.cameraForBounds(EUROPE, { padding: n });
    if (!cam) return null;
    const s = 512 * 2 ** cam.zoom, ctr = maplibregl.LngLat.convert(cam.center);
    const X = (lon) => ((lon + 180) / 360) * s, Y = (lat) => ((1 - Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)) / Math.PI) / 2) * s;
    const x0 = X(ctr.lng) - W / 2, y0 = Y(ctr.lat) - H / 2;
    const lg = $("legend"), tl = $("map-tl"), nav = box.querySelector(".maplibregl-ctrl-top-right");
    const lgT = lg.offsetTop - 12, lgR = lg.offsetLeft + lg.offsetWidth + 12, tlB = tl.offsetTop + tl.offsetHeight + 8, tlR = tl.offsetLeft + tl.offsetWidth + 12;
    const navB = nav ? nav.offsetTop + nav.offsetHeight + 8 : 0, navL = nav ? nav.offsetLeft - 8 : W;
    const [[w, so], [e, no]] = EUROPE;
    let need = 0, room = Infinity;
    for (const f of GE.features) {
      const b = f.properties.bbox;
      if (b[2] < w || b[0] > e || b[3] < so || b[1] > no) continue;
      const g = f.geometry;
      for (const poly of g.type === "Polygon" ? [g.coordinates] : g.coordinates) for (const [lon, lat] of poly[0]) {
        if (lon < w || lon > e || lat < so || lat > no) continue;
        const x = X(lon) - x0, y = Y(lat) - y0;
        if (y > lgT) need = Math.max(need, lgR - x);
        if (y < tlB) need = Math.max(need, tlR - x);
        room = Math.min(room, W - n - x, y < navB ? navL - x : Infinity);
      }
    }
    if (need > room) return null;
    return { center: [((X(ctr.lng) - need) / s) * 360 - 180, ctr.lat], zoom: cam.zoom };
  };
  const goHome = (duration) => {
    if (area() === "w") map.setMinZoom(wMin());
    const c = isEU() ? euHome() : null;
    if (c) map.easeTo({ ...c, duration }); else map.fitBounds(homeB(), { padding: homePad(), duration });
  };
  let atHome = true; // the view is still the framing of all Italy (or Europe), not moved by hand or to an area
  function flyTo(k) {
    if (!map) return;
    atHome = !k;
    if (!k) { goHome(reduce.matches ? 0 : 700); return; }
    const b = bboxOf(k), bb = [[b[0], b[1]], [b[2], b[3]]];
    // the European boundaries are drawn at 1:20 million: closer than zoom 6.5 their edges look coarse. In the world a country
    // stays at 4.5, with its neighbours round it, unless it is an island or a city state under two degrees across
    const wz = Math.max(b[2] - b[0], b[3] - b[1]) < 2 ? 6 : 4.5;
    map.fitBounds(bb, { padding: boxPad(bb, pad()), maxZoom: isW() ? wz : isEU() ? 6.5 : 8.5, duration: reduce.matches ? 0 : 700 });
  }

  /* ── notes on the map (2026-12-11): the area with the highest value and the one with the lowest, each with its name, its
     value and an arrow, in the manner of Datawrapper's and the FT's annotations. A label goes where it covers the fewest
     areas of the map (the sea first) and stays clear of the legend, the switch, the buttons and the other label. A value
     shared by two or more areas (the women's deaths: a fifth of the provinces had none) gets no note. ── */
  const NS = "http://www.w3.org/2000/svg";
  let annSvg = null, ann = [], annDirty = true;
  const geoOf = () => ({ prov: GP, reg: GR, asl: GA, nuts: GE, cntr: GW })[level()];
  const fillOf = () => ({ prov: "prov-fill", reg: "reg-fill", asl: "asl-fill", nuts: "eu-fill", cntr: "w-fill" })[level()];
  // a point well inside an area, for the arrow's tip: on its largest polygon, the grid point farthest from the edges (a coarse polylabel)
  const LP = {};
  function labelPoint(f) {
    const id = level() + ":" + f.properties.k;
    if (LP[id]) return LP[id];
    const g = f.geometry, polys = g.type === "Polygon" ? [g.coordinates] : g.coordinates;
    const areaOf = (r) => Math.abs(r.reduce((s, [x, y], i) => { const [x2, y2] = r[(i + 1) % r.length]; return s + x * y2 - x2 * y; }, 0));
    const poly = polys.reduce((a, p) => (areaOf(p[0]) > areaOf(a[0]) ? p : a));
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const [x, y] of poly[0]) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    const k = Math.cos((((y0 + y1) / 2) * Math.PI) / 180);
    const inside = (x, y) => poly.reduce((c, r) => {
      let o = false;
      for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [xi, yi] = r[i], [xj, yj] = r[j]; if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) o = !o; }
      return c !== o;
    }, false);
    const dist = (x, y) => {
      let m = Infinity;
      for (const r of poly) for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
        const [ax, ay] = r[j], [bx, by] = r[i], dx = (bx - ax) * k, dy = by - ay, px = (x - ax) * k, py = y - ay;
        const t = Math.max(0, Math.min(1, (px * dx + py * dy) / (dx * dx + dy * dy || 1)));
        m = Math.min(m, Math.hypot(px - t * dx, py - t * dy));
      }
      return m;
    };
    let best = null, bd = -1;
    for (let pass = 0; pass < 2; pass++) {
      const n = 14, sx = (x1 - x0) / n, sy = (y1 - y0) / n;
      for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) {
        const x = x0 + i * sx, y = y0 + j * sy;
        if (!inside(x, y)) continue;
        const d = dist(x, y);
        if (d > bd) { bd = d; best = [x, y]; }
      }
      if (!best) break;
      [x0, x1, y0, y1] = [best[0] - sx, best[0] + sx, best[1] - sy, best[1] + sy];
    }
    return (LP[id] = best || [(x0 + x1) / 2, (y0 + y1) / 2]);
  }
  // a note has room for the whole name: the ranking's short names cut European regions and health areas at 15 and 23 letters
  const annName = (k) => {
    if (level() === "cntr") return wName(k);
    if (level() === "nuts") return `${E.regioni[k].nome.split("/")[0].replace(/^Provincia Autonoma di /, "").trim()} (${E.regioni[k].paese})`;
    if (level() === "asl") { const c = A.aree[k].corto; return EN ? PROV_EN[c] || c : c; }
    return shortOf(k);
  };
  function extremes() {
    const vals = Object.entries(values()).filter(([, v]) => v != null);
    if (vals.length < 3) return [];
    const out = [];
    for (const hi of [true, false]) {
      const v = (hi ? Math.max : Math.min)(...vals.map((e) => e[1])), ks = vals.filter((e) => e[1] === v);
      if (ks.length === 1) out.push({ k: ks[0][0], v, hi });
    }
    return out;
  }
  // the labels' places, once the map has drawn the current view (on "idle")
  function annPlace() {
    annDirty = false;
    if (!annSvg) {
      annSvg = document.createElementNS(NS, "svg");
      annSvg.setAttribute("class", "ann"); annSvg.setAttribute("aria-hidden", "true");
      map.getCanvasContainer().appendChild(annSvg);   // under the tooltip, which MapLibre appends after it
    }
    annSvg.innerHTML = ""; ann = [];
    const G = geoOf(), lyr = fillOf();
    if (!G || !map.getLayer(lyr)) return;
    const box = map.getContainer(), W = box.clientWidth, H = box.clientHeight, mr = box.getBoundingClientRect();
    const rel = (el) => { if (!el || !el.offsetWidth) return null; const r = el.getBoundingClientRect(); return [r.left - mr.left - 8, r.top - mr.top - 8, r.right - mr.left + 8, r.bottom - mr.top + 8]; };
    const taken = [$("legend"), $("map-tl"), box.querySelector(".maplibregl-ctrl-top-right"), box.querySelector(".maplibregl-ctrl-bottom-right")].map(rel).filter(Boolean);
    const D = matchMedia("(max-width: 860px)").matches ? 24 : 32;
    for (const e of extremes()) {
      const f = G.features.find((x) => x.properties.k === e.k);
      if (!f) continue;
      const ll = labelPoint(f), hb = homeB();
      let p = map.project(ll), fixed = null;
      if (p.x < 0 || p.y < 0 || p.x > W || p.y > H) {
        // an area beyond the home frame (Mayotte has Europe's lowest liver stays, 2024): while the map is at home, its note
        // sits at the map's edge, the arrow pointing the way to it; any other area out of view gets no note
        const away = ll[0] < hb[0][0] || ll[0] > hb[1][0] || ll[1] < hb[0][1] || ll[1] > hb[1][1];
        if (!away || !atHome) continue;
        const cx = W / 2, cy = H / 2, m = 16, dx = p.x - cx, dy = p.y - cy;
        const len = Math.hypot(dx, dy) || 1, hit = (x, y) => taken.some((u) => x > u[0] && x < u[2] && y > u[1] && y < u[3]);
        let k = Math.min(dx ? ((dx > 0 ? W - m : m) - cx) / dx : Infinity, dy ? ((dy > 0 ? H - m : m) - cy) / dy : Infinity);
        // the tip comes back along the same line until it clears the legend, the attribution and the buttons
        while (k > 0.05 && hit(cx + dx * k, cy + dy * k)) k -= 4 / len;
        p = fixed = { x: cx + dx * k, y: cy + dy * k, ux: dx / len, uy: dy / len };
      }
      const g = document.createElementNS(NS, "g"), t = document.createElementNS(NS, "text");
      const off = fixed ? tr(", fuori dalla mappa", ", off the map") : "";
      // two lines on a wide map; one short line on a phone's, where Italy is small
      if (W < 560) t.innerHTML = `<tspan class="ann-k" x="0">${esc(annName(e.k))}</tspan><tspan> · ${e.hi ? "max" : "min"} ${esc(fv(e.v))}${fixed ? tr(", fuori mappa", ", off the map") : ""}</tspan>`;
      else t.innerHTML = `<tspan class="ann-k" x="0">${esc(annName(e.k))}</tspan><tspan x="0" dy="1.3em">${esc(e.hi ? tr("valore più alto", "highest") : tr("valore più basso", "lowest"))}: ${esc(fv(e.v))}${off}</tspan>`;
      const arrow = document.createElementNS(NS, "g");
      arrow.innerHTML = '<path class="ann-halo"/><path class="ann-line"/>';
      g.append(arrow, t); annSvg.appendChild(g);
      const bb = t.getBBox(), w = Math.ceil(bb.width), h = Math.ceil(bb.height);
      t.setAttribute("transform", `translate(0,${-bb.y})`);
      let best = null, bs = Infinity;
      if (fixed) {
        // at the edge: a straight arrow pointing the way to the area, 40 px long or longer if the label needs room, the
        // label at its inner end, inside the map and clear of the boxes
        for (let L = 40; L <= 240 && !best; L += 10) {
          const sx = fixed.x - fixed.ux * L, sy = fixed.y - fixed.uy * L;
          let bx, by, an;
          if (Math.abs(fixed.uy) >= Math.abs(fixed.ux)) { bx = sx - w / 2; by = fixed.uy > 0 ? sy - h - 5 : sy + 5; an = "middle"; }
          else { by = sy - h / 2; bx = fixed.ux > 0 ? sx - w - 5 : sx + 5; an = fixed.ux > 0 ? "end" : "start"; }
          bx = Math.max(6, Math.min(W - 6 - w, bx)); by = Math.max(6, Math.min(H - 6 - h, by));
          const r = [bx, by, bx + w, by + h];
          if (L < 240 && taken.some((u) => r[0] < u[2] && r[2] > u[0] && r[1] < u[3] && r[3] > u[1])) continue;
          Object.assign(fixed, { sx, sy });
          best = { dx: bx - fixed.x, dy: by - fixed.y, an };
        }
      }
      // beside the area first, then diagonally, then above or below; close first, then farther out, to reach the sea
      const C = fixed ? [] : [1, 2, 3.2].flatMap((m, i) => { const d = D * m, q = i * 0.45; return [[d, -h / 2, "start", q], [-d - w, -h / 2, "end", q],
        [d * 0.75, -h - d * 0.55, "start", q + 0.6], [-d * 0.75 - w, -h - d * 0.55, "end", q + 0.6], [d * 0.75, d * 0.55, "start", q + 0.6],
        [-d * 0.75 - w, d * 0.55, "end", q + 0.6], [-w / 2, -h - d, "middle", q + 1], [-w / 2, d, "middle", q + 1]]; });
      for (const [dx, dy, an, pen] of C) {
        const r = [p.x + dx, p.y + dy, p.x + dx + w, p.y + dy + h];
        let s = pen;
        if (r[0] < 6 || r[1] < 6 || r[2] > W - 6 || r[3] > H - 6) s += 1000;
        for (const u of taken) if (r[0] < u[2] && r[2] > u[0] && r[1] < u[3] && r[3] > u[1]) s += 500;
        for (let a = 0; a <= 3; a++) for (let b = 0; b <= 2; b++) {
          const q = [r[0] + (w * a) / 3, r[1] + (h * b) / 2];
          if (q[0] >= 0 && q[1] >= 0 && q[0] <= W && q[1] <= H && map.queryRenderedFeatures(q, { layers: [lyr] }).length) s += 1;
        }
        if (s < bs) { bs = s; best = { dx, dy, an }; }
      }
      t.setAttribute("text-anchor", best.an);
      t.querySelectorAll("tspan[x]").forEach((s) => s.setAttribute("x", best.an === "end" ? w : best.an === "middle" ? w / 2 : 0));
      taken.push([p.x + best.dx - 6, p.y + best.dy - 6, p.x + best.dx + w + 6, p.y + best.dy + h + 6], [p.x - 6, p.y - 6, p.x + 6, p.y + 6]);
      ann.push({ g, ll, fixed, w, h, ...best, paths: arrow.querySelectorAll("path") });
    }
    annDraw();
  }
  // the labels and arrows follow the map on every frame while it moves; a label whose area leaves the view goes with it
  function annDraw() {
    if (!annSvg) return;
    const W = map.getContainer().clientWidth, H = map.getContainer().clientHeight;
    for (const a of ann) {
      const p = a.fixed || map.project(a.ll), show = a.fixed ? atHome : p.x >= 0 && p.y >= 0 && p.x <= W && p.y <= H;
      a.g.style.display = show ? "" : "none";
      if (!show) continue;
      const lx = p.x + a.dx, ly = p.y + a.dy;
      a.g.setAttribute("transform", `translate(${lx.toFixed(1)},${ly.toFixed(1)})`);
      // from the label's nearest edge to just short of the point, slightly bent, with an open head; at the edge, straight
      const sx = a.fixed ? a.fixed.sx - lx : Math.min(Math.max(p.x, lx), lx + a.w) - lx, sy = a.fixed ? a.fixed.sy - ly : Math.min(Math.max(p.y, ly), ly + a.h) - ly;
      const tx = p.x - lx, ty = p.y - ly, L = Math.hypot(tx - sx, ty - sy) || 1, ux = (tx - sx) / L, uy = (ty - sy) / L;
      const x0 = sx + ux * (a.fixed ? 0 : 4), y0 = sy + uy * (a.fixed ? 0 : 4), x1 = tx - ux * 2, y1 = ty - uy * 2;
      const bend = a.fixed ? 0 : (a.dx > 0 ? 1 : -1) * 0.22 * L, cx = (x0 + x1) / 2 - uy * bend, cy = (y0 + y1) / 2 + ux * bend;
      const hx = x1 - cx, hy = y1 - cy, hl = Math.hypot(hx, hy) || 1, ax = hx / hl, ay = hy / hl, A = 5.5, c = Math.cos(0.5), s = Math.sin(0.5);
      const h1 = [x1 - A * (ax * c - ay * s), y1 - A * (ay * c + ax * s)], h2 = [x1 - A * (ax * c + ay * s), y1 - A * (ay * c - ax * s)];
      const d = `M${x0.toFixed(1)},${y0.toFixed(1)}Q${cx.toFixed(1)},${cy.toFixed(1)} ${x1.toFixed(1)},${y1.toFixed(1)}M${h1[0].toFixed(1)},${h1[1].toFixed(1)}L${x1.toFixed(1)},${y1.toFixed(1)}L${h2[0].toFixed(1)},${h2[1].toFixed(1)}`;
      a.paths.forEach((el) => el.setAttribute("d", d));
    }
  }

  if (window.maplibregl) {
    try {
      map = new maplibregl.Map({
        container: "map", style: clone(await baseStyle(isDark())), bounds: ITALY, fitBoundsOptions: { padding: homePad() },
        minZoom: AREA.it.min, maxZoom: 11, maxBounds: AREA.it.max, dragRotate: false, pitchWithRotate: false,
        attributionControl: { compact: true }
      });
    } catch (e) { console.error(e); $("map-error").hidden = false; }
  }
  if (map) {
    map.touchZoomRotate.disableRotation();
    // frame Italy around the legend now, so the view does not jump when the tiles arrive; again on load, once the layout is final
    goHome(0);
    map.once("load", () => { if (atHome && !state.sel) goHome(0); });
    map.on("movestart", (e) => { if (e.originalEvent) atHome = false; });
    // MapLibre 4.7 starts a wheel or double-click zoom with no originalEvent: those count as the reader's moves too
    map.on("wheel", () => { atHome = false; });
    map.on("dblclick", () => { atHome = false; });
    // when the map or the legend changes size (another indicator has a longer title), the area is framed again, unless the reader has moved the map
    const refit = () => { if (atHome && !state.sel) goHome(0); };
    new ResizeObserver(() => { map.resize(); refit(); }).observe($("map"));
    new ResizeObserver(refit).observe($("legend"));
    new ResizeObserver(refit).observe($("map-tl"));
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");
    map.addControl({
      onAdd() {
        const c = document.createElement("div"); c.className = "maplibregl-ctrl maplibregl-ctrl-group ctl-reset";
        c.innerHTML = `<button type="button" title="${esc(AREA.it.home)}" aria-label="${esc(AREA.it.back)}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12a7 7 0 1 0 2.05-4.95L4.5 9.5"/><path d="M4.5 4.5v5h5"/></svg></button>`;
        c.querySelector("button").addEventListener("click", () => flyTo(null)); return c;
      }, onRemove() {}
    }, "top-right");
    const lv = document.createElement("p"); lv.className = "map-level"; lv.setAttribute("aria-hidden", "true"); $("map-tl").appendChild(lv);
    popup = new maplibregl.Popup({ closeButton: false, closeOnClick: false, className: "tt", offset: 12, maxWidth: "260px" });

    let darkNow = isDark();
    const restyle = async () => {
      const d = isDark();
      if (d === darkNow) return;
      darkNow = d;
      const s = await baseStyle(d);
      if (darkNow === d) map.setStyle(clone(s), { diff: false });
    };
    sys.addEventListener("change", restyle);
    new MutationObserver(restyle).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    map.on("style.load", addLayers);
    // the notes: placed again once the map has drawn a new view, moved with it in between
    map.on("move", annDraw);
    map.on("moveend", () => { annDirty = true; });
    map.on("resize", () => { annDirty = true; });
    map.on("idle", () => { if (annDirty) annPlace(); });

    const fills = ["prov-fill", "reg-fill", "eu-fill", "asl-fill", "w-fill"];
    // the world's disputed areas have an empty key: no tooltip, no card
    const keyAt = (e) => { const f = map.queryRenderedFeatures(e.point, { layers: fills.filter((l) => map.getLayer(l)) })[0]; return f && f.properties.k ? f.properties.k : null; };
    map.on("mousemove", (e) => {
      const k = keyAt(e);
      map.getCanvas().style.cursor = k ? "pointer" : "";
      if (k !== hoverK) { hoverK = k; paintMap(); }
      if (k) popup.setLngLat(e.lngLat).setHTML(tipHTML(k)).addTo(map); else popup.remove();
    });
    map.getCanvas().addEventListener("mouseleave", () => { hoverK = null; popup.remove(); paintMap(); });
    map.on("click", (e) => {
      const k = keyAt(e);
      if (k) popup.setLngLat(e.lngLat).setHTML(tipHTML(k)).addTo(map); else popup.remove();
      pick(k && k === state.sel ? null : k, false);
    });
  }

  /* ── state changes ── */
  function pick(k, fly) {
    state.sel = k;
    if (fly) { if (popup) popup.remove(); flyTo(k); }
    paintMap(); card(); rankChart();
  }
  function update() {
    controls(); legend(); paintMap(); card(); rankChart();
    if (map) { annDirty = true; map.triggerRepaint(); }
    if (isEU()) euCharts();
    if (isW()) wCharts();
  }

  /* ── the Italia / Europa / Mondo switch ── */
  const TXT = {
    it: { kicker: $("kicker").textContent, ttl: $("ttl").textContent, lede: $("lede").textContent },
    eu: { kicker: tr("Dati ufficiali Eurostat e OMS", "Official data from Eurostat and WHO"), ttl: tr("L'alcol in Europa", "Alcohol in Europe"),
      lede: tr("Ricoveri per malattia alcolica del fegato e morti per disturbi psichici da alcol nelle regioni d'Europa, e quanto si beve in ogni paese.",
        "Hospital stays for alcoholic liver disease and deaths from mental disorders due to alcohol in Europe's regions, and how much each country drinks.") },
    w: { kicker: tr("Dati ufficiali OMS", "Official WHO data"), ttl: tr("L'alcol nel mondo", "Alcohol in the world"),
      lede: tr("Quanto si beve in ogni paese, quanti muoiono per l'alcol e quanti esagerano in una sola occasione: le stime dell'OMS.",
        "How much each country drinks, how many die because of alcohol and how many overdo it on a single occasion: WHO's estimates.") }
  };
  const areaBtns = document.querySelectorAll("[data-area-btn]");
  // the view in the address: ?vista=europa or ?vista=mondo on the Italian page, ?view=europe or ?view=world on the English one
  const VIEWS = { it: { eu: ["vista", "europa"], w: ["vista", "mondo"] }, en: { eu: ["view", "europe"], w: ["view", "world"] } };
  // the bar's language links keep the view: the other page opens on Europe or on the world too
  const langLinks = (a) => document.querySelectorAll("a[data-lang-link]").forEach((l) => {
    const u = new URL(l.getAttribute("href"), location.href);
    u.searchParams.delete("vista"); u.searchParams.delete("view");
    if (a !== "it") u.searchParams.set(...VIEWS[l.dataset.langLink === "en" ? "en" : "it"][a]);
    l.href = u.pathname + u.search;
  });
  async function setArea(a) {
    if (a === area()) return;
    const load = a === "eu" && !E ? loadEU : a === "w" && !W ? loadW : null;
    if (load) {
      areaBtns.forEach((b) => { b.disabled = true; });
      const ok = await load();
      areaBtns.forEach((b) => { b.disabled = false; });
      if (!ok) { $("map-error").hidden = false; return; }
      if (a === area()) return;
    }
    // the data may have been read already (the sources dialog reads it) without the layers: add them, once
    if (a === "eu" && map && map.getLayer("prov-fill")) addEU();
    if (a === "w" && map && map.getLayer("prov-fill")) addW();
    state.last[area()] = state.ind;
    stop(); if (popup) popup.remove(); hoverK = null;
    state.ind = state.last[a]; state.sel = null;
    document.querySelector(`input[name="ind"][value="${state.ind}"]`).checked = true;
    document.querySelectorAll("[data-area]").forEach((e) => { e.hidden = e.dataset.area !== a; });
    document.querySelector(".mapwrap").dataset.vista = a; // app.css: on phones the world's box is no taller than it is wide
    areaBtns.forEach((b) => b.setAttribute("aria-pressed", b.dataset.areaBtn === a));
    for (const id of ["kicker", "ttl", "lede"]) $(id).textContent = TXT[a][id];
    const u = new URL(location.href);
    u.searchParams.delete("vista"); u.searchParams.delete("view");
    if (a !== "it") u.searchParams.set(...VIEWS[EN ? "en" : "it"][a]);
    history.replaceState(null, "", u);
    langLinks(a);
    const rb = document.querySelector(".ctl-reset button");
    if (rb) { rb.title = AREA[a].home; rb.setAttribute("aria-label", AREA[a].back); }
    update();
    if (map) {
      // Europe and the world: free the view first, then frame it; Italy: frame it first, then hold the view on it
      if (a !== "it") { map.setMaxBounds(null); map.setMinZoom(a === "w" ? wMin() : AREA.eu.min); }
      else map.once("moveend", () => { if (area() === "it") { map.setMinZoom(AREA.it.min); map.setMaxBounds(AREA.it.max); } });
      flyTo(null);
    }
  }
  areaBtns.forEach((b) => b.addEventListener("click", () => setArea(b.dataset.areaBtn)));
  document.querySelectorAll('input[name="ind"]').forEach((r) => r.addEventListener("change", async () => {
    if (r.value === "cirrosi" && !A) {
      const ok = await loadASL();
      if (!ok) { $("map-error").hidden = false; document.querySelector(`input[name="ind"][value="${state.ind}"]`).checked = true; return; }
      if (!r.checked) return;   // another map was chosen while the files were loading
    }
    addASL();
    const was = level();
    state.ind = r.value;
    // a province or a health area selected: its region stays selected on the regional maps; otherwise, Italy
    if (state.sel && was !== level()) state.sel = level() === "reg" && was === "prov" ? regOf(state.sel) : level() === "reg" && was === "asl" ? ASLB[state.sel].reg : null;
    stop(); if (popup) popup.remove();
    update();
  }));
  document.querySelectorAll("[data-sesso]").forEach((b) => b.addEventListener("click", () => { state.sesso = b.dataset.sesso; update(); }));
  document.querySelectorAll("[data-tipo]").forEach((b) => b.addEventListener("click", () => { state.tipo = b.dataset.tipo; update(); }));
  // the year slider: Istat's discharges and Agenas's stays in Italy, Eurostat's hospital stays in Europe, WHO's litres in the world
  const years = () => (isW() ? W_Y : isEU() ? E_RY : state.ind === "cirrosi" ? AYEARS : RYEARS);
  const yGet = () => (isW() ? state.wanno : isEU() ? state.eanno : state.ind === "cirrosi" ? state.canno : state.anno);
  const ySet = (y) => { if (isW()) state.wanno = y; else if (isEU()) state.eanno = y; else if (state.ind === "cirrosi") state.canno = y; else state.anno = y; };
  $("anno").addEventListener("input", (e) => { ySet(+e.target.value); stop(); update(); });
  let timer = null;
  function stop() { clearInterval(timer); timer = null; $("play").setAttribute("aria-pressed", "false"); $("play").setAttribute("aria-label", tr("Fai scorrere gli anni", "Play the years")); }
  $("play").addEventListener("click", () => {
    if (timer) return stop();
    const ys = years();
    if (yGet() >= ys[ys.length - 1]) ySet(ys[0]);
    $("play").setAttribute("aria-pressed", "true"); $("play").setAttribute("aria-label", tr("Ferma", "Stop"));
    update();
    timer = setInterval(() => {
      if (yGet() >= years()[years().length - 1]) return stop();
      ySet(yGet() + 1); update();
    }, 900);
  });

  update();
  nationalCharts();
  const q = new URLSearchParams(location.search);
  if (q.get("vista") === "europa" || q.get("view") === "europe") setArea("eu");
  if (q.get("vista") === "mondo" || q.get("view") === "world") setArea("w");
  // the sources dialog quotes the European and world periods and years: read them from the data when it opens
  document.addEventListener("click", (e) => { if (e.target.closest("[data-open-fonti], #fonti-btn")) { loadEU(); loadASL(); loadW(); } });
  if (location.hash === "#fonti") { loadEU(); loadASL(); loadW(); }
  // redraw the charts at the new width when the sidebar changes size
  let lastW = $("side").clientWidth, rt = null;
  new ResizeObserver(() => {
    const w = $("side").clientWidth;
    if (w === lastW) return;
    lastW = w; clearTimeout(rt);
    rt = setTimeout(() => { nationalCharts(); card(); rankChart(); if (isEU()) euCharts(); if (isW()) wCharts(); }, 120);
  }).observe($("side"));
})();
