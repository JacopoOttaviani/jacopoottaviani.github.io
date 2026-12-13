/* Mobilità sanitaria (2026-12-10): for each operation of Agenas's mobility report (menu from
   data/interventi.json, written by pipeline/build_tutti.py; ?int=<k>, all operations together by default since 2026-12-13), how many are treated
   in their own region and how many elsewhere, where they go, and from each area of residence to the hospitals. Two
   Agenas sources: the Regioni view reads data/regioni_agenas_<k>_<anno>.json, one file per year from the list in
   data/regioni_agenas_<k>_anni.json (Portale Statistico, 2018–2024, complete region → region flows, written by
   pipeline/build_agenas_stat.py); the Aree view reads data/flussi_<k>.json (Programma Nazionale Esiti, 2025, written
   by pipeline/build_flussi.py). An operation may have only one of the two views. Every figure on screen is read
   from those files. */
(() => {
  "use strict";
  const V = "2026-12-10m";   // data files only
  // the page opens on all the operations together (Jacopo, 2026-12-13: "tutti gli interventi deve essere la view di default")
  const DEF = "tutti";
  let IND = DEF, E = null, IX = [];   // the intervention shown (its key: the PNE indicator code, or a name) and the menu
  const ITALY = [[6.6, 36.6], [18.6, 47.1]];
  // land near the edges of Italy's box, where the legend and the buttons sit (Sardinia's south and west, Sicily's
  // corners, Pantelleria, Calabria's tip; the Alps from Mont Blanc to Tarvisio; Friuli, Trieste, Gargano, Salento): the home
  // framing keeps them clear of those boxes
  const LAND = [[8.35, 39.0], [8.64, 38.87], [8.85, 38.88], [9.52, 39.1], [8.4, 39.9], [12.43, 37.8], [11.93, 36.74], [15.09, 36.68], [15.65, 37.93],
    [6.63, 45.1], [6.8, 45.83], [7.85, 45.92], [8.43, 46.46], [9.35, 46.5], [10.1, 46.6], [10.45, 46.53], [11.0, 46.9], [12.18, 47.09], [12.7, 46.65],
    [13.7, 46.52], [13.9, 46.0], [13.85, 45.6], [16.2, 41.9], [18.52, 40.1]];
  // %: the five classes of every map, areas and regions alike, a window of the doubling ladder chosen for each
  // operation by pipeline/build_tutti.py (interventi.json «classi»)
  let BREAKS = [3, 6, 12, 25];
  const nf = new Intl.NumberFormat("it-IT", { useGrouping: "always" });   // 5.274, not Italian CLDR's 5274
  const N = (x) => nf.format(x);
  const pf = (x, d = 1) => new Intl.NumberFormat("it-IT", { minimumFractionDigits: d, maximumFractionDigits: d }).format(x);
  const art = (s) => (/^0/.test(s) ? "lo " : /^(8|11?(,|$))/.test(s) ? "l'" : "il ");   // "il 7,8%", "l'81,6%", "l'11%", "lo 0,2%"
  const il = (s) => art(s) + s;
  const ric = (n) => `${N(n)} ${n === 1 ? "ricovero" : "ricoveri"}`;
  const ilB = (x) => art(pf(x)) + `<strong>${pf(x)}%</strong>`;
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const css = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  const narrow = () => innerWidth <= 860;
  const pctOut = (r) => (r.res ? (100 * r.out) / r.res : 0);
  const pctArr = (r) => (r.tot ? (100 * r.attivi) / r.tot : 0);
  const byOut = (a, b) => pctOut(b) - pctOut(a);
  // the ledes and the areas' ranking skip shares of a handful of stays (rare operations: 1 out of 1 is 100%)
  const MINRES = 20, big = (x) => x.res >= MINRES;
  const topOut = (L) => { const c = L.filter(big), t = [...(c.length ? c : L)].sort(byOut)[0]; return [t, c.length && c.length < L.filter((x) => x.res).length && pctOut([...L].sort(byOut)[0]) > pctOut(t)]; };
  const andList = (xs) => (xs.length < 2 ? xs.join("") : xs.slice(0, -1).join(", ") + " e " + xs[xs.length - 1]);
  const TIPI = {
    "OSPEDALE A GESTIONE DIRETTA": "ospedale pubblico dell'azienda sanitaria",
    "AZIENDA OSPEDALIERA": "azienda ospedaliera pubblica",
    "A.O. INTEGRATA CON L'UNIVERSITA'": "azienda ospedaliero-universitaria",
    "A.O. UNIVERSITARIA INTEGRATA CON IL S.S.N.": "azienda ospedaliero-universitaria",
    "CASA DI CURA PRIVATA - ACCREDITATA": "casa di cura privata accreditata",
    "CASA DI CURA PRIVATA - NON ACCREDITATA": "casa di cura privata non accreditata",
    "ISTITUTO DI RICOVERO E CURA A CARATTERE SCIENTIFICO - PRIVATO": "IRCCS privato",
    "ISTITUTO DI RICOVERO E CURA A CARATTERE SCIENTIFICO - FONDAZIONE PRIVATA": "IRCCS privato (fondazione)",
    "ISTITUTO DI RICOVERO E CURA A CARATTERE SCIENTIFICO - PUBBLICO": "IRCCS pubblico",
    "ISTITUTO DI RICOVERO E CURA A CARATTERE SCIENTIFICO - FONDAZIONE PUBBLICA": "IRCCS pubblico (fondazione)",
    "POLICLINICO UNIVERSITARIO PRIVATO": "policlinico universitario privato",
    "ISTITUTO QUALIFICATO PRESIDIO DELLA U.S.L.": "istituto qualificato, presidio dell'azienda sanitaria",
    "ENTE DI RICERCA": "ente di ricerca",
  };
  const tipo = (t) => TIPI[t] || (t.startsWith("OSPEDALE CLASSIFICATO") ? "ospedale classificato (equiparato al pubblico)" : t.toLowerCase());

  let D, A, AN, map, aslGeo, regGeo, ready = false;   // D: the PNE (Aree view); A: Agenas's Portale Statistico, the year shown (Regioni view); AN: its years
  const AY = {};   // each year's Agenas file, once loaded
  // REG: A's regions; AOSP: A's hospitals that received patients from other regions; IN_OSP: PNE hospital code → the named flows that reach it
  const AREA = {}, OSP = {}, REGN = {}, REG = {}, AOSP = {}, IN_OSP = {}, REGBB = {}, ARR = {};   // ARR: each region's point of arrival
  let RR = [], RS = 1;   // RR: the flows region → region, «Raggruppa i flussi» on; RS: see rfade   // REGBB: each region's bounding box
  const Q = new URLSearchParams(location.search);
  // flows: the lines on the map, shown or hidden by «Mostra flussi / Nascondi flussi» (Jacopo, 2026-12-13); hidden when the page
  // opens (the same day: «Nascosti all'apertura»), shown when the address says «?flussi=1»
  const state = { view: Q.get("vista") === "aree" ? "aree" : "reg", rmode: "out", mode: "out", group: true, sel: null, anno: null, flows: Q.get("flussi") === "1" };

  const isDark = () => {
    const t = document.documentElement.getAttribute("data-theme");
    return t === "dark" || (t !== "light" && matchMedia("(prefers-color-scheme: dark)").matches);
  };

  // ── geometry ──
  function spread(list) {   // hospitals of one Comune, set around its centre on a sunflower, the largest nearest
    const g = {};
    list.forEach((o) => (g[o.lon + "," + o.lat] ||= []).push(o));
    Object.values(g).forEach((grp) => {
      grp.sort((a, b) => b.vol - a.vol);
      grp.forEach((o, i) => {
        if (grp.length === 1) { o.x = o.lon; o.y = o.lat; return; }
        const r = 1.6 * Math.sqrt(i + 0.6), a = i * 2.39996;   // km, golden angle
        o.x = o.lon + (r * Math.cos(a)) / (111.32 * Math.cos((o.lat * Math.PI) / 180));
        o.y = o.lat + (r * Math.sin(a)) / 110.57;
      });
    });
  }
  function arc(a, b) {      // a quadratic curve bending to the left of the way travelled, 22% of the distance
    const k = Math.cos((((a[1] + b[1]) / 2) * Math.PI) / 180);
    const dx = (b[0] - a[0]) * k, dy = b[1] - a[1], d = Math.hypot(dx, dy);
    const cx = (a[0] + b[0]) / 2 - (dy * 0.22) / k, cy = (a[1] + b[1]) / 2 + dx * 0.22;
    const n = Math.max(8, Math.min(48, Math.round(d * 14))), pts = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n, u = 1 - t;
      pts.push([u * u * a[0] + 2 * u * t * cx + t * t * b[0], u * u * a[1] + 2 * u * t * cy + t * t * b[1]]);
    }
    return pts;
  }

  // ── data ──
  const loadYear = (y) => (AY[y] ? Promise.resolve(AY[y]) : fetch(`data/regioni_agenas_${IND}_${y}.json?v=${V}`).then((r) => r.json()).then((d) => (AY[y] = d)));
  // the Agenas year shown: its regions and hospitals, and the regions' shares on the map's polygons
  function useYear(ag) {
    A = ag; state.anno = A.meta.anno;
    [REG, AOSP].forEach((o) => Object.keys(o).forEach((k) => delete o[k]));
    A.regioni.forEach((r) => (REG[r.k] = r));
    A.ospedali.forEach((o) => (AOSP[o.c] = o));
    // grouped, one line per pair of regions (Jacopo, 2026-12-10: "raggruppa i flussi può raggruppare un po' di più"; before,
    // one per region and province of the hospital): the totals of each region's «Dove vanno», the same as its flows to the
    // provinces summed (checked for every year). Each lands where the region's arrivals are on average, weighted on the
    // stays: where the «Chi arriva» circle sits. The Bambino Gesù keeps its own point.
    Object.keys(ARR).forEach((k) => delete ARR[k]);
    Object.values(A.arrivo).forEach((x) => {
      const d = (ARR[x.reg] ||= { reg: x.reg, nome: REGN[x.reg] || x.nome, n: 0, lon: 0, lat: 0 });
      d.n += x.n; d.lon += x.lon * x.n; d.lat += x.lat * x.n;
    });
    Object.values(ARR).forEach((d) => { d.lon /= d.n || 1; d.lat /= d.n || 1; });
    RR = A.regioni.flatMap((r) => r.dest.filter(([d]) => ARR[d]).map(([d, n]) => [r.k, d, n]));
    RS = Math.max(1, (A.italia.out || 0) / 5315);
    regGeo.features.forEach((f) => {
      const r = REG[f.properties.k];
      f.properties.po = r ? pctOut(r) : 0;
      f.properties.pa = r ? pctArr(r) : 0;
      f.properties.ndo = r && r.res ? 0 : 1;   // no residents' stays (Chi va fuori) or no stays in its hospitals (Chi arriva): grey
      f.properties.nda = r && r.tot ? 0 : 1;
    });
  }
  // a view the intervention does not have gets empty data, and its tab is hidden
  const EMPTY_D = { aree: [], ospedali: [], italia: {}, meta: {} };
  const EMPTY_A = { regioni: [], ospedali: [], rp: [], rh: [], arrivo: {}, province: {}, italia: {}, meta: { anno: null } };
  fetch(`data/interventi.json?v=${V}`).then((r) => r.json()).then((ix) => {
    IX = ix;
    // an address with no intervention opens all of them; but «?vista=aree», from before, meant breast cancer's areas, which
    // the sum of all operations does not have
    E = ix.find((x) => x.k === Q.get("int")) || ix.find((x) => x.k === (Q.get("vista") === "aree" ? "107" : DEF)) || ix[0];
    IND = E.k;
    if (!E.regioni) state.view = "aree"; else if (!E.aree) state.view = "reg";
    return Promise.all([
      E.aree ? fetch(`data/flussi_${IND}.json?v=${V}`).then((r) => r.json()) : EMPTY_D,
      fetch(`data/asl.geojson?v=${V}`).then((r) => r.json()),
      fetch(`data/regioni.geojson?v=${V}`).then((r) => r.json()),
      E.regioni ? fetch(`data/regioni_agenas_${IND}_anni.json?v=${V}`).then((r) => r.json())
        .then((ix2) => { AN = ix2; return loadYear(ix2.anni.includes(Q.get("anno")) ? Q.get("anno") : ix2.ultimo); })
        : ((AN = { anni: [], ultimo: null, pne: null }), EMPTY_A),
    ]);
  }).then(([d, asl, reg, ag]) => {
    D = d; aslGeo = asl; regGeo = reg;
    reg.features.forEach((f) => {
      REGN[f.properties.k] = f.properties.nome;
      const xy = f.geometry.coordinates.flat(f.geometry.type === "MultiPolygon" ? 2 : 1);
      REGBB[f.properties.k] = [[Math.min(...xy.map((p) => p[0])), Math.min(...xy.map((p) => p[1]))], [Math.max(...xy.map((p) => p[0])), Math.max(...xy.map((p) => p[1]))]];
    });
    REGN.OPBG = "Ospedale Pediatrico Bambino Gesù";   // a destination of its own in Agenas's report, not a region
    useYear(ag);
    D.aree.forEach((a) => (AREA[a.k] = a));
    spread(D.ospedali);
    D.ospedali.forEach((o) => (OSP[o.c] = o));
    D.aree.forEach((a) => a.f.forEach(([c, n, out]) => (IN_OSP[c] ||= []).push({ k: a.k, n, out })));
    asl.features.forEach((f) => {
      const a = AREA[f.properties.k];
      f.properties.p = a && a.res ? pctOut(a) : 0;
      f.properties.nd = a && a.res ? 0 : 1;   // no residents' stays in the data: grey
    });
    BREAKS = E.classi || BREAKS;   // the colour classes of this operation, the same in every year (build_tutti.py)
    const tit = E.titolo || "Dove ci si opera";
    $("#ttl").textContent = tit;
    document.title = `${E.nome}: ${tit.toLowerCase()}, chi resta nella propria regione e chi va fuori`;
    sidebar();
    initMap();
  });

  // ── sidebar ──
  // "in Lombardia", "nel Lazio", "nelle Marche", "nella Provincia autonoma di Trento"
  const inReg = (k) => ({ "12": "nel ", "11": "nelle ", "21": "nella ", "22": "nella " }[k] || "in ") + REGN[k];
  // "dalla Calabria", "dal Lazio", "dall'Abruzzo", "dalle Marche"
  const daReg = (k) => ({ "01": "dal ", "05": "dal ", "06": "dal ", "12": "dal ", "14": "dal ", "13": "dall'", "10": "dall'", "08": "dall'", "11": "dalle " }[k] || "dalla ") + REGN[k];
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const dmy = (d) => d.split("-").reverse().join("/");
  // the head of the sidebar follows the view: Agenas's Portale Statistico for the regions, the PNE for the areas
  function head() {
    if (state.view === "reg") {
      const I = A.italia, y = A.meta.anno, [topR, cutR] = topOut(A.regioni);
      const topA = [...A.regioni].sort((a, b) => b.attivi - a.attivi)[0], topH = A.ospedali[0];
      $("#kicker").textContent = `Agenas, Portale Statistico, dati ${y}`;
      $("#lede").innerHTML = `Nel ${y} ${ilB((100 * I.out) / I.res)} dei ricoveri ${esc(E.frase)} è avvenuto in un ospedale di un'altra regione rispetto a quella di residenza; ${cutR ? `fra le regioni con almeno ${MINRES} ricoveri di residenti, ` : ""}${inReg(topR.k)} ${ilB(pctOut(topR))}. ${cap(ilB((100 * topA.attivi) / I.out))} di questi ricoveri è ${inReg(topA.k)}, ${ilB((100 * topH.n) / I.out)} in un solo ospedale: ${esc(topH.nome)}.`;
      $("#figs").innerHTML = [[N(I.res), `ricoveri di residenti nel ${y}`], [N(I.out), "in un'altra regione"], [N(I.ospedali_fuori), "ospedali che li hanno accolti"]]
        .map(([b, s]) => `<div class="fig"><b>${b}</b><span>${s}</span></div>`).join("");
    } else {
      const I = D.italia, y = D.meta.anno, [topA, cutA] = topOut(D.aree);
      $("#kicker").textContent = `Programma Nazionale Esiti di Agenas, edizione ${D.meta.edizione}`;
      $("#lede").innerHTML = `Nel ${y} ${ilB((100 * I.out) / I.res)} dei ricoveri ${esc(E.frase)} è avvenuto in un ospedale di un'altra regione rispetto a quella di residenza. ${cutA ? `Fra le aree con almeno ${MINRES} ricoveri di residenti, n` : "N"}${/^Provincia /.test(topA.nome) ? `ella provincia ${esc(topA.nome.replace(/^Provincia /, ""))}` : `ell'area dell'${esc(topA.nome)}`} è stato ${ilB(pctOut(topA))}.`;
      $("#figs").innerHTML = [[N(I.res), `ricoveri di residenti nel ${y}`], [N(I.out), "in un'altra regione"], [N(I.ospedali), "ospedali che operano"]]
        .map(([b, s]) => `<div class="fig"><b>${b}</b><span>${s}</span></div>`).join("");
    }
  }

  // «Come leggere»: what each view is made of, for the intervention shown; the Regioni paragraphs follow the year
  function how() {
    const R = E.regioni, AR = E.aree, I = D.italia, y = D.meta.anno, AI = A.italia, ya = A.meta.anno, Y = AN.anni;
    const provRegs = [...new Set(D.aree.map((a) => a.reg))].filter((k) => D.aree.filter((a) => a.reg === k).every((a) => /^Provincia/.test(a.nome))).map((k) => REGN[k]);
    const posti = A.ospedali.filter((o) => o.posto), senza = A.regioni.filter((r) => r.senza_comune), fuori = A.ospedali.filter((o) => o.fuori_anagrafe);
    const senzaF = A.regioni.filter((r) => r.senza_comune_fuori), bg = A.bambino_gesu;
    const regK = regGeo.features.map((f) => f.properties.k);   // the regions on the map (REGN also names the Bambino Gesù)
    const noRes = regK.filter((k) => !REG[k] || !REG[k].res), noOsp = regK.filter((k) => !REG[k] || !REG[k].tot);
    const st = I.soglia_aree != null ? I.soglia_aree : 5, soglia = st >= 4.9 ? "5%" : pf(st, 1) + "%";   // the PNE's naming threshold, as seen in the data (shares rounded to 0.1)
    const vuote = (I.aree_senza_ricoveri || []).length;
    const fonteA = `il <a href="${A.meta.pagina}" target="_blank" rel="noopener">Portale Statistico di Agenas</a>, report «Focus della Mobilità per Patologie Oncologiche e Muscoloscheletriche», ${E.somma ? `gli indicatori dei ${E.somma.length} interventi elencati sotto, sommati` : `indicatore «${esc(E.agenas)}»`}, anni dal ${Y[0]} al ${Y[Y.length - 1]}, tutti quelli del report; qui il ${ya}`;
    const fonteP = `il <a href="${D.meta.fonte}" target="_blank" rel="noopener">Programma Nazionale Esiti ${D.meta.edizione}</a> (PNE), indicatore ${D.meta.indicatore}, «${esc(D.meta.nome)}» (<a href="${D.meta.protocollo}" target="_blank" rel="noopener">protocollo</a>), anno ${y}`;
    // what the pipeline found comparing the two sources hospital by hospital, in the year shown
    const P = AN.pne && AN.pne.per_anno ? AN.pne.per_anno[ya] : null;
    const uno = (n, a, b) => (n === 1 ? a : `${N(n)} ${b}`);
    let conf = "";
    if (P && !P.diversi && !P.solo_a && !P.solo_p) conf = ` Nel ${ya} i ricoveri di ognuno dei ${N(P.comuni)} ospedali sono gli stessi nelle due fonti, ${N(P.tot_a)} in tutto: le due fonti contano gli stessi ricoveri.`;
    else if (P) conf = ` Nel ${ya} sono ${N(P.comuni)} gli ospedali che compaiono in tutte e due le fonti, ${P.diversi ? `${P.diversi === 1 ? "uno" : N(P.diversi)} con un numero di ricoveri diverso (${N(P.diversi_ricoveri)} ${P.diversi_ricoveri === 1 ? "ricovero" : "ricoveri"} di differenza), gli altri` : "tutti"} con gli stessi ricoveri${P.solo_a ? `; ${uno(P.solo_a, "un ospedale", "ospedali")}, con ${ric(P.solo_a_ricoveri)}, ${P.solo_a === 1 ? "è" : "sono"} solo nei dati di Agenas` : ""}${P.solo_p ? `; ${P.solo_p === 1 ? "uno" : N(P.solo_p)}, con ${ric(P.solo_p_ricoveri)}, solo nel PNE` : ""}. In Italia i ricoveri sono ${P.tot_a === P.tot_p ? `${N(P.tot_a)} in tutte e due` : `${N(P.tot_a)} in Agenas e ${N(P.tot_p)} nel PNE`}: a parte queste differenze, le due fonti contano gli stessi ricoveri.`;
    const out = [];
    if (R && AR) out.push(`<p><b>Due fonti${P && !P.diversi && !P.solo_a && !P.solo_p ? ", gli stessi ricoveri" : ""}.</b> La vista Regioni usa ${fonteA}. La vista Aree e ospedali usa ${fonteP}. Il PNE usa le schede di dimissione ospedaliera (SDO).${conf} Letti il ${dmy(A.meta.letto)}.</p>`);
    else if (R) out.push(`<p><b>Fonte.</b> La pagina usa ${fonteA}. ${E.somma ? esc(E.senza_aree[0].toUpperCase() + E.senza_aree.slice(1)) : "Nessun indicatore del Programma Nazionale Esiti (PNE) conta gli stessi ricoveri ospedale per ospedale: per questo intervento non c'è la vista Aree e ospedali"}. Letti il ${dmy(A.meta.letto)}.</p>`);
    else out.push(`<p><b>Fonte.</b> La pagina usa ${fonteP}. Il PNE usa le schede di dimissione ospedaliera (SDO). Per questo intervento non c'è la vista Regioni${!E.senza_regioni ? "" : E.agenas ? `: nel Portale Statistico di Agenas ${esc(E.senza_regioni)}, e quei numeri non sono usati` : `: ${esc(E.senza_regioni)}`}. Letti il ${dmy(D.meta.letto)}.</p>`);
    if (IND === "107") out.push(`<p>Secondo il protocollo del PNE, i numeri sono tutti i ricoveri, in regime ordinario o in day hospital, dimessi nell'anno da strutture italiane, con una diagnosi di tumore maligno della mammella e un intervento di quadrantectomia o mastectomia. Si contano ricoveri, non pazienti: chi ha avuto due ricoveri nell'anno conta due volte. I ricoveri all'estero non ci sono.</p>`);
    else if (AR) out.push(`<p>Le regole con cui si contano i ricoveri (diagnosi, interventi, esclusioni) sono nel <a href="${D.meta.protocollo}" target="_blank" rel="noopener">protocollo del PNE</a>: questa pagina non le riassume.</p>`);
    if (E.nota) out.push(`<p>${esc(E.nota)}</p>`);
    if (R) out.push(`<p><b>Regioni, ${ya}.</b> La pagina di Agenas mostra solo percentuali: i numeri della mappa vengono dai dati su cui il report le calcola${IND === "107" ? `; per il ${AN.ultimo}, controllati sulla pagina, con gli stessi filtri ne riproducono esattamente le percentuali` : ""}. Qui però ci sono tutti i ricoveri${AR ? ", come nel PNE" : ""}, mentre la pagina di Agenas, se non si cambia il filtro «Tipo spesa», conta solo quelli a carico del servizio sanitario regionale, ${N(AI.out_ssr)} dei ${ric(AI.out)} fuori regione: per questo le sue percentuali possono essere un po' diverse da quelle di qui.${AI.out_mob && AI.out_mob.Apparente ? ` Il report divide inoltre i ricoveri fuori regione in mobilità «effettiva», ${N(AI.out_mob.Effettiva || 0)}, e «apparente», ${N(AI.out_mob.Apparente)}, senza spiegare la differenza; qui ci sono tutti e due.` : ""}</p>`, `<p>Questi numeri sono completi: non ci sono soglie, compaiono anche gli ospedali con un solo ricovero di pazienti venuti da fuori, e partenze e arrivi coincidono, ${N(AI.out)}. Negli ospedali ci sono anche ${ric(AI.altro)} di pazienti che nei dati non hanno una regione di residenza italiana: contano nei ricoveri della regione dell'ospedale, non tra gli arrivi.</p>`, `<p>Le linee vanno dal centro di ogni regione alla regione dell'ospedale, nel punto medio dei suoi arrivi pesato sui ricoveri; con «Raggruppa i flussi» spento, a ogni ospedale. A mappa intera ogni linea ha il colore di chi va fuori dove parte e quello di chi arriva dove arriva; scelta una regione, ha il colore di chi va fuori se la lascia e quello di chi arriva se ci arriva. Gli anelli, al centro di ogni regione, mettono insieme i ricoveri fuori regione dei residenti e quelli di pazienti venuti da altre regioni: il numero è la somma, e l'area dell'anello cresce con la somma.</p>`, `<p>Gli ospedali sono nelle coordinate del report di Agenas, con nome, Comune e provincia dell'anagrafe del PNE${posti.length ? `; ${andList(posti.map((o) => esc(o.nome)))}, senza coordinate nel report, è al centro del suo Comune` : ""}.${fuori.length ? ` Nel ${ya} ${fuori.length === 1 ? "un ospedale che ha accolto pazienti da fuori non è" : `${fuori.length} ospedali che hanno accolto pazienti da fuori non sono`} nell'anagrafe attuale del PNE (${andList(fuori.map((o) => esc(o.nome)))}): ${fuori.length === 1 ? "ha" : "hanno"} il nome del report, e Comune e provincia sono quelli in cui cadono le coordinate (confini Istat).` : ""} Le province di residenza vengono dal Comune di residenza; per alcuni residenti di Roma il report, al posto del Comune, ha il codice dell'azienda sanitaria (Roma 1, 2 e 3), e qui sono nella provincia di Roma.${senza.length ? ` ${andList(senza.map((r) => `${N(r.senza_comune)} ${inReg(r.k)}`))} sono i ricoveri di residenti operati nella propria regione senza Comune di residenza: contano solo nel totale della regione.` : ""}</p>`);
    if (R && (noRes.length || noOsp.length)) out.push(`<p>${noRes.length ? `Nel ${ya} non ci sono ricoveri di residenti ${andList(noRes.map(inReg))}: con «Chi va fuori» ${noRes.length === 1 ? "è" : "sono"} in grigio. ` : ""}${noOsp.length ? `Nel ${ya} nessun ospedale ${andList(noOsp.map(inReg))} ha ricoveri per ${E.somma ? "questi interventi" : "questo intervento"}: con «Chi arriva» ${noOsp.length === 1 ? "è" : "sono"} in grigio.` : ""}</p>`);
    if (R && senzaF.length) out.push(`<p>Fra i ricoveri fuori regione del ${ya}, ${andList(senzaF.map((r) => `${N(r.senza_comune_fuori)} di residenti ${inReg(r.k)}`))} non ${senzaF.length === 1 && senzaF[0].senza_comune_fuori === 1 ? "ha" : "hanno"} il Comune di residenza: ${senzaF.length === 1 && senzaF[0].senza_comune_fuori === 1 ? "conta" : "contano"} nei numeri della regione, non in quelli di una provincia.</p>`);
    // the report keeps the Bambino Gesù out of the regions, and so does the page (data file: bambino_gesu, code OPBG)
    if (R && bg) out.push(`<p>Come nel report, l'Ospedale Pediatrico Bambino Gesù (Roma e Palidoro) è a parte, fuori dalle regioni: chi ci arriva da un'altra regione è fuori dalla propria, ma non conta tra gli arrivi del Lazio; i residenti nel Lazio che ci si curano contano tra i ricoveri nella propria regione. Nel ${ya} ${bg.attivi === 1 ? "c'è" : "ci sono"} ${ric(bg.attivi)} di pazienti venuti da altre regioni${bg.altro ? `, e ${ric(bg.altro)} di pazienti senza una regione di residenza italiana` : ""}. Sulla mappa è un punto di arrivo a sé, a Roma, con le sue linee e il suo anello, fatto solo di arrivi, accanto a quello del Lazio.</p>`);
    if (AR) out.push(`<p><b>Aree e ospedali, ${y}.</b> Le aree sono quelle del PNE: aziende sanitarie e, in ${andList(provRegs.map(esc))}, province. Non sempre coincidono con le province e non si possono ricomporre in province. Il PNE indica per nome solo gli ospedali principali di ogni area e raggruppa gli altri in voci senza nome. Il protocollo non dice con quale regola; nei dati ogni ospedale nominato ha almeno ${il(soglia)} dei ricoveri dei residenti dell'area, e la regola è già nei dati che Agenas pubblica: per i ricoveri sotto soglia c'è solo un totale. Le linee portano ${ric(I.nominati)} su ${N(I.res)} (${pf((100 * I.nominati) / I.res)}%), ma solo ${N(I.out_nominati)} dei ${N(I.out)} fuori regione (${pf((100 * I.out_nominati) / I.out)}%): i viaggi fuori regione si disperdono su molti ospedali, ciascuno sotto soglia, e restano in gran parte senza nome.${R ? " Per vederli tutti c'è la vista Regioni." : ""}${vuote ? ` In ${vuote === 1 ? "un'area" : `${N(vuote)} aree`} non ci sono ricoveri di residenti nel ${y}: sulla mappa ${vuote === 1 ? "è" : "sono"} in grigio.` : ""}</p>`, `<p>Sulla mappa delle aree ci sono solo i ${N(I.ospedali_nei_flussi)} ospedali che compaiono tra le destinazioni principali di almeno un'area; nel ${y} hanno operato in tutto ${N(I.ospedali)} ospedali. Sono collocati al centro del loro Comune (confini Istat). Dove nello stesso Comune ce n'è più d'uno, sono disposti attorno al centro: la posizione è indicativa. Le linee fuori regione hanno il colore di chi va fuori dove partono e quello di chi arriva dove arrivano; scelto un ospedale, quelle che arrivano da altre regioni hanno il colore di chi arriva.</p>`);
    out.push(`<p>Paesi e mare intorno all'Italia: OpenFreeMap, dati OpenStreetMap.</p>`);
    $("#how").innerHTML = out.join("");
  }

  function sidebar() {
    how();
    // the menu of interventions, by section of the report; another one loads the page again, keeping view and year
    $("#int").innerHTML = [...new Set(IX.map((x) => x.sezione))].map((g) => `<optgroup label="${esc(g)}">${IX.filter((x) => x.sezione === g)
      .map((x) => `<option value="${esc(x.k)}"${x.k === IND ? " selected" : ""}>${esc(x.nome)}</option>`).join("")}</optgroup>`).join("");
    $("#int").addEventListener("change", (e) => { const q = query(e.target.value); location.href = location.pathname + (q ? "?" + q : ""); });
    // a view the intervention does not have: in sight, out of reach, and why on the pointer («Come leggere» says more)
    [["reg", E.regioni], ["aree", E.aree]].forEach(([v, ok]) => {
      const b = $(`#tabs [data-view=${v}]`);
      if (ok) return;
      b.setAttribute("aria-disabled", "true");
      b.title = "Per questo intervento non c'è: lo spiega «Come leggere questi dati»";
    });
    // the years of the Regioni view; the files of the others are fetched when the pointer first reaches the row
    $("#years").innerHTML = AN.anni.map((y) => `<button type="button" role="radio" aria-checked="${y === state.anno}" data-y="${y}">${y}</button>`).join("");
    $("#years").addEventListener("click", (e) => { const b = e.target.closest("button[data-y]"); if (b) setYear(b.dataset.y); });
    $("#years").addEventListener("pointerenter", () => AN.anni.forEach(loadYear), { once: true });
    $("#tabs").addEventListener("click", (e) => {
      const b = e.target.closest("button[data-view]"); if (!b || b.dataset.view === state.view || b.getAttribute("aria-disabled") === "true") return;
      setView(b.dataset.view); select(null);
    });
    $("#seg-reg").addEventListener("click", (e) => {
      const b = e.target.closest("button[data-rmode]"); if (!b) return;
      state.rmode = b.dataset.rmode;
      $("#seg-reg").querySelectorAll("button").forEach((x) => x.setAttribute("aria-checked", String(x === b)));
      rank(); card(); legend(); refresh(); refit();
    });
    $("#seg").addEventListener("click", (e) => {
      const b = e.target.closest("button[data-mode]"); if (!b) return;
      state.mode = b.dataset.mode;
      $("#seg").querySelectorAll("button").forEach((x) => x.setAttribute("aria-checked", String(x === b)));
      if (state.sel) select(null); else { legend(); refresh(); }
    });
    const pickBtn = (b) => {
      if (b.classList.contains("x")) select(null);
      else if (b.dataset.c) select({ t: "osp", c: b.dataset.c });
      else if (b.dataset.k) select({ t: "area", k: b.dataset.k });
      else if (b.dataset.r) select({ t: "reg", k: b.dataset.r });
    };
    $("#card").addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) pickBtn(b); });
    $("#rank").addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) pickBtn(b); });
    $("#rank-prov").addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) pickBtn(b); });
    $("#reset").addEventListener("click", () => select(null));
    regMenu();
    $("#regsel").addEventListener("change", (e) => (e.target.value ? select({ t: "reg", k: e.target.value }) : select(null)));
    $("#group").addEventListener("click", () => {
      state.group = !state.group;
      $("#group").setAttribute("aria-pressed", String(state.group));
      if (map && ready) { map.getSource("rflows").setData(rflowsFC()); map.getSource("rnodes").setData(rnodesFC()); }
      card(); legend(); refresh(); refit();
    });
    // the lines on and off, in both views (Jacopo, 2026-12-13: "serve poi un tasto sulla mappa che dice mostra/nascondi flussi");
    // the regions' rings and the hospitals stay
    $("#flows").addEventListener("click", () => {
      state.flows = !state.flows;
      $("#flows").textContent = state.flows ? "Nascondi flussi" : "Mostra flussi";
      $("#group").hidden = state.view !== "reg" || !state.flows;
      $("#tip").hidden = true;
      url(); card(); legend(); refresh(); refit();
    });
    $("#flows").textContent = state.flows ? "Nascondi flussi" : "Mostra flussi";
    setView(state.view);
    card();
  }

  // the menu of the regions on the map, alphabetical; a region with no stays in the year cannot be picked
  function regMenu() {
    const ok = (k) => REG[k] && (REG[k].res || REG[k].tot);
    $("#regsel").innerHTML = `<option value="">Tutte le regioni</option>` + regGeo.features.map((f) => f.properties)
      .sort((a, b) => a.nome.localeCompare(b.nome, "it")).map((p) => `<option value="${esc(p.k)}"${ok(p.k) ? "" : " disabled"}>${esc(p.nome)}</option>`).join("");
    $("#regsel").value = state.sel && state.sel.t === "reg" ? state.sel.k : "";
  }
  // a region picked: framed on its own (Jacopo, 2026-12-10: "zooma su quella regione per far vedere chi entra e chi esce"),
  // never closer than a whole small region with its neighbours
  const fitRegion = (k, duration) => map.fitBounds(REGBB[k], { padding: pad(), maxZoom: 7, ...(duration === undefined ? {} : { duration }) });

  // the home framing again when nothing is picked: the legend may have changed height
  const refit = () => { if (map && ready && !state.sel) map.fitBounds(ITALY, { padding: homePad(), duration: 300 }); };
  function setView(v) {
    state.view = v;
    document.querySelectorAll("#tabs button").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.view === v)));
    $("#seg-reg").hidden = v !== "reg";
    $("#seg").hidden = v !== "aree";
    $("#group").hidden = v !== "reg" || !state.flows;
    $("#regpick").hidden = v !== "reg";
    $("#years").hidden = v !== "reg";
    head(); url();
    rank(); legend(); refresh();
  }
  // the address keeps the intervention (but the default, all of them), the view, the lines when shown and, in the Regioni view,
  // a year other than the latest: another intervention opens with the lines as they were
  function query(int = IND) {
    const q = new URLSearchParams();
    if (int !== DEF) q.set("int", int);
    if (state.flows) q.set("flussi", "1");
    if (state.view === "aree") q.set("vista", "aree");
    else if (state.anno && state.anno !== AN.ultimo) q.set("anno", state.anno);
    return q.toString();
  }
  function url() {
    const q = query();
    try { history.replaceState(null, "", q ? "?" + q : location.pathname); } catch (e) { /* file:// */ }
  }
  // another year of the Regioni view: the region picked stays picked
  let wanted = null;
  function setYear(y) {
    wanted = y;
    $("#years").querySelectorAll("button").forEach((b) => b.setAttribute("aria-checked", String(b.dataset.y === y)));
    if (y === state.anno) return;
    loadYear(y).then((ag) => {
      if (wanted !== y) return;   // another year was clicked meanwhile
      useYear(ag);
      const drop = state.sel && state.sel.t === "reg" && !REG[state.sel.k];
      if (drop) state.sel = null;   // a region with no stays that year
      head(); how(); url(); rank(); regMenu(); card(); legend();
      if (!map || !ready) return;
      $("#tip").hidden = true;
      map.getSource("reg").setData(regGeo);
      map.getSource("rflows").setData(rflowsFC()); map.getSource("rnodes").setData(rnodesFC()); setDonuts();
      refresh();
      if (drop) refit();
    });
  }

  // ── rankings ──
  function rank() {
    const row = (attr, i, name, small, val, w, cls = "") => `<li><button type="button" ${attr} aria-pressed="false" class="${cls}"><span class="i">${i + 1}</span><span>${name} <small>${small}</small></span><span class="p">${val}</span><span class="b"><i style="width:${100 * w}%"></i></span></button></li>`;
    let title, note, rows;
    const ya = A.meta.anno;
    if (state.view === "reg" && state.rmode === "out") {
      const L = A.regioni.filter((r) => r.res).sort(byOut), max = pctOut(L[0]) || 1;
      title = "Da quali regioni si va di più fuori";
      note = `Quota dei ricoveri dei residenti avvenuti in un ospedale di un'altra regione, ${ya}. Tocca una regione per vedere dove vanno.`;
      rows = L.map((r, i) => row(`data-r="${r.k}"`, i, esc(REGN[r.k]), `${N(r.out)} su ${N(r.res)}`, pf(pctOut(r)) + "%", pctOut(r) / max));
    } else if (state.view === "reg") {
      const L = A.regioni.filter((r) => r.tot).sort((a, b) => b.attivi - a.attivi), max = L[0].attivi || 1;
      title = "In quali regioni si arriva di più";
      note = `Ricoveri negli ospedali della regione di pazienti venuti da altre regioni, e la loro quota su tutti i ricoveri della regione, ${ya}.`;
      const bg = A.bambino_gesu, LL = bg && bg.attivi ? [...L, bg].sort((a, b) => b.attivi - a.attivi) : L, mx = LL[0].attivi || 1;
      rows = LL.map((r, i) => r.k === "OPBG" ? row(`aria-disabled="true" tabindex="-1"`, i, esc(bg.nome), "a parte nel report", N(r.attivi), r.attivi / mx, "nopick")
        : row(`data-r="${r.k}"`, i, esc(REGN[r.k]), `${pf(pctArr(r))}% dei ricoveri`, N(r.attivi), r.attivi / mx));
    } else {
      const C = D.aree.filter(big), cut = C.length < D.aree.filter((a) => a.res).length;
      const L = (C.length ? C : D.aree.filter((a) => a.res)).sort(byOut).slice(0, 15), max = pctOut(L[0]) || 1;
      title = "Da quali aree si va di più fuori";
      note = `Quota dei ricoveri dei residenti avvenuti in un ospedale di un'altra regione, ${D.meta.anno}${cut && C.length ? `, fra le aree con almeno ${MINRES} ricoveri di residenti` : ""}. Le aree sono quelle del PNE: aziende sanitarie e, in alcune regioni, province. Tocca un'area per vederne i flussi.`;
      rows = L.map((a, i) => row(`data-k="${a.k}"`, i, esc(a.nome), `${esc(REGN[a.reg] || "")}, ${N(a.out)} su ${N(a.res)}`, pf(pctOut(a)) + "%", pctOut(a) / max));
    }
    $("#h-rank").textContent = title;
    $("#rank-note").textContent = note;
    $("#rank").innerHTML = rows.join("");
    $("#rank").classList.toggle("arr", state.view === "reg" && state.rmode === "arr");   // arrivals: the colour of who arrives
    // the provinces of residence, in the regions view, «Chi va fuori»
    const P = state.view === "reg" && state.rmode === "out";
    $("#blk-prov").hidden = !P;
    if (P) {
      const pq = (p) => (100 * p.out) / p.res;
      const L = Object.values(A.province).sort((a, b) => pq(b) - pq(a) || b.res - a.res).slice(0, 15), max = pq(L[0]);
      $("#rank-prov-note").textContent = `Quota dei ricoveri dei residenti avvenuti in un ospedale di un'altra regione, ${ya}: le prime 15 di ${Object.keys(A.province).length}. Accanto, quanti su quanti: dove i ricoveri sono pochi, bastano pochi casi a spostare la quota. Tocca una provincia per vedere la sua regione.`;
      $("#rank-prov").innerHTML = L.map((p, i) => row(`data-r="${p.reg}"`, i, esc(p.nome), `${esc(REGN[p.reg])}, ${N(p.out)} su ${N(p.res)}`, pf(pq(p)) + "%", pq(p) / max)).join("");
    }
    markRank();
  }
  function markRank() {
    const s = state.sel;
    document.querySelectorAll("#rank button").forEach((b) => b.setAttribute("aria-pressed", String(!!s &&
      ((s.t === "reg" && b.dataset.r === s.k) || (s.t === "area" && b.dataset.k === s.k)))));
  }

  // ── the card ──
  function split(inn, out) {
    const t = inn + out || 1;
    return `<div class="split" aria-hidden="true">${inn ? `<i class="s-in" style="flex:${inn}"></i>` : ""}${out ? `<i class="s-out" style="flex:${out}"></i>` : ""}</div>
      <div class="split-key"><span class="k-in">nella regione ${pf((100 * inn) / t)}%</span><span class="k-out">in un'altra ${pf((100 * out) / t)}%</span></div>`;
  }
  // a row of a list: name (HTML), value (HTML), a bar as a share of `of`
  const li = (nm, v, w, cls = "") => `<li class="${cls}"><span class="nm">${nm}</span><span class="v">${v}</span><span class="bar-mini"><i style="width:${Math.min(100, 100 * w)}%"></i></span></li>`;
  const regBtn = (k) => (E.regioni && REG[k] ? `<button type="button" data-r="${k}">${esc(REGN[k])}</button>` : esc(REGN[k] || ""));

  // a list of [region, n] pairs, the first eight and the rest in one row; cls: the bars in the colour of who goes out
  // (is-out) or of who arrives (is-arr)
  function regList(pairs, of, cls = "is-out") {
    const top = pairs.slice(0, 8), rest = pairs.slice(8), restN = rest.reduce((t, [, n]) => t + n, 0), max = (pairs[0] || [0, 1])[1];
    return `<ul class="dest">${top.map(([g, n]) => li(regBtn(g), `${N(n)}<small>${pf((100 * n) / of)}%</small>`, n / max, cls)).join("")}
      ${rest.length ? li(rest.some(([g]) => g === "OPBG") ? `Altre ${rest.length - 1} ${rest.length === 2 ? "regione" : "regioni"} e il Bambino Gesù` : `Altre ${rest.length} regioni`, `${N(restN)}<small>${pf((100 * restN) / of)}%</small>`, restN / max, "rest " + cls) : ""}</ul>`;
  }
  // hospitals of the Agenas file, [code, n] pairs
  function ospList(pairs, of, tag, cls = "is-out") {
    const max = (pairs[0] || [0, 1])[1], tc = cls === "is-arr" ? "tagout tagarr" : "tagout";
    return `<ul class="dest">${pairs.map(([c, n]) => { const o = AOSP[c];
      return li(`${esc(o.nome)}<small>${esc(o.comune)} (${o.sigla})${tag ? ` <span class="${tc}">${o.reg === "OPBG" ? "fuori dalle regioni" : esc(REGN[o.reg])}</span>` : ""}</small>`, `${N(n)}<small>${pf((100 * n) / of)}%</small>`, n / max, cls); }).join("")}</ul>`;
  }

  function cardItaliaReg() {
    const I = A.italia, y = A.meta.anno;
    const L = [...A.regioni, ...(A.bambino_gesu ? [A.bambino_gesu] : [])].sort((a, b) => b.attivi - a.attivi).map((r) => [r.k, r.attivi]);
    const H = A.ospedali.slice(0, 5).map((o) => [o.c, o.n]);
    return `<h2>Italia</h2><p class="sub">Ricoveri ${esc(E.frase)}, ${y}</p>
      <p class="big"><b>${N(I.res)}</b> ${I.res === 1 ? "ricovero" : "ricoveri"} di residenti, <b>${N(I.out)}</b> in un ospedale di un'altra regione.</p>
      ${split(I.in, I.out)}
      <h3 class="ch">Dove arrivano</h3>
      <p class="hint">Ricoveri di pazienti venuti da un'altra regione, per regione dell'ospedale${A.bambino_gesu ? " (il Bambino Gesù a parte, come nel report)" : ""}, e la loro quota sui ${ric(I.out)} fuori regione.</p>
      ${regList(L, I.out, "is-arr")}
      <h3 class="ch">Gli ospedali che ne accolgono di più</h3>
      ${ospList(H, I.out, true, "is-arr")}
      <p class="hint">Sulla mappa ogni regione ha un anello: i ricoveri dei residenti <span class="ko">che vanno fuori</span> e quelli di pazienti <span class="ka">che arrivano</span> da altre regioni; al centro la somma. ${state.flows ? "Le linee" : "«Mostra flussi», sulla mappa, accende le linee:"} ${state.group ? "vanno alla regione dell'ospedale" : "vanno a ogni ospedale"}, nel colore di chi va fuori dove partono e in quello di chi arriva dove arrivano. Tocca una regione o sceglila nel menu sulla mappa: la mappa la ingrandisce, con chi va fuori e chi arriva.</p>`;
  }

  function cardReg(r) {
    const y = A.meta.anno;
    const hosOut = A.rh.filter(([g]) => g === r.k).slice(0, 5).map(([, c, n]) => [c, n]);
    const hosIn = A.ospedali.filter((o) => o.reg === r.k).slice(0, 5).map((o) => [o.c, o.n]);
    const pq = (p) => (100 * p.out) / p.res;
    const provs = Object.values(A.province).filter((p) => p.reg === r.k).sort((a, b) => pq(b) - pq(a)), maxP = provs.length ? pq(provs[0]) || 1 : 1;
    return `<button type="button" class="x" aria-label="Chiudi">×</button><h2>${esc(REGN[r.k])}</h2><p class="sub">Ricoveri ${esc(E.frase)}, ${y}</p>
      <p class="big"><b>${N(r.res)}</b> ${r.res === 1 ? "ricovero" : "ricoveri"} di residenti, <b>${N(r.out)}</b> in un ospedale di un'altra regione.</p>
      ${split(r.in, r.out)}
      ${r.out ? `<h3 class="ch">Dove vanno</h3>${regList(r.dest, r.out)}
      <h3 class="ch">In quali ospedali</h3>${ospList(hosOut, r.out, true)}
      ${A.rh.filter(([g]) => g === r.k).length > 5 ? `<p class="hint">I primi cinque di ${A.rh.filter(([g]) => g === r.k).length}: con «Raggruppa i flussi» spento la mappa li mostra tutti.</p>` : ""}` : ""}
      <h3 class="ch">Chi arriva</h3>
      <p class="big"><b>${N(r.attivi)}</b> ${r.attivi === 1 ? "ricovero" : "ricoveri"} di pazienti venuti da altre regioni, ${il(pf(pctArr(r)) + "%")} dei ${ric(r.tot)} negli ospedali della regione.</p>
      ${r.attivi ? `${regList(r.orig, r.attivi, "is-arr")}<h3 class="ch">In quali ospedali</h3>${ospList(hosIn, r.attivi, false, "is-arr")}` : ""}
      ${r.altro ? `<p class="hint">Tra i ${ric(r.tot)} della regione ce ne sono anche ${N(r.altro)} di pazienti che nei dati non hanno una regione di residenza italiana.</p>` : ""}
      ${provs.length > 1 ? `<h3 class="ch">Le province della regione</h3>
      <ul class="dest">${provs.map((p) => li(`${esc(p.nome)}<small>${N(p.out)} su ${N(p.res)} fuori regione</small>`, pf(pq(p)) + "%", pq(p) / maxP, "is-out")).join("")}</ul>
      <p class="hint">Per provincia di residenza.${r.senza_comune ? ` Altri ${ric(r.senza_comune)} di residenti, operati nella regione, non hanno il Comune di residenza e non sono in nessuna provincia.` : ""}</p>` : ""}`;
  }

  function cardItaliaAree() {
    const I = D.italia, y = D.meta.anno;
    return `<h2>Italia</h2><p class="sub">Ricoveri ${esc(E.frase)}, ${y}, per residenza</p>
      <p class="big"><b>${N(I.res)}</b> ${I.res === 1 ? "ricovero" : "ricoveri"} di residenti, <b>${N(I.out)}</b> in un ospedale di un'altra regione.</p>
      ${split(I.in, I.out)}
      <p class="hint">${state.flows ? "Le linee colorate sono i" : "«Mostra flussi», sulla mappa, accende le linee colorate dei"} ricoveri fuori regione per cui il PNE indica l'ospedale, ${N(I.out_nominati)} su ${N(I.out)}: nel colore di <span class="ko">chi va fuori</span> dove partono, in quello di <span class="ka">chi arriva</span> dove arrivano. Gli altri risultano solo come «altri ospedali fuori regione».</p>
      <p class="hint">Tocca un'area per vedere dove si operano i suoi residenti, un ospedale per vedere da dove arrivano.</p>`;
  }

  function cardArea(a) {
    const y = D.meta.anno;
    const rows = a.f.map(([c, n, out]) => ({ c, n, out, o: OSP[c] }));
    const max = Math.max(...rows.map((r) => r.n), a.altri_in, a.altri_out);
    const row = (nm, n, out, cls = "") => li(nm, `${N(n)}<small>${pf((100 * n) / a.res)}%</small>`, n / max, `${cls}${out ? " is-out" : ""}`);
    return `<button type="button" class="x" aria-label="Chiudi">×</button><h2>${esc(a.nome)}</h2><p class="sub">${regBtn(a.reg)}</p>
      <p class="big"><b>${N(a.res)}</b> ${a.res === 1 ? "ricovero" : "ricoveri"} di residenti nel ${y}, <b>${N(a.out)}</b> in un'altra regione.</p>
      ${split(a.in, a.out)}
      <ul class="dest">${rows.map((r) => row(`<button type="button" data-c="${r.c}">${esc(r.o.nome)}</button><small>${esc(r.o.comune)} (${r.o.sigla})${r.out ? ` <span class="tagout">${esc(REGN[r.o.reg] || "fuori regione")}</span>` : ""}</small>`, r.n, r.out)).join("")}
      ${a.altri_in ? row("Altri ospedali della regione", a.altri_in, 0, "rest") : ""}
      ${a.altri_out ? row("Altri ospedali fuori regione, non indicati dal PNE", a.altri_out, 1, "rest") : ""}</ul>`;
  }

  function cardOsp(o) {
    const y = D.meta.anno, from = [...(IN_OSP[o.c] || [])].sort((x, z) => z.n - x.n);
    const tot = from.reduce((t, r) => t + r.n, 0), max = Math.max(...from.map((r) => r.n));
    return `<button type="button" class="x" aria-label="Chiudi">×</button><h2>${esc(o.nome)}</h2><p class="sub">${esc(o.comune)} (${o.sigla}), ${regBtn(o.reg)} · ${esc(tipo(o.tipo))}</p>
      <p class="big"><b>${N(o.vol)}</b> ${o.vol === 1 ? "ricovero" : "ricoveri"} nel ${y}</p>${spark(o)}
      <ul class="dest">${from.map((r) => { const a = AREA[r.k]; return li(`<button type="button" data-k="${r.k}">${esc(a.nome)}</button><small>${esc(REGN[a.reg] || "")}${r.out ? ` <span class="tagout tagarr">da fuori regione</span>` : ""}</small>`, `${N(r.n)}<small>${pf((100 * r.n) / a.res)}% dell'area</small>`, r.n / max, r.out ? "is-arr" : ""); }).join("")}</ul>
      <p class="hint">Sono le aree in cui questo ospedale è tra le destinazioni principali indicate dal PNE: ${N(tot)} dei ${ric(o.vol)}. Gli altri vengono da aree in cui non è tra le prime.</p>`;
  }

  function card() {
    const s = state.sel;
    $("#card").innerHTML = !s ? (state.view === "reg" ? cardItaliaReg() : cardItaliaAree())
      : s.t === "reg" ? cardReg(REG[s.k]) : s.t === "area" ? cardArea(AREA[s.k]) : cardOsp(OSP[s.c]);
    $("#reset").hidden = !s;
    $("#regsel").value = s && s.t === "reg" ? s.k : "";
  }

  function spark(o) {
    const ys = D.meta.anni, v = o.serie, W = 300, H = 40;
    const ok = v.map((x, i) => [i, x]).filter(([, x]) => x != null);
    if (ok.length < 2) return "";
    const mx = Math.max(...ok.map(([, x]) => x)) || 1;
    const X = (i) => 6 + (i * (W - 12)) / (ys.length - 1), Y = (x) => 4 + (H - 8) * (1 - x / mx);
    const d = ok.map(([i, x], j) => `${j ? "L" : "M"}${X(i).toFixed(1)},${Y(x).toFixed(1)}`).join("");
    const [i0, x0] = ok[0], [i1, x1] = ok[ok.length - 1];
    return `<svg class="spark" viewBox="0 0 ${W} ${H + 14}" preserveAspectRatio="none" role="img" aria-label="Ricoveri per anno, dal ${ys[i0]} (${x0}) al ${ys[i1]} (${x1})"><path d="${d}"/><circle cx="${X(i1)}" cy="${Y(x1)}" r="3.5"/><text x="${X(i0)}" y="${H + 12}">${ys[i0]}: ${N(x0)}</text><text x="${X(i1)}" y="${H + 12}" text-anchor="end">${ys[i1]}</text></svg>`;
  }

  // ── map ──
  const fc = (features) => ({ type: "FeatureCollection", features });
  function flowsFC() {
    const out = [];
    D.aree.forEach((a) => a.f.forEach(([c, n, o]) => {
      const h = OSP[c];
      out.push({ type: "Feature", id: out.length, properties: { k: a.k, c, n, out: o, g: a.reg, dr: h.reg }, geometry: { type: "LineString", coordinates: arc([a.lon, a.lat], [h.x, h.y]) } });
    }));
    return fc(out);
  }
  // the regions view, all of Agenas's stays out of region in the year shown: from each region to the region of the hospital
  // («Raggruppa i flussi» on, at the region's point of arrival, see useYear) or to each hospital (off)
  const rArr = () => (state.group ? RR : A.rh);
  const rEnd = (s) => (state.group ? ARR[s] : AOSP[s]);
  function rflowsFC() {
    return fc(rArr().map(([g, s, n], i) => { const P = rEnd(s); return { type: "Feature", id: i, properties: { g, s, dr: P.reg, n },
      geometry: { type: "LineString", coordinates: arc([REG[g].lon, REG[g].lat], [P.lon, P.lat]) } }; }));
  }
  const rnodesFC = () => fc((state.group ? Object.entries(ARR) : A.ospedali.map((o) => [o.c, o])).map(([s, p]) =>
    ({ type: "Feature", properties: { s, dr: p.reg, n: p.n }, geometry: { type: "Point", coordinates: [p.lon, p.lat] } })));
  // one ring per region (Jacopo, 2026-12-13: "i cerchi coi numeri sulle regioni sarebbero meglio come donut", option A):
  // its residents' stays in other regions and the stays of patients from other regions in its hospitals, in the colours
  // of the lines, at its centre where the lines start; the number is the sum, and the ring's area grows with it. The
  // Bambino Gesù, arrivals only, at its own point of arrival. The rings are images drawn here, one per share of the
  // ring that goes out (in thousandths), and a symbol layer places them: MapLibre keeps the numbers from colliding.
  const DH = 64, DR0 = 62, DRO = 60, DRI = 38;   // css px in the image: its half size, the ring with its paper edge, the ring's outer and inner radii
  // the radius on screen, as donSize() draws it: linear in the zoom from 3 to 7 (0.5 at zoom 4, where the circles were), held beyond;
  // phones show Italy below zoom 4, where the rings shrink with it
  const donR = (n, z) => Math.sqrt(n / RS) * Math.min(1.1, Math.max(0.3, 0.3 + (z - 3) * 0.2));
  const sq = () => ["sqrt", ["/", ["get", "n"], RS]];
  const donSize = () => ["interpolate", ["linear"], ["zoom"], 3, ["*", 0.3 / DR0, sq()], 7, ["*", 1.1 / DR0, sq()]];
  const donOff = () => ["interpolate", ["linear"], ["zoom"], 3, ["+", 0.15, ["*", 0.3 / 11.5, sq()]], 7, ["+", 0.15, ["*", 1.1 / 11.5, sq()]]];   // a number under its ring, in ems
  function drawDon(fo, c) {   // fo: the share of the ring that goes out, clockwise from the top; the rest arrives
    const pr = 2, S = 2 * DH * pr, cv = document.createElement("canvas");
    cv.width = cv.height = S;
    const g = cv.getContext("2d"), T = -Math.PI / 2, M = T + 2 * Math.PI * fo, F = T + 2 * Math.PI;
    g.scale(pr, pr);
    const ring = (r0, r1, a0, a1) => { g.beginPath(); g.arc(DH, DH, r1, a0, a1); g.arc(DH, DH, r0, a1, a0, true); g.closePath(); };
    g.fillStyle = c.paper; ring(DRO, DR0, 0, 2 * Math.PI); g.fill();   // a paper edge between the ring and the map
    g.globalAlpha = 0.94; g.beginPath(); g.arc(DH, DH, DRI, 0, 2 * Math.PI); g.fill(); g.globalAlpha = 1;   // under the number, hiding the lines that start there
    if (fo > 0) { ring(DRI, DRO, T, fo >= 1 ? F : M); g.fillStyle = c.out; g.fill(); }
    if (fo < 1) { ring(DRI, DRO, fo <= 0 ? T : M, F); g.fillStyle = c.arr; g.fill(); }
    // a paper gap between the two, unless it would swallow a thin slice
    if (fo > 0 && fo < 1 && Math.min(fo, 1 - fo) * 2 * Math.PI * DRO > 8) {
      g.strokeStyle = c.paper; g.lineWidth = 3;
      [T, M].forEach((a) => { g.beginPath(); g.moveTo(DH + (DRI - 1) * Math.cos(a), DH + (DRI - 1) * Math.sin(a)); g.lineTo(DH + (DRO + 1) * Math.cos(a), DH + (DRO + 1) * Math.sin(a)); g.stroke(); });
    }
    return g.getImageData(0, 0, S, S);
  }
  const DON = new Set();   // the shares drawn so far, redrawn when the theme changes
  function donImg(f) {
    const id = "don-" + f;
    if (!map.hasImage(id)) { map.addImage(id, drawDon(f / 1000, colors()), { pixelRatio: 2 }); DON.add(f); }
    return id;
  }
  // the number sits in the ring's hole when it fits at this zoom, under the ring when not (recomputed at each zoom's end)
  const textW = (t) => t.replace(/\./g, "").length * 6.7 + (t.split(".").length - 1) * 3.2;
  function rdonFC() {
    const z = map.getZoom(), out = [];
    const add = (k, o, a, xy) => {
      const n = o + a, t = N(n);
      if (n) out.push({ type: "Feature", properties: { k, n, o, a, t, img: donImg(Math.round((1000 * o) / n)), in: (2 * DRI) / DR0 * donR(n, z) >= textW(t) + 4 ? 1 : 0 }, geometry: { type: "Point", coordinates: xy } });
    };
    A.regioni.forEach((r) => add(r.k, r.out, r.attivi, [r.lon, r.lat]));
    const bg = A.bambino_gesu, P = A.arrivo.OPBG;
    if (bg && P) add("OPBG", 0, bg.attivi, [P.lon, P.lat]);
    return fc(out);
  }
  const setDonuts = () => { if (map && ready) map.getSource("rdon").setData(rdonFC()); };
  const ospFC = () => fc(D.ospedali.map((o) => ({ type: "Feature", properties: { c: o.c, vol: o.vol }, geometry: { type: "Point", coordinates: [o.x, o.y] } })));
  const width = (extra) => ["interpolate", ["linear"], ["zoom"],
    4, ["+", extra, ["interpolate", ["linear"], ["get", "n"], 1, 0.7, 30, 1.6, 100, 3, 400, 6.5]],
    9, ["+", extra * 1.3, ["interpolate", ["linear"], ["get", "n"], 1, 1.2, 30, 2.8, 100, 5, 400, 10]]];

  function colors() {
    return { bg: css("--paper-2"), water: css("--water"), border: css("--border"), edge: css("--edge"), ink: css("--ink"), paper: css("--paper"), out: css("--out"), arr: css("--arr"), inn: css("--in"),
      q: ["--q1", "--q2", "--q3", "--q4", "--q5"].map(css), nd: css("--nd") };
  }
  // the lines with nothing picked: each one leaves a region and reaches another, so it starts in the colour of who goes
  // out and ends in the colour of who arrives (Jacopo, 2026-12-13: "i flussi devono essere divisi per flussi in entrata e
  // flussi in uscita e avere due colori diversi")
  const grad = (c) => ["interpolate", ["linear"], ["line-progress"], 0, c.out, 0.15, c.out, 0.85, c.arr, 1, c.arr];
  // the PNE's lines with something picked: an area's out of region go out, a hospital's from other regions arrive; the
  // others stay in the region, in ink
  const flowColor = (c) => ["case", ["==", ["get", "out"], 1], state.sel && state.sel.t === "osp" ? c.arr : c.out, c.inn];
  const fillColor = (c, prop = "p", nd = "nd") => ["case", ["==", ["get", nd], 1], c.nd,
    ["step", ["get", prop], c.q[0], BREAKS[0], c.q[1], BREAKS[1], c.q[2], BREAKS[2], c.q[3], BREAKS[3], c.q[4]]];
  const regProp = () => (state.rmode === "out" ? "po" : "pa");
  const rflowColor = (c, k) => (k ? ["case", ["==", ["get", "g"], k], c.out, c.arr] : c.out);   // leaving the region picked, reaching it
  const selReg = () => (state.sel && state.sel.t === "reg" ? state.sel.k : "");
  const regNd = () => (state.rmode === "out" ? "ndo" : "nda");
  // hospitals sized by their stays (areas view); the ends of the arcs in the regions view, where the circles are the regions'
  const OSP_R = ["interpolate", ["linear"], ["zoom"], 4, ["interpolate", ["linear"], ["sqrt", ["get", "vol"]], 0, 2, 10, 3.5, 30, 7, 52, 11], 9, ["interpolate", ["linear"], ["sqrt", ["get", "vol"]], 0, 3, 10, 6, 30, 12, 52, 18]];
  const DOT_R = ["interpolate", ["linear"], ["zoom"], 4, 2.5, 9, 5];
  const AREE_L = ["asl-fill", "asl-line", "asl-hover", "asl-sel"], FLOW_L = ["flow-case", "flow", "flow-g", "flow-hit", "osp"];
  const REG_L = ["reg-fill", "reg-hover", "reg-sel", "rdon", "rdon-lab", "rdon-lab-b"], RFLOW_L = ["rflow-case", "rflow", "rflow-g", "rflow-hit", "rnode"];
  const LINES = ["flow-case", "flow", "flow-g", "flow-hit", "rflow-case", "rflow", "rflow-g", "rflow-hit", "rnode"];   // what «Nascondi flussi» hides
  function shown(id) {   // which layers each view draws: the PNE's in Aree, Agenas's in Regioni
    const R = state.view === "reg", s = state.sel;
    if (!state.flows && LINES.includes(id)) return false;
    // nothing picked: the lines in two colours, from who goes out to who arrives; something picked: one colour each
    if (id === "rflow") return R && !!s;
    if (id === "rflow-g") return R && !s;
    if (id === "flow") return !R && (!!s || state.mode === "all");   // with nothing picked, only the lines inside a region
    if (id === "flow-g") return !R && !s;
    if (AREE_L.includes(id) || FLOW_L.includes(id)) return !R;
    if (REG_L.includes(id) || RFLOW_L.includes(id)) return R;
    return true;
  }
  // the regions view's lines, faded and thickened on their stays: the steps were drawn on breast cancer in 2024 (5,315 stays
  // out of region) and grow with an operation's stays out of region, so that the larger ones (all operations: 21 times as
  // many) are not one orange mass; never smaller, or a rare operation's few stays would look like many
  const rfade = () => ["interpolate", ["linear"], ["get", "n"], RS, 0.14, 5 * RS, 0.3, 20 * RS, 0.6, 60 * RS, 0.9, 150 * RS, 1];
  const rwidth = (extra) => ["interpolate", ["linear"], ["zoom"],
    4, ["+", extra, ["interpolate", ["linear"], ["get", "n"], RS, 0.7, 30 * RS, 1.6, 100 * RS, 3, 400 * RS, 6.5]],
    9, ["+", extra * 1.3, ["interpolate", ["linear"], ["get", "n"], RS, 1.2, 30 * RS, 2.8, 100 * RS, 5, 400 * RS, 10]]];
  const hoverW = (w) => ["case", ["boolean", ["feature-state", "hover"], false], w, 0];

  function initMap() {
    const c = colors();
    legend();   // first, so the first framing leaves room for it
    map = new maplibregl.Map({
      container: "map", bounds: ITALY, fitBoundsOptions: { padding: 12 }, minZoom: 3, maxZoom: 11,
      dragRotate: false, pitchWithRotate: false, touchPitch: false, attributionControl: { compact: true, customAttribution: "Agenas (Portale Statistico, PNE) · confini Istat" },
      style: {
        version: 8,
        glyphs: "https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf",   // OpenFreeMap's, for the circles' numbers
        sources: {
          omt: { type: "vector", url: "https://tiles.openfreemap.org/planet" },   // the rest of the continent: sea and borders only
          asl: { type: "geojson", data: aslGeo, promoteId: "k" },
          reg: { type: "geojson", data: regGeo, promoteId: "k" },
          flows: { type: "geojson", data: flowsFC(), lineMetrics: true },   // lineMetrics: the two-colour lines (line-gradient)
          osp: { type: "geojson", data: ospFC(), promoteId: "c" },
          rflows: { type: "geojson", data: rflowsFC(), lineMetrics: true },
          rnodes: { type: "geojson", data: rnodesFC() },
          rdon: { type: "geojson", data: fc([]) },   // filled once the map can take the rings' images (onReady)
        },
        layers: [
          { id: "bg", type: "background", paint: { "background-color": c.bg } },
          // water and country borders as in OpenFreeMap's positron style, in this page's colours
          { id: "water", type: "fill", source: "omt", "source-layer": "water", filter: ["all", ["match", ["geometry-type"], ["MultiPolygon", "Polygon"], true, false], ["!=", ["get", "brunnel"], "tunnel"]], paint: { "fill-color": c.water } },
          { id: "border", type: "line", source: "omt", "source-layer": "boundary", filter: ["all", ["==", ["get", "admin_level"], 2], ["!=", ["get", "maritime"], 1], ["!=", ["get", "disputed"], 1], ["!", ["has", "claimed_by"]]],
            paint: { "line-color": c.border, "line-width": ["interpolate", ["linear"], ["zoom"], 3, 0.6, 6, 1, 10, 1.6] } },
          { id: "asl-fill", type: "fill", source: "asl", paint: { "fill-color": fillColor(c, "p", "nd"), "fill-opacity": 0.92 } },
          { id: "reg-fill", type: "fill", source: "reg", paint: { "fill-color": fillColor(c, "po", "ndo"), "fill-opacity": 0.92 } },
          { id: "asl-line", type: "line", source: "asl", paint: { "line-color": c.edge, "line-width": 0.6 } },
          { id: "reg-line", type: "line", source: "reg", paint: { "line-color": c.edge, "line-width": 1.8 } },
          { id: "asl-hover", type: "line", source: "asl", paint: { "line-color": c.ink, "line-width": hoverW(1.6) } },
          { id: "asl-sel", type: "line", source: "asl", filter: ["==", ["get", "k"], ""], paint: { "line-color": c.ink, "line-width": 2.6 } },
          { id: "reg-hover", type: "line", source: "reg", paint: { "line-color": c.ink, "line-width": hoverW(1.8) } },
          { id: "reg-sel", type: "line", source: "reg", filter: ["==", ["get", "k"], ""], paint: { "line-color": c.ink, "line-width": 3 } },
          { id: "flow-case", type: "line", source: "flows", layout: { "line-cap": "round", "line-join": "round", "line-sort-key": ["get", "n"] }, paint: { "line-color": c.paper, "line-width": width(2), "line-opacity": 0.85 } },
          { id: "flow", type: "line", source: "flows", layout: { "line-cap": "round", "line-join": "round", "line-sort-key": ["get", "n"] }, paint: { "line-color": flowColor(c), "line-width": width(0), "line-opacity": ["case", ["==", ["get", "out"], 1], 1, 0.8] } },
          { id: "flow-g", type: "line", source: "flows", filter: ["==", ["get", "out"], 1], layout: { "line-cap": "round", "line-join": "round", "line-sort-key": ["get", "n"] }, paint: { "line-gradient": grad(c), "line-width": width(0) } },
          { id: "flow-hit", type: "line", source: "flows", paint: { "line-color": "#000", "line-opacity": 0, "line-width": 12 } },
          { id: "rflow-case", type: "line", source: "rflows", layout: { "line-cap": "round", "line-join": "round", "line-sort-key": ["get", "n"] }, paint: { "line-color": c.paper, "line-width": rwidth(2), "line-opacity": 0.85 } },
          { id: "rflow", type: "line", source: "rflows", layout: { "line-cap": "round", "line-join": "round", "line-sort-key": ["get", "n"] }, paint: { "line-color": c.out, "line-width": rwidth(0) } },
          { id: "rflow-g", type: "line", source: "rflows", layout: { "line-cap": "round", "line-join": "round", "line-sort-key": ["get", "n"] }, paint: { "line-gradient": grad(c), "line-width": rwidth(0), "line-opacity": rfade() } },
          { id: "rflow-hit", type: "line", source: "rflows", paint: { "line-color": "#000", "line-opacity": 0, "line-width": 8 } },
          { id: "osp", type: "circle", source: "osp", layout: { "circle-sort-key": ["-", 0, ["get", "vol"]] },
            paint: { "circle-color": c.paper, "circle-stroke-color": c.ink, "circle-stroke-width": 1.3, "circle-radius": OSP_R } },
          { id: "rnode", type: "circle", source: "rnodes", layout: { "circle-sort-key": ["-", 0, ["get", "n"]] },
            paint: { "circle-color": c.paper, "circle-stroke-color": c.ink, "circle-stroke-width": 1.5,
              "circle-radius": DOT_R } },
          // the regions' rings, over the lines that start under them, the larger ones first; their numbers, in the hole
          // or under the ring (those under a ring give way to each other)
          { id: "rdon", type: "symbol", source: "rdon",
            layout: { "icon-image": ["get", "img"], "icon-size": donSize(), "icon-allow-overlap": true, "icon-ignore-placement": true, "symbol-sort-key": ["-", 0, ["get", "n"]] } },
          { id: "rdon-lab", type: "symbol", source: "rdon", filter: ["==", ["get", "in"], 1],
            layout: { "text-field": ["get", "t"], "text-font": ["Noto Sans Bold"], "text-size": 11.5, "text-allow-overlap": true, "symbol-sort-key": ["-", 0, ["get", "n"]] },
            paint: { "text-color": c.ink, "text-halo-color": c.paper, "text-halo-width": 1.2 } },
          { id: "rdon-lab-b", type: "symbol", source: "rdon", filter: ["==", ["get", "in"], 0],
            layout: { "text-field": ["get", "t"], "text-font": ["Noto Sans Bold"], "text-size": 11.5, "symbol-sort-key": ["-", 0, ["get", "n"]],
              "text-variable-anchor": ["top"], "text-radial-offset": donOff(), "text-padding": 1 },
            paint: { "text-color": c.ink, "text-halo-color": c.paper, "text-halo-width": 1.6 } },
        ].map((l) => ({ ...l, layout: { ...(l.layout || {}), visibility: shown(l.id) ? "visible" : "none" } })),
      },
    });
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");
    map.fitBounds(ITALY, { padding: homePad(), duration: 0 });
    // ready once the style is in: the GeoJSON layers do not wait for OpenFreeMap's tiles, which may be slow or blocked
    const onReady = () => {
      if (ready) return;
      ready = true;
      // «Raggruppa» or the year may have changed while loading
      map.getSource("reg").setData(regGeo);
      map.getSource("rflows").setData(rflowsFC()); map.getSource("rnodes").setData(rnodesFC());
      repaint(); setDonuts(); refresh(); hover();   // repaint: the theme may have changed while the map was loading
      map.on("zoomend", setDonuts);   // whether each number fits in its ring
    };
    map.on("style.load", onReady);
    map.on("load", () => {
      onReady();
      // the credits start folded on narrow screens, where the open box would run under the legend
      if (narrow()) document.querySelector(".maplibregl-ctrl-attrib")?.classList.remove("maplibregl-compact-show");
    });
    let lastW = innerWidth;   // refit only when the width changes: on phones scrolling resizes the height (the address bar)
    window.addEventListener("resize", () => { if (innerWidth === lastW && narrow()) return; lastW = innerWidth; if (state.sel && state.sel.t === "reg") fitRegion(state.sel.k, 0); else if (!state.sel) map.fitBounds(ITALY, { padding: homePad(), duration: 0 }); });
  }

  function pad() {
    const lg = $("#legend");
    const lw = lg && !narrow() ? lg.offsetWidth + 24 : 0;
    const tl = $(".map-tl").offsetHeight + 20;   // the controls top left: the regions' menu, "Tutta Italia", «Raggruppa»
    return narrow() ? { top: Math.max(tl, 20), bottom: 86, left: 16, right: 52 } : { top: Math.max(tl + 8, 40), bottom: 40, left: 40 + lw, right: 60 };
  }

  // Italy as large as it fits: a small margin, unless land near the legend's corner would fall under it; then the
  // framing above the legend or beside it, whichever keeps Italy larger
  function homePad() {
    const n = narrow() ? 8 : 14, base = { top: n, right: n, bottom: n, left: n };
    if (!map) return base;
    const el = map.getContainer(), W = el.clientWidth, H = el.clientHeight, er = el.getBoundingClientRect();
    // what sits on the map: the legend (bottom left), the buttons top left, the zoom buttons top right
    const rect = (e) => { const r = e.getBoundingClientRect(); return { l: r.left - er.left - 6, t: r.top - er.top - 6, r: r.right - er.left + 6, b: r.bottom - er.top + 6 }; };
    const lg = rect($("#legend"));
    const tops = [...document.querySelectorAll(".map-tl button, .map-tl .regpick, .maplibregl-ctrl-top-right .maplibregl-ctrl")].filter((e) => e.offsetParent).map(rect);
    const merc = (lon, lat, ws) => [((lon + 180) / 360) * ws, ((1 - Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)) / Math.PI) / 2) * ws];
    const cam = (p) => map.cameraForBounds(ITALY, { padding: p });
    const under = (p) => {   // which boxes cover land with this padding
      const c = cam(p); if (!c) return { lg: true, top: true };
      const ws = 512 * 2 ** c.zoom, ctr = maplibregl.LngLat.convert(c.center), [cx, cy] = merc(ctr.lng, ctr.lat, ws);
      const pts = LAND.map(([lo, la]) => { const [x, y] = merc(lo, la, ws); return [W / 2 + x - cx, H / 2 + y - cy]; });
      const hit = (b) => pts.some(([x, y]) => x > b.l && x < b.r && y > b.t && y < b.b);
      return { lg: hit(lg), top: tops.some(hit) };
    };
    // the smallest move that clears them: Italy pushed down from the top, and up from the bottom or right from the left,
    // a few pixels at a time; the larger Italy wins
    const z = (p) => (cam(p) || { zoom: -1 }).zoom, tries = [];
    for (const side of ["bottom", "left"]) {
      const p = { ...base };
      for (let i = 0; i < 200; i++) {
        const u = under(p);
        if (!u.lg && !u.top) { tries.push(p); break; }
        if (u.lg) p[side] += 6;
        if (u.top) p.top += 6;
        if (p[side] > (side === "bottom" ? H : W) / 2 || p.top > H / 3) break;
      }
    }
    return tries.length ? tries.reduce((a, b) => (z(b) > z(a) ? b : a)) : { ...base, bottom: H - lg.t };
  }

  function legend() {
    const f = (x) => String(x).replace(".", ","), B = BREAKS;
    const K = state.view === "reg" ? selReg() : "";
    const c = colors(), lab = [`< ${f(B[0])}`, `${f(B[0])}–${f(B[1])}`, `${f(B[1])}–${f(B[2])}`, `${f(B[2])}–${f(B[3])}`, `≥ ${f(B[3])}`], R = state.view === "reg", OUT = state.rmode === "out";
    // grey: no stays to colour (rare operations), with its key only when the map shows some
    const nd = R ? regGeo.features.some((f) => f.properties[regNd()] === 1) : aslGeo.features.some((f) => f.properties.nd === 1);
    const ndKey = nd ? `<div><span class="sw" style="background:${c.nd}"></span>${R && !OUT ? "nessun ricovero negli ospedali" : "nessun ricovero di residenti"}</div>` : "";
    const title = (R && !OUT ? "Ricoveri di pazienti venuti da altre regioni, % dei ricoveri della regione" : "Ricoveri dei residenti in un'altra regione, %") + `, ${R ? A.meta.anno : D.meta.anno}`;
    // the two colours, in both views: who goes out and who arrives (lines while they are shown, squares when not); with
    // nothing picked a line has both, one at each end
    const F = state.flows, s = state.sel, sw = (k) => `<span class="${F ? "ln" : "sw"} ${k}"></span>`;
    const row = (k, long, short) => `<div>${k}<span class="long">${long}</span><span class="short">${short}</span></div>`;
    const keysReg = `<div class="keys">
      ${K ? row(sw("out"), `chi va fuori ${esc(daReg(K))}`, "va fuori") + row(sw("arr"), `chi arriva ${esc(inReg(K))}`, "arriva")
      : row(sw("out"), F ? "chi va fuori, dove la linea parte" : "chi va fuori", "va fuori") + row(sw("arr"), F ? "chi arriva, dove la linea arriva" : "chi arriva", "arriva")}
      ${row(`<span class="don"></span>`, `${K ? "la regione" : "ogni regione"}: i due insieme, al centro la somma`, "i due, somma")}
      ${F ? `<div class="k-dot"><span class="dot sm"></span>${state.group ? "punto di arrivo della regione" : "ospedale"}</div>` : ""}${ndKey}</div>`;
    const keysAree = `<div class="keys">
      ${!F ? "" : !s ? row(sw("out"), "fuori regione, dove la linea parte", "va fuori") + row(sw("arr"), "fuori regione, dove la linea arriva", "arriva")
        + (state.mode === "all" ? row(sw("in"), "verso un ospedale della regione", "stessa regione") : "")
      : s.t === "osp" ? row(sw("arr"), "arriva da un'altra regione", "altra regione") + row(sw("in"), "dalla stessa regione", "stessa regione")
      : row(sw("out"), "verso un ospedale di un'altra regione", "altra regione") + row(sw("in"), "verso un ospedale della regione", "stessa regione")}
      <div class="k-dot"><span class="dot"></span>ospedale, grande quanto i ricoveri ${D.meta.anno}</div>${ndKey}</div>`;
    $("#legend").innerHTML = `<h3>${title}</h3>
      <div class="ramp">${c.q.map((q) => `<i style="background:${q}"></i>`).join("")}</div>
      <div class="ramp-l">${lab.map((l) => `<span>${l}</span>`).join("")}</div>
      ${R ? keysReg : keysAree}`;
  }

  function refresh() {
    if (!ready) return;
    const s = state.sel, R = state.view === "reg";
    [...AREE_L, ...FLOW_L, ...REG_L, ...RFLOW_L].forEach((id) => map.setLayoutProperty(id, "visibility", shown(id) ? "visible" : "none"));
    if (R) {
      const k = s && s.t === "reg" ? s.k : "";
      map.setPaintProperty("reg-fill", "fill-color", fillColor(colors(), regProp(), regNd()));
      map.setPaintProperty("reg-fill", "fill-opacity", k ? ["case", ["==", ["get", "k"], k], 0.95, 0.45] : 0.92);
      map.setFilter("reg-sel", ["==", ["get", "k"], k]);
      // a region picked: the flows leaving it and those reaching it, both whatever the switch says («Chi va fuori» or
      // «Chi arriva» still colours the regions); the circle: the region's own, of the switch
      const touch = ["any", ["==", ["get", "g"], k], ["==", ["get", "dr"], k]];
      // the rings: all of them, or the region picked's own
      const kf = k ? ["==", ["get", "k"], k] : true;
      map.setFilter("rdon", k ? kf : null);
      map.setFilter("rdon-lab", ["all", ["==", ["get", "in"], 1], kf]);
      map.setFilter("rdon-lab-b", ["all", ["==", ["get", "in"], 0], kf]);
      map.setLayoutProperty("rdon", "icon-size", donSize());   // RS follows the year
      map.setLayoutProperty("rdon-lab-b", "text-radial-offset", donOff());
      ["rflow-case", "rflow", "rflow-hit"].forEach((id) => map.setFilter(id, k ? touch : null));
      map.setPaintProperty("rflow", "line-color", rflowColor(colors(), k));
      // with nothing picked every flow is drawn, hundreds of them, in two colours (rflow-g): the small ones fade, none is cut
      map.setPaintProperty("rflow-g", "line-opacity", rfade());
      map.setPaintProperty("rflow-case", "line-opacity", k ? 0.85 : ["*", 0.6, rfade()]);
      ["rflow", "rflow-g"].forEach((id) => map.setPaintProperty(id, "line-width", rwidth(0)));
      map.setPaintProperty("rflow-case", "line-width", rwidth(2));
      const nodes = k ? [...new Set(rArr().filter(([g, s]) => g === k || rEnd(s).reg === k).map(([, s]) => s))] : null;
      map.setFilter("rnode", nodes ? ["in", ["get", "s"], ["literal", nodes]] : null);
      return;
    }
    map.setFilter("osp", null);
    let filter = null, keep = null, areas = null;
    if (s && s.t === "area") {
      filter = ["==", ["get", "k"], s.k];
      keep = AREA[s.k].f.map((f) => f[0]);
    } else if (s && s.t === "osp") {
      filter = ["==", ["get", "c"], s.c];
      keep = [s.c]; areas = (IN_OSP[s.c] || []).map((r) => r.k);
    } else if (state.mode === "out") {
      filter = ["==", ["get", "out"], 1];
      keep = [...new Set(D.aree.flatMap((a) => a.f.filter((f) => f[2]).map((f) => f[0])))];
    }
    ["flow-case", "flow-hit"].forEach((id) => map.setFilter(id, filter));
    // with nothing picked the lines out of region are in two colours (flow-g), and «flow» keeps those inside a region
    map.setFilter("flow", s ? filter : ["==", ["get", "out"], 0]);
    map.setPaintProperty("flow", "line-color", flowColor(colors()));
    const op = keep ? ["case", ["in", ["get", "c"], ["literal", keep]], 1, 0.28] : 1;
    map.setPaintProperty("osp", "circle-opacity", op);
    map.setPaintProperty("osp", "circle-stroke-opacity", op);
    let fo = state.mode === "all" && !s ? 0.4 : 0.92;
    if (s && s.t === "area") fo = ["case", ["==", ["get", "k"], s.k], 0.92, 0.32];
    if (s && s.t === "osp") fo = ["case", ["in", ["get", "k"], ["literal", areas]], 0.92, 0.3];
    map.setPaintProperty("asl-fill", "fill-opacity", fo);
    map.setFilter("asl-sel", ["==", ["get", "k"], s && s.t === "area" ? s.k : ""]);
  }

  function select(s) {
    const v = !s ? state.view : s.t === "reg" ? "reg" : "aree", changed = v !== state.view;
    state.sel = s;
    if (changed) setView(v);
    card(); refresh(); markRank();
    if (!map) return;
    if (!s) { legend(); map.fitBounds(ITALY, { padding: homePad() }); return; }
    legend();
    // the card is what changed: bring it into view in the sidebar (desktop); on phones the map, which zooms
    if (!narrow()) {
      const cr = $("#card").getBoundingClientRect(), box = narrow() ? { top: 0, bottom: innerHeight } : $("#side").getBoundingClientRect();
      if (cr.top < box.top || cr.top > box.bottom - 120) $("#card").scrollIntoView({ block: "start", behavior: "smooth" });
    }
    if (s.t === "reg") {
      fitRegion(s.k);
      if (narrow()) document.querySelector(".mapwrap").scrollIntoView({ block: "start", behavior: "smooth" });
      return;
    }
    // frame the curves themselves, which bulge beyond their two ends
    const ext = (pts) => pts.reduce((b, p) => [[Math.min(b[0][0], p[0]), Math.min(b[0][1], p[1])], [Math.max(b[1][0], p[0]), Math.max(b[1][1], p[1])]], [[180, 90], [-180, -90]]);
    let pts;
    if (s.t === "area") {
      const a = AREA[s.k], bb = aslGeo.features.find((x) => x.properties.k === s.k).properties.bbox;
      pts = [[bb[0], bb[1]], [bb[2], bb[3]], ...a.f.flatMap(([c]) => arc([a.lon, a.lat], [OSP[c].x, OSP[c].y]))];
    } else {
      const o = OSP[s.c];
      pts = [[o.x, o.y], ...(IN_OSP[s.c] || []).flatMap((r) => arc([AREA[r.k].lon, AREA[r.k].lat], [o.x, o.y]))];
    }
    map.fitBounds(ext(pts), { padding: pad(), maxZoom: 8.5 });
    if (narrow()) document.querySelector(".mapwrap").scrollIntoView({ block: "start", behavior: "smooth" });
  }

  function hover() {
    const tip = $("#tip");
    let hov = null;   // [source, id]
    const setHover = (src, k) => {
      if (hov && hov[0] === src && hov[1] === k) return;
      if (hov) map.setFeatureState({ source: hov[0], id: hov[1] }, { hover: false });
      hov = k ? [src, k] : null;
      if (hov) map.setFeatureState({ source: src, id: k }, { hover: true });
    };
    // a click on land picks the region under it, and so does hovering while nothing is picked (hundreds of faint lines
    // cross every region); once a region is picked, hovering shows its lines
    const pick = (pt, click) => {
      const box = [[pt.x - 4, pt.y - 4], [pt.x + 4, pt.y + 4]];
      if (state.view === "reg") {
        return map.queryRenderedFeatures(box, { layers: ["rnode"] })[0]
          || ((click || !state.sel) && map.queryRenderedFeatures(pt, { layers: ["reg-fill"] })[0])
          || map.queryRenderedFeatures(pt, { layers: ["rflow-hit"] })[0]
          || map.queryRenderedFeatures(pt, { layers: ["reg-fill"] })[0];
      }
      return map.queryRenderedFeatures(box, { layers: ["osp"] })[0]
        || map.queryRenderedFeatures(pt, { layers: ["flow-hit"] })[0]
        || map.queryRenderedFeatures(pt, { layers: ["asl-fill"] })[0];
    };
    map.on("mousemove", (e) => {
      const f = pick(e.point);
      if (!f) { tip.hidden = true; setHover(null); map.getCanvas().style.cursor = ""; return; }
      map.getCanvas().style.cursor = "pointer";
      const p = f.properties, id = f.layer.id;
      let h;
      if (id === "reg-fill") {
        const r = REG[p.k], OUT = state.rmode === "out", nm = `<b>${esc(REGN[p.k] || "")}</b><br>`;
        // grey regions: no residents' stays, or no stays in the region's hospitals, in the year
        h = OUT ? (r && r.res ? `${nm}${pf(pctOut(r))}% in un'altra regione (${N(r.out)} su ${N(r.res)})` : `${nm}nessun ricovero di residenti nel ${A.meta.anno}`)
          : r && r.tot ? `${nm}${ric(r.attivi)} di pazienti venuti da fuori, ${pf(pctArr(r))}% dei ricoveri` : `${nm}nessun ricovero negli ospedali della regione nel ${A.meta.anno}`;
        // what its ring adds up
        if (r && r.out + r.attivi) h += `<br><span class="tk o"></span>${N(r.out)} ${r.out === 1 ? "va" : "vanno"} fuori <span class="tk a"></span>${N(r.attivi)} ${r.attivi === 1 ? "arriva" : "arrivano"}`;
        setHover("reg", p.k);
      } else if (id === "rnode") {
        const P = rEnd(p.s), k = selReg() && P.reg !== selReg() ? selReg() : null;
        const n = k ? rArr().filter(([g, s]) => g === k && s === p.s).reduce((t, f) => t + f[2], 0) : p.n;
        const nm = state.group ? `<b>${esc(P.nome)}</b>${p.s === "OPBG" ? " (a parte nel report)" : ""}` : `<b>${esc(P.nome)}</b><br>${esc(P.comune)} (${P.sigla})`;
        h = `${nm}<br>${N(n)} ${n === 1 ? "ricovero" : "ricoveri"} di pazienti ${k ? esc(daReg(k)) : "da altre regioni"} nel ${A.meta.anno}`; setHover(null);
      } else if (id === "rflow-hit") {
        const P = rEnd(p.s);
        h = `${esc(REGN[p.g])} → <b>${esc(P.nome)}</b>${state.group ? "" : ` (${P.sigla})`}<br>${N(p.n)} ${p.n === 1 ? "ricovero" : "ricoveri"} nel ${A.meta.anno}`; setHover(null);
      } else if (id === "osp") { const o = OSP[p.c]; h = `<b>${esc(o.nome)}</b><br>${esc(o.comune)} · ${ric(o.vol)} nel ${D.meta.anno}`; setHover(null); }
      else if (id === "flow-hit") { const a = AREA[p.k], o = OSP[p.c]; h = `${esc(a.nome)} → <b>${esc(o.nome)}</b><br>${ric(p.n)}, ${pf((100 * p.n) / a.res)}% dei residenti${p.out ? ", fuori regione" : ""}`; setHover(null); }
      else { const a = AREA[p.k]; h = a && a.res ? `<b>${esc(a.nome)}</b><br>${pf(pctOut(a))}% in un'altra regione (${N(a.out)} su ${N(a.res)})` : `<b>${esc(p.nome)}</b><br>nessun ricovero di residenti nel ${D.meta.anno}`; setHover(a ? "asl" : null, p.k); }
      tip.innerHTML = h; tip.hidden = false;
      const W = map.getContainer().clientWidth, x = Math.min(e.point.x, W - 280);
      tip.style.left = x + "px"; tip.style.top = e.point.y + "px";
    });
    map.getCanvas().addEventListener("mouseleave", () => { tip.hidden = true; setHover(null); });
    map.on("click", (e) => {
      tip.hidden = true;   // it described what was under the pointer before the map changed
      const f = pick(e.point, true);
      if (!f) return select(null);
      const p = f.properties, id = f.layer.id;
      if (id === "reg-fill") { if (REG[p.k] && (REG[p.k].res || REG[p.k].tot)) select({ t: "reg", k: p.k }); }
      else if (id === "rnode") { if (REG[p.dr]) select({ t: "reg", k: p.dr }); }
      else if (id === "rflow-hit") {   // the region the switch is about; with a region picked, the arc's other end
        const k = selReg() ? (p.g === selReg() ? p.dr : p.g) : state.rmode === "out" ? p.g : p.dr;
        if (REG[k]) select({ t: "reg", k });
      }
      else if (id === "osp") select({ t: "osp", c: p.c });
      else if (AREA[p.k]) select({ t: "area", k: p.k });
    });
  }

  // ── theme ──
  function repaint() {
    if (!ready) return;
    const c = colors();
    map.setPaintProperty("bg", "background-color", c.bg);
    map.setPaintProperty("water", "fill-color", c.water);
    map.setPaintProperty("border", "line-color", c.border);
    map.setPaintProperty("rflow-case", "line-color", c.paper);
    map.setPaintProperty("rflow", "line-color", rflowColor(c, selReg()));
    ["rflow-g", "flow-g"].forEach((id) => map.setPaintProperty(id, "line-gradient", grad(c)));
    map.setPaintProperty("rnode", "circle-color", c.paper);
    DON.forEach((f) => map.updateImage("don-" + f, drawDon(f / 1000, c)));   // the rings, in this theme's colours
    ["rdon-lab", "rdon-lab-b"].forEach((id) => { map.setPaintProperty(id, "text-color", c.ink); map.setPaintProperty(id, "text-halo-color", c.paper); });
    map.setPaintProperty("rnode", "circle-stroke-color", c.ink);
    map.setPaintProperty("asl-fill", "fill-color", fillColor(c, "p", "nd"));
    map.setPaintProperty("reg-fill", "fill-color", fillColor(c, regProp(), regNd()));
    ["asl-line", "reg-line"].forEach((id) => map.setPaintProperty(id, "line-color", c.edge));
    ["asl-hover", "asl-sel", "reg-hover", "reg-sel"].forEach((id) => map.setPaintProperty(id, "line-color", c.ink));
    map.setPaintProperty("flow-case", "line-color", c.paper);
    map.setPaintProperty("flow", "line-color", flowColor(c));
    map.setPaintProperty("osp", "circle-color", c.paper);
    map.setPaintProperty("osp", "circle-stroke-color", c.ink);
    legend();
  }
  const tb = $("#theme-btn");
  const syncBtn = () => { const d = isDark(); tb.setAttribute("aria-pressed", String(d)); tb.setAttribute("aria-label", d ? "Tema chiaro" : "Tema scuro"); tb.title = tb.getAttribute("aria-label"); };
  syncBtn();
  tb.addEventListener("click", () => {
    const next = isDark() ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", next);
    try { localStorage.setItem("theme", next); } catch (e) { /* private window */ }
    syncBtn(); repaint();
  });
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => { syncBtn(); repaint(); });
})();
