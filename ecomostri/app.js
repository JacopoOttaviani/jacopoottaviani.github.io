/* Ecomostri — a full-screen map of illegal building in Italy.
   Three layers, one at a time: regions (Istat's estimate, by year), provinces (Legambiente's survey of demolition orders:
   carried out, properties registered to the Comune, files sent to the prefect; with the 14 provincial capitals as circles),
   comuni (the ministry's demolition fund). The ecomostri sit on top of all three; satellite imagery on request.
   Every figure on screen is read from the files in data/; none is typed here. */

/* light/dark button in the menu bar: the choice is remembered (localStorage "theme", shared with the site's other projects)
   and applied before paint by the script in <head>; without a choice the page follows the system */
(function () {
  const btn = document.getElementById("theme-btn");
  if (!btn) return;
  const root = document.documentElement, sys = matchMedia("(prefers-color-scheme: dark)");
  const isDark = () => root.dataset.theme === "dark" || (root.dataset.theme !== "light" && sys.matches);
  const sync = () => { btn.setAttribute("aria-pressed", isDark()); btn.setAttribute("aria-label", isDark() ? "Tema chiaro" : "Tema scuro"); btn.title = btn.getAttribute("aria-label"); };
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
  const V = "2026-12-05k";
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const fInt = (v) => String(Math.round(v)).replace(/\B(?=(\d{3})+(?!\d))/g, ".");  // "4.420": it-IT drops the dot below 10.000
  const f1 = (v) => (v == null ? "–" : (Math.round(v * 10) / 10).toFixed(1).replace(".", ","));
  const fEur = (v) => fInt(v) + " euro";
  const fCent = (v) => { const c = Math.round(v * 100); return fInt(Math.floor(c / 100)) + "," + String(c % 100).padStart(2, "0") + " euro"; };
  const MESI = ["gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"];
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
  const LIGHT = {        // positron, lighter: white land, pale sea, quiet roads and borders
    background: { "background-color": "#FFFFFF" }, road_area_pier: { "fill-color": "#FFFFFF" }, road_pier: { "line-color": "#FFFFFF" },
    water: { "fill-color": "#E4EAED" }, waterway: { "line-color": "#D5DEE2" }, building: { "fill-color": "#F3F3F0" },
    highway_path: { "line-color": "#EFEFEC" }, highway_minor: { "line-color": "#E8E8E5" },
    boundary_2: { "line-color": "#C4C4C0" }, boundary_disputed: { "line-color": "#C4C4C0" }
  };
  function tidy(style, dark) {
    const name = ["coalesce", ["get", "name:it"], ["get", "name"]];
    const out = [];
    for (const l of style.layers) {
      if (l.type === "symbol") {
        // no road names, shields, sea or river names, airports, regions or countries: only towns and places
        if (l["source-layer"] !== "place" || /country|state|continent/.test(l.id)) continue;
        // the name alone, centred on the place: no city dots, which would read as data on this map
        const { "icon-image": _i, "icon-size": _s, "icon-optional": _o, "icon-allow-overlap": _a, ...layout } = l.layout;
        l.layout = { ...layout, "text-field": name, "text-anchor": "center", "text-offset": [0, 0] };
        l.paint = { ...l.paint, "text-color": dark ? "#BDBAB3" : "#2E2E2C", "text-halo-color": dark ? "#121212" : "#FFFFFF", "text-halo-width": 1.5, "text-halo-blur": 0.4 };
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
      if (!dark) {
        if (LIGHT[l.id]) l.paint = { ...l.paint, ...LIGHT[l.id] };
        else if (/casing/.test(l.id) && l.type === "line") l.paint = { ...l.paint, "line-color": "#E3E3E0" };
      }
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
  const get = (u, as) => fetch(u + "?v=" + V).then((r) => { if (!r.ok) throw new Error(u + " " + r.status); return as === "text" ? r.text() : r.json(); });
  let D, GR, GP, GC, E, FI, DEM, PV, DOC, GK;
  try {
    [D, GR, GP, GC, E, FI, DEM, PV, DOC, GK] = await Promise.all([
      get("data/dati.json"), get("data/mappa_regioni.geojson"), get("data/mappa_province.geojson"), get("data/mappa_comuni.geojson"),
      get("data/ecomostri.json"), get("data/fondo_interventi.csv", "text").then(parseCSV), get("data/demolizioni.csv", "text").then(parseCSV),
      get("data/province_demolizioni.csv", "text").then(parseCSV),
      get("data/demolizioni_punti.geojson").catch((e) => { console.error(e); return { type: "FeatureCollection", features: [] }; }),
      get("data/mappa_capoluoghi.geojson").catch((e) => { console.error(e); return { type: "FeatureCollection", features: [] }; })
    ]);
  } catch (e) { console.error(e); $("map-error").hidden = false; return; }

  /* ── data ── */
  const YEARS = D.anni, FIRSTY = YEARS[0], LASTY = YEARS[YEARS.length - 1];
  const IT = D.abusivismo.aree.Italia;
  const UNIT = Object.fromEntries(D.abusivismo.unita.map((u) => [u.id, u]));
  for (const f of GR.features) {
    const u = UNIT[f.properties.unita];
    YEARS.forEach((y, i) => { f.properties["y" + y] = u.valori[i]; });
  }
  const REG_BREAKS = [5, 10, 20, 40];          // abitazioni abusive ogni 100 autorizzate
  // the province layer shows one of three shares of the orders issued, chosen in the panel; the capitals take the same colours
  const PM = {
    pct: { breaks: [10, 15, 20, 30], n: "eseguite", reg: "percentuale_eseguite" },       // ordinanze eseguite
    pct_tr: { breaks: [1, 3, 10, 20], n: "trascritti", reg: "percentuale_trascritti" },  // immobili trascritti al patrimonio
    pct_pr: { breaks: [0.1, 1, 3, 5], n: "pratiche", reg: "percentuale_pratiche" }        // pratiche trasmesse al prefetto
  };
  const CAPO = GK.features.map((f) => f.properties);
  const CAPOBY = Object.fromEntries(CAPO.map((c) => [c.codice, c]));
  const CAPOOF = Object.fromEntries(CAPO.map((c) => [c.sigla, c]));
  const DEMR = Object.fromEntries(DEM.map((r) => [r.regione, r]));
  const PROVROWS = Object.fromEntries(PV.map((r) => [r.sigla, r]));
  const BYCOM = {};
  for (const r of FI) (BYCOM[r.codice_istat] = BYCOM[r.codice_istat] || []).push(r);
  for (const f of GC.features) { const p = f.properties; p.solo_riserva = p.euro_riserva > 0 && Math.abs(p.euro_riserva - p.euro) < 0.01; }
  const PTS = { type: "FeatureCollection", features: GC.features.map((f) => ({ type: "Feature", properties: f.properties, geometry: { type: "Point", coordinates: [f.properties.lon, f.properties.lat] } })) };
  const MAXEUR = Math.max(...GC.features.map((f) => f.properties.euro));
  const FONDO_ANNI = [...new Set(FI.map((r) => r.data.slice(0, 4)))].sort();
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

  const state = { layer: "regioni", pm: "pct", year: LASTY, sat: false, eco: true, dem: DOCSITES.features.length > 0, hover: null, sel: null };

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
  const ctl = (cls, html, onClick) => ({
    onAdd() { const c = document.createElement("div"); c.className = "maplibregl-ctrl maplibregl-ctrl-group " + cls; c.innerHTML = html; c.querySelector("button").addEventListener("click", onClick); return c; },
    onRemove() {}
  });
  map.addControl(ctl("ctl-reset", `<button type="button" title="Tutta l'Italia" aria-label="Torna a tutta l'Italia"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/><circle cx="12" cy="12" r="2.4"/></svg></button>`,
    () => map.fitBounds(ITALY, { padding: pad(), duration: reduce.matches ? 0 : 800 })), "top-right");
  let satBtn;
  map.addControl(ctl("ctl-text", `<button type="button" aria-pressed="false" title="Immagini satellitari (Esri)"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7l8-4 8 4-8 4z"/><path d="M4 12l8 4 8-4M4 17l8 4 8-4"/></svg>Satellite</button>`,
    () => setSat(!state.sat)), "top-right");
  satBtn = document.querySelector(".ctl-text button");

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
  const LAYERS = {
    regioni: ["reg-fill", "reg-line", "reg-hi"],
    province: ["prov-fill", "prov-line", "reg-outline", "prov-hi", "capo-halo", "capo-pt", "capo-hi"],
    comuni: ["com-fill", "com-line", "reg-outline", "com-pt", "com-hi"]
  };
  const PICK = { regioni: ["reg-fill"], province: ["capo-pt", "prov-fill"], comuni: ["com-pt", "com-fill"] };
  const step = (prop, breaks, vars) => ["step", prop, css(vars[0]), ...breaks.flatMap((b, i) => [b, css(vars[i + 1])])];
  const R_VARS = ["--r1", "--r2", "--r3", "--r4", "--r5"], P_VARS = ["--p1", "--p2", "--p3", "--p4", "--p5"];
  const regColor = () => ["case", ["==", ["get", "y" + state.year], null], css("--nodata"), step(["get", "y" + state.year], REG_BREAKS, R_VARS)];
  const provColor = () => ["case", ["!=", ["get", state.pm], null], step(["get", state.pm], PM[state.pm].breaks, P_VARS), ["==", ["get", "risposte"], 0], css("--nodata"), "rgba(0,0,0,0)"];
  // a capital is a filled circle in a white ring with a thin dark edge, unlike the hollow rings of the documented demolitions;
  // grey where the report's box is empty
  const capoColor = () => ["case", ["!=", ["get", state.pm], null], step(["get", state.pm], PM[state.pm].breaks, P_VARS), css("--nodata")];
  const capoR = ["interpolate", ["linear"], ["zoom"], 5, 5, 10, 8.5];
  // fills fade as you zoom in, so the streets and the imagery show through, and go from zoom 13, where their simplified edge
  // would show on the sea; the outlines stay
  const fade = (hi) => ["interpolate", ["linear"], ["zoom"], 6, hi, 9, hi * 0.75, 12, 0.05, 13, 0];
  // region and province borders are simplified (about 200 m): fade them out once the map is close enough to show the offset from the coast
  const lineFade = (hi) => ["interpolate", ["linear"], ["zoom"], 9, hi, 12, hi * 0.2];
  const edge = () => (state.sat ? "rgba(255,255,255,.75)" : css("--edge"));
  const hiColor = () => (state.sat ? "#FFFFFF" : css("--ink"));

  // Italy as one shape, from the Istat region boundaries: the cities named from the national view are the Italian ones
  const ITALIA = { type: "MultiPolygon", coordinates: GR.features.flatMap((f) => (f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates)) };

  function addLayers() {
    const before = map.getStyle().layers.find((l) => l.type === "symbol")?.id;
    for (const l of map.getStyle().layers) {
      if (l.id.endsWith("-big") && !JSON.stringify(l.filter).includes("within")) map.setFilter(l.id, ["all", l.filter, ["within", ITALIA]]);
    }
    const vis = (layer) => (state.layer === layer ? "visible" : "none");
    map.addSource("sat", { type: "raster", tiles: [ESRI], tileSize: 256, maxzoom: 18, attribution: "Immagini © Esri, Maxar, Earthstar Geographics e la comunità degli utenti GIS" });
    map.addLayer({ id: "sat", type: "raster", source: "sat", layout: { visibility: state.sat ? "visible" : "none" } }, before);
    map.addSource("reg", { type: "geojson", data: GR, attribution: "Confini Istat via openpolis (CC BY 4.0)" });
    map.addSource("prov", { type: "geojson", data: GP });
    map.addSource("com", { type: "geojson", data: GC });
    map.addSource("com-pt", { type: "geojson", data: PTS });
    map.addSource("eco-area", { type: "geojson", data: AREAS });
    map.addSource("capo", { type: "geojson", data: GK });

    map.addLayer({ id: "reg-fill", type: "fill", source: "reg", layout: { visibility: vis("regioni") }, paint: { "fill-color": regColor(), "fill-opacity": fade(state.sat ? 0.55 : 0.85) } }, before);
    map.addLayer({ id: "reg-line", type: "line", source: "reg", layout: { visibility: vis("regioni") }, paint: { "line-color": edge(), "line-opacity": lineFade(1), "line-width": ["interpolate", ["linear"], ["zoom"], 5, 0.7, 10, 1.6] } }, before);
    map.addLayer({ id: "prov-fill", type: "fill", source: "prov", layout: { visibility: vis("province") }, paint: { "fill-color": provColor(), "fill-opacity": fade(state.sat ? 0.55 : 0.85) } }, before);
    map.addLayer({ id: "prov-line", type: "line", source: "prov", layout: { visibility: vis("province") }, paint: { "line-color": state.sat ? edge() : css("--ink-3"), "line-opacity": lineFade(state.sat ? 1 : 0.45), "line-width": ["interpolate", ["linear"], ["zoom"], 5, 0.4, 10, 1.2] } }, before);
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
    map.addLayer({ id: "reg-hi", type: "line", source: "reg", layout: { visibility: vis("regioni") }, filter: ["==", ["get", "unita"], ""], paint: { "line-color": hiColor(), "line-opacity": lineFade(1), "line-width": 2.2 } });
    map.addLayer({ id: "prov-hi", type: "line", source: "prov", layout: { visibility: vis("province") }, filter: ["==", ["get", "sigla"], ""], paint: { "line-color": hiColor(), "line-opacity": lineFade(1), "line-width": 2.2 } });
    map.addLayer({ id: "capo-halo", type: "circle", source: "capo", layout: { visibility: vis("province") }, paint: {
      "circle-radius": ["interpolate", ["linear"], ["zoom"], 5, 8.3, 10, 12.3], "circle-color": state.sat ? "#FFFFFF" : css("--ink") } });
    map.addLayer({ id: "capo-pt", type: "circle", source: "capo", layout: { visibility: vis("province") }, paint: {
      "circle-radius": capoR, "circle-color": capoColor(),
      "circle-stroke-color": state.sat ? "#121212" : css("--paper"), "circle-stroke-width": ["interpolate", ["linear"], ["zoom"], 5, 2, 10, 2.5]
    } });
    map.addLayer({ id: "capo-hi", type: "circle", source: "capo", layout: { visibility: vis("province") }, filter: ["==", ["get", "codice"], ""], paint: {
      "circle-radius": ["interpolate", ["linear"], ["zoom"], 5, 11, 10, 15], "circle-color": "rgba(0,0,0,0)", "circle-stroke-color": hiColor(), "circle-stroke-width": 2.2 } });
    map.addLayer({ id: "com-hi", type: "circle", source: "com-pt", layout: { visibility: vis("comuni") }, filter: ["==", ["get", "codice"], ""], paint: {
      "circle-radius": ["interpolate", ["linear"], ["zoom"], 5, ["max", 2.5, ["*", K, ["sqrt", ["get", "euro"]]]], 10, ["max", 5, ["*", K * 1.7, ["sqrt", ["get", "euro"]]]]],
      "circle-color": "rgba(0,0,0,0)", "circle-stroke-color": hiColor(), "circle-stroke-width": 2.5 } });
    map.addLayer({ id: "eco-hit", type: "fill", source: "eco-area", minzoom: 7.5, layout: { visibility: state.eco ? "visible" : "none" }, paint: { "fill-color": "#000000", "fill-opacity": 0.001 } });
    map.addLayer({ id: "eco-area", type: "line", source: "eco-area", minzoom: 7.5, layout: { visibility: state.eco ? "visible" : "none" }, paint: { "line-color": state.sat ? "#FFFFFF" : css("--ink"), "line-width": 1.8, "line-dasharray": [2, 1.6] } });
    // a hollow ring, like the demolished ecomostri; a little larger where several demolitions share a place
    map.addSource("dem", { type: "geojson", data: DOCSITES });
    map.addLayer({ id: "dem-pt", type: "circle", source: "dem", layout: { visibility: state.dem ? "visible" : "none" }, paint: {
      "circle-radius": ["interpolate", ["linear"], ["zoom"], 5, ["+", 4, ["*", 1.3, ["sqrt", ["-", ["get", "n"], 1]]]], 10, ["+", 6.5, ["*", 2.2, ["sqrt", ["-", ["get", "n"], 1]]]]],
      "circle-color": state.sat ? "rgba(0,0,0,0.25)" : css("--paper"),
      "circle-stroke-color": state.sat ? "#FFFFFF" : css("--ink"),
      "circle-stroke-width": ["interpolate", ["linear"], ["zoom"], 5, 1.8, 10, 2.2]
    } });
    setHi();
  }

  function setLayer(layer) {
    state.layer = layer;
    for (const b of document.querySelectorAll(".tabs button")) {
      const on = b.dataset.layer === layer;
      b.setAttribute("aria-selected", on); b.tabIndex = on ? 0 : -1;
      if (on) $("layer").setAttribute("aria-labelledby", b.id);
    }
    if (map.isStyleLoaded() || map.getLayer("reg-fill")) {
      const all = new Set(Object.values(LAYERS).flat());
      for (const id of all) if (map.getLayer(id)) map.setLayoutProperty(id, "visibility", LAYERS[layer].includes(id) ? "visible" : "none");
    }
    tt.remove();
    if (state.sel && state.sel.type !== "eco" && selLayer(state.sel.type) !== layer) closeDetail();
    stopPlay();
    renderLegend();
  }
  const selLayer = (t) => (t === "capo" ? "province" : t);
  function setPM(pm) {
    state.pm = pm;
    for (const b of document.querySelectorAll("#pm button")) b.setAttribute("aria-pressed", b.dataset.pm === pm);
    if (map.getLayer("prov-fill")) map.setPaintProperty("prov-fill", "fill-color", provColor());
    if (map.getLayer("capo-pt")) map.setPaintProperty("capo-pt", "circle-color", capoColor());
    renderLegend();
    if (state.sel && state.sel.type === "province") showProvince(state.sel.id);
    if (state.sel && state.sel.type === "capo") showCapo(state.sel.id);
  }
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
      for (const id of [...new Set(Object.values(LAYERS).flat()), "eco-hit", "eco-area", "dem-pt", "sat"]) if (map.getLayer(id)) map.removeLayer(id);
      for (const s of ["sat", "reg", "prov", "com", "com-pt", "eco-area", "dem", "capo"]) if (map.getSource(s)) map.removeSource(s);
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
  const PM_TIP = {
    pct: (p) => `<b>${f1(p.pct)}%</b> delle ordinanze di demolizione eseguite<br>${fInt(p.eseguite)} su ${fInt(p.emesse)}`,
    pct_tr: (p) => `<b>${f1(p.pct_tr)}%</b>: ${fInt(p.trascritti)} ${p.trascritti === 1 ? "immobile trascritto" : "immobili trascritti"} al patrimonio del Comune su ${fInt(p.emesse)} ordinanze`,
    pct_pr: (p) => `<b>${f1(p.pct_pr)}%</b>: ${fInt(p.pratiche)} ${p.pratiche === 1 ? "pratica trasmessa" : "pratiche trasmesse"} al prefetto su ${fInt(p.emesse)} ordinanze`
  };
  const PM_NONE = { pct_tr: "Nel rapporto la casella degli immobili trascritti è vuota", pct_pr: "Nel rapporto la casella delle pratiche al prefetto è vuota" };
  function tipHTML(p, layer) {
    if (layer === "capo-pt") return `<b>${esc(p.comune)}</b> · Comune capoluogo<br>${p[state.pm] == null ? PM_NONE[state.pm] : PM_TIP[state.pm](p)}`;
    if (state.layer === "regioni") {
      const u = UNIT[p.unita], v = p["y" + state.year];
      const pair = u.regioni.length > 1 ? `<br><span>Un solo valore per ${esc(u.nome)}</span>` : "";
      return `<b>${esc(p.regione)}</b> · ${state.year}<br>${v == null ? "Nessuna stima" : `<b>${f1(v)}</b> abitazioni abusive ogni 100 autorizzate`}${pair}`;
    }
    if (state.layer === "province") {
      if (p[state.pm] != null) return `<b>${esc(p.provincia)}</b><br>${PM_TIP[state.pm](p)}<br>${p.risposte} Comuni su ${p.comuni} hanno risposto`;
      if (p.risposte === 0) return `<b>${esc(p.provincia)}</b><br>Nessuno dei ${p.comuni} Comuni ha risposto`;
      return `<b>${esc(p.provincia)}</b><br>Fuori dall'indagine di Legambiente`;
    }
    const ris = p.solo_riserva ? "<br>Assegnati con riserva" : p.euro_riserva > 0 ? `<br>Di cui ${fEur(p.euro_riserva)} con riserva` : "";
    return `<b>${esc(p.comune)}</b> (${esc(p.sigla)})<br><b>${fEur(p.euro)}</b> assegnati per demolire<br>${p.interventi} ${p.interventi === 1 ? "intervento" : "interventi"}${ris}`;
  }
  const keyOf = (p, layer) => (layer === "capo-pt" ? "c:" + p.codice : state.layer === "regioni" ? p.unita : state.layer === "province" ? p.sigla : p.codice);
  function setHi() {
    const sel = state.sel && state.sel.type === state.layer ? state.sel.id : state.sel && state.sel.type === "capo" ? "c:" + state.sel.id : null;
    const id = state.hover || sel || "";
    const capo = id.startsWith("c:");
    if (map.getLayer("reg-hi")) map.setFilter("reg-hi", ["==", ["get", "unita"], state.layer === "regioni" ? id : ""]);
    if (map.getLayer("prov-hi")) map.setFilter("prov-hi", ["==", ["get", "sigla"], state.layer === "province" && !capo ? id : ""]);
    if (map.getLayer("capo-hi")) map.setFilter("capo-hi", ["==", ["get", "codice"], state.layer === "province" && capo ? id.slice(2) : ""]);
    if (map.getLayer("com-hi")) map.setFilter("com-hi", ["==", ["get", "codice"], state.layer === "comuni" ? id : ""]);
  }
  const pickEco = (point) => {
    if (!state.eco || !map.getLayer("eco-hit")) return null;
    const fs = map.queryRenderedFeatures(point, { layers: ["eco-hit"] });
    if (!fs.length) return null;
    const ec = fs[0].properties, c = CASI.find((x) => x.id === ec.id);
    // already framed: a click inside the circle should not fly back to where the map already is
    const cam = map.cameraForBounds(frameOf(c, ec.zi), { padding: pad() });
    return { ...ec, c, close: !!cam && map.getZoom() >= cam.zoom - 0.3 };
  };
  const pickDem = (point) => {
    if (!state.dem || !map.getLayer("dem-pt")) return null;
    const fs = map.queryRenderedFeatures(point, { layers: ["dem-pt"] });
    return fs.length ? fs[0] : null;
  };
  const demWhen = (p) => (p.data_evento ? fDate(p.data) : `comunicato del ${fDate(p.data)}`);
  map.on("mousemove", (e) => {
    if (e.originalEvent.target.closest && e.originalEvent.target.closest(".eco-mk")) return;
    const dm = pickDem(e.point);
    if (dm) {
      const ps = dm.properties.ids.split(" ").map((id) => DOCBY[id]), p = ps[0];
      if (state.hover) { state.hover = null; setHi(); }
      map.getCanvas().style.cursor = "pointer";
      tt.setLngLat(e.lngLat).setHTML(ps.length === 1
        ? `<b>${esc(p.comune)}</b> (${esc(p.provincia)})${p.localita ? ` · ${esc(p.localita)}` : ""}<br>${esc(p.tipo)}<br><span>${esc(demWhen(p))}</span>`
        : `<b>${esc(p.comune)}</b> (${esc(p.provincia)})<br>${ps.length} demolizioni documentate<br><span>${esc(ps[0].data.slice(0, 4))}–${esc(ps[ps.length - 1].data.slice(0, 4))}</span>`).addTo(map);
      return;
    }
    const ec = pickEco(e.point);
    if (ec) {
      const c = ec.c;
      if (state.hover) { state.hover = null; setHi(); }
      if (ec.close) { tt.remove(); map.getCanvas().style.cursor = ""; return; }
      map.getCanvas().style.cursor = "pointer";
      tt.setLngLat(e.lngLat).setHTML(`<b>${esc(c.nome)}</b>${c.zone.length > 1 ? ` · ${esc(ec.nome)}` : ""}<br><span>Clic per avvicinarti</span>`).addTo(map);
      return;
    }
    const f = pick(e.point);
    if (!f) { if (state.hover) { state.hover = null; setHi(); } tt.remove(); map.getCanvas().style.cursor = ""; return; }
    const p = f.properties;
    const clickable = state.layer !== "province" || f.layer.id === "capo-pt" || p.pct != null;
    map.getCanvas().style.cursor = clickable ? "pointer" : "";
    tt.setLngLat(e.lngLat).setHTML(tipHTML(p, f.layer.id)).addTo(map);
    const k = keyOf(p, f.layer.id);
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
    if (state.layer === "regioni") showRegion(p.unita);
    else if (f.layer.id === "capo-pt") showCapo(p.codice);
    else if (state.layer === "province" && p.pct != null) showProvince(p.sigla);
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
      <p class="d-kicker">Regione · stima Istat</p>
      <h2 id="detail-ttl" tabindex="-1">${esc(u.nome)}</h2>
      ${pair ? `<p class="d-place">L'Istat dà un solo valore per ${esc(u.regioni.map((r) => r.split("/")[0]).join(" e "))}</p>` : ""}
      <p class="d-big">${f1(v)}<small>abitazioni abusive costruite nel ${state.year} ogni 100 autorizzate dai Comuni. In Italia: ${f1(IT[i])}</small></p>
      <div class="spark-key"><span><i></i>${esc(u.nome)}</span><span><i class="it"></i>Italia</span></div>
      <div class="spark" id="spark"></div>
      <p class="d-note" id="spark-read">Passa sulla linea per leggere un anno; un clic lo porta sulla carta.</p>
      <p class="d-note">Fonte: Istat, Rapporto Bes 2024 (stima Cresme), indicatore 09PAE003. Il ${LASTY} è provvisorio. <button type="button" class="linklike" data-open-fonti>Come leggere l'indice</button></p>`);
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
    el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(u.nome)}: da ${f1(u.valori[0])} nel ${FIRSTY} a ${f1(u.valori[last])} nel ${LASTY}; Italia da ${f1(IT[0])} a ${f1(IT[last])}">
      ${ticks.map((t) => `<line class="grid" x1="${m.l}" x2="${W - m.r}" y1="${y(t)}" y2="${y(t)}"/><text class="ax" x="${m.l - 6}" y="${y(t) + 4}" text-anchor="end">${f1(t).replace(",0", "")}</text>`).join("")}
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
      $("spark-read").innerHTML = `<b>${YEARS[k]}</b>: ${esc(u.nome)} ${f1(u.valori[k])}, Italia ${f1(IT[k])}`;
    };
    hit.addEventListener("pointermove", (ev) => show(at(ev)));
    hit.addEventListener("pointerleave", () => show(YEARS.indexOf(state.year)));
    hit.addEventListener("click", (ev) => setYear(YEARS[at(ev)]));
  }

  // the card leads with the share chosen in the panel; the rows give all three
  const pmRow = (n, v) => (n == null ? "casella vuota" : `${fInt(n)} · ${f1(v)}%`);
  function bigHTML(p, prov) {
    const v = p[state.pm], who = prov ? ", nei Comuni che hanno risposto" : "";
    if (v == null) return `<p class="d-big">–<small>${PM_NONE[state.pm]}.</small></p>`;
    const txt = {
      pct: prov ? "delle ordinanze di demolizione emesse dai Comuni che hanno risposto è stato eseguito, dal 2004 al 2022" : "delle ordinanze di demolizione emesse dal Comune è stato eseguito, dal 2004 al 2022",
      pct_tr: `il rapporto tra gli immobili abusivi trascritti al patrimonio del Comune e le ordinanze di demolizione emesse, dal 2004 al 2022${who}`,
      pct_pr: `il rapporto tra le pratiche trasmesse al prefetto da settembre 2020 al 2022 (legge 120/2020, art. 10-bis) e le ordinanze di demolizione emesse dal 2004 al 2022${who}`
    }[state.pm];
    const num = p[PM[state.pm].n];
    return `<p class="d-big">${f1(v)}%<small>${txt}</small></p>
      <div class="dem-bar" role="img" aria-label="${fInt(num)} su ${fInt(p.emesse)} ordinanze emesse"><i class="ese" style="width:${Math.min(100, (100 * num) / p.emesse).toFixed(1)}%"></i><i class="rest"></i></div>`;
  }
  const pmVal = (v) => (v == null ? "–" : f1(v) + "%");
  function showProvince(sigla) {
    const f = GP.features.find((g) => g.properties.sigla === sigla);
    if (!f) return;
    const p = f.properties, r = DEMR[p.regione];
    const PD = PROVROWS[sigla], cap = CAPOOF[sigla];
    const star = state.pm === "pct" && r && r.nota;
    openDetail({ type: "province", id: sigla }, `
      <p class="d-kicker">Provincia · indagine Legambiente</p>
      <h2 id="detail-ttl" tabindex="-1">${esc(p.provincia)}</h2>
      <p class="d-place">${esc(p.regione)}</p>
      ${bigHTML(p, true)}
      <dl class="d-rows">
        <dt>Ordinanze emesse</dt><dd>${fInt(p.emesse)}</dd>
        <dt>Ordinanze eseguite</dt><dd>${pmRow(p.eseguite, p.pct)}</dd>
        <dt>Immobili trascritti al patrimonio</dt><dd>${pmRow(p.trascritti, p.pct_tr)}</dd>
        <dt>Pratiche trasmesse al prefetto</dt><dd>${pmRow(p.pratiche, p.pct_pr)}</dd>
        <dt>Comuni che hanno risposto</dt><dd>${p.risposte} su ${p.comuni}</dd>
        <dt>Abitanti di quei Comuni</dt><dd>${fInt(PD.popolazione_risposte)} su ${fInt(PD.popolazione)}</dd>
        ${r ? `<dt>${esc(p.regione)}, tutta la regione</dt><dd>${pmVal(+r[PM[state.pm].reg])}${star ? "*" : ""}</dd>` : ""}
        ${cap ? `<dt>${esc(cap.comune)}, il capoluogo</dt><dd><button type="button" class="linklike" data-capo="${esc(cap.codice)}">${pmVal(cap[state.pm])}</button></dd>` : ""}
      </dl>
      ${p.nota ? `<p class="d-note">${esc(p.nota)}.</p>` : ""}
      ${p.nota_pr ? `<p class="d-note">${esc(p.nota_pr)}.</p>` : ""}
      ${star ? `<p class="d-note">* ${esc(r.nota)}.</p>` : ""}
      <p class="d-note">Fonte: Legambiente, Abbatti l'abuso 2023, su dati forniti dai Comuni. Monitoraggio civico: conta solo i Comuni che hanno risposto. <button type="button" class="linklike" data-open-fonti>Fonti</button></p>`);
  }

  function showCapo(code) {
    const c = CAPOBY[code];
    if (!c) return;
    const pf = GP.features.find((g) => g.properties.sigla === c.sigla), pp = pf && pf.properties;
    openDetail({ type: "capo", id: code }, `
      <p class="d-kicker">Comune capoluogo · indagine Legambiente</p>
      <h2 id="detail-ttl" tabindex="-1">${esc(c.comune)}</h2>
      <p class="d-place">${esc(c.sigla)}, ${esc(c.regione)}</p>
      ${bigHTML(c, false)}
      <dl class="d-rows">
        <dt>Ordinanze emesse</dt><dd>${fInt(c.emesse)}</dd>
        <dt>Ordinanze eseguite</dt><dd>${pmRow(c.eseguite, c.pct)}</dd>
        <dt>Immobili trascritti al patrimonio</dt><dd>${pmRow(c.trascritti, c.pct_tr)}</dd>
        <dt>Pratiche trasmesse al prefetto</dt><dd>${pmRow(c.pratiche, c.pct_pr)}</dd>
        <dt>Abitanti, come nel rapporto</dt><dd>${fInt(c.popolazione)}${c.nota ? "*" : ""}</dd>
        <dt>Abitanti per ordinanza emessa</dt><dd>${f1(c.cpo)}</dd>
        ${pp && pp.pct != null ? `<dt>Provincia di ${esc(pp.provincia)}, i Comuni che hanno risposto</dt><dd><button type="button" class="linklike" data-prov="${esc(pp.sigla)}">${pmVal(pp[state.pm])}</button></dd>` : ""}
      </dl>
      ${c.nota ? `<p class="d-note">* ${esc(c.nota)}.</p>` : ""}
      <h3 class="d-h">Cosa scrive il rapporto</h3>
      ${c.citazioni.length ? c.citazioni.map((q) => `
        <blockquote class="d-quote">«${esc(q.testo)}»</blockquote>
        <p class="d-from">Abbatti l'abuso 2023, p. ${q.pagina} · ${TEMA[q.tema]}</p>`).join("")
        : `<p class="d-note">Il testo del rapporto non nomina ${esc(c.comune)}: le sue cifre sono solo nelle tabelle.</p>`}
      <p class="d-note">Fonte: Legambiente, Abbatti l'abuso 2023 (pagine ${esc(c.pagine.replace(/, (\d+)$/, " e $1"))}), su dati forniti dal Comune. Monitoraggio civico, non un censimento: sono i numeri che il Comune ha dato a Legambiente. Il cerchio sta nel Comune, non in un luogo preciso. <button type="button" class="linklike" data-open-fonti>Fonti</button></p>`);
  }
  const TEMA = { eseguite: "sulle ordinanze eseguite", provincia: "sulle ordinanze eseguite nella provincia", trascritti: "sugli immobili trascritti", prefetto: "sulle pratiche al prefetto" };
  body.addEventListener("click", (e) => {
    const c = e.target.closest("[data-capo]"), pv = e.target.closest("[data-prov]");
    if (c) showCapo(c.dataset.capo);
    else if (pv) showProvince(pv.dataset.prov);
  });

  function showComune(code) {
    const f = GC.features.find((g) => g.properties.codice === code);
    if (!f) return;
    const p = f.properties, rows = BYCOM[code] || [];
    openDetail({ type: "comuni", id: code }, `
      <p class="d-kicker">Comune · fondo per le demolizioni</p>
      <h2 id="detail-ttl" tabindex="-1">${esc(p.comune)}</h2>
      <p class="d-place">${esc(p.sigla)}, ${esc(p.regione)}</p>
      <p class="d-big">${fEur(p.euro)}<small>assegnati dal ministero delle Infrastrutture per demolire opere abusive, con i decreti dal ${FONDO_ANNI[0]} al ${FONDO_ANNI[FONDO_ANNI.length - 1]}. Sono contributi, non demolizioni eseguite.</small></p>
      <dl class="d-rows">
        <dt>Interventi finanziati</dt><dd>${p.interventi}</dd>
        <dt>Volume da demolire</dt><dd>${fInt(p.mc)} m³</dd>
        ${p.euro_riserva > 0 ? `<dt>Assegnati con riserva</dt><dd>${fEur(p.euro_riserva)}</dd>` : ""}
      </dl>
      <h3 class="d-h">Gli interventi, decreto per decreto</h3>
      <table class="d-table"><thead><tr><th scope="col">Decreto</th><th scope="col">m³</th><th scope="col">Euro</th></tr></thead><tbody>
      ${rows.map((r) => `<tr${r.con_riserva ? ' class="ris"' : ""}><td><a href="${esc(r.fonte)}">${esc(r.decreto)}</a>${r.elenco !== "unico" ? `, elenco ${esc(r.elenco.split(" ")[0])}` : ""}${r.con_riserva ? " (con riserva)" : ""}</td><td>${fInt(+r.volumetria_mc)}</td><td>${fInt(+r.contributo_euro)}</td></tr>`).join("")}
      </tbody></table>
      ${p.euro_riserva > 0 ? `<p class="d-note">«Con riserva»: l'elenco B del decreto 537/2021 assegna i contributi in attesa di verifiche.</p>` : ""}
      <p class="d-note">Fonte: decreti del ministero delle Infrastrutture e dei trasporti, allegati con gli elenchi dei Comuni. <button type="button" class="linklike" data-open-fonti>Fonti</button></p>`);
  }

  /* ── the ecomostri: markers, key, list, card ── */
  const SHAPE = {
    abbattuto: `<rect class="mk-shape" x="2" y="2" width="12" height="12"/>`,
    "in corso": `<path class="mk-fill" d="M2 14 14 2V14Z"/><rect class="mk-shape" x="2" y="2" width="12" height="12"/>`,
    // l'ordine di demolire confermato da un giudice, senza notizia che sia stato eseguito: il quadrato pieno, segnato da una croce
    ordinata: `<rect class="mk-shape mk-fill" x="2" y="2" width="12" height="12"/><path class="mk-cut" d="M5 5 11 11M11 5 5 11"/>`,
    "in giudizio": `<rect class="mk-shape mk-fill" x="2" y="2" width="12" height="12"/>`
  };
  const shape = (s, cls = "") => `<svg viewBox="0 0 16 16" class="${cls}" aria-hidden="true">${SHAPE[s] || SHAPE["in giudizio"]}</svg>`;
  $("eco-key").innerHTML = Object.entries(E.stati).filter(([k]) => CASI.some((c) => c.stato === k)).map(([k, v]) => `<li>${shape(k)}${esc(v)}</li>`).join("");
  $("eco-list").innerHTML = CASI.map((c) => `<li><button type="button" data-eco="${esc(c.id)}">${shape(c.stato)}<span class="nm">${esc(c.nome)}</span><span class="pl">${esc(c.comune)} (${esc(c.provincia)}) · ${esc(c.etichetta)}</span></button></li>`).join("");
  $("eco-list").addEventListener("click", (e) => { const b = e.target.closest("[data-eco]"); if (b) showEco(b.dataset.eco, true); });
  const MK = {};
  for (const c of CASI) {
    const el = document.createElement("button");
    el.type = "button"; el.className = c.zone.length > 1 ? "eco-mk multi" : c.zone.every((z) => z.comune) ? "eco-mk at-comune" : "eco-mk"; el.dataset.eco = c.id;
    el.setAttribute("aria-label", `${c.nome}, ${c.comune}: ${c.etichetta}`); el.setAttribute("aria-pressed", "false");
    el.innerHTML = `<svg viewBox="0 0 16 16" aria-hidden="true"><rect class="ring" x="-2.5" y="-2.5" width="21" height="21"/>${SHAPE[c.stato] || SHAPE["in giudizio"]}</svg><span class="lbl">${esc(c.nome)}</span>`;
    el.addEventListener("click", (e) => { e.stopPropagation(); showEco(c.id, true); });
    el.addEventListener("mouseenter", () => { tt.remove(); });
    MK[c.id] = { el, c, m: new maplibregl.Marker({ element: el }).setLngLat([c.lon, c.lat]).addTo(map), tags: [] };
    // close in, the sign leaves the centre: a tag on the top of each circle names it
    c.zone.forEach((z, zi) => {
      if (z.comune) return;   // no circle, no tag: the sign itself stays in view
      const t = document.createElement("button");
      t.type = "button"; t.className = c.zone.length > 1 ? "eco-tag multi" : "eco-tag"; t.dataset.eco = c.id;
      t.innerHTML = `${shape(c.stato)}<span>${esc(c.zone.length > 1 ? z.nome : c.nome)}</span>`;
      t.setAttribute("aria-label", `${c.nome}, ${z.nome}`);
      t.addEventListener("click", (e) => { e.stopPropagation(); showEco(c.id, true, zi); });
      MK[c.id].tags.push(new maplibregl.Marker({ element: t, anchor: "bottom", offset: [0, -2] }).setLngLat(northOf(z)).addTo(map));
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
  if (!DOCF.length) $("dem-box").hidden = true;
  else {
    const ys = DOCF.map((q) => +q.data.slice(0, 4)), inEco = DOCF.filter((q) => q.ecomostro).length;
    $("dem-what").innerHTML = `<svg viewBox="0 0 16 16" aria-hidden="true"><circle class="dem-ring" cx="8" cy="8" r="5.5"/></svg>${DOCF.length} demolizioni di edifici abusivi, eseguite o avviate, dal ${Math.min(...ys)} al ${Math.max(...ys)}, raccontate dal ministero dell'Interno e dalle prefetture${inEco ? `; ${inEco} sono negli ecomostri e stanno nelle loro schede` : ""}. Sono i casi documentati, non tutte le demolizioni. <button type="button" data-open-fonti>Fonti</button>`;
  }
  $("dem-on").addEventListener("change", (e) => {
    state.dem = e.target.checked;
    if (map.getLayer("dem-pt")) map.setLayoutProperty("dem-pt", "visibility", state.dem ? "visible" : "none");
    if (!state.dem && state.sel && state.sel.type === "dem") closeDetail();
  });
  $("eco-on").addEventListener("change", (e) => {
    state.eco = e.target.checked;
    $("map").classList.toggle("eco-off", !state.eco);
    for (const id of ["eco-hit", "eco-area"]) if (map.getLayer(id)) map.setLayoutProperty(id, "visibility", state.eco ? "visible" : "none");
    if (!state.eco && state.sel && state.sel.type === "eco") closeDetail();
  });

  function showDem(ids, at) {
    const ps = ids.map((id) => DOCBY[id]), p = ps[0];
    const many = ps.length > 1;
    const where = ps.every((q) => q.precisione === "localita")
      ? `Il punto è «${esc(p.luogo)}» in OpenStreetMap, trovato cercando la località nominata dalla fonte: segna il luogo, non l'edificio.`
      : "La fonte non nomina una località che OpenStreetMap ritrovi nel Comune: il punto è il Comune, non il luogo della demolizione.";
    openDetail({ type: "dem", id: ids.join(" ") }, `
      <p class="d-kicker">${many ? `${ps.length} demolizioni documentate` : "Demolizione documentata"}</p>
      <h2 id="detail-ttl" tabindex="-1">${esc(p.comune)}</h2>
      <p class="d-place">${esc(p.provincia)}, ${esc(p.regione)}</p>
      ${ps.map((q) => `<div class="dem-ep">
        <p class="d-badge"><svg viewBox="0 0 16 16" aria-hidden="true"><circle class="dem-ring" cx="8" cy="8" r="5.5"/></svg>${esc(demWhen(q))}${q.stato === "avviata" ? " · lavori avviati" : ""}</p>
        <p class="d-text">${esc(q.tipo)}${q.edifici ? ` · ${q.edifici} ${q.edifici === 1 ? "edificio" : "edifici"}` : ""}${q.localita ? ` · ${esc(q.localita)}` : ""}</p>
        <blockquote class="d-quote">«${esc(q.citazione)}»</blockquote>
        <p class="d-from"><a href="${esc(q.url)}" target="_blank" rel="noopener">${esc(q.fonte)}</a>${q.altre.map((u, i) => ` · <a href="${esc(u)}" target="_blank" rel="noopener">altra fonte${q.altre.length > 1 ? ` ${i + 1}` : ""}</a>`).join("")}</p>
      </div>`).join("")}
      <p class="d-note">${where}</p>
      <p class="d-note">Dai comunicati del ministero dell'Interno e delle prefetture: sono le demolizioni documentate, non tutte quelle eseguite. <button type="button" class="linklike" data-open-fonti>Fonti</button></p>`);
    if (at) {
      const z = ps.every((q) => q.precisione === "localita") ? 15 : 12;
      if (map.getZoom() < z - 0.5) map.flyTo({ center: at, zoom: z, padding: pad(), duration: reduce.matches ? 0 : 1800, essential: true });
    }
    $("detail-ttl").focus({ preventScroll: true });
  }
  function demList(c) {
    const ps = DOCF.filter((q) => q.ecomostro === c.id);
    if (!ps.length) return "";
    return `<h3 class="d-h">Demolizioni documentate</h3>
      <ul class="d-dem">${ps.map((q) => `<li><b>${esc(demWhen(q))}</b>${q.stato === "avviata" ? " · lavori avviati" : ""} · ${esc(q.tipo)}${q.edifici ? `, ${q.edifici} ${q.edifici === 1 ? "edificio" : "edifici"}` : ""}. <a href="${esc(q.url)}" target="_blank" rel="noopener">${esc(q.fonte)}</a></li>`).join("")}</ul>`;
  }
  function flyToCase(c, zi) {
    const p = pad();
    map.fitBounds(frameOf(c, zi), { padding: { ...p, top: p.top + 30 }, maxZoom: 17.5, duration: reduce.matches ? 0 : 2200, essential: true });
  }
  function showEco(id, fly, zi) {
    const c = CASI.find((x) => x.id === id);
    if (!c) return;
    if (!state.eco) { $("eco-on").checked = true; $("eco-on").dispatchEvent(new Event("change")); }
    openDetail({ type: "eco", id, zi }, `
      <p class="d-kicker">Ecomostro</p>
      <h2 id="detail-ttl" tabindex="-1">${esc(c.nome)}</h2>
      <p class="d-place">${esc(c.comune)} (${esc(c.provincia)})</p>
      <p class="d-badge">${shape(c.stato)}${esc(c.etichetta)}</p>
      <p class="d-text">${esc(c.testo)}</p>
      <button type="button" class="d-btn" id="eco-sat">${state.sat ? `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2z"/><path d="M9 4v14M15 6v14"/></svg>Torna alla mappa` : `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7l8-4 8 4-8 4z"/><path d="M4 12l8 4 8-4M4 17l8 4 8-4"/></svg>Guarda dal satellite`}</button>
      <p class="d-note">${esc(c.dove)} Le immagini satellitari non sono datate: dove si è demolito, la foto può mostrare il lotto vuoto oppure com'era prima.</p>
      ${demList(c)}
      <h3 class="d-h">Fonti</h3>
      <ol class="d-src">${c.fonti.map((s) => `<li><a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.titolo)}</a></li>`).join("")}</ol>`);
    $("eco-sat").addEventListener("click", () => { const on = !state.sat; setSat(on); if (on) flyToCase(c, zi); });
    if (fly) { flyToCase(c, zi); $("detail-ttl").focus({ preventScroll: true }); }
  }

  /* ── the panel: tabs, year, legend, fold ── */
  function renderLegend() {
    const L = state.layer;
    const steps = (vars, breaks, unit) => `<div class="lg-steps">${vars.map((v) => `<i style="background:var(${v})"></i>`).join("")}</div>
      <div class="lg-ticks">${breaks.map((b, i) => `<span style="left:${(100 * (i + 1)) / 5}%">${f1(b).replace(",0", "")}${unit}</span>`).join("")}</div>`;
    $("years").hidden = L !== "regioni";
    $("pm").hidden = L !== "province";
    if (L === "regioni") {
      $("what").innerHTML = `Abitazioni abusive costruite ogni 100 autorizzate, ${state.year}<small>Stima dell'Istat per regione. Le regioni accoppiate hanno un solo valore.</small>`;
      $("legend").innerHTML = steps(R_VARS, REG_BREAKS, "");
      $("src").innerHTML = `Fonte: Istat, Bes 2024 (stima Cresme). Serie interrotta dopo il ${LASTY}. <button type="button" data-open-fonti>Fonti</button>`;
    } else if (L === "province") {
      const pm = state.pm, n = GP.features.filter((f) => f.properties[pm] != null).length;
      const k = CAPO.length, kNone = CAPO.filter((c) => c[pm] == null).length;
      const circles = k ? ` I cerchi sono i ${k} capoluoghi che hanno risposto.` : "";
      $("what").innerHTML = {
        pct: `Ordinanze di demolizione eseguite, in % delle emesse<small>Dal 2004 al 2022, nei Comuni che hanno risposto all'indagine di Legambiente, in ${n} province di cinque regioni.${circles}</small>`,
        pct_tr: `Immobili abusivi trascritti al patrimonio del Comune, in % delle ordinanze emesse<small>Se l'ordinanza non è eseguita entro 90 giorni, l'immobile passa al Comune e va trascritto nei registri immobiliari. Dal 2004 al 2022, nei Comuni che hanno risposto, in ${n} province.${circles}</small>`,
        pct_pr: `Pratiche trasmesse al prefetto, in % delle ordinanze emesse<small>Le ordinanze che il Comune non riesce a eseguire passano al prefetto (legge 120/2020, art. 10-bis). Pratiche da settembre 2020 al 2022, ordinanze dal 2004 al 2022, in ${n} province.${circles}</small>`
      }[pm];
      $("legend").innerHTML = steps(P_VARS, PM[pm].breaks, "%") + `<div class="lg-extra"><span><i style="background:var(--nodata)"></i>Nessun Comune ha risposto</span><span><i class="out"></i>Fuori dall'indagine</span>${k ? `<span><i class="capo"></i>Comune capoluogo</span>` : ""}${kNone ? `<span><i class="capo nd"></i>Capoluogo senza il dato</span>` : ""}</div>`;
      $("src").innerHTML = `Fonte: Legambiente, Abbatti l'abuso 2023, su dati dei Comuni. <button type="button" data-open-fonti>Fonti</button>`;
    } else {
      const tot = GC.features.reduce((s, f) => s + f.properties.euro, 0), nI = FI.length;
      const ex = [MAXEUR, 500000, 100000];
      const K = 21 / Math.sqrt(MAXEUR);
      $("what").innerHTML = `Contributi assegnati ai Comuni per demolire<small>${fInt(nI)} interventi in ${GC.features.length} Comuni, ${f1(tot / 1e6)} milioni di euro dal ${FONDO_ANNI[0]} al ${FONDO_ANNI[FONDO_ANNI.length - 1]}. Somme assegnate, non demolizioni eseguite.</small>`;
      $("legend").innerHTML = `<div class="lg-circles">${ex.map((v) => { const d = 2 * Math.max(2.5, K * Math.sqrt(v)); return `<span><i style="width:${d}px;height:${d}px"></i>${v >= 1e6 ? f1(v / 1e6) + " mln" : fInt(v / 1000) + " mila"}</span>`; }).join("")}<span><i class="ris" style="width:14px;height:14px"></i>con riserva</span></div>`;
      $("src").innerHTML = `Fonte: decreti del ministero delle Infrastrutture. <button type="button" data-open-fonti>Fonti</button>`;
    }
  }
  document.querySelector(".tabs").addEventListener("click", (e) => { const b = e.target.closest("[data-layer]"); if (b) setLayer(b.dataset.layer); });
  $("pm").addEventListener("click", (e) => { const b = e.target.closest("[data-pm]"); if (b) setPM(b.dataset.pm); });
  document.querySelector(".tabs").addEventListener("keydown", (e) => {
    const bs = [...document.querySelectorAll(".tabs button")], i = bs.indexOf(document.activeElement);
    if (i < 0 || !["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) return;
    e.preventDefault();
    const j = e.key === "Home" ? 0 : e.key === "End" ? bs.length - 1 : (i + (e.key === "ArrowRight" ? 1 : -1) + bs.length) % bs.length;
    bs[j].focus(); setLayer(bs[j].dataset.layer);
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
    $("panel-fold").setAttribute("aria-label", fold ? "Mostra note ed ecomostri" : "Riduci il pannello");
  }
  $("panel-fold").addEventListener("click", () => foldPanel($("panel").classList.contains("open")));

  /* ── notes in the sources dialog, from the same files ── */
  const provNotes = Object.values(PROVROWS).flatMap((r) => [r.nota, r.nota_pratiche].filter(Boolean).map((t) => `${r.provincia}: ${t}.`));
  const capoNotes = CAPO.filter((c) => c.nota).map((c) => `${c.comune}, il Comune capoluogo: ${c.nota}.`);
  const regNotes = DEM.filter((r) => r.nota).map((r) => `${r.regione === "Totale" ? "Totale delle cinque regioni" : r.regione}: ${r.nota}.`);
  $("notes-prov").innerHTML = [...provNotes, ...capoNotes, ...regNotes].map((t) => `<li>${esc(t)}</li>`).join("");
  const decs = [];
  for (const r of FI) {
    let d = decs.find((x) => x.decreto === r.decreto);
    if (!d) decs.push((d = { decreto: r.decreto, data: r.data, fonte: r.fonte, n: 0, eur: 0, ris: 0, elenchi: new Set() }));
    d.n++; d.eur += +r.contributo_euro; if (r.con_riserva) d.ris += +r.contributo_euro; d.elenchi.add(r.elenco);
  }
  $("notes-fondo").innerHTML = decs.map((d) => `<li><a href="${esc(d.fonte)}">Decreto ${esc(d.decreto)}</a>${/-/.test(d.data) ? ", " + esc(fDate(d.data)) : ""}: ${d.n} interventi, ${fCent(d.eur)}${d.ris ? `, di cui ${fCent(d.ris)} con riserva (elenco B)` : ""}${[...d.elenchi].some((e) => e.startsWith("B del")) ? `; è l'elenco B del decreto 285/2022 dopo l'integrazione, che lo sostituisce` : ""}.</li>`).join("") +
    `<li>In tutto: ${fInt(FI.length)} interventi in ${GC.features.length} Comuni, ${fCent(FI.reduce((s, r) => s + +r.contributo_euro, 0))}.</li>`;
  $("notes-eco").textContent = E.nota;

  setLayer("regioni");
  setYear(LASTY);
  foldPanel(phone.matches);
})();
