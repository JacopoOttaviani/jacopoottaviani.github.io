/* Ecomostri — a full-screen map of illegal building in Italy.
   Three tabs, one at a time: comuni (the ministry's demolition fund, the first view), regions (Istat's estimate, by year)
   and the ecomostri, with the documented demolitions; satellite imagery on request.
   Every figure on screen is read from the files in data/; none is typed here.
   The same script runs the Italian page (/ecomostri/) and the English one (/ecomostri/en/, written from the Italian by
   pipeline/make_en_page.py): the page's lang picks the words, the number format and the data folder, and the English
   texts of the data come from data/*_en.json (see english() below). */
const EN = document.documentElement.lang === "en";

/* light/dark button in the menu bar: the choice is remembered (localStorage "theme", shared with the site's other projects)
   and applied before paint by the script in <head>; without a choice the page follows the system */
(function () {
  const btn = document.getElementById("theme-btn");
  if (!btn) return;
  const root = document.documentElement, sys = matchMedia("(prefers-color-scheme: dark)");
  const isDark = () => root.dataset.theme === "dark" || (root.dataset.theme !== "light" && sys.matches);
  const sync = () => { btn.setAttribute("aria-pressed", isDark()); btn.setAttribute("aria-label", isDark() ? (EN ? "Light theme" : "Tema chiaro") : (EN ? "Dark theme" : "Tema scuro")); btn.title = btn.getAttribute("aria-label"); };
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
  const V = "2026-12-07g";
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const tr = (it, en) => (EN ? en : it);
  const [THOU, DEC] = EN ? [",", "."] : [".", ","];
  const fInt = (v) => String(Math.round(v)).replace(/\B(?=(\d{3})+(?!\d))/g, THOU);  // "4.420": it-IT drops the dot below 10.000
  const f1 = (v) => (v == null ? "–" : (Math.round(v * 10) / 10).toFixed(1).replace(".", DEC));
  const fT = (v) => (Math.round(v * 10) % 10 ? f1(v) : fInt(v));   // an axis tick: 10, not 10,0
  const fEur = (v) => (EN ? "€" + fInt(v) : fInt(v) + " euro");
  const fCent = (v) => { const c = Math.round(v * 100), n = fInt(Math.floor(c / 100)) + DEC + String(c % 100).padStart(2, "0"); return EN ? "€" + n : n + " euro"; };
  const MESI = EN ? ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"]
    : ["gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"];
  // the regions' names in English; a pair Istat gives one value for is "X e Y"
  const REG_EN = { Piemonte: "Piedmont", "Valle d'Aosta": "Aosta Valley", "Valle d'Aosta/Vallée d'Aoste": "Aosta Valley", Lombardia: "Lombardy",
    "Trentino-Alto Adige/Südtirol": "Trentino-Alto Adige", Toscana: "Tuscany", Sicilia: "Sicily", Sardegna: "Sardinia", Italia: "Italy" };
  const regN = (s) => (!EN ? s : s.split(" e ").map((r) => REG_EN[r] || r).join(" and "));
  const fDate = (s) => {
    const m = /^(\d{4})-(\d{2})(?:-(\d{2}))?$/.exec(s);
    return !m ? s : m[3] ? `${+m[3]} ${MESI[+m[2] - 1]} ${m[1]}` : `${MESI[+m[2] - 1]} ${m[1]}`;
  };
  const css = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  const phone = matchMedia("(max-width: 760px)");

  function parseCSV(text) {
    const rows = [];
    let row = [], f = "", q = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (q) { if (ch === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += ch; }
      else if (ch === '"') q = true;
      else if (ch === ",") { row.push(f); f = ""; }
      else if (ch === "\n") { row.push(f); rows.push(row); row = []; f = ""; }
      else if (ch !== "\r") f += ch;
    }
    if (f || row.length) { row.push(f); rows.push(row); }
    const [h, ...rest] = rows.filter((r) => r.length > 1);
    return rest.map((r) => Object.fromEntries(h.map((k, i) => [k, r[i]])));
  }

  if (!window.maplibregl) { $("map-error").hidden = false; return; }

  /* ── base map: OpenFreeMap (OpenStreetMap data, no key), positron in light mode, dark in dark mode,
     made lighter and with fewer labels: only place names, the larger cities first, smaller places as you zoom in ── */
  const sys = matchMedia("(prefers-color-scheme: dark)");
  const isDark = () => document.documentElement.dataset.theme === "dark" || (document.documentElement.dataset.theme !== "light" && sys.matches);
  const styleURL = (dark) => `https://tiles.openfreemap.org/styles/${dark ? "dark" : "positron"}`;
  const BIG_CITY = 5;   // OpenMapTiles rank of the cities named from the national view (inside Italy: see ITALIA)
  // the land is the page's --paper and the sea its --paper-2, the surface the map ramps were checked against (app.css);
  // roads and borders in quiet tones of the same paper (beyond Italy, a veil makes them lighter still: see "veil")
  const LIGHT = {        // positron
    background: { "background-color": "#F7F3EA" }, road_area_pier: { "fill-color": "#F7F3EA" }, road_pier: { "line-color": "#F7F3EA" },
    water: { "fill-color": "#EEE7D9" }, waterway: { "line-color": "#E2D9C8" }, building: { "fill-color": "#EFE9DD" },
    highway_path: { "line-color": "#ECE5D7" }, highway_minor: { "line-color": "#E6DECF" },
    boundary_2: { "line-color": "#C9BFAD" }, boundary_disputed: { "line-color": "#C9BFAD" }
  };
  const DARK = {         // OpenFreeMap dark: as in that style, the sea a little lighter than the land
    background: { "background-color": "#1A1714" }, road_area_pier: { "fill-color": "#1A1714" }, road_pier: { "line-color": "#1A1714" },
    water: { "fill-color": "#23201B" }, waterway: { "line-color": "#23201B" }, building: { "fill-color": "#15120F", "fill-outline-color": "#23201B" },
    highway_path: { "line-color": "#23201B" }, highway_minor: { "line-color": "#201C18" }, highway_major_inner: { "line-color": "#1E1A16" },
    highway_major_subtle: { "line-color": "#2A251F" }, highway_motorway_subtle: { "line-color": "#201C18" },
    railway: { "line-color": "#2A251F" }, railway_minor: { "line-color": "#2A251F" }, railway_transit: { "line-color": "#2A251F" },
    railway_dashline: { "line-color": "#1A1714" }, railway_minor_dashline: { "line-color": "#1A1714" }, railway_transit_dashline: { "line-color": "#1A1714" },
    "boundary_country_z0-4": { "line-color": "#3A342C" }, "boundary_country_z5-": { "line-color": "#3A342C" }
  };
  function tidy(style, dark) {
    const name = ["coalesce", ["get", EN ? "name:en" : "name:it"], ["get", "name"]];
    const out = [];
    for (const l of style.layers) {
      if (l.type === "symbol") {
        // no road names, shields, sea or river names, airports, regions or countries: only towns and places
        if (l["source-layer"] !== "place" || /country|state|continent/.test(l.id)) continue;
        // the name alone, centred on the place: no city dots, which would read as data on this map
        const { "icon-image": _i, "icon-size": _s, "icon-optional": _o, "icon-allow-overlap": _a, ...layout } = l.layout;
        l.layout = { ...layout, "text-field": name, "text-anchor": "center", "text-offset": [0, 0] };
        l.paint = { ...l.paint, "text-color": dark ? "#C4BBAD" : "#3A322B", "text-halo-color": dark ? "#1A1714" : "#F7F3EA", "text-halo-width": 1.5, "text-halo-blur": 0.4 };
        if (/city/.test(l.id)) {
          out.push({ ...l, id: l.id + "-big", minzoom: 4, maxzoom: 7, filter: ["all", l.filter, ["<=", ["get", "rank"], BIG_CITY]] });
          l.minzoom = 7;
        } else if (/town/.test(l.id)) l.minzoom = 9.5;
        else if (/village/.test(l.id)) l.minzoom = 11.5;
        else l.minzoom = 13;
        out.push(l);
        continue;
      }
      // the regions are drawn from Istat boundaries; no woods, parks or built-up tint under the data
      if (/^(park|landcover_|landuse_|boundary_3$|boundary_state$)/.test(l.id)) continue;
      const T = dark ? DARK : LIGHT;
      if (T[l.id]) l.paint = { ...l.paint, ...T[l.id] };
      else if (/casing/.test(l.id) && l.type === "line") l.paint = { ...l.paint, "line-color": dark ? "rgba(64,57,48,.8)" : "#E3DBCB" };
      out.push(l);
    }
    style.layers = out;
    return style;
  }
  const STYLES = {};
  const baseStyle = (dark) => (STYLES[dark] ||= fetch(styleURL(dark)).then((r) => { if (!r.ok) throw new Error(styleURL(dark) + " " + r.status); return r.json(); })
    .then((s) => tidy(s, dark)).catch((e) => { console.error(e); delete STYLES[dark]; return styleURL(dark); }));
  const firstStyle = baseStyle(isDark());

  const clone = (s) => (typeof s === "string" ? s : structuredClone(s));
  const get = (u, as) => fetch((EN ? "../" : "") + u + "?v=" + V).then((r) => { if (!r.ok) throw new Error(u + " " + r.status); return as === "text" ? r.text() : r.json(); });
  let D, GR, GC, E, FI, DOC, GK, TR;
  try {
    [D, GR, GC, E, FI, DOC, GK, TR] = await Promise.all([
      get("data/dati.json"), get("data/mappa_regioni.geojson"), get("data/mappa_comuni.geojson"),
      get("data/ecomostri.json"), get("data/fondo_interventi.csv", "text").then(parseCSV),
      get("data/demolizioni_punti.geojson").catch((e) => { console.error(e); return { type: "FeatureCollection", features: [] }; }),
      get("data/mappa_capoluoghi.geojson").catch((e) => { console.error(e); return { type: "FeatureCollection", features: [] }; }),
      EN ? Promise.all(["ecomostri_en", "demolizioni_en", "capoluoghi_en"].map((f) => get(`data/${f}.json`))).catch((e) => { console.error(e); return null; }) : null
    ]);
  } catch (e) { console.error(e); $("map-error").hidden = false; return; }

  /* ── data ── */
  // the English page: each translation goes over the Italian text it was made from, which it stores; where that Italian has
  // changed since, the Italian stays (the console says so) until the translation is redone: make_en_page.py stops on it
  if (TR) {
    const [TE, TD, TC] = TR;
    const same = (it, now, what) => it === now || (console.warn("ecomostri: the English text is out of date:", what), false);
    if (same(TE.nota_it, E.nota, "nota")) E.nota = TE.nota;
    E.stati = { ...E.stati, ...TE.stati };
    for (const c of E.casi) {
      const t = TE.casi[c.id];
      c.it = { nome: c.nome, testo: c.testo, dove: c.dove, zone: c.zone.map((z) => z.nome) };
      if (!same(!!t, true, c.id)) continue;
      for (const k of ["nome", "etichetta", "dove", "testo"]) if (same(t.it[k], c[k], c.id + " " + k)) c[k] = t[k];
      if (same(t.zone.length, c.zone.length, c.id + " zone")) c.zone.forEach((z, i) => { z.nome = t.zone[i]; });
    }
    for (const { properties: p } of DOC.features) {
      const t = TD[p.id];
      if (!same(!!t, true, p.id)) continue;
      for (const k of ["tipo", "fonte", "localita"]) if (same(t.it[k] || "", p[k] || "", p.id + " " + k)) p[k] = t[k];
      if (same(t.it.citazione, p.citazione, p.id + " citazione")) p.citazione_en = t.citazione;
    }
    for (const { properties: c } of GK.features) {
      for (const q of c.citazioni) { const t = TC.citazioni.find((x) => x.sigla === c.sigla && x.it === q.testo); if (same(!!t, true, c.sigla + " p. " + q.pagina)) q.en = t.en; }
      const t = c.nota && TC.note[c.sigla];
      if (c.nota && same(t && t.it, c.nota, c.sigla + " nota")) c.nota = t.en;
    }
  }
  // an Italian quotation stays as it was written, with our translation under it on the English page
  const quote = (it, en) => `<blockquote class="d-quote"${EN ? ' lang="it"' : ""}>«${esc(it)}»</blockquote>${EN && en ? `<p class="d-tr"><span>Our translation</span>“${esc(en)}”</p>` : ""}`;
  const YEARS = D.anni, FIRSTY = YEARS[0], LASTY = YEARS[YEARS.length - 1];
  const IT = D.abusivismo.aree.Italia;
  const UNIT = Object.fromEntries(D.abusivismo.unita.map((u) => [u.id, u]));
  for (const f of GR.features) {
    const u = UNIT[f.properties.unita];
    YEARS.forEach((y, i) => { f.properties["y" + y] = u.valori[i]; });
  }
  const REG_BREAKS = [5, 10, 20, 40];          // abitazioni abusive ogni 100 autorizzate
  const BYCOM = {};
  for (const r of FI) (BYCOM[r.codice_istat] = BYCOM[r.codice_istat] || []).push(r);
  for (const f of GC.features) { const p = f.properties; p.solo_riserva = p.euro_riserva > 0 && Math.abs(p.euro_riserva - p.euro) < 0.01; }
  const PTS = { type: "FeatureCollection", features: GC.features.map((f) => ({ type: "Feature", properties: f.properties, geometry: { type: "Point", coordinates: [f.properties.lon, f.properties.lat] } })) };
  const MAXEUR = Math.max(...GC.features.map((f) => f.properties.euro));
  const FONDO_ANNI = [...new Set(FI.map((r) => r.data.slice(0, 4)))].sort();
  const FUNDBY = Object.fromEntries(GC.features.map((f) => [f.properties.codice, f.properties]));
  // the other view of the Comuni tab: the demolition orders issued and carried out in the 14 provincial capitals that answered
  // Legambiente's survey ("Abbatti l'abuso" 2023, pp. 15, 19, 21), read back from the PDF by pipeline/check_abbatti.py
  const CAPO = GK.features.map((f) => f.properties);
  const CAPOBY = Object.fromEntries(CAPO.map((c) => [c.codice, c]));
  const MAXORD = Math.max(1, ...CAPO.map((c) => c.emesse));
  const CASI = E.casi;
  // documented demolitions: the ones inside an ecomostro are listed in its card, the others are marks; several at one place are one mark
  const DOCF = DOC.features.map((f) => f.properties);
  const DOCBY = Object.fromEntries(DOCF.map((p) => [p.id, p]));
  const SITES = {};
  for (const f of DOC.features) if (!f.properties.ecomostro) { const k = f.geometry.coordinates.join(","); (SITES[k] = SITES[k] || []).push(f.properties.id); }
  const DOCSITES = { type: "FeatureCollection", features: Object.entries(SITES).map(([k, ids]) => ({ type: "Feature", properties: { ids: ids.join(" "), n: ids.length }, geometry: { type: "Point", coordinates: k.split(",").map(Number) } })) };
  // each case is a circle around its locality (from OpenStreetMap); a click flies to the tightest frame its sources allow.
  // A case placed only by its Comune (the locality is not in OpenStreetMap) gets no circle: a click frames the whole Comune
  const AREAS = { type: "FeatureCollection", features: CASI.flatMap((c) => c.zone.flatMap((z, zi) => z.comune ? [] : [{ type: "Feature", properties: { id: c.id, nome: z.nome, zi }, geometry: circle(z.lon, z.lat, z.raggio_m) }])) };
  function frameOf(c, zi) {
    const box = (z) => {
      if (z.inquadra) return z.inquadra;
      const g = circle(z.lon, z.lat, z.raggio_m).coordinates[0];
      return [Math.min(...g.map((q) => q[0])), Math.min(...g.map((q) => q[1])), Math.max(...g.map((q) => q[0])), Math.max(...g.map((q) => q[1]))];
    };
    const bs = (zi == null ? c.zone : [c.zone[zi]]).map(box);
    return [[Math.min(...bs.map((b) => b[0])), Math.min(...bs.map((b) => b[1]))], [Math.max(...bs.map((b) => b[2])), Math.max(...bs.map((b) => b[3]))]];
  }
  const northOf = (z) => [z.lon, z.lat + (z.raggio_m / 6371008.8) * 180 / Math.PI];
  function circle(lon, lat, m) {
    const pts = [], R = 6371008.8, k = Math.cos(lat * Math.PI / 180);
    for (let i = 0; i <= 64; i++) {
      const a = i / 64 * 2 * Math.PI;
      pts.push([lon + (m * Math.sin(a)) / (R * k) * 180 / Math.PI, lat + (m * Math.cos(a)) / R * 180 / Math.PI]);
    }
    return { type: "Polygon", coordinates: [pts] };
  }

  const state = { layer: "comuni", year: LASTY, sat: false, dem: DOCSITES.features.length > 0, hover: null, sel: null, cluster: false, com: "fondo" };

  /* ── map: MapLibre with the base map above; Esri imagery as a raster layer ── */
  const ESRI = "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}";
  const ITALY = [[6.6, 36.6], [18.55, 47.1]];
  const pad = () => {
    const app = document.querySelector(".app").getBoundingClientRect(), p = $("panel").getBoundingClientRect();
    const det = $("detail").hidden ? null : $("detail").getBoundingClientRect();
    if (phone.matches) return { top: p.height ? Math.min(p.bottom - app.top + 26, app.height * 0.6) : 20, bottom: det ? Math.min(det.height + 12, app.height * 0.55) : 24, left: 16, right: 16 };
    return { top: 24, bottom: 24, left: p.right - app.left + 16, right: det ? app.right - det.left + 16 : 60 };
  };
  const map = new maplibregl.Map({
    container: "map", style: clone(await firstStyle), bounds: ITALY, fitBoundsOptions: { padding: 20 },
    minZoom: 4, maxZoom: 18.5, maxBounds: [[-4, 31], [28, 52]], dragRotate: false, pitchWithRotate: false,
    attributionControl: { compact: true }
  });
  map.touchZoomRotate.disableRotation();
  // fit Italy beside the panel once the map is ready, unless a case was opened in the meantime
  map.once("load", () => { if (!state.sel) map.fitBounds(ITALY, { padding: pad(), duration: 0 }); });
  new ResizeObserver(() => map.resize()).observe($("map"));

  map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");
  const toItaly = () => map.fitBounds(ITALY, { padding: pad(), duration: reduce.matches ? 0 : 800 });
  const ctl = (cls, html, onClick) => ({
    onAdd() { const c = document.createElement("div"); c.className = "maplibregl-ctrl maplibregl-ctrl-group " + cls; c.innerHTML = html; c.querySelector("button").addEventListener("click", onClick); return c; },
    onRemove() {}
  });
  map.addControl(ctl("ctl-reset", `<button type="button" title="${tr("Tutta l'Italia", "All of Italy")}" aria-label="${tr("Torna a tutta l'Italia", "Back to all of Italy")}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/><circle cx="12" cy="12" r="2.4"/></svg></button>`,
    () => toItaly()), "top-right");
  let satBtn, clBtn;
  map.addControl(ctl("ctl-text ctl-sat", `<button type="button" aria-pressed="false" title="${tr("Immagini satellitari (Esri)", "Satellite imagery (Esri)")}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7l8-4 8 4-8 4z"/><path d="M4 12l8 4 8-4M4 17l8 4 8-4"/></svg>Satellite</button>`,
    () => setSat(!state.sat)), "top-right");
  satBtn = document.querySelector(".ctl-sat button");
  // on the Comuni tab only: the circles of nearby Comuni merge into one, as large as their sum, with how many they are inside
  map.addControl(ctl("ctl-text ctl-cluster", `<button type="button" aria-pressed="false" title="${tr("Raggruppa i Comuni vicini", "Group nearby comuni")}"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="8" cy="9" r="3.4"/><circle cx="16" cy="9" r="3.4"/><circle cx="12" cy="16.2" r="3.4"/></svg>${tr("Raggruppa", "Group")}</button>`,
    () => setCluster(!state.cluster)), "top-right");
  clBtn = document.querySelector(".ctl-cluster button");

  // the system theme or the menu-bar button switches the base map; diff:false reloads the style, so "style.load" adds everything back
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

  /* ── layers ── */
  // the ecomostri and the documented demolitions are drawn on their own tab only, over the outline of the regions
  const LAYERS = {
    comuni: ["com-fill", "com-line", "reg-outline", "com-pt", "com-cl", "com-cl-pt", "com-cl-n", "com-hi", "capo-out", "capo-in", "capo-hi"],
    regioni: ["reg-fill", "reg-line", "reg-hi"],
    ecomostri: ["reg-outline", "eco-hit", "eco-area", "dem-pt"]
  };
  const PICK = { comuni: ["capo-out", "com-cl", "com-cl-pt", "com-pt", "com-fill"], regioni: ["reg-fill"], ecomostri: [] };
  const onEco = () => state.layer === "ecomostri";
  // grouped, the Comuni come from the clustered copy of the same points: the plain circles step aside
  const CL = ["com-cl", "com-cl-pt", "com-cl-n"];
  // the Comuni tab has two views, never drawn together: the ministry's fund (euros) and the orders in the capitals (counts)
  const FONDO = ["com-fill", "com-line", "com-pt", "com-hi", ...CL], ORD = ["capo-out", "capo-in", "capo-hi"];
  const shown = (id) => LAYERS[state.layer].includes(id) && (id !== "dem-pt" || state.dem)
    && (!FONDO.includes(id) || state.com === "fondo") && (!ORD.includes(id) || state.com === "ordinanze")
    && (id === "com-pt" ? !state.cluster : !CL.includes(id) || state.cluster);
  function applyVis() {
    for (const id of new Set(Object.values(LAYERS).flat())) if (map.getLayer(id)) map.setLayoutProperty(id, "visibility", shown(id) ? "visible" : "none");
    if (clBtn) clBtn.parentElement.style.display = state.layer === "comuni" && state.com === "fondo" ? "" : "none";
  }
  // the switch over the Comuni tab; an open card follows to the other view when its Comune is in both, otherwise it closes
  function setCom(m) {
    if (m === state.com) return;
    state.com = m;
    for (const b of document.querySelectorAll("#pm [data-com]")) b.setAttribute("aria-pressed", b.dataset.com === m);
    tt.remove(); state.hover = null;
    applyVis(); renderLegend();
    const s = state.sel;
    if (s && (s.type === "comuni" || s.type === "capo")) {
      if (m === "ordinanze" && CAPOBY[s.id]) showCapo(s.id);
      else if (m === "fondo" && FUNDBY[s.id]) showComune(s.id);
      else closeDetail();
    } else setHi();
  }
  function setCluster(on) {
    state.cluster = on;
    clBtn.setAttribute("aria-pressed", on);
    tt.remove();
    applyVis();
    renderLegend();
  }
  const step = (prop, breaks, vars) => ["step", prop, css(vars[0]), ...breaks.flatMap((b, i) => [b, css(vars[i + 1])])];
  const R_VARS = ["--r1", "--r2", "--r3", "--r4", "--r5"];
  const regColor = () => ["case", ["==", ["get", "y" + state.year], null], css("--nodata"), step(["get", "y" + state.year], REG_BREAKS, R_VARS)];
  // fills fade as you zoom in, so the streets and the imagery show through, and go from zoom 13, where their simplified edge
  // would show on the sea; the outlines stay
  const fade = (hi) => ["interpolate", ["linear"], ["zoom"], 6, hi, 9, hi * 0.75, 12, 0.05, 13, 0];
  // region and province borders are simplified (about 200 m): fade them out once the map is close enough to show the offset from the coast
  const lineFade = (hi) => ["interpolate", ["linear"], ["zoom"], 9, hi, 12, hi * 0.2];
  const edge = () => (state.sat ? "rgba(255,255,255,.75)" : css("--edge"));
  const hiColor = () => (state.sat ? "#FFFFFF" : css("--ink"));

  // Italy as one shape, from the Istat region boundaries: the cities named from the national view are the Italian ones
  const ITALIA = { type: "MultiPolygon", coordinates: GR.features.flatMap((f) => (f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates)) };
  // the world beyond Italy: a box with Italy's outline cut out. Regions as separate holes touch along their borders, which
  // MapLibre's triangulation can get wrong (it veiled the mainland at some zooms); the regions share those borders vertex for
  // vertex, so dropping every edge two regions share leaves the outline. What else is left (San Marino, the hairline gaps
  // where two borders do not quite meet, the slivers where they overlap) would be a hole inside a hole, which confuses the
  // triangulation just the same, so only the outer rings that lie outside every bigger one are kept: the mainland and the islands
  const area = (r) => r.reduce((a, p, i) => { const q = r[(i + 1) % r.length]; return a + p[0] * q[1] - q[0] * p[1]; }, 0);
  const OUTLINE = (() => {
    const ccw = ITALIA.coordinates.map((p) => (area(p[0]) > 0 ? p[0] : [...p[0]].reverse()));
    const key = (p) => p[0] + "," + p[1], at = new Map(), next = new Map(), all = new Set();
    for (const r of ccw) for (let i = 0; i < r.length - 1; i++) all.add(key(r[i]) + ">" + key(r[i + 1]));
    for (const r of ccw) for (let i = 0; i < r.length - 1; i++) {
      const a = key(r[i]), b = key(r[i + 1]);
      if (a === b || all.has(b + ">" + a)) continue;
      at.set(a, r[i]); at.set(b, r[i + 1]);
      (next.get(a) || next.set(a, []).get(a)).push(b);
    }
    const rings = [];
    for (const [a0, ends] of next) while (ends.length) {
      const ring = [at.get(a0)]; let cur = a0;
      while (next.get(cur)?.length) { cur = next.get(cur).pop(); ring.push(at.get(cur)); if (cur === a0) break; }
      if (cur === a0 && ring.length > 3) rings.push(ring);
    }
    const inside = ([x, y], r) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [xi, yi] = r[i], [xj, yj] = r[j]; if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c; } return c; };
    const keep = [];
    for (const { r } of rings.map((r) => ({ r, a: area(r) })).filter((o) => o.a > 0).sort((p, q) => q.a - p.a)) {
      const c = [r.reduce((a, p) => a + p[0], 0) / r.length, r.reduce((a, p) => a + p[1], 0) / r.length];
      if (!keep.some((o) => inside(c, o))) keep.push(r);
    }
    return keep;
  })();
  const BOX = [[-30, 20], [50, 20], [50, 65], [-30, 65], [-30, 20]];   // counter-clockwise; the holes go clockwise
  const VEIL = { type: "Feature", properties: {}, geometry: { type: "Polygon", coordinates: [BOX, ...OUTLINE.map((r) => [...r].reverse())] } };

  function addLayers() {
    const before = map.getStyle().layers.find((l) => l.type === "symbol")?.id;
    for (const l of map.getStyle().layers) {
      if (l.id.endsWith("-big") && !JSON.stringify(l.filter).includes("within")) map.setFilter(l.id, ["all", l.filter, ["within", ITALIA]]);
    }
    const vis = (layer) => (state.layer === layer ? "visible" : "none");
    // beyond Italy a pale veil over the base map's land, roads and borders, so Italy stands out; the sea is drawn again over it,
    // so only the land gets lighter. From zoom 8 to 10 it fades out, before the simplified Istat coast could show. The tiler
    // must not simplify it (tolerance 0): at some zooms the simplified outline crossed itself and the veil spilled onto Italy.
    // Only the sea ("ocean") is drawn again: lakes, lagoons and rivers inside Italy keep the bridges and borders drawn over
    // them, and those beyond Italy fade with the land. The copy fades only from zoom 9.6: fading it along with the veil left
    // the open sea a shade paler than the water inside the outline
    if (!state.sat) {
      map.addSource("veil", { type: "geojson", data: VEIL, tolerance: 0 });
      map.addLayer({ id: "veil", type: "fill", source: "veil", maxzoom: 10, paint: { "fill-color": isDark() ? "#2E2924" : "#FFFFFF", "fill-antialias": false,
        "fill-opacity": ["interpolate", ["linear"], ["zoom"], 8, isDark() ? 0.3 : 0.62, 10, 0] } }, before);
      const w = map.getStyle().layers.find((l) => l["source-layer"] === "water" && l.type === "fill");
      if (w) map.addLayer({ ...w, id: "veil-water", maxzoom: 10, filter: ["all", w.filter ?? true, ["==", ["get", "class"], "ocean"]],
        paint: { ...w.paint, "fill-opacity": ["interpolate", ["linear"], ["zoom"], 9.6, 1, 10, 0] } }, before);
    }
    map.addSource("sat", { type: "raster", tiles: [ESRI], tileSize: 256, maxzoom: 18, attribution: tr("Immagini © Esri, Maxar, Earthstar Geographics e la comunità degli utenti GIS", "Imagery © Esri, Maxar, Earthstar Geographics and the GIS User Community") });
    map.addLayer({ id: "sat", type: "raster", source: "sat", layout: { visibility: state.sat ? "visible" : "none" } }, before);
    map.addSource("reg", { type: "geojson", data: GR, attribution: tr("Confini Istat via openpolis (CC BY 4.0)", "Istat boundaries via openpolis (CC BY 4.0)") });
    map.addSource("com", { type: "geojson", data: GC });
    map.addSource("com-pt", { type: "geojson", data: PTS });
    map.addSource("eco-area", { type: "geojson", data: AREAS });

    map.addLayer({ id: "reg-fill", type: "fill", source: "reg", layout: { visibility: vis("regioni") }, paint: { "fill-color": regColor(), "fill-opacity": fade(state.sat ? 0.55 : 0.85) } }, before);
    map.addLayer({ id: "reg-line", type: "line", source: "reg", layout: { visibility: vis("regioni") }, paint: { "line-color": edge(), "line-opacity": lineFade(1), "line-width": ["interpolate", ["linear"], ["zoom"], 5, 0.7, 10, 1.6] } }, before);
    map.addLayer({ id: "com-fill", type: "fill", source: "com", minzoom: 6.5, layout: { visibility: vis("comuni") }, paint: { "fill-color": css("--fondo"), "fill-opacity": ["interpolate", ["linear"], ["zoom"], 6.5, 0, 8, 0.3, 12, 0.06] } }, before);
    map.addLayer({ id: "com-line", type: "line", source: "com", minzoom: 7, layout: { visibility: vis("comuni") }, paint: { "line-color": css("--fondo"), "line-width": ["interpolate", ["linear"], ["zoom"], 7, 0.6, 12, 2] } }, before);
    map.addLayer({ id: "reg-outline", type: "line", source: "reg", layout: { visibility: state.layer === "regioni" ? "none" : "visible" }, paint: { "line-color": state.sat ? "#FFFFFF" : css("--ink"), "line-opacity": lineFade(state.sat ? 0.8 : 0.55), "line-width": ["interpolate", ["linear"], ["zoom"], 5, 0.8, 10, 1.8] } }, before);
    const K = 21 / Math.sqrt(MAXEUR);
    map.addLayer({ id: "com-pt", type: "circle", source: "com-pt", layout: { visibility: vis("comuni"), "circle-sort-key": ["-", 0, ["get", "euro"]] }, paint: {
      "circle-radius": ["interpolate", ["linear"], ["zoom"], 5, ["max", 2.5, ["*", K, ["sqrt", ["get", "euro"]]]], 10, ["max", 5, ["*", K * 1.7, ["sqrt", ["get", "euro"]]]]],
      "circle-color": css("--fondo"),
      "circle-opacity": ["interpolate", ["linear"], ["zoom"], 11, ["case", ["get", "solo_riserva"], 0.15, 0.82], 13.5, ["case", ["get", "solo_riserva"], 0.05, 0.2]],
      "circle-stroke-color": ["case", ["get", "solo_riserva"], css("--fondo"), state.sat ? "#FFFFFF" : css("--paper")],
      "circle-stroke-width": ["case", ["get", "solo_riserva"], 2, 1]
    } });
    // clusters: area for money as in the legend (the sums), how many Comuni inside; from zoom 9 every Comune on its own
    map.addSource("com-cl", { type: "geojson", data: PTS, cluster: true, clusterRadius: 34, clusterMaxZoom: 8,
      clusterProperties: { euro: ["+", ["get", "euro"]], riserva: ["+", ["coalesce", ["get", "euro_riserva"], 0]] } });
    const isCl = ["has", "point_count"];
    map.addLayer({ id: "com-cl-pt", type: "circle", source: "com-cl", filter: ["!", isCl], layout: { visibility: shown("com-cl-pt") ? "visible" : "none", "circle-sort-key": ["-", 0, ["get", "euro"]] },
      paint: map.getLayer("com-pt") ? { ...Object.fromEntries(["circle-radius", "circle-color", "circle-opacity", "circle-stroke-color", "circle-stroke-width"].map((k) => [k, map.getPaintProperty("com-pt", k)])) } : {} });
    map.addLayer({ id: "com-cl", type: "circle", source: "com-cl", filter: isCl, layout: { visibility: shown("com-cl") ? "visible" : "none" }, paint: {
      "circle-radius": ["interpolate", ["linear"], ["zoom"], 5, ["max", 10, ["*", K, ["sqrt", ["get", "euro"]]]], 10, ["max", 13, ["*", K * 1.7, ["sqrt", ["get", "euro"]]]]],
      "circle-color": css("--fondo"), "circle-opacity": 0.9,
      "circle-stroke-color": state.sat ? "#FFFFFF" : css("--ink"), "circle-stroke-width": 1.5
    } });
    // the base map's own upright font (its first labels are in italic), bold if it has one
    const fonts = map.getStyle().layers.flatMap((l) => (l.type === "symbol" && Array.isArray(l.layout?.["text-font"]) ? [l.layout["text-font"]] : []));
    const font = fonts.find((f) => /bold/i.test(f[0])) || fonts.find((f) => /regular/i.test(f[0])) || ["Noto Sans Regular"];
    map.addLayer({ id: "com-cl-n", type: "symbol", source: "com-cl", filter: isCl, layout: { visibility: shown("com-cl-n") ? "visible" : "none",
      "text-field": ["to-string", ["get", "point_count"]], "text-font": font, "text-size": 12.5, "text-allow-overlap": true, "text-ignore-placement": true },
      // a dark figure in both themes: 4.5:1 on the light ochre, 6.6:1 on the dark one
      paint: { "text-color": isDark() ? css("--paper") : css("--ink") } });
    map.addLayer({ id: "reg-hi", type: "line", source: "reg", layout: { visibility: vis("regioni") }, filter: ["==", ["get", "unita"], ""], paint: { "line-color": hiColor(), "line-opacity": lineFade(1), "line-width": 2.2 } });
    map.addLayer({ id: "com-hi", type: "circle", source: "com-pt", layout: { visibility: vis("comuni") }, filter: ["==", ["get", "codice"], ""], paint: {
      "circle-radius": ["interpolate", ["linear"], ["zoom"], 5, ["max", 2.5, ["*", K, ["sqrt", ["get", "euro"]]]], 10, ["max", 5, ["*", K * 1.7, ["sqrt", ["get", "euro"]]]]],
      "circle-color": "rgba(0,0,0,0)", "circle-stroke-color": hiColor(), "circle-stroke-width": 2.5 } });
    // the capitals: a ring as large (in area) as the orders issued, a blue disc inside as large as those carried out, the blue
    // of the documented demolitions; the smaller drawn over the larger. A Comune with a single order carried out still shows a dot
    map.addSource("capo", { type: "geojson", data: GK });
    const KO = 20 / Math.sqrt(MAXORD);
    // zoom may only drive the top-level interpolate: a Comune with no order carried out gets radius 0 at each stop
    const r = (prop, lo, k) => ["max", lo, ["*", k, ["sqrt", ["get", prop]]]];
    const ordR = (prop, lo, hi) => (prop === "eseguite"
      ? ["interpolate", ["linear"], ["zoom"], 5, ["case", [">", ["get", prop], 0], r(prop, lo, KO), 0], 10, ["case", [">", ["get", prop], 0], r(prop, hi, KO * 1.8), 0]]
      : ["interpolate", ["linear"], ["zoom"], 5, r(prop, lo, KO), 10, r(prop, hi, KO * 1.8)]);
    const below = ["-", 0, ["get", "emesse"]];
    map.addLayer({ id: "capo-out", type: "circle", source: "capo", layout: { visibility: shown("capo-out") ? "visible" : "none", "circle-sort-key": below }, paint: {
      "circle-radius": ordR("emesse", 3, 5),
      "circle-color": state.sat ? "#FFFFFF" : css("--ink"), "circle-opacity": state.sat ? 0.3 : 0.1,
      "circle-stroke-color": state.sat ? "#FFFFFF" : css("--ink"), "circle-stroke-width": 1.3
    } });
    map.addLayer({ id: "capo-in", type: "circle", source: "capo", layout: { visibility: shown("capo-in") ? "visible" : "none", "circle-sort-key": below }, paint: {
      "circle-radius": ordR("eseguite", 1.6, 2.2),
      "circle-color": css("--dem"),
      "circle-stroke-color": state.sat ? "#FFFFFF" : css("--paper"), "circle-stroke-width": ["case", [">", ["get", "eseguite"], 0], 1.5, 0]
    } });
    map.addLayer({ id: "capo-hi", type: "circle", source: "capo", layout: { visibility: shown("capo-hi") ? "visible" : "none" }, filter: ["==", ["get", "codice"], ""], paint: {
      "circle-radius": ordR("emesse", 3, 5), "circle-color": "rgba(0,0,0,0)", "circle-stroke-color": hiColor(), "circle-stroke-width": 2.5 } });
    map.addLayer({ id: "eco-hit", type: "fill", source: "eco-area", minzoom: 7.5, layout: { visibility: "none" }, paint: { "fill-color": "#000000", "fill-opacity": 0.001 } });
    map.addLayer({ id: "eco-area", type: "line", source: "eco-area", minzoom: 7.5, layout: { visibility: "none" }, paint: { "line-color": state.sat ? "#FFFFFF" : css("--ink"), "line-width": 1.8, "line-dasharray": [2, 1.6] } });
    // a disc in electric blue (he asked for it on 2026-12-07: the hollow rings got lost on the paper-coloured land), a colour no
    // other layer uses, edged in paper (white on the imagery) so it parts from the signs and its neighbours; a little larger
    // where several demolitions share a place
    map.addSource("dem", { type: "geojson", data: DOCSITES });
    map.addLayer({ id: "dem-pt", type: "circle", source: "dem", layout: { visibility: state.dem ? "visible" : "none" }, paint: {
      "circle-radius": ["interpolate", ["linear"], ["zoom"], 5, ["+", 5, ["*", 1.3, ["sqrt", ["-", ["get", "n"], 1]]]], 10, ["+", 7.5, ["*", 2.2, ["sqrt", ["-", ["get", "n"], 1]]]]],
      "circle-color": css("--dem"),
      "circle-stroke-color": state.sat ? "#FFFFFF" : css("--paper"),
      "circle-stroke-width": ["interpolate", ["linear"], ["zoom"], 5, 1.2, 10, 1.8]
    } });
    applyVis();
    setHi();
  }

  function setLayer(layer) {
    state.layer = layer;
    for (const b of document.querySelectorAll(".tabs button")) {
      const on = b.dataset.layer === layer;
      b.setAttribute("aria-selected", on); b.tabIndex = on ? 0 : -1;
      if (on) $("layer").setAttribute("aria-labelledby", b.id);
    }
    $("map").classList.toggle("eco-off", !onEco());
    applyVis();
    tt.remove();
    if (state.sel && selLayer(state.sel.type) !== layer) closeDetail();
    stopPlay();
    renderLegend();
  }
  const selLayer = (t) => (t === "eco" || t === "dem" ? "ecomostri" : t === "capo" ? "comuni" : t);
  function setYear(y) {
    state.year = y;
    $("year").value = y; $("year-out").value = y; $("year-out").textContent = y;
    if (map.getLayer("reg-fill")) map.setPaintProperty("reg-fill", "fill-color", regColor());
    renderLegend();
    if (state.sel && state.sel.type === "regioni") showRegion(state.sel.id);
  }
  function setSat(on) {
    state.sat = on;
    satBtn.setAttribute("aria-pressed", on);
    $("map").classList.toggle("sat", on);
    // the colours under the imagery change with it, so the layers are rebuilt from the same state
    if (map.getLayer("sat")) {
      for (const id of [...new Set(Object.values(LAYERS).flat()), "sat", "veil", "veil-water"]) if (map.getLayer(id)) map.removeLayer(id);
      for (const s of ["sat", "reg", "com", "com-pt", "com-cl", "capo", "eco-area", "dem", "veil"]) if (map.getSource(s)) map.removeSource(s);
      addLayers();
    }
    if (state.sel && state.sel.type === "eco") showEco(state.sel.id, false, state.sel.zi);
  }

  /* ── hover and click: one handler over the current layer's features, the circles before the polygons ── */
  const tt = new maplibregl.Popup({ className: "tt", closeButton: false, closeOnClick: false, offset: 12, maxWidth: "270px" });
  function pick(point) {
    const ids = PICK[state.layer].filter((id) => map.getLayer(id));
    if (!ids.length) return null;
    const fs = map.queryRenderedFeatures(point, { layers: ids });
    return fs.length ? fs[0] : null;
  }
  // the report counts the orders issued and those carried out; how many are still open it does not say, so no subtraction here
  function capoTip(c) {
    const n = EN ? (c.eseguite === 0 ? `<b>None</b> of the ${fInt(c.emesse)} demolition orders issued was carried out`
      : `<b>${fInt(c.eseguite)}</b> ${c.eseguite === 1 ? "demolition order" : "demolition orders"} carried out of <b>${fInt(c.emesse)}</b> issued, ${f1(c.pct)}%`)
      : c.eseguite === 0 ? `<b>Nessuna</b> delle ${fInt(c.emesse)} ordinanze di demolizione emesse è stata eseguita`
      : `<b>${fInt(c.eseguite)}</b> ${c.eseguite === 1 ? "ordinanza di demolizione eseguita" : "ordinanze di demolizione eseguite"} su <b>${fInt(c.emesse)}</b> emesse, il ${f1(c.pct)}%`;
    return `<b>${esc(c.comune)}</b> (${esc(c.sigla)}) · ${tr("capoluogo", "provincial capital")}<br>${n}<br><span>${tr("Dal 2004 al 2022", "2004 to 2022")}${c.nota ? `. ${esc(c.nota.split(". ")[0])}` : ""}</span>`;
  }
  function tipHTML(p, layer) {
    if (layer === "capo-out") return capoTip(CAPOBY[p.codice]);
    if (layer === "com-cl") {
      const ris = p.riserva > 0 ? tr(`<br>Di cui ${fEur(p.riserva)} con riserva`, `<br>Of which ${fEur(p.riserva)} conditionally`) : "";
      return tr(`<b>${p.point_count} Comuni</b> vicini<br><b>${fEur(p.euro)}</b> assegnati per demolire${ris}<br><span>Clic per avvicinarti</span>`,
        `<b>${p.point_count} comuni</b> close together<br><b>${fEur(p.euro)}</b> assigned for demolitions${ris}<br><span>Click to zoom in</span>`);
    }
    if (state.layer === "regioni") {
      const u = UNIT[p.unita], v = p["y" + state.year];
      const pair = u.regioni.length > 1 ? `<br><span>${tr("Un solo valore per", "One value for")} ${esc(regN(u.nome))}</span>` : "";
      return `<b>${esc(regN(p.regione))}</b> · ${state.year}<br>${v == null ? tr("Nessuna stima", "No estimate") : tr(`<b>${f1(v)}</b> abitazioni abusive ogni 100 autorizzate`, `<b>${f1(v)}</b> illegal homes for every 100 authorised`)}${pair}`;
    }
    const ris = p.solo_riserva ? tr("<br>Assegnati con riserva", "<br>Assigned conditionally") : p.euro_riserva > 0 ? tr(`<br>Di cui ${fEur(p.euro_riserva)} con riserva`, `<br>Of which ${fEur(p.euro_riserva)} conditionally`) : "";
    return tr(`<b>${esc(p.comune)}</b> (${esc(p.sigla)})<br><b>${fEur(p.euro)}</b> assegnati per demolire<br>${p.interventi} ${p.interventi === 1 ? "intervento" : "interventi"}${ris}`,
      `<b>${esc(p.comune)}</b> (${esc(p.sigla)})<br><b>${fEur(p.euro)}</b> assigned for demolitions<br>${p.interventi} ${p.interventi === 1 ? "project" : "projects"}${ris}`);
  }
  const keyOf = (p) => (state.layer === "regioni" ? p.unita : p.codice);
  function setHi() {
    const s = state.sel, L = state.layer;
    const sel = s && (s.type === L || (s.type === "capo" && L === "comuni")) ? s.id : null;
    const id = state.hover || sel || "";
    if (map.getLayer("reg-hi")) map.setFilter("reg-hi", ["==", ["get", "unita"], L === "regioni" ? id : ""]);
    if (map.getLayer("com-hi")) map.setFilter("com-hi", ["==", ["get", "codice"], L === "comuni" && state.com === "fondo" ? id : ""]);
    if (map.getLayer("capo-hi")) map.setFilter("capo-hi", ["==", ["get", "codice"], L === "comuni" && state.com === "ordinanze" ? id : ""]);
  }
  const pickEco = (point) => {
    if (!onEco() || !map.getLayer("eco-hit")) return null;
    const fs = map.queryRenderedFeatures(point, { layers: ["eco-hit"] });
    if (!fs.length) return null;
    const ec = fs[0].properties, c = CASI.find((x) => x.id === ec.id);
    // already framed: a click inside the circle should not fly back to where the map already is
    const cam = map.cameraForBounds(frameOf(c, ec.zi), { padding: pad() });
    return { ...ec, c, close: !!cam && map.getZoom() >= cam.zoom - 0.3 };
  };
  const pickDem = (point) => {
    if (!onEco() || !state.dem || !map.getLayer("dem-pt")) return null;
    const fs = map.queryRenderedFeatures(point, { layers: ["dem-pt"] });
    return fs.length ? fs[0] : null;
  };
  const demWhen = (p) => (p.data_evento ? fDate(p.data) : tr(`comunicato del ${fDate(p.data)}`, `press release, ${fDate(p.data)}`));
  map.on("mousemove", (e) => {
    if (e.originalEvent.target.closest && e.originalEvent.target.closest(".eco-mk")) return;
    const dm = pickDem(e.point);
    if (dm) {
      const ps = dm.properties.ids.split(" ").map((id) => DOCBY[id]), p = ps[0];
      if (state.hover) { state.hover = null; setHi(); }
      map.getCanvas().style.cursor = "pointer";
      tt.setLngLat(e.lngLat).setHTML(ps.length === 1
        ? `<b>${esc(p.comune)}</b> (${esc(p.provincia)})${p.localita ? ` · ${esc(p.localita)}` : ""}<br>${esc(p.tipo)}<br><span>${esc(demWhen(p))}</span>`
        : `<b>${esc(p.comune)}</b> (${esc(p.provincia)})<br>${ps.length} ${tr("demolizioni documentate", "documented demolitions")}<br><span>${esc(ps[0].data.slice(0, 4))}–${esc(ps[ps.length - 1].data.slice(0, 4))}</span>`).addTo(map);
      return;
    }
    const ec = pickEco(e.point);
    if (ec) {
      const c = ec.c;
      if (state.hover) { state.hover = null; setHi(); }
      if (ec.close) { tt.remove(); map.getCanvas().style.cursor = ""; return; }
      map.getCanvas().style.cursor = "pointer";
      tt.setLngLat(e.lngLat).setHTML(`<b>${esc(c.nome)}</b>${c.zone.length > 1 ? ` · ${esc(ec.nome)}` : ""}<br><span>${tr("Clic per avvicinarti", "Click to zoom in")}</span>`).addTo(map);
      return;
    }
    const f = pick(e.point);
    if (!f) { if (state.hover) { state.hover = null; setHi(); } tt.remove(); map.getCanvas().style.cursor = ""; return; }
    const p = f.properties;
    map.getCanvas().style.cursor = "pointer";
    tt.setLngLat(e.lngLat).setHTML(tipHTML(p, f.layer.id)).addTo(map);
    const k = f.layer.id === "com-cl" ? null : keyOf(p);
    if (k !== state.hover) { state.hover = k; setHi(); }
  });
  map.getCanvas().addEventListener("mouseleave", () => { tt.remove(); state.hover = null; setHi(); });
  map.on("click", (e) => {
    const dm = pickDem(e.point);
    if (dm) { tt.remove(); showDem(dm.properties.ids.split(" "), dm.geometry.coordinates); return; }
    const ec = pickEco(e.point);
    if (ec) {
      tt.remove();
      if (!(ec.close && state.sel && state.sel.type === "eco" && state.sel.id === ec.id)) showEco(ec.id, !ec.close, ec.zi);
      return;
    }
    const f = pick(e.point);
    if (!f) return;
    const p = f.properties;
    if (f.layer.id === "com-cl") {
      tt.remove();
      map.getSource("com-cl").getClusterExpansionZoom(p.cluster_id)
        .then((z) => map.easeTo({ center: f.geometry.coordinates, zoom: z + 0.2, duration: reduce.matches ? 0 : 700 }))
        .catch(() => {});
      return;
    }
    if (state.layer === "regioni") showRegion(p.unita);
    else if (f.layer.id === "capo-out") showCapo(p.codice);
    else if (state.layer === "comuni") showComune(p.codice);
  });

  /* ── the detail card ── */
  const det = $("detail"), body = $("detail-body");
  function openDetail(sel, html) {
    state.sel = sel;
    body.innerHTML = html;
    det.hidden = false;
    document.querySelector(".app").classList.add("has-detail");
    if (phone.matches) { foldPanel(true); det.scrollTop = 0; }
    setHi(); markEco();
  }
  function closeDetail() {
    state.sel = null;
    det.hidden = true;
    document.querySelector(".app").classList.remove("has-detail");
    setHi(); markEco();
  }
  $("detail-close").addEventListener("click", closeDetail);
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !det.hidden && !$("fonti").open) closeDetail(); });

  function showRegion(unit) {
    const u = UNIT[unit], i = YEARS.indexOf(state.year), v = u.valori[i];
    const pair = u.regioni.length > 1;
    openDetail({ type: "regioni", id: unit }, `
      <p class="d-kicker">${tr("Regione · stima Istat", "Region · Istat estimate")}</p>
      <h2 id="detail-ttl" tabindex="-1">${esc(regN(u.nome))}</h2>
      ${pair ? `<p class="d-place">${tr("L'Istat dà un solo valore per", "Istat gives a single value for")} ${esc(regN(u.regioni.map((r) => r.split("/")[0]).join(" e ")))}</p>` : ""}
      <p class="d-big">${f1(v)}<small>${tr(`abitazioni abusive costruite nel ${state.year} ogni 100 autorizzate dai Comuni. In Italia: ${f1(IT[i])}`, `illegal homes built in ${state.year} for every 100 authorised by the comuni. In Italy: ${f1(IT[i])}`)}</small></p>
      <div class="spark-key"><span><i></i>${esc(regN(u.nome))}</span><span><i class="it"></i>${tr("Italia", "Italy")}</span></div>
      <div class="spark" id="spark"></div>
      <p class="d-note" id="spark-read">${tr("Passa sulla linea per leggere un anno; un clic lo porta sulla carta.", "Move along the line to read a year; a click puts it on the map.")}</p>
      <p class="d-note">${tr(`Fonte: Istat, Rapporto Bes 2024 (stima Cresme), indicatore 09PAE003. Il ${LASTY} è provvisorio.`, `Source: Istat, Bes Report 2024 (Cresme estimate), indicator 09PAE003. The ${LASTY} figure is provisional.`)} <button type="button" class="linklike" data-open-fonti>${tr("Come leggere l'indice", "How to read the index")}</button></p>`);
    drawSpark(u);
  }
  function drawSpark(u) {
    const el = $("spark"), W = el.clientWidth || 320, H = 150, m = { t: 10, r: 46, b: 22, l: 30 };
    const max = Math.max(...u.valori.filter((v) => v != null), ...IT.filter((v) => v != null));
    const top = Math.ceil(max / 10) * 10 || 10;
    const x = (i) => m.l + (i / (YEARS.length - 1)) * (W - m.l - m.r), y = (v) => m.t + (1 - v / top) * (H - m.t - m.b);
    const line = (vals) => vals.map((v, i) => (v == null ? null : `${x(i).toFixed(1)},${y(v).toFixed(1)}`)).filter(Boolean).map((p, k) => (k ? "L" : "M") + p).join("");
    const ticks = [0, top / 2, top];
    const i = YEARS.indexOf(state.year);
    const last = YEARS.length - 1;
    const ly = [y(u.valori[last]), y(IT[last])];
    if (Math.abs(ly[0] - ly[1]) < 13) { const mid = (ly[0] + ly[1]) / 2, s = ly[0] < ly[1] ? -1 : 1; ly[0] = mid + s * 6.5; ly[1] = mid - s * 6.5; }
    el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(regN(u.nome))}: ${tr(`da ${f1(u.valori[0])} nel ${FIRSTY} a ${f1(u.valori[last])} nel ${LASTY}; Italia da ${f1(IT[0])} a ${f1(IT[last])}`, `from ${f1(u.valori[0])} in ${FIRSTY} to ${f1(u.valori[last])} in ${LASTY}; Italy from ${f1(IT[0])} to ${f1(IT[last])}`)}">
      ${ticks.map((t) => `<line class="grid" x1="${m.l}" x2="${W - m.r}" y1="${y(t)}" y2="${y(t)}"/><text class="ax" x="${m.l - 6}" y="${y(t) + 4}" text-anchor="end">${fT(t)}</text>`).join("")}
      <text class="ax" x="${x(0)}" y="${H - 5}">${FIRSTY}</text><text class="ax" x="${x(last)}" y="${H - 5}" text-anchor="end">${LASTY}</text>
      <line class="yr" id="sp-yr" x1="${x(i)}" x2="${x(i)}" y1="${m.t}" y2="${H - m.b}"/>
      <path class="l-it" d="${line(IT)}"/><path class="l-u" d="${line(u.valori)}"/>
      <circle class="dot-it" id="sp-dit" r="3.5" cx="${x(i)}" cy="${y(IT[i])}"/><circle class="dot-u" id="sp-du" r="4" cx="${x(i)}" cy="${y(u.valori[i])}"/>
      <text class="lab" x="${x(last) + 6}" y="${ly[0] + 4}">${f1(u.valori[last])}</text><text class="lab" x="${x(last) + 6}" y="${ly[1] + 4}">${f1(IT[last])}</text>
      <rect class="hit" x="${m.l}" y="0" width="${W - m.l - m.r}" height="${H}"/></svg>`;
    const svg = el.querySelector("svg"), hit = el.querySelector(".hit");
    const at = (ev) => { const r = svg.getBoundingClientRect(); const px = (ev.clientX - r.left) * (W / r.width); return Math.max(0, Math.min(last, Math.round(((px - m.l) / (W - m.l - m.r)) * last))); };
    const show = (k) => {
      el.querySelector("#sp-yr").setAttribute("x1", x(k)); el.querySelector("#sp-yr").setAttribute("x2", x(k));
      el.querySelector("#sp-du").setAttribute("cx", x(k)); el.querySelector("#sp-du").setAttribute("cy", u.valori[k] == null ? -99 : y(u.valori[k]));
      el.querySelector("#sp-dit").setAttribute("cx", x(k)); el.querySelector("#sp-dit").setAttribute("cy", y(IT[k]));
      $("spark-read").innerHTML = `<b>${YEARS[k]}</b>: ${esc(regN(u.nome))} ${f1(u.valori[k])}, ${tr("Italia", "Italy")} ${f1(IT[k])}`;
    };
    hit.addEventListener("pointermove", (ev) => show(at(ev)));
    hit.addEventListener("pointerleave", () => show(YEARS.indexOf(state.year)));
    hit.addEventListener("click", (ev) => setYear(YEARS[at(ev)]));
  }

  function showComune(code) {
    const f = GC.features.find((g) => g.properties.codice === code);
    if (!f) return;
    const p = f.properties, rows = BYCOM[code] || [], cp = CAPOBY[code];
    openDetail({ type: "comuni", id: code }, `
      <p class="d-kicker">${tr("Comune · fondo per le demolizioni", "Comune · demolition fund")}</p>
      <h2 id="detail-ttl" tabindex="-1">${esc(p.comune)}</h2>
      <p class="d-place">${esc(p.sigla)}, ${esc(regN(p.regione))}</p>
      <p class="d-big">${fEur(p.euro)}<small>${tr(`assegnati dal ministero delle Infrastrutture per demolire opere abusive, con i decreti dal ${FONDO_ANNI[0]} al ${FONDO_ANNI[FONDO_ANNI.length - 1]}. Sono contributi, non demolizioni eseguite.`,
        `assigned by the Ministry of Infrastructure to demolish illegal buildings, in its decrees from ${FONDO_ANNI[0]} to ${FONDO_ANNI[FONDO_ANNI.length - 1]}. These are contributions, not demolitions carried out.`)}</small></p>
      <dl class="d-rows">
        <dt>${tr("Interventi finanziati", "Projects funded")}</dt><dd>${p.interventi}</dd>
        <dt>${tr("Volume da demolire", "Volume to demolish")}</dt><dd>${fInt(p.mc)} m³</dd>
        ${p.euro_riserva > 0 ? `<dt>${tr("Assegnati con riserva", "Assigned conditionally")}</dt><dd>${fEur(p.euro_riserva)}</dd>` : ""}
        ${cp ? `<dt>${tr("Ordinanze di demolizione eseguite, 2004–2022 (Legambiente)", "Demolition orders carried out, 2004–2022 (Legambiente)")}</dt><dd><button type="button" class="linklike" data-com-go="ordinanze">${fInt(cp.eseguite)} ${tr("su", "of")} ${fInt(cp.emesse)}</button></dd>` : ""}
      </dl>
      <h3 class="d-h">${tr("Gli interventi, decreto per decreto", "The projects, decree by decree")}</h3>
      <table class="d-table"><thead><tr><th scope="col">${tr("Decreto", "Decree")}</th><th scope="col">m³</th><th scope="col">${tr("Euro", "Euros")}</th></tr></thead><tbody>
      ${rows.map((r) => `<tr${r.con_riserva ? ' class="ris"' : ""}><td><a href="${esc(r.fonte)}">${esc(r.decreto)}</a>${r.elenco !== "unico" ? `, ${tr("elenco", "list")} ${esc(r.elenco.split(" ")[0])}` : ""}${r.con_riserva ? tr(" (con riserva)", " (conditional)") : ""}</td><td>${fInt(+r.volumetria_mc)}</td><td>${fInt(+r.contributo_euro)}</td></tr>`).join("")}
      </tbody></table>
      ${p.euro_riserva > 0 ? `<p class="d-note">${tr("«Con riserva»: l'elenco B del decreto 537/2021 assegna i contributi in attesa di verifiche.", "“Conditionally”: list B of decree 537/2021 assigns the contributions pending checks.")}</p>` : ""}
      <p class="d-note">${tr("Fonte: decreti del ministero delle Infrastrutture e dei trasporti, allegati con gli elenchi dei Comuni.", "Source: decrees of the Ministry of Infrastructure and Transport, with the lists of comuni attached.")} <button type="button" class="linklike" data-open-fonti>${tr("Fonti", "Sources")}</button></p>`);
  }

  // a capital's card: the orders issued and carried out, what became of the others where the report counts it, its own words
  const ordRow = (n, v) => (n == null ? tr("casella vuota", "blank in the table") : `${fInt(n)} · ${f1(v)}%`);
  const TEMA = EN ? { eseguite: "on the orders carried out", provincia: "on the orders carried out in the province", trascritti: "on the properties acquired", prefetto: "on the files sent to the prefect" }
    : { eseguite: "sulle ordinanze eseguite", provincia: "sulle ordinanze eseguite nella provincia", trascritti: "sugli immobili trascritti", prefetto: "sulle pratiche al prefetto" };
  function showCapo(code) {
    const c = CAPOBY[code];
    if (!c) return;
    const fp = FUNDBY[code];
    const big = c.eseguite === 0 ? `<p class="d-big">0<small>${tr(`ordinanze di demolizione eseguite delle ${fInt(c.emesse)} emesse dal Comune dal 2004 al 2022.`, `demolition orders carried out of the ${fInt(c.emesse)} the comune issued from 2004 to 2022.`)}</small></p>`
      : `<p class="d-big">${f1(c.pct)}%<small>${tr(`delle ordinanze di demolizione emesse dal Comune dal 2004 al 2022 è stato eseguito: ${fInt(c.eseguite)} su ${fInt(c.emesse)}.`, `of the demolition orders the comune issued from 2004 to 2022 were carried out: ${fInt(c.eseguite)} of ${fInt(c.emesse)}.`)}</small></p>`;
    openDetail({ type: "capo", id: code }, `
      <p class="d-kicker">${tr("Comune capoluogo · indagine Legambiente", "Provincial capital · Legambiente survey")}</p>
      <h2 id="detail-ttl" tabindex="-1">${esc(c.comune)}</h2>
      <p class="d-place">${esc(c.sigla)}, ${esc(regN(c.regione))}</p>
      ${big}
      <div class="dem-bar" role="img" aria-label="${tr(`${fInt(c.eseguite)} ordinanze eseguite su ${fInt(c.emesse)} emesse`, `${fInt(c.eseguite)} orders carried out of ${fInt(c.emesse)} issued`)}"><i class="ese" style="width:${Math.min(100, (100 * c.eseguite) / c.emesse).toFixed(1)}%"></i><i class="rest"></i></div>
      <dl class="d-rows">
        <dt>${tr("Ordinanze di demolizione emesse", "Demolition orders issued")}</dt><dd>${fInt(c.emesse)}</dd>
        <dt>${tr("Ordinanze eseguite", "Orders carried out")}</dt><dd>${ordRow(c.eseguite, c.pct)}</dd>
        <dt>${tr("Immobili trascritti al patrimonio del Comune", "Properties acquired by the comune")}</dt><dd>${ordRow(c.trascritti, c.pct_tr)}</dd>
        <dt>${tr("Pratiche trasmesse al prefetto, 2020–2022", "Files sent to the prefect, 2020–2022")}</dt><dd>${ordRow(c.pratiche, c.pct_pr)}</dd>
        <dt>${tr("Abitanti, come nel rapporto", "Residents, as in the report")}</dt><dd>${fInt(c.popolazione)}${c.nota ? "*" : ""}</dd>
        ${fp ? `<dt>${tr("Fondo del ministero per demolire", "Ministry fund for demolitions")}</dt><dd><button type="button" class="linklike" data-com-go="fondo">${fEur(fp.euro)}</button></dd>` : ""}
      </dl>
      <p class="d-note">${tr("Trascritti e pratiche sono in percentuale delle ordinanze emesse, come li calcola il rapporto. Quante delle ordinanze non eseguite siano ancora aperte il rapporto non lo dice.",
        "Properties acquired and files sent are percentages of the orders issued, as the report calculates them. How many of the orders not carried out are still open, the report does not say.")}</p>
      ${c.nota ? `<p class="d-note">* ${esc(c.nota)}.</p>` : ""}
      <h3 class="d-h">${tr("Cosa scrive il rapporto", "What the report says")}</h3>
      ${c.citazioni.length ? c.citazioni.map((q) => `
        ${quote(q.testo, q.en)}
        <p class="d-from">Abbatti l'abuso 2023, p. ${q.pagina} · ${TEMA[q.tema]}</p>`).join("")
        : `<p class="d-note">${tr(`Il testo del rapporto non nomina ${esc(c.comune)}: le sue cifre sono solo nelle tabelle.`, `The text of the report does not name ${esc(c.comune)}: its figures are only in the tables.`)}</p>`}
      <p class="d-note">${tr(`Fonte: Legambiente, Abbatti l'abuso 2023 (pagine ${esc(c.pagine.replace(/, (\d+)$/, " e $1"))}), su dati forniti dal Comune. Monitoraggio civico, non un censimento: sono i numeri che il Comune ha dato a Legambiente. Il cerchio sta nel Comune, non in un luogo preciso.`,
        `Source: Legambiente, Abbatti l'abuso 2023 (pages ${esc(c.pagine.replace(/, (\d+)$/, " and $1"))}), from data supplied by the comune. Civic monitoring, not a census: these are the figures the comune gave Legambiente. The circle marks the comune, not a precise place.`)} <button type="button" class="linklike" data-open-fonti>${tr("Fonti", "Sources")}</button></p>`);
  }
  body.addEventListener("click", (e) => { const b = e.target.closest("[data-com-go]"); if (b) setCom(b.dataset.comGo); });

  /* ── the ecomostri: markers, key, list, card ── */
  // the warning triangle of a road sign (chosen 2026-12-06): outline = demolished; filled from the base to half its area =
  // demolition started (the part still standing); full = appeals pending
  const TRI = "M8 1.6 15 14.2H1Z";
  const SHAPE = {
    abbattuto: `<path class="mk-shape" d="${TRI}"/>`,
    "in corso": `<path class="mk-fill" d="M3.05 10.5H12.95L15 14.2H1Z"/><path class="mk-shape" d="${TRI}"/>`,
    // l'ordine di demolire confermato da un giudice, senza notizia che sia stato eseguito: il triangolo pieno, segnato da una croce
    ordinata: `<path class="mk-shape mk-fill" d="${TRI}"/><path class="mk-cut" d="M6.2 8.6 9.8 12.2M9.8 8.6 6.2 12.2"/>`,
    "in giudizio": `<path class="mk-shape mk-fill" d="${TRI}"/>`
  };
  const shape = (s, cls = "") => `<svg viewBox="0 0 16 16" class="${cls}" aria-hidden="true">${SHAPE[s] || SHAPE["in giudizio"]}</svg>`;
  const KEY = Object.entries(E.stati).filter(([k]) => CASI.some((c) => c.stato === k)).map(([k, v]) => `<li>${shape(k)}${esc(v)}</li>`).join("");
  $("eco-list").innerHTML = CASI.map((c) => `<li><button type="button" data-eco="${esc(c.id)}">${shape(c.stato)}<span class="nm">${esc(c.nome)}</span><span class="pl">${esc(c.comune)} (${esc(c.provincia)}) · ${esc(c.etichetta)}</span></button></li>`).join("");
  $("eco-list").addEventListener("click", (e) => { const b = e.target.closest("[data-eco]"); if (b) showEco(b.dataset.eco, true); });
  // the search box filters the list (name, Comune, province and region, places, status), without accents and in any order of words;
  // Enter opens the first case left, Esc empties the box. The map is left as it is
  const fold = (t) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  // province code → "provincia:regione", from the Istat names in data/mappa_province.geojson, so that "Roma" also finds Ardea (RM)
  const PROV = Object.fromEntries("AG:Agrigento:Sicilia|AL:Alessandria:Piemonte|AN:Ancona:Marche|AO:Valle d'Aosta/Vallée d'Aoste:Valle d'Aosta/Vallée d'Aoste|AP:Ascoli Piceno:Marche|AQ:L'Aquila:Abruzzo|AR:Arezzo:Toscana|AT:Asti:Piemonte|AV:Avellino:Campania|BA:Bari:Puglia|BG:Bergamo:Lombardia|BI:Biella:Piemonte|BL:Belluno:Veneto|BN:Benevento:Campania|BO:Bologna:Emilia-Romagna|BR:Brindisi:Puglia|BS:Brescia:Lombardia|BT:Barletta-Andria-Trani:Puglia|BZ:Bolzano/Bozen:Trentino-Alto Adige/Südtirol|CA:Cagliari:Sardegna|CB:Campobasso:Molise|CE:Caserta:Campania|CH:Chieti:Abruzzo|CI:Sulcis Iglesiente:Sardegna|CL:Caltanissetta:Sicilia|CN:Cuneo:Piemonte|CO:Como:Lombardia|CR:Cremona:Lombardia|CS:Cosenza:Calabria|CT:Catania:Sicilia|CZ:Catanzaro:Calabria|EN:Enna:Sicilia|FC:Forlì-Cesena:Emilia-Romagna|FE:Ferrara:Emilia-Romagna|FG:Foggia:Puglia|FI:Firenze:Toscana|FM:Fermo:Marche|FR:Frosinone:Lazio|GE:Genova:Liguria|GO:Gorizia:Friuli-Venezia Giulia|GR:Grosseto:Toscana|IM:Imperia:Liguria|IS:Isernia:Molise|KR:Crotone:Calabria|LC:Lecco:Lombardia|LE:Lecce:Puglia|LI:Livorno:Toscana|LO:Lodi:Lombardia|LT:Latina:Lazio|LU:Lucca:Toscana|MB:Monza e della Brianza:Lombardia|MC:Macerata:Marche|ME:Messina:Sicilia|MI:Milano:Lombardia|MN:Mantova:Lombardia|MO:Modena:Emilia-Romagna|MS:Massa-Carrara:Toscana|MT:Matera:Basilicata|NA:Napoli:Campania|NO:Novara:Piemonte|NU:Nuoro:Sardegna|OG:Ogliastra:Sardegna|OR:Oristano:Sardegna|OT:Gallura Nord-Est Sardegna:Sardegna|PA:Palermo:Sicilia|PC:Piacenza:Emilia-Romagna|PD:Padova:Veneto|PE:Pescara:Abruzzo|PG:Perugia:Umbria|PI:Pisa:Toscana|PN:Pordenone:Friuli-Venezia Giulia|PO:Prato:Toscana|PR:Parma:Emilia-Romagna|PT:Pistoia:Toscana|PU:Pesaro e Urbino:Marche|PV:Pavia:Lombardia|PZ:Potenza:Basilicata|RA:Ravenna:Emilia-Romagna|RC:Reggio Calabria:Calabria|RE:Reggio nell'Emilia:Emilia-Romagna|RG:Ragusa:Sicilia|RI:Rieti:Lazio|RM:Roma:Lazio|RN:Rimini:Emilia-Romagna|RO:Rovigo:Veneto|SA:Salerno:Campania|SI:Siena:Toscana|SO:Sondrio:Lombardia|SP:La Spezia:Liguria|SR:Siracusa:Sicilia|SS:Sassari:Sardegna|SV:Savona:Liguria|TA:Taranto:Puglia|TE:Teramo:Abruzzo|TN:Trento:Trentino-Alto Adige/Südtirol|TO:Torino:Piemonte|TP:Trapani:Sicilia|TR:Terni:Umbria|TS:Trieste:Friuli-Venezia Giulia|TV:Treviso:Veneto|UD:Udine:Friuli-Venezia Giulia|VA:Varese:Lombardia|VB:Verbano-Cusio-Ossola:Piemonte|VC:Vercelli:Piemonte|VE:Venezia:Veneto|VI:Vicenza:Veneto|VR:Verona:Veneto|VS:Medio Campidano:Sardegna|VT:Viterbo:Lazio|VV:Vibo Valentia:Calabria".split("|").map((r) => { const [s, ...n] = r.split(":"); return [s, n]; }));
  // on the English page the Italian names are found too, and the regions by their English names
  const HAY = Object.fromEntries(CASI.map((c) => { const pr = PROV[c.provincia] || []; return [c.id, fold([c.nome, c.comune, c.provincia, ...pr, ...(EN ? [regN(pr[1] || ""), c.it.nome, ...c.it.zone] : []), c.etichetta, E.stati[c.stato] || "", ...c.zone.map((z) => z.nome)].join(" "))]; }));
  const q = $("eco-q");
  function filterEco() {
    const ws = fold(q.value).split(/\s+/).filter(Boolean);
    let n = 0;
    for (const li of $("eco-list").children) {
      const ok = ws.every((w) => HAY[li.firstElementChild.dataset.eco].includes(w));
      li.hidden = !ok; n += ok;
    }
    $("eco-n").hidden = !ws.length;
    $("eco-n").textContent = !ws.length ? "" : n ? `${n} ${tr("su", "of")} ${CASI.length}` : tr("Nessun ecomostro corrisponde alla ricerca", "No eyesore matches the search");
  }
  // on a phone the list is in the folded part of the panel: typing opens it, so the matches show under the box
  q.addEventListener("input", () => { filterEco(); if (q.value && phone.matches && !$("panel").classList.contains("open")) foldPanel(false); });
  q.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      const b = $("eco-list").querySelector("li:not([hidden]) [data-eco]");
      if (b) { e.preventDefault(); showEco(b.dataset.eco, true); }
    } else if (e.key === "Escape" && q.value) { e.preventDefault(); e.stopPropagation(); q.value = ""; filterEco(); }
  });
  const MK = {};
  for (const c of CASI) {
    const el = document.createElement("button");
    el.type = "button"; el.className = c.zone.length > 1 ? "eco-mk multi" : c.zone.every((z) => z.comune) ? "eco-mk at-comune" : "eco-mk"; el.dataset.eco = c.id;
    el.setAttribute("aria-label", `${c.nome}, ${c.comune}: ${c.etichetta}`); el.setAttribute("aria-pressed", "false");
    el.innerHTML = `<svg viewBox="0 0 16 16" aria-hidden="true"><path class="ring" d="M8 -3.4 19.4 17H-3.4Z"/>${SHAPE[c.stato] || SHAPE["in giudizio"]}</svg><span class="lbl">${esc(c.nome)}</span>`;
    el.addEventListener("click", (e) => { e.stopPropagation(); showEco(c.id, true); });
    el.addEventListener("mouseenter", () => { tt.remove(); });
    MK[c.id] = { el, c, m: new maplibregl.Marker({ element: el }).setLngLat([c.lon, c.lat]).addTo(map), tags: [] };
    el.setAttribute("aria-label", `${c.nome}, ${c.comune}: ${c.etichetta}`);   // MapLibre's Marker writes "Map marker" over it
    // close in, the sign leaves the centre: a tag on the top of each circle names it
    c.zone.forEach((z, zi) => {
      if (z.comune) return;   // no circle, no tag: the sign itself stays in view
      const t = document.createElement("button");
      t.type = "button"; t.className = c.zone.length > 1 ? "eco-tag multi" : "eco-tag"; t.dataset.eco = c.id;
      t.innerHTML = `${shape(c.stato)}<span>${esc(c.zone.length > 1 ? z.nome : c.nome)}</span>`;
      t.setAttribute("aria-label", `${c.nome}, ${z.nome}`);
      t.addEventListener("click", (e) => { e.stopPropagation(); showEco(c.id, true, zi); });
      MK[c.id].tags.push(new maplibregl.Marker({ element: t, anchor: "bottom", offset: [0, -2] }).setLngLat(northOf(z)).addTo(map));
      t.setAttribute("aria-label", `${c.nome}, ${z.nome}`);
    });
  }
  const zoomMarks = () => {
    const z = map.getZoom();
    $("map").classList.toggle("show-labels", z >= 8);
    $("map").classList.toggle("near", z > 12);
    // a case with more than one locality has its sign at their mean, a place no source names: once the circles show, the tags name them instead
    $("map").classList.toggle("mid", z >= 10);
  };
  map.on("zoom", zoomMarks); map.once("load", zoomMarks);
  function markEco() {
    const id = state.sel && state.sel.type === "eco" ? state.sel.id : null;
    for (const k in MK) { MK[k].el.setAttribute("aria-pressed", k === id); for (const t of MK[k].tags) t.getElement().setAttribute("aria-pressed", k === id); }
    for (const b of document.querySelectorAll("#eco-list [data-eco]")) b.setAttribute("aria-current", b.dataset.eco === id);
  }
  if (DOCF.length) {
    const ys = DOCF.map((q) => +q.data.slice(0, 4)), inEco = DOCF.filter((q) => q.ecomostro).length;
    $("dem-what").innerHTML = `<svg viewBox="0 0 16 16" aria-hidden="true"><circle class="dem-ring" cx="8" cy="8" r="6"/></svg>${tr(`${DOCF.length} demolizioni di edifici abusivi, eseguite o avviate, dal ${Math.min(...ys)} al ${Math.max(...ys)}, raccontate dal ministero dell'Interno e dalle prefetture${inEco ? `; ${inEco} sono negli ecomostri e stanno nelle loro schede` : ""}. Sono i casi documentati, non tutte le demolizioni.`,
      `${DOCF.length} demolitions of illegal buildings, carried out or begun, from ${Math.min(...ys)} to ${Math.max(...ys)}, reported by the Ministry of the Interior and the prefectures${inEco ? `; ${inEco} are in the eyesores and listed in their cards` : ""}. These are the documented cases, not all demolitions.`)} <button type="button" data-open-fonti>${tr("Fonti", "Sources")}</button>`;
  }
  $("dem-on").addEventListener("change", (e) => {
    state.dem = e.target.checked;
    applyVis();
    if (!state.dem && state.sel && state.sel.type === "dem") closeDetail();
  });

  function showDem(ids, at) {
    const ps = ids.map((id) => DOCBY[id]), p = ps[0];
    const many = ps.length > 1;
    const where = ps.every((q) => q.precisione === "localita")
      ? tr(`Il punto è «${esc(p.luogo)}» in OpenStreetMap, trovato cercando la località nominata dalla fonte: segna il luogo, non l'edificio.`, `The point is “${esc(p.luogo)}” in OpenStreetMap, found by searching for the place the source names: it marks the place, not the building.`)
      : tr("La fonte non nomina una località che OpenStreetMap ritrovi nel Comune: il punto è il Comune, non il luogo della demolizione.", "The source names no place that OpenStreetMap can find in the comune: the point is the comune, not where the demolition happened.");
    openDetail({ type: "dem", id: ids.join(" ") }, `
      <p class="d-kicker">${many ? `${ps.length} ${tr("demolizioni documentate", "documented demolitions")}` : tr("Demolizione documentata", "Documented demolition")}</p>
      <h2 id="detail-ttl" tabindex="-1">${esc(p.comune)}</h2>
      <p class="d-place">${esc(p.provincia)}, ${esc(regN(p.regione))}</p>
      ${ps.map((q) => `<div class="dem-ep">
        <p class="d-badge"><svg viewBox="0 0 16 16" aria-hidden="true"><circle class="dem-ring" cx="8" cy="8" r="6"/></svg>${esc(demWhen(q))}${q.stato === "avviata" ? tr(" · lavori avviati", " · work begun") : ""}</p>
        <p class="d-text">${esc(q.tipo)}${q.edifici ? ` · ${bld(q.edifici)}` : ""}${q.localita ? ` · ${esc(q.localita)}` : ""}</p>
        ${quote(q.citazione, q.citazione_en)}
        <p class="d-from"><a href="${esc(q.url)}" target="_blank" rel="noopener">${esc(q.fonte)}</a>${q.altre.map((u, i) => ` · <a href="${esc(u)}" target="_blank" rel="noopener">${tr("altra fonte", "other source")}${q.altre.length > 1 ? ` ${i + 1}` : ""}</a>`).join("")}</p>
      </div>`).join("")}
      <p class="d-note">${where}</p>
      <p class="d-note">${tr("Dai comunicati del ministero dell'Interno e delle prefetture: sono le demolizioni documentate, non tutte quelle eseguite.", "From the press releases of the Ministry of the Interior and the prefectures: these are the documented demolitions, not all those carried out.")} <button type="button" class="linklike" data-open-fonti>${tr("Fonti", "Sources")}</button></p>`);
    if (at) {
      const z = ps.every((q) => q.precisione === "localita") ? 15 : 12;
      if (map.getZoom() < z - 0.5) map.flyTo({ center: at, zoom: z, padding: pad(), duration: reduce.matches ? 0 : 1800, essential: true });
    }
    $("detail-ttl").focus({ preventScroll: true });
  }
  const bld = (n) => `${n} ${n === 1 ? tr("edificio", "building") : tr("edifici", "buildings")}`;
  function demList(c) {
    const ps = DOCF.filter((q) => q.ecomostro === c.id);
    if (!ps.length) return "";
    return `<h3 class="d-h">${tr("Demolizioni documentate", "Documented demolitions")}</h3>
      <ul class="d-dem">${ps.map((q) => `<li><b>${esc(demWhen(q))}</b>${q.stato === "avviata" ? tr(" · lavori avviati", " · work begun") : ""} · ${esc(q.tipo)}${q.edifici ? `, ${bld(q.edifici)}` : ""}. <a href="${esc(q.url)}" target="_blank" rel="noopener">${esc(q.fonte)}</a></li>`).join("")}</ul>`;
  }
  function flyToCase(c, zi) {
    const p = pad();
    map.fitBounds(frameOf(c, zi), { padding: { ...p, top: p.top + 30 }, maxZoom: 17.5, duration: reduce.matches ? 0 : 2200, essential: true });
  }
  // the satellite frames the complex itself, from an OpenStreetMap object tied to it (check_ecomostri.py checks it):
  // only the cases that have one get the button; where the sources name a locality, or many houses, the imagery could not say which building
  function flySat(c) {
    const b = c.satellite.inquadra, p = pad();
    map.fitBounds([[b[0], b[1]], [b[2], b[3]]], { padding: { ...p, top: p.top + 30 }, maxZoom: 18, duration: reduce.matches ? 0 : 2200, essential: true });
  }
  function showEco(id, fly, zi) {
    const c = CASI.find((x) => x.id === id);
    if (!c) return;
    if (!onEco()) setLayer("ecomostri");
    openDetail({ type: "eco", id, zi }, `
      <p class="d-kicker">${tr("Ecomostro", "Eyesore")}</p>
      <h2 id="detail-ttl" tabindex="-1">${esc(c.nome)}</h2>
      <p class="d-place">${esc(c.comune)} (${esc(c.provincia)})</p>
      <p class="d-badge">${shape(c.stato)}${esc(c.etichetta)}</p>
      <p class="d-text">${esc(c.testo)}</p>
      ${c.satellite ? `<button type="button" class="d-btn" id="eco-sat">${state.sat ? `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2z"/><path d="M9 4v14M15 6v14"/></svg>${tr("Torna alla mappa", "Back to the map")}` : `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7l8-4 8 4-8 4z"/><path d="M4 12l8 4 8-4M4 17l8 4 8-4"/></svg>${tr("Guarda dal satellite", "View from satellite")}`}</button>` : ""}
      <p class="d-note">${esc(c.dove)}${c.satellite ? tr(" Le immagini satellitari non sono datate: dove si è demolito, la foto può mostrare il lotto vuoto oppure com'era prima.", " The satellite images are undated: where a building was demolished, the photo may show the empty plot or what stood there before.") : ""}</p>
      ${EN && c.it && (c.it.testo + c.it.dove).includes("«") ? `<p class="d-note">The passages in quotation marks are our translations; the original Italian is on the <a href="../" hreflang="it">Italian page</a>.</p>` : ""}
      ${demList(c)}
      <h3 class="d-h">${tr("Fonti", "Sources")}</h3>
      <ol class="d-src"${EN ? ' lang="it"' : ""}>${c.fonti.map((s) => `<li><a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.titolo)}</a></li>`).join("")}</ol>`);
    if (c.satellite) $("eco-sat").addEventListener("click", () => { const on = !state.sat; setSat(on); if (on) flySat(c); });
    if (fly) { flyToCase(c, zi); $("detail-ttl").focus({ preventScroll: true }); }
  }

  /* ── the panel: tabs, year, legend, fold ── */
  function renderLegend() {
    const L = state.layer;
    const steps = (vars, breaks, unit) => `<div class="lg-steps">${vars.map((v) => `<i style="background:var(${v})"></i>`).join("")}</div>
      <div class="lg-ticks">${breaks.map((b, i) => `<span style="left:${(100 * (i + 1)) / 5}%">${fT(b)}${unit}</span>`).join("")}</div>`;
    $("years").hidden = L !== "regioni";
    $("pm").hidden = L !== "comuni";
    $("eco-box").hidden = $("eco-find").hidden = L !== "ecomostri";
    $("dem-box").hidden = L !== "ecomostri" || !DOCF.length;
    if (L === "regioni") {
      $("what").innerHTML = tr(`Abitazioni abusive costruite ogni 100 autorizzate, ${state.year}<small>Stima dell'Istat per regione. Le regioni accoppiate hanno un solo valore.</small>`,
        `Illegal homes built for every 100 authorised, ${state.year}<small>Istat's estimate by region. Paired regions share a single value.</small>`);
      $("legend").innerHTML = steps(R_VARS, REG_BREAKS, "");
      $("src").innerHTML = `${tr(`Fonte: Istat, Bes 2024 (stima Cresme). Serie interrotta dopo il ${LASTY}.`, `Source: Istat, Bes 2024 (Cresme estimate). The series stops after ${LASTY}.`)} <button type="button" data-open-fonti>${tr("Fonti", "Sources")}</button>`;
    } else if (L === "ecomostri") {
      // the search box sits right under the count (#eco-find), the description under the box
      $("what").innerHTML = `${CASI.length} ${tr("ecomostri", "eyesores")}`;
      $("legend").innerHTML = `<p class="lg-note">${tr("Edifici e complessi che un atto pubblico dice abusivi: leggi, sentenze, resoconti parlamentari, comunicati di ministeri, prefetture, Regioni e Comuni. Il segno dice a che punto è la demolizione; un clic apre la scheda.",
        "Buildings and complexes that a public act calls illegal: laws, court rulings, parliamentary records, statements by ministries, prefectures, regions and comuni. The sign shows how far the demolition has got; a click opens the card.")}</p><ul class="eco-key">${KEY}</ul>`;
      $("src").innerHTML = `${tr("Fonti: gli atti citati in ogni scheda.", "Sources: the acts cited in each card.")} <button type="button" data-open-fonti>${tr("Fonti", "Sources")}</button>`;
    } else if (state.com === "ordinanze") {
      const KO = 20 / Math.sqrt(MAXORD), d = (v) => (2 * Math.max(3, KO * Math.sqrt(v))).toFixed(1);
      $("what").innerHTML = tr(`Ordinanze di demolizione emesse ed eseguite<small>Dal 2004 al 2022, nei ${CAPO.length} Comuni capoluogo di Campania, Calabria, Lazio, Puglia e Sicilia che hanno risposto all'indagine di Legambiente. Il cerchio è grande quanto le ordinanze emesse, il disco blu quanto quelle eseguite.</small>`,
        `Demolition orders issued and carried out<small>From 2004 to 2022, in the ${CAPO.length} provincial capitals of Campania, Calabria, Lazio, Puglia and Sicily that answered Legambiente's survey. The circle is as large as the orders issued, the blue disc as large as those carried out.</small>`);
      $("legend").innerHTML = `<div class="lg-circles">${[2000, 1000, 200].map((v) => `<span><i class="ord" style="width:${d(v)}px;height:${d(v)}px"></i>${fInt(v)}</span>`).join("")}<span><i class="ord" style="width:${d(1000)}px;height:${d(1000)}px"><b style="width:${d(400)}px;height:${d(400)}px"></b></i>${tr(`400 eseguite su ${fInt(1000)}`, `400 carried out of ${fInt(1000)}`)}</span></div>`;
      $("src").innerHTML = `${tr("Fonte: Legambiente, Abbatti l'abuso 2023, su dati forniti dai Comuni: un'indagine civica, non una statistica ufficiale.", "Source: Legambiente, Abbatti l'abuso 2023, from data supplied by the comuni: a civic survey, not official statistics.")} <button type="button" data-open-fonti>${tr("Fonti", "Sources")}</button>`;
    } else {
      const tot = GC.features.reduce((s, f) => s + f.properties.euro, 0), nI = FI.length;
      const ex = [MAXEUR, 500000, 100000];
      const K = 21 / Math.sqrt(MAXEUR);
      $("what").innerHTML = tr(`Contributi assegnati ai Comuni per demolire<small>${fInt(nI)} interventi in ${GC.features.length} Comuni, ${f1(tot / 1e6)} milioni di euro dal ${FONDO_ANNI[0]} al ${FONDO_ANNI[FONDO_ANNI.length - 1]}. Somme assegnate, non demolizioni eseguite.</small>`,
        `Contributions to comuni for demolitions<small>${fInt(nI)} projects in ${GC.features.length} comuni (municipalities), €${f1(tot / 1e6)} million from ${FONDO_ANNI[0]} to ${FONDO_ANNI[FONDO_ANNI.length - 1]}. Sums assigned, not demolitions carried out.</small>`);
      const lab = (v) => (EN ? (v >= 1e6 ? `€${f1(v / 1e6)}m` : "€" + fInt(v)) : v >= 1e6 ? f1(v / 1e6) + " mln" : fInt(v / 1000) + " mila");
      $("legend").innerHTML = `<div class="lg-circles">${ex.map((v) => { const d = 2 * Math.max(2.5, K * Math.sqrt(v)); return `<span><i style="width:${d}px;height:${d}px"></i>${lab(v)}</span>`; }).join("")}<span><i class="ris" style="width:14px;height:14px"></i>${tr("con riserva", "conditional")}</span></div>${state.cluster ? `<p class="lg-note">${tr("Raggruppati: il numero dice quanti Comuni ci sono nel cerchio, grande quanto la loro somma. Un clic avvicina la carta.", "Grouped: the number says how many comuni the circle holds; it is as large as their sum. A click zooms in.")}</p>` : ""}`;
      $("src").innerHTML = `${tr("Fonte: decreti del ministero delle Infrastrutture.", "Source: decrees of the Ministry of Infrastructure.")} <button type="button" data-open-fonti>${tr("Fonti", "Sources")}</button>`;
    }
  }
  // another tab starts from the whole of Italy, wherever the map was (the open card belongs to the old tab and closes)
  const pickLayer = (layer) => { if (layer === state.layer) return; setLayer(layer); toItaly(); };
  document.querySelector(".tabs").addEventListener("click", (e) => { const b = e.target.closest("[data-layer]"); if (b) pickLayer(b.dataset.layer); });
  document.querySelector(".tabs").addEventListener("keydown", (e) => {
    const bs = [...document.querySelectorAll(".tabs button")], i = bs.indexOf(document.activeElement);
    if (i < 0 || !["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) return;
    e.preventDefault();
    const j = e.key === "Home" ? 0 : e.key === "End" ? bs.length - 1 : (i + (e.key === "ArrowRight" ? 1 : -1) + bs.length) % bs.length;
    bs[j].focus(); pickLayer(bs[j].dataset.layer);
  });
  const yr = $("year");
  yr.min = FIRSTY; yr.max = LASTY; yr.value = LASTY;
  yr.addEventListener("input", () => { stopPlay(); setYear(+yr.value); });
  let timer = null;
  function stopPlay() { if (timer) { clearInterval(timer); timer = null; } $("play").setAttribute("aria-pressed", "false"); }
  $("play").addEventListener("click", () => {
    if (timer) return stopPlay();
    $("play").setAttribute("aria-pressed", "true");
    if (state.year === LASTY) setYear(FIRSTY);
    timer = setInterval(() => { if (state.year >= LASTY) return stopPlay(); setYear(state.year + 1); }, reduce.matches ? 1200 : 650);
  });
  // on a phone the panel folds to title, tabs, year and legend; the button opens the rest (notes, sources, the ecomostri)
  function foldPanel(fold) {
    $("panel").classList.toggle("open", !fold);
    $("panel-fold").setAttribute("aria-expanded", !fold);
    $("panel-fold").setAttribute("aria-label", fold ? tr("Mostra dettagli, note e fonti", "Show details, notes and sources") : tr("Riduci il pannello", "Collapse the panel"));
  }
  $("panel-fold").addEventListener("click", () => foldPanel($("panel").classList.contains("open")));

  /* ── notes in the sources dialog, from the same files ── */
  const decs = [];
  for (const r of FI) {
    let d = decs.find((x) => x.decreto === r.decreto);
    if (!d) decs.push((d = { decreto: r.decreto, data: r.data, fonte: r.fonte, n: 0, eur: 0, ris: 0, elenchi: new Set() }));
    d.n++; d.eur += +r.contributo_euro; if (r.con_riserva) d.ris += +r.contributo_euro; d.elenchi.add(r.elenco);
  }
  $("notes-fondo").innerHTML = decs.map((d) => `<li><a href="${esc(d.fonte)}">${tr("Decreto", "Decree")} ${esc(d.decreto)}</a>${/-/.test(d.data) ? ", " + esc(fDate(d.data)) : ""}: ${d.n} ${tr("interventi", "projects")}, ${fCent(d.eur)}${d.ris ? tr(`, di cui ${fCent(d.ris)} con riserva (elenco B)`, `, of which ${fCent(d.ris)} conditionally (list B)`) : ""}${[...d.elenchi].some((e) => e.startsWith("B del")) ? tr(`; è l'elenco B del decreto 285/2022 dopo l'integrazione, che lo sostituisce`, `; this is list B of decree 285/2022 as supplemented, which replaces it`) : ""}.</li>`).join("") +
    `<li>${tr(`In tutto: ${fInt(FI.length)} interventi in ${GC.features.length} Comuni`, `In all: ${fInt(FI.length)} projects in ${GC.features.length} comuni`)}, ${fCent(FI.reduce((s, r) => s + +r.contributo_euro, 0))}.</li>`;
  $("notes-eco").textContent = E.nota;
  $("notes-capo").innerHTML = CAPO.filter((c) => c.nota).map((c) => `<li>${esc(c.comune)}: ${esc(c.nota)}.</li>`).join("");
  document.querySelector("#pm").addEventListener("click", (e) => { const b = e.target.closest("[data-com]"); if (b) setCom(b.dataset.com); });

  setLayer("comuni");
  setYear(LASTY);
  foldPanel(phone.matches);
})();
