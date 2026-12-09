/* L'alcol in Italia: a map of the official data on alcohol, with a sidebar of filters and charts.
   Three indicators, one at a time: deaths from alcohol dependence or abuse by province (Istat, Health for All), hospital
   discharges for alcohol-related mental disorders by region (same source) and risky drinking by region (Istat survey, 2025).
   Every figure on screen is read from the files in data/, written by pipeline/build_data.py; none is typed here
   (the one exception is the Ministry of Health's count of people treated, written and cited in index.html). */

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
  const V = "2026-12-09a";
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const fInt = (v) => String(Math.round(v)).replace(/\B(?=(\d{3})+(?!\d))/g, ".");   // "7.816": it-IT drops the dot below 10.000
  const f1 = (v) => (v == null ? "–" : (Math.round(v * 10) / 10).toFixed(1).replace(".", ","));
  const fT = (v) => (Math.round(v * 10) % 10 ? f1(v) : fInt(v));   // an axis tick: 10, not 10,0
  const css = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  const get = (u) => fetch(u + "?v=" + V).then((r) => { if (!r.ok) throw new Error(u + " " + r.status); return r.json(); });

  let D, GP, GR;
  try { [D, GP, GR] = await Promise.all([get("data/dati.json"), get("data/province.geojson"), get("data/regioni.geojson")]); }
  catch (e) { console.error(e); $("map-error").hidden = false; return; }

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
  const regName = (k) => D.regioni[k];
  const regShort = (k) => D.regioni[k].replace("Provincia autonoma di ", "");
  const SEX = { T: "", M: "uomini", F: "donne" };
  const TIPI = {
    rischio: { key: "rischio_grezzo", nome: "Almeno un comportamento a rischio",
      what: "persone dagli 11 anni in su che bevono in almeno un modo a rischio",
      note: "Almeno uno dei due comportamenti: il consumo abituale oltre i limiti (più di due unità alcoliche al giorno per gli uomini, più di una per donne e anziani, qualsiasi consumo sotto i 18 anni) o il binge drinking (sei o più bicchieri in un'unica occasione)." },
    binge: { key: "binge", nome: "Binge drinking",
      what: "persone dagli 11 anni in su che fanno binge drinking",
      note: "Binge drinking: sei o più bicchieri di bevande alcoliche in un'unica occasione, almeno una volta nell'anno." },
    eccedentario: { key: "eccedentario", nome: "Consumo abituale eccedentario",
      what: "persone dagli 11 anni in su che bevono ogni giorno oltre i limiti",
      note: "Consumo abituale eccedentario: più di due unità alcoliche al giorno per gli uomini, più di una per le donne e per chi ha 65 anni o più, qualsiasi bevanda alcolica nell'anno sotto i 18 anni." }
  };

  const state = { ind: "morti", sesso: "T", tipo: "rischio", anno: RLAST, sel: null };
  const sex = () => (state.ind === "consumo" ? "T" : state.sesso);
  const level = () => (state.ind === "morti" ? "prov" : "reg");

  // the values of the current view: { key: number }, and Italy's
  function values() {
    const s = sex();
    if (state.ind === "morti") return Object.fromEntries(Object.entries(D.morti.province[s][PER]).map(([k, o]) => [k, o.v]));
    if (state.ind === "ricoveri") return Object.fromEntries(Object.entries(D.ricoveri.regioni[s][state.anno]).map(([k, o]) => [k, o.v]));
    const t = D.consumo[TIPI[state.tipo].key];
    return Object.fromEntries(Object.entries(t).filter(([k]) => k !== "IT"));
  }
  function italy() {
    const s = sex();
    if (state.ind === "morti") return D.morti.italia[s][PER].v;
    if (state.ind === "ricoveri") return D.ricoveri.italia[s][state.anno].v;
    return D.consumo[TIPI[state.tipo].key].IT;
  }
  const nameOf = (k) => (level() === "prov" ? PROV[k].nome : regName(k));
  const shortOf = (k) => (level() === "prov" ? PROV[k].nome : regShort(k));

  // five classes, quintiles: of the 107 provinces, of the 21 regions, and for the discharges of every year at once, so that a
  // colour means the same rate in 2010 and in 2024 (the regions grow lighter as the rate falls)
  const quant = (a, q) => { const s = [...a].sort((x, y) => x - y), i = (s.length - 1) * q, lo = Math.floor(i); return s[lo] + (s[Math.ceil(i)] - s[lo]) * (i - lo); };
  const nice = (v) => (v >= 10 ? Math.round(v) : Math.round(v * 10) / 10);
  function breaks() {
    let all;
    if (state.ind === "ricoveri") all = RYEARS.flatMap((y) => Object.values(D.ricoveri.regioni[sex()][y]).map((o) => o.v));
    else all = Object.values(values());
    // many zeros (the women's deaths: a fifth of the provinces had none) make the first class "none", the others quartiles
    const pos = all.filter((v) => v > 0);
    const b = quant(all, 0.2) > 0 ? [0.2, 0.4, 0.6, 0.8].map((q) => nice(quant(all, q))) : [Math.min(...pos), ...[0.25, 0.5, 0.75].map((q) => nice(quant(pos, q)))];
    for (let i = 1; i < b.length; i++) if (b[i] <= b[i - 1]) b[i] = b[i - 1] + (b[i - 1] >= 10 ? 1 : 0.1);
    return { b, min: Math.min(...all), max: Math.max(...all) };
  }
  const cls = (v, b) => (v == null ? -1 : b.filter((x) => v >= x).length);

  /* ── words ── */
  function unit(short) {
    if (state.ind === "morti") return short ? "morti l'anno per milione" : "morti l'anno ogni milione di abitanti";
    if (state.ind === "ricoveri") return short ? "ricoveri per 100.000" : "ricoveri ogni 100.000 abitanti";
    return short ? "%" : "per cento";
  }
  const fv = (v) => (state.ind === "consumo" ? f1(v) + "%" : f1(v));
  function title() {
    const s = SEX[sex()];
    if (state.ind === "morti") return { t: "Morti per dipendenza o abuso di alcol" + (s ? `, ${s}` : ""), sub: `Morti l'anno ogni milione di abitanti, media ${PER_T}, per provincia di residenza.` };
    if (state.ind === "ricoveri") return { t: "Ricoveri per disturbi psichici da alcol" + (s ? `, ${s}` : ""), sub: `Ricoveri ogni 100.000 abitanti nel ${state.anno}, per regione di residenza.` };
    return { t: TIPI[state.tipo].nome, sub: `Per cento delle ${TIPI[state.tipo].what}, per regione, ${CY}.` };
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
  if (RANGED.length) fact("ambigue", RANGED.map(([k, o]) => `tra ${fInt(o.nmin)} e ${fInt(o.nmax)} a ${PROV[k].nome}`).join(", ").replace(/, ([^,]*)$/, " e $1"));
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
    return `<button type="button" class="tbl-toggle" aria-expanded="${open}" aria-controls="${id}">${open ? "Nascondi la tabella" : "Mostra la tabella"}</button>
      <table class="ch-table" id="${id}"${open ? "" : " hidden"}><thead><tr>${head.map((h) => `<th scope="col">${h}</th>`).join("")}</tr></thead>
      <tbody>${rows.map((r) => `<tr>${r.map((c, i) => (i === 0 && rowHead !== false ? `<th scope="row">${c}</th>` : `<td>${c}</td>`)).join("")}</tr>`).join("")}</tbody></table>`;
  }
  function wireTable(el) {
    const b = el.querySelector(".tbl-toggle");
    if (!b) return;
    b.addEventListener("click", () => {
      const t = $(b.getAttribute("aria-controls")), open = t.hidden;
      t.hidden = !open; b.setAttribute("aria-expanded", open); b.textContent = open ? "Nascondi la tabella" : "Mostra la tabella";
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
    o.x.forEach((x, i) => { if ((n - 1 - i) % every === 0) g += `<text class="ax" x="${X(i)}" y="${H - 6}" text-anchor="middle">${x}</text>`; });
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
      const i = +r.dataset.i, on = () => showTip(el, m.l + gw * i + gw / 2, Y(Math.max(...o.series.map((s) => s.v[i]))), `<b>${esc(o.cats[i])} anni</b><br>${o.series.map((s) => `${esc(s.name)}: ${o.fmt(s.v[i])}`).join("<br>")}`);
      r.addEventListener("pointerenter", on); r.addEventListener("pointerdown", on); r.addEventListener("pointerleave", () => hideTip(el));
    });
    wireTable(el);
  }

  // the ranking: horizontal bars, highest first; the dashed line is Italy. With the provinces, the first 15 (and the selected one)
  function rankChart() {
    const el = $("ch-rank"), vals = values(), it = italy();
    const all = Object.entries(vals).filter(([, v]) => v != null).sort((a, b) => b[1] - a[1] || shortOf(a[0]).localeCompare(shortOf(b[0]), "it"));
    const TOP = level() === "prov" ? 15 : all.length;
    let rows = all.slice(0, TOP);
    const selIn = state.sel && vals[state.sel] != null && !rows.some(([k]) => k === state.sel);
    if (selIn) rows = [...rows, null, all.find(([k]) => k === state.sel)];
    const W = Math.max(260, el.clientWidth), lw = 122, vw = 46, rh = 17, m = { t: 6, b: 22 };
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
    const n = all.length, what = level() === "prov" ? "province" : "regioni e province autonome";
    el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${esc(`Classifica delle ${what}: ${title().t}. Al primo posto ${nameOf(all[0][0])}, ${fv(all[0][1])}; Italia ${fv(it)}.`)}">${g}</svg>
      <div class="ch-tip" hidden></div>
      <div class="ch-key"><span><i class="sq"></i>${level() === "prov" ? "Provincia" : "Regione"}</span><span><i class="it"></i>Italia, ${fv(it)}</span></div>
      <p class="ch-cap">${level() === "prov" ? `Le ${TOP} province con il valore più alto su ${n}${selIn ? ", poi quella scelta" : ""}; tutte nella tabella.` : `Tutte le ${n} regioni e province autonome.`} Tocca una barra per vederla sulla mappa.</p>
      ${tableBlock(el, "ch-rank-t", ["#", level() === "prov" ? "Provincia" : "Regione", unit(true).replace(/^%$/, "per cento")],
        all.map(([k, v]) => [String(rankOf(k)), `<button type="button" class="linklike" data-pick="${k}">${esc(nameOf(k))}</button>`, fv(v)]), false)}`;
    el.querySelectorAll(".row-hit").forEach((r) => {
      const k = r.dataset.k, y = +r.getAttribute("y");
      r.addEventListener("pointerenter", () => showTip(el, X(vals[k]), y + 2, `<b>${esc(nameOf(k))}</b><br>${fv(vals[k])} ${esc(unit(true).replace(/^%$/, ""))}<br>${rankOf(k)}ª su ${n}`));
      r.addEventListener("pointerleave", () => hideTip(el));
      r.addEventListener("click", () => pick(k, true));
    });
    el.querySelectorAll("[data-pick]").forEach((b) => b.addEventListener("click", () => pick(b.dataset.pick, true)));
    wireTable(el);
    $("rank-sub").textContent = level() === "prov" ? `province, ${PER_T}` : state.ind === "ricoveri" ? `regioni, ${state.anno}` : `regioni, ${CY}`;
  }

  function nationalCharts() {
    const sm = D.serie_morti;
    lineChart($("ch-morti"), {
      x: sm.anni, series: [{ name: "Uomini", v: sm.M, cls: "m" }, { name: "Donne", v: sm.F, cls: "f" }], fmt: (v) => fInt(v),
      label: `Morti per dipendenza o abuso di alcol in Italia, dal ${sm.anni[0]} al ${sm.anni[sm.anni.length - 1]}: nel ${sm.anni[sm.anni.length - 1]} ${fInt(sm.M[sm.M.length - 1])} uomini e ${fInt(sm.F[sm.F.length - 1])} donne.`,
      cap: "Decessi avvenuti in Italia con causa iniziale la dipendenza o l'abuso di alcol. Fonte: Istat, Health for All.",
      head: ["Anno", "Uomini", "Donne", "Totale"], extra: (i) => fInt(sm.M[i] + sm.F[i])
    });
    const sr = D.serie_ricoveri;
    lineChart($("ch-ricoveri"), {
      x: sr.anni, series: [{ name: "Uomini", v: sr.M, cls: "m" }, { name: "Donne", v: sr.F, cls: "f" }], fmt: (v) => fInt(v),
      label: `Ricoveri per disturbi psichici da alcol in Italia, dal ${sr.anni[0]} al ${sr.anni[sr.anni.length - 1]}: nel ${sr.anni[sr.anni.length - 1]} ${fInt(sr.M[sr.M.length - 1])} ricoveri di uomini e ${fInt(sr.F[sr.F.length - 1])} di donne.`,
      cap: `Dimissioni dagli ospedali italiani, ricoveri ordinari e day hospital. Ogni 100.000 abitanti erano ${f1(sr.tasso_T[0])} nel ${sr.anni[0]} e ${f1(sr.tasso_T[sr.tasso_T.length - 1])} nel ${sr.anni[sr.anni.length - 1]}. Fonte: Istat, Health for All, su dati del ministero della Salute.`,
      head: ["Anno", "Uomini", "Donne", "Ogni 100.000"], extra: (i) => f1(sr.tasso_T[i])
    });
    const e = D.eta;
    groupChart($("ch-eta"), {
      cats: e.classi.map((c) => c.replace(" e più", "+")), series: [{ name: "Uomini", v: e.rischio_M, cls: "m" }, { name: "Donne", v: e.rischio_F, cls: "f" }], fmt: (v) => f1(v) + "%",
      label: `Persone con almeno un comportamento a rischio nel bere, per età e sesso, ${CY}: in tutto ${f1(e.totale_M)}% degli uomini e ${f1(e.totale_F)}% delle donne dagli 11 anni in su.`,
      cap: `Per cento delle persone della stessa età e sesso, ${CY}: in tutto ${f1(e.totale_M)}% degli uomini e ${f1(e.totale_F)}% delle donne. Sotto i 18 anni è a rischio chi beve qualsiasi bevanda alcolica nell'anno: per questo il valore dei 16-17enni è così alto. Fonte: Istat, Aspetti della vita quotidiana.`,
      head: ["Età", "Uomini", "Donne"]
    });
  }

  /* ── the card: Italy, or the selected area ── */
  function card() {
    const el = $("card"), k = state.sel, s = sex(), sx = SEX[s] ? ` · ${SEX[s][0].toUpperCase() + SEX[s].slice(1)}` : "";
    const row = (a, b) => `<dt>${a}</dt><dd>${b}</dd>`;
    const vals = values(), n = Object.values(vals).filter((v) => v != null).length;
    const rankOf = (key) => 1 + Object.values(vals).filter((v) => v > vals[key]).length;
    let place, sub, big, small, rows = "", note = "", spark = false;
    if (state.ind === "morti") {
      const o = k ? D.morti.province[s][PER][k] : D.morti.italia[s][PER];
      place = k ? `${PROV[k].nome} <span class="c-sigla">(${esc(PROV[k].sigla)})</span>` : "Italia";
      sub = k ? (regOf(k) === "21" || regOf(k) === "22" ? "Provincia autonoma" : `Provincia · ${esc(regName(regOf(k)))}`) + sx : `Tutte le province${sx}`;
      big = f1(o.v); small = `morti l'anno ogni milione di abitanti, media ${PER_T}`;
      rows += row(k ? `Morti in ${NYEARS} anni` : `Morti di residenti in ${NYEARS} anni`, fInt(o.n) + (o.nmin != null ? ` <span class="c-range">(tra ${fInt(o.nmin)} e ${fInt(o.nmax)})</span>` : ""))
        + row("Abitanti, in media", fInt(o.pop));
      if (k) {
        rows += row("Posizione", `${rankOf(k)}ª su ${n}`);
        if (regOf(k) !== "21" && regOf(k) !== "22") rows += row(esc(regName(regOf(k))), f1(D.morti.regioni[s][PER][regOf(k)].v));
        rows += row("Italia", f1(D.morti.italia[s][PER].v));
        if (o.n < 10) note = `Sono pochi casi: un decesso in più o in meno in cinque anni sposterebbe il valore di ${f1(1e6 / (NYEARS * o.pop))}.`;
      } else {
        rows += row("Uomini", f1(D.morti.italia.M[PER].v)) + row("Donne", f1(D.morti.italia.F[PER].v));
        if (s === "T") rows += row(`Decessi avvenuti in Italia, ${PER_T}`, fInt(PLACE));
      }
    } else if (state.ind === "ricoveri") {
      const y = state.anno, o = k ? D.ricoveri.regioni[s][y][k] : D.ricoveri.italia[s][y];
      place = k ? esc(regName(k)) : "Italia"; sub = (k ? (k > "20" ? "Provincia autonoma" : "Regione") : "Tutte le regioni") + ` · ${y}${sx}`;
      big = f1(o.v); small = `ricoveri ogni 100.000 abitanti nel ${y}`;
      const first = k ? D.ricoveri.regioni[s][RFIRST][k].v : D.ricoveri.italia[s][RFIRST].v;
      rows += row(`Nel ${RFIRST}`, f1(first));
      if (k) rows += row("Posizione", `${rankOf(k)}ª su ${n}`) + row(`Italia nel ${y}`, f1(D.ricoveri.italia[s][y].v));
      else rows += row(`Ricoveri nel ${y}`, fInt(o.n)) + row("Uomini", f1(D.ricoveri.italia.M[y].v)) + row("Donne", f1(D.ricoveri.italia.F[y].v));
      spark = true;
    } else {
      const C = D.consumo, key = k || "IT", t = TIPI[state.tipo];
      place = k ? esc(regName(k)) : "Italia"; sub = (k ? (k > "20" ? "Provincia autonoma" : "Regione") : "Tutte le regioni") + ` · ${CY}`;
      big = f1(C[t.key][key]) + "%"; small = t.what;
      rows += row("Almeno un comportamento a rischio", f1(C.rischio_grezzo[key]) + "%") + row("… standardizzato per età", f1(C.rischio[key]) + "%")
        + row("Binge drinking", f1(C.binge[key]) + "%") + row("Consumo abituale eccedentario", f1(C.eccedentario[key]) + "%");
      if (k) rows += row("Posizione", `${rankOf(k)}ª su ${n}`) + row("Italia", f1(C[t.key].IT) + "%");
    }
    el.innerHTML = `<h2 class="c-place" id="c-place">${place}</h2><p class="c-sub">${sub}</p>
      <p class="c-big">${big}<small>${small}</small></p>
      <dl class="c-rows">${rows}</dl>${note ? `<p class="c-note">${note}</p>` : ""}
      ${spark ? `<div class="chart" id="ch-card"></div>` : ""}
      ${k ? `<button type="button" class="c-back" id="c-back">Torna all'Italia</button>` : ""}`;
    if (spark) {
      const ys = RYEARS, it = ys.map((y) => D.ricoveri.italia[s][y].v);
      const series = k ? [{ name: regShort(k), v: ys.map((y) => D.ricoveri.regioni[s][y][k].v), cls: "a" }, { name: "Italia", v: it, cls: "b" }] : [{ name: "Italia", v: it, cls: "a" }];
      lineChart($("ch-card"), { x: ys, series, fmt: f1, h: 130, label: `Ricoveri ogni 100.000 abitanti, ${k ? regName(k) + " e Italia" : "Italia"}, dal ${RFIRST} al ${RLAST}.`,
        cap: `Ricoveri ogni 100.000 abitanti, dal ${RFIRST} al ${RLAST}.`, head: ["Anno", ...series.map((x) => x.name)] });
    }
    if (k) $("c-back").addEventListener("click", () => pick(null, true));
  }

  /* ── the filters ── */
  function controls() {
    document.querySelectorAll("[data-sesso]").forEach((b) => {
      const dis = state.ind === "consumo" && b.dataset.sesso !== "T";
      b.disabled = dis; b.setAttribute("aria-pressed", b.dataset.sesso === sex());
    });
    document.querySelectorAll("[data-tipo]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.tipo === state.tipo));
    $("g-tipo").hidden = state.ind !== "consumo";
    $("g-anno").hidden = state.ind !== "ricoveri";
    $("anno").value = state.anno; $("anno-out").textContent = state.anno;
    $("f-note").textContent = state.ind === "morti"
      ? `Per provincia di residenza, somma dei cinque anni ${PER_T}: in ogni provincia i morti sono pochi, la scheda dice quanti.`
      : state.ind === "ricoveri" ? `Per regione di residenza; Bolzano e Trento sono separate. Health for All non li dà per provincia.`
      : TIPI[state.tipo].note + " Le tavole regionali dell'Istat non distinguono uomini e donne.";
  }
  function legend() {
    const { b, min, max } = breaks(), t = title();
    $("what").innerHTML = `${esc(t.t)}<small>${esc(t.sub)}</small>`;
    const ticks = [min, ...b, max], pos = [0, 20, 40, 60, 80, 100];
    const f = (v) => (v === 0 ? "0" : state.ind === "consumo" ? f1(v) : v >= 10 ? fInt(v) : f1(v));
    const zero = min === 0 && b[0] > 0 && !Object.values(values()).some((v) => v > 0 && v < b[0]);
    $("lg-ticks").innerHTML = ticks.map((v, i) => `<span style="left:${pos[i]}%">${i === 0 ? f(Math.floor(v * 10) / 10) : i === 5 ? f(Math.ceil(v * 10) / 10) : f(v)}</span>`).join("");
    if ($("map-key")) $("map-key").innerHTML = `<p class="mk-t">${esc(state.ind === "consumo" ? "Per cento" : unit(true)[0].toUpperCase() + unit(true).slice(1))}</p>
      <div class="lg-steps">${[1, 2, 3, 4, 5].map((i) => `<i style="background:var(--r${i})"></i>`).join("")}</div>
      <div class="lg-ticks"><span style="left:0">${f(Math.floor(min * 10) / 10)}</span><span style="left:40%">${f(b[1])}</span><span style="left:100%">${f(Math.ceil(max * 10) / 10)}</span></div>`;
    $("lg-text").textContent = zero
      ? `Cinque classi, dal più chiaro al più scuro: nessun decesso, poi da ${f(b[0])} a ${f(b[1])}, fino a ${f(b[2])}, fino a ${f(b[3])}, oltre ${f(b[3])} ${unit(true)}.`
      : `Cinque classi, dal più chiaro al più scuro: fino a ${f(b[0])}, poi fino a ${f(b[1])}, ${f(b[2])}, ${f(b[3])}, oltre ${f(b[3])} ${unit(true)}.`;
    $("src").innerHTML = (state.ind === "consumo" ? "Fonte: Istat, Aspetti della vita quotidiana, 2025." : "Fonte: Istat, Health for All - Italia, giugno 2026.")
      + ` <button type="button" data-open-fonti>Come sono calcolati</button>`;
  }

  /* ── map ── */
  if (!window.maplibregl) { $("map-error").hidden = false; }
  let map = null, popup = null, hoverK = null;
  const sys = matchMedia("(prefers-color-scheme: dark)");
  const isDark = () => document.documentElement.dataset.theme === "dark" || (document.documentElement.dataset.theme !== "light" && sys.matches);
  const ITALY = [[6.6, 36.6], [18.55, 47.1]];

  // OpenFreeMap (OpenStreetMap data, no key): positron in light mode, dark in dark mode, with only place names and the
  // land in the page's --paper-2, the surface the ramp was checked against (app.css)
  const LIGHT = {
    background: { "background-color": "#EFE9DF" }, road_area_pier: { "fill-color": "#EFE9DF" }, road_pier: { "line-color": "#EFE9DF" },
    water: { "fill-color": "#E4DDD0" }, waterway: { "line-color": "#DCD3C4" }, building: { "fill-color": "#E8E1D5" },
    highway_path: { "line-color": "#E6DFD2" }, highway_minor: { "line-color": "#E2DACC" },
    boundary_2: { "line-color": "#C9BFAD" }, boundary_disputed: { "line-color": "#C9BFAD" }
  };
  const DARK = {
    background: { "background-color": "#211C1E" }, road_area_pier: { "fill-color": "#211C1E" }, road_pier: { "line-color": "#211C1E" },
    water: { "fill-color": "#18141A" }, waterway: { "line-color": "#18141A" }, building: { "fill-color": "#1C1719", "fill-outline-color": "#2A2427" },
    highway_path: { "line-color": "#2A2427" }, highway_minor: { "line-color": "#262022" }, highway_major_inner: { "line-color": "#262022" },
    highway_major_subtle: { "line-color": "#2E282B" }, highway_motorway_subtle: { "line-color": "#262022" },
    railway: { "line-color": "#2E282B" }, railway_minor: { "line-color": "#2E282B" }, railway_transit: { "line-color": "#2E282B" },
    railway_dashline: { "line-color": "#211C1E" }, railway_minor_dashline: { "line-color": "#211C1E" }, railway_transit_dashline: { "line-color": "#211C1E" },
    "boundary_country_z0-4": { "line-color": "#433A3E" }, "boundary_country_z5-": { "line-color": "#433A3E" }
  };
  function tidy(style, dark) {
    const name = ["coalesce", ["get", "name:it"], ["get", "name"]];
    const out = [];
    for (const l of style.layers) {
      if (l.type === "symbol") {
        if (l["source-layer"] !== "place" || /country|state|continent/.test(l.id)) continue;
        const { "icon-image": _i, "icon-size": _s, "icon-optional": _o, "icon-allow-overlap": _a, ...layout } = l.layout;
        l.layout = { ...layout, "text-field": name, "text-anchor": "center", "text-offset": [0, 0] };
        l.paint = { ...l.paint, "text-color": dark ? "#E6DDD8" : "#2A2326", "text-halo-color": dark ? "#18141A" : "#F7F3EC", "text-halo-width": 1.6, "text-halo-blur": 0.3 };
        if (/city/.test(l.id)) {
          out.push({ ...l, id: l.id + "-big", minzoom: 4, maxzoom: 7, filter: ["all", l.filter, ["<=", ["get", "rank"], 5]] });
          l.minzoom = 7;
        } else if (/town/.test(l.id)) l.minzoom = 9;
        else if (/village/.test(l.id)) l.minzoom = 11;
        else l.minzoom = 13;
        out.push(l);
        continue;
      }
      if (/^(park|landcover_|landuse_|boundary_3$|boundary_state$)/.test(l.id)) continue;
      const T = dark ? DARK : LIGHT;
      if (T[l.id]) l.paint = { ...l.paint, ...T[l.id] };
      else if (/casing/.test(l.id) && l.type === "line") l.paint = { ...l.paint, "line-color": dark ? "#2E282B" : "#E2DACC" };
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
    paintMap();
  }
  function paintMap() {
    if (!map || !map.getLayer("prov-fill")) return;
    const p = level() === "prov";
    map.setLayoutProperty("prov-fill", "visibility", p ? "visible" : "none");
    map.setLayoutProperty("prov-line", "visibility", p ? "visible" : "none");
    map.setLayoutProperty("reg-fill", "visibility", p ? "none" : "visible");
    map.setPaintProperty(p ? "prov-fill" : "reg-fill", "fill-color", fillExpr(level()));
    map.setPaintProperty("reg-line", "line-width", p ? ["interpolate", ["linear"], ["zoom"], 4, 1.1, 9, 2.6] : ["interpolate", ["linear"], ["zoom"], 4, 0.7, 9, 1.6]);
    const f = (k) => ["==", ["get", "k"], k || ""];
    map.setFilter("hov", f(p ? hoverK : null)); map.setFilter("hov-r", f(p ? null : hoverK));
    map.setFilter("sel", f(p ? state.sel : null)); map.setFilter("sel-r", f(p ? null : state.sel));
    const lv = document.querySelector(".map-level");
    if (lv) lv.textContent = p ? `Province · ${PER_T}` : state.ind === "ricoveri" ? `Regioni · ${state.anno}` : `Regioni · ${CY}`;
  }
  const tipHTML = (k) => {
    const v = values()[k];
    let extra = "";
    if (state.ind === "morti") extra = `<br>${fInt(D.morti.province[sex()][PER][k].n)} morti in ${NYEARS} anni`;
    return `<b>${esc(nameOf(k))}</b><br>${fv(v)} ${esc(state.ind === "consumo" ? "" : unit(true))}${extra}`;
  };
  const bboxOf = (k) => (level() === "prov" ? PROV[k] : REGB[k]).bbox;
  const pad = () => (matchMedia("(max-width: 860px)").matches ? 24 : 36);
  function flyTo(k) {
    if (!map) return;
    if (!k) { map.fitBounds(ITALY, { padding: 20, duration: reduce.matches ? 0 : 700 }); return; }
    const b = bboxOf(k);
    map.fitBounds([[b[0], b[1]], [b[2], b[3]]], { padding: pad(), maxZoom: 8.5, duration: reduce.matches ? 0 : 700 });
  }

  if (window.maplibregl) {
    try {
      map = new maplibregl.Map({
        container: "map", style: clone(await baseStyle(isDark())), bounds: ITALY, fitBoundsOptions: { padding: 20 },
        minZoom: 4, maxZoom: 11, maxBounds: [[-4, 31], [28, 52]], dragRotate: false, pitchWithRotate: false,
        attributionControl: { compact: true }
      });
    } catch (e) { console.error(e); $("map-error").hidden = false; }
  }
  if (map) {
    map.touchZoomRotate.disableRotation();
    map.once("load", () => map.fitBounds(ITALY, { padding: 20, duration: 0 }));
    new ResizeObserver(() => map.resize()).observe($("map"));
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");
    map.addControl({
      onAdd() {
        const c = document.createElement("div"); c.className = "maplibregl-ctrl maplibregl-ctrl-group ctl-reset";
        c.innerHTML = `<button type="button" title="Tutta l'Italia" aria-label="Torna a tutta l'Italia"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/><circle cx="12" cy="12" r="2.4"/></svg></button>`;
        c.querySelector("button").addEventListener("click", () => flyTo(null)); return c;
      }, onRemove() {}
    }, "top-right");
    const lv = document.createElement("p"); lv.className = "map-level"; lv.setAttribute("aria-hidden", "true"); $("map").parentNode.appendChild(lv);
    const mk = document.createElement("div"); mk.className = "map-key"; mk.id = "map-key"; mk.setAttribute("aria-hidden", "true"); $("map").parentNode.appendChild(mk);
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

    const fills = ["prov-fill", "reg-fill"];
    const keyAt = (e) => { const f = map.queryRenderedFeatures(e.point, { layers: fills.filter((l) => map.getLayer(l)) })[0]; return f ? f.properties.k : null; };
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
  }
  document.querySelectorAll('input[name="ind"]').forEach((r) => r.addEventListener("change", () => {
    const was = level();
    state.ind = r.value;
    // a province selected: its region stays selected on the regional maps; going back to the provinces, Italy
    if (state.sel && was !== level()) state.sel = was === "prov" ? regOf(state.sel) : null;
    stop(); if (popup) popup.remove();
    update();
  }));
  document.querySelectorAll("[data-sesso]").forEach((b) => b.addEventListener("click", () => { state.sesso = b.dataset.sesso; update(); }));
  document.querySelectorAll("[data-tipo]").forEach((b) => b.addEventListener("click", () => { state.tipo = b.dataset.tipo; update(); }));
  $("anno").addEventListener("input", (e) => { state.anno = +e.target.value; stop(); update(); });
  let timer = null;
  function stop() { clearInterval(timer); timer = null; $("play").setAttribute("aria-pressed", "false"); $("play").setAttribute("aria-label", "Fai scorrere gli anni"); }
  $("play").addEventListener("click", () => {
    if (timer) return stop();
    if (state.anno >= RLAST) state.anno = RFIRST;
    $("play").setAttribute("aria-pressed", "true"); $("play").setAttribute("aria-label", "Ferma");
    update();
    timer = setInterval(() => {
      if (state.anno >= RLAST) return stop();
      state.anno += 1; update();
    }, 900);
  });

  update();
  nationalCharts();
  // redraw the charts at the new width when the sidebar changes size
  let lastW = $("side").clientWidth, rt = null;
  new ResizeObserver(() => {
    const w = $("side").clientWidth;
    if (w === lastW) return;
    lastW = w; clearTimeout(rt);
    rt = setTimeout(() => { nationalCharts(); card(); rankChart(); }, 120);
  }).observe($("side"));
})();
