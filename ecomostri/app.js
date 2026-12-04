/* Ecomostri — charts drawn from data/dati.json, data/regioni.json, data/demolizioni.csv and data/ecomostri.json.
   Every chart is SVG, redrawn at the width of its column; every chart has a hover/focus readout and a table. */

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

(async function () {
  const NS = "http://www.w3.org/2000/svg";
  const f1 = (v) => (v == null ? "–" : v.toLocaleString("it-IT", { minimumFractionDigits: 1, maximumFractionDigits: 1 }));
  const fInt = (v) => String(Math.round(v)).replace(/\B(?=(\d{3})+(?!\d))/g, ".");  // "4.420", as in the text: it-IT drops the dot below 10.000
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  const get = (u) => fetch(u).then((r) => { if (!r.ok) throw new Error(u + " " + r.status); return r.json(); });
  let D, G, E = null;
  try {
    [D, G] = await Promise.all([get("data/dati.json"), get("data/regioni.json")]);
  } catch (e) { console.error(e); return; }
  try { E = await get("data/ecomostri.json"); } catch (e) { E = null; }

  const YEARS = D.anni;
  const A = D.abusivismo.aree;
  const UNITS = D.abusivismo.unita;

  /* ── helpers ── */
  function tipFor(plot) {
    let t = plot.querySelector(".tip");
    if (!t) { t = document.createElement("div"); t.className = "tip"; t.setAttribute("aria-hidden", "true"); plot.appendChild(t); }
    return t;
  }
  function placeTip(t, plot, x, y) {
    const pw = plot.clientWidth, tw = t.offsetWidth, th = t.offsetHeight;
    let left = x + 14; if (left + tw > pw) left = x - tw - 14; if (left < 0) left = Math.max(0, Math.min(pw - tw, x - tw / 2));
    let top = y - th - 12; if (top < -8) top = y + 16;
    t.style.left = left + "px"; t.style.top = top + "px";
  }
  function onWidth(el, draw) {
    let w = 0;
    const ro = new ResizeObserver(() => { const nw = Math.round(el.clientWidth); if (nw && nw !== w) { w = nw; draw(nw); } });
    ro.observe(el);
  }
  function table(details, head, rows) {
    const t = details.querySelector("table");
    t.innerHTML = "<thead><tr>" + head.map((h) => `<th scope="col">${esc(h)}</th>`).join("") + "</tr></thead><tbody>" +
      rows.map((r) => "<tr>" + r.map((c, i) => (i === 0 ? `<th scope="row">${esc(c)}</th>` : `<td>${esc(c)}</td>`)).join("") + "</tr>").join("") + "</tbody>";
  }
  const css = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

  /* ── 1. the three macro-areas and Italy, 2004-2022 ── */
  const SERIES = [
    { key: "Mezzogiorno", name: "Mezzogiorno", c: "var(--s-sud)" },
    { key: "Centro", name: "Centro", c: "var(--s-centro)" },
    { key: "Italia", name: "Italia", c: "var(--s-it)" },
    { key: "Nord", name: "Nord", c: "var(--s-nord)" },
  ];
  (function trend() {
    const plot = document.getElementById("plot-trend");
    if (!plot) return;
    table(document.getElementById("tbl-trend"), ["Territorio", ...YEARS.map(String)], SERIES.map((s) => [s.name, ...A[s.key].map(f1)]));
    let state = null;
    function draw(W) {
      const narrow = W < 520;
      const H = narrow ? 290 : 340;
      const m = { l: 30, r: narrow ? 104 : 124, t: 14, b: 26 };
      const iw = W - m.l - m.r, ih = H - m.t - m.b;
      const ymax = 50;
      const x = (i) => m.l + (i / (YEARS.length - 1)) * iw;
      const y = (v) => m.t + ih - (v / ymax) * ih;
      const step = narrow ? 6 : 3;
      let s = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-labelledby="t-trend" tabindex="0"><g class="ax">`;
      for (let v = 0; v <= ymax; v += 10) {
        s += `<line x1="${m.l}" x2="${W - m.r + 8}" y1="${y(v)}" y2="${y(v)}" class="${v === 0 ? "base" : ""}"/>`;
        s += `<text x="${m.l - 6}" y="${y(v) + 4}" text-anchor="end">${v}</text>`;
      }
      YEARS.forEach((yr, i) => { if ((yr - YEARS[0]) % step === 0 || i === YEARS.length - 1 && !narrow) s += `<text x="${x(i)}" y="${H - 6}" text-anchor="middle">${yr}</text>`; });
      s += `</g>`;
      // annotation: the peak of the Mezzogiorno
      const mz = A.Mezzogiorno, pk = mz.indexOf(Math.max(...mz));
      s += `<text x="${x(pk)}" y="${y(mz[pk]) - 11}" text-anchor="middle" class="lab-v">${f1(mz[pk])} nel ${YEARS[pk]}</text>`;
      for (const se of [...SERIES].reverse()) {
        const d = A[se.key].map((v, i) => (i ? "L" : "M") + x(i).toFixed(1) + " " + y(v).toFixed(1)).join("");
        s += `<path d="${d}" fill="none" stroke="${se.c}" stroke-width="${se.key === "Italia" ? 2.5 : 2}" stroke-linejoin="round" stroke-linecap="round"/>`;
      }
      // end labels, pushed apart where they collide, with a leader line when moved
      const last = YEARS.length - 1;
      const ends = SERIES.map((se) => ({ se, v: A[se.key][last], y0: y(A[se.key][last]) })).sort((a, b) => a.y0 - b.y0);
      const gap = 16;
      ends.forEach((e, i) => { e.y = e.y0; if (i && e.y < ends[i - 1].y + gap) e.y = ends[i - 1].y + gap; });
      for (let i = ends.length - 1; i >= 0; i--) { if (ends[i].y > m.t + ih + 4) ends[i].y = m.t + ih + 4; if (i < ends.length - 1 && ends[i].y > ends[i + 1].y - gap) ends[i].y = ends[i + 1].y - gap; }
      const lx = x(last) + 12;
      for (const e of ends) {
        if (Math.abs(e.y - e.y0) > 2) s += `<path class="leader" d="M${x(last) + 6} ${e.y0}L${lx - 3} ${e.y}" fill="none"/>`;
        s += `<circle cx="${x(last)}" cy="${e.y0}" r="4" fill="${e.se.c}" stroke="var(--paper)" stroke-width="2"/>`;
        s += `<text x="${lx}" y="${e.y + 4}" class="lab">${e.se.name} <tspan class="lab-v">${f1(e.v)}</tspan></text>`;
      }
      s += `<line class="cross" x1="0" x2="0" y1="${m.t}" y2="${m.t + ih}" visibility="hidden"/><g class="hov"></g>`;
      s += `<rect x="${m.l}" y="${m.t}" width="${iw}" height="${ih}" fill="transparent" class="hit"/></svg>`;
      plot.innerHTML = s;
      state = { x, y, m, iw, W };
      const svg = plot.querySelector("svg"), tip = tipFor(plot), cross = svg.querySelector(".cross"), hov = svg.querySelector(".hov");
      let cur = null;
      function show(i) {
        cur = i;
        const X = x(i);
        cross.setAttribute("x1", X); cross.setAttribute("x2", X); cross.setAttribute("visibility", "visible");
        hov.innerHTML = SERIES.map((se) => `<circle cx="${X}" cy="${y(A[se.key][i])}" r="4.5" fill="${se.c}" stroke="var(--paper)" stroke-width="2"/>`).join("");
        tip.innerHTML = `<b>${YEARS[i]}</b>` + SERIES.map((se) => `<div class="row"><span><i style="--c:${se.c}"></i>${se.name}</span><b>${f1(A[se.key][i])}</b></div>`).join("");
        tip.classList.add("on");
        const r = svg.getBoundingClientRect(), k = r.width / W;
        placeTip(tip, plot, X * k, y(A.Mezzogiorno[i]) * k);
      }
      function hide() { cross.setAttribute("visibility", "hidden"); hov.innerHTML = ""; tip.classList.remove("on"); cur = null; }
      function idx(ev) {
        const r = svg.getBoundingClientRect(), px = ((ev.clientX - r.left) / r.width) * W;
        return Math.max(0, Math.min(YEARS.length - 1, Math.round(((px - m.l) / iw) * (YEARS.length - 1))));
      }
      svg.addEventListener("pointermove", (ev) => show(idx(ev)));
      svg.addEventListener("pointerleave", hide);
      svg.addEventListener("focus", () => show(cur ?? YEARS.length - 1));
      svg.addEventListener("blur", hide);
      svg.addEventListener("keydown", (ev) => {
        if (ev.key === "ArrowLeft" || ev.key === "ArrowRight") { ev.preventDefault(); show(Math.max(0, Math.min(YEARS.length - 1, (cur ?? YEARS.length - 1) + (ev.key === "ArrowLeft" ? -1 : 1)))); }
        if (ev.key === "Escape") hide();
      });
    }
    onWidth(plot, draw);
  })();

  /* ── 2. authorised dwellings, 2004-2022 ── */
  (function permits() {
    const plot = document.getElementById("plot-perm");
    if (!plot) return;
    const P = D.permessi, rows = [];
    const yrs = YEARS.filter((y) => P.anni.includes(y));
    const val = (y) => P.valori[P.anni.indexOf(y)];
    table(document.getElementById("tbl-perm"), ["Anno", "Abitazioni autorizzate"], yrs.map((y) => [String(y), fInt(val(y))]));
    function draw(W) {
      const narrow = W < 520;
      const H = narrow ? 230 : 260;
      const m = { l: 34, r: 8, t: 22, b: 26 };
      const iw = W - m.l - m.r, ih = H - m.t - m.b;
      const ymax = 300000;
      const slot = iw / yrs.length, bw = Math.min(24, slot * 0.62);
      const x = (i) => m.l + slot * i + slot / 2;
      const y = (v) => m.t + ih - (v / ymax) * ih;
      let s = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-labelledby="t-perm"><g class="ax">`;
      for (let v = 0; v <= ymax; v += 100000) {
        s += `<line x1="${m.l}" x2="${W - m.r}" y1="${y(v)}" y2="${y(v)}" class="${v === 0 ? "base" : ""}"/>`;
        s += `<text x="${m.l - 6}" y="${y(v) + 4}" text-anchor="end">${v / 1000}</text>`;
      }
      const step = narrow ? 6 : 3;
      yrs.forEach((yr, i) => { if ((yr - yrs[0]) % step === 0) s += `<text x="${x(i)}" y="${H - 6}" text-anchor="middle">${yr}</text>`; });
      s += `</g>`;
      const lowest = yrs.reduce((a, b) => (val(b) < val(a) ? b : a));
      const mark = new Set([yrs[0], lowest, yrs[yrs.length - 1]]);
      yrs.forEach((yr, i) => {
        const v = val(yr), top = y(v), h = m.t + ih - top, r = Math.min(4, bw / 2, h);
        const x0 = x(i) - bw / 2;
        const d = `M${x0} ${m.t + ih}V${top + r}Q${x0} ${top} ${x0 + r} ${top}H${x0 + bw - r}Q${x0 + bw} ${top} ${x0 + bw} ${top + r}V${m.t + ih}Z`;
        s += `<path d="${d}" fill="${mark.has(yr) ? "var(--bar-hi)" : "var(--bar)"}" data-i="${i}"/>`;
        if (mark.has(yr)) s += `<text x="${x(i)}" y="${top - 6}" text-anchor="middle" class="lab">${Math.round(v / 1000)}</text>`;
      });
      s += `<g class="hits">` + yrs.map((yr, i) => `<rect x="${m.l + slot * i}" y="${m.t}" width="${slot}" height="${ih}" fill="transparent" data-i="${i}"/>`).join("") + `</g></svg>`;
      plot.innerHTML = s;
      const svg = plot.querySelector("svg"), tip = tipFor(plot);
      svg.querySelectorAll(".hits rect").forEach((r) => {
        r.addEventListener("pointerenter", () => {
          const i = +r.dataset.i, yr = yrs[i];
          svg.querySelectorAll("path[data-i]").forEach((p) => p.setAttribute("opacity", +p.dataset.i === i ? 1 : 0.45));
          tip.innerHTML = `<b>${yr}</b><div class="row"><span>Abitazioni autorizzate</span><b>${fInt(val(yr))}</b></div>`;
          tip.classList.add("on");
          const k = svg.getBoundingClientRect().width / W;
          placeTip(tip, plot, x(i) * k, y(val(yr)) * k);
        });
      });
      svg.addEventListener("pointerleave", () => { tip.classList.remove("on"); svg.querySelectorAll("path[data-i]").forEach((p) => p.removeAttribute("opacity")); });
    }
    onWidth(plot, draw);
  })();

  /* ── 3. the map: 15 estimation units, any year ── */
  const BINS = [
    { max: 5, label: "meno di 5", c: "var(--r1)" },
    { max: 10, label: "da 5 a 10", c: "var(--r2)" },
    { max: 20, label: "da 10 a 20", c: "var(--r3)" },
    { max: 40, label: "da 20 a 40", c: "var(--r4)" },
    { max: Infinity, label: "40 e oltre", c: "var(--r5)" },
  ];
  const binOf = (v) => BINS.findIndex((b) => v < b.max);
  (function map() {
    const plot = document.getElementById("plot-map");
    if (!plot) return;
    const yearEl = document.getElementById("map-year"), slider = document.getElementById("map-slider"), btns = document.querySelectorAll(".yrbtns button");
    document.getElementById("map-bins").innerHTML = BINS.map((b) => `<li><i style="--c:${b.c}"></i>${b.label}</li>`).join("");
    table(document.getElementById("tbl-map"), ["Unità di stima", ...YEARS.map(String)], UNITS.map((u) => [u.nome, ...u.valori.map(f1)]));
    const [, , vw, vh] = G.viewBox;
    const byUnit = {};
    G.regioni.forEach((r) => (byUnit[r.unita] = byUnit[r.unita] || []).push(r));
    let s = `<svg viewBox="0 0 ${vw} ${vh}" role="group" aria-label="Carta dell'Italia per unità di stima" class="map"><defs>`;
    for (const u of UNITS) if (byUnit[u.id].length > 1) s += `<clipPath id="cl-${u.id}">${byUnit[u.id].map((r) => `<path d="${r.d}"/>`).join("")}</clipPath>`;
    s += `</defs>`;
    for (const u of UNITS) {
      const regs = byUnit[u.id];
      s += `<g class="unit" data-u="${u.id}" tabindex="0" role="img">`;
      s += regs.map((r) => `<path class="reg" d="${r.d}" fill-rule="evenodd"/>`).join("");
      // paired regions share one estimate: the inner border between them is painted over, clipped to the pair
      if (regs.length > 1) s += `<g clip-path="url(#cl-${u.id})">${regs.map((r) => `<path class="reg-cover" d="${r.d}" fill-rule="evenodd"/>`).join("")}</g>`;
      s += `</g>`;
    }
    s += `</svg>`;
    plot.innerHTML = s;
    const svg = plot.querySelector("svg"), tip = tipFor(plot);
    let yi = YEARS.length - 1;
    function paint() {
      yearEl.textContent = YEARS[yi];
      slider.value = YEARS[yi];
      slider.setAttribute("aria-valuetext", String(YEARS[yi]));
      btns.forEach((b) => b.setAttribute("aria-pressed", +b.dataset.y === YEARS[yi]));
      for (const u of UNITS) {
        const g = svg.querySelector(`[data-u="${u.id}"]`), v = u.valori[yi], c = BINS[binOf(v)].c;
        g.querySelectorAll("path.reg").forEach((p) => p.setAttribute("fill", c));
        g.querySelectorAll("path.reg-cover").forEach((p) => { p.setAttribute("fill", c); p.setAttribute("stroke", c); });
        g.setAttribute("aria-label", `${u.nome}: ${f1(v)} abitazioni abusive ogni 100 autorizzate nel ${YEARS[yi]}`);
      }
    }
    function hover(g, ev) {
      const u = UNITS.find((x) => x.id === g.dataset.u);
      svg.querySelectorAll(".unit").forEach((x) => x.style.opacity = x === g ? 1 : 0.4);
      tip.innerHTML = `<b>${esc(u.nome)}</b><div class="row"><span>${YEARS[yi]}</span><b>${f1(u.valori[yi])}</b></div><div class="row"><span>Italia</span><b>${f1(A.Italia[yi])}</b></div>` +
        (u.regioni.length > 1 ? `<div class="note">Istat pubblica una sola stima per le due regioni</div>` : "");
      tip.classList.add("on");
      const pr = plot.getBoundingClientRect();
      let px, py;
      if (ev && ev.clientX != null) { px = ev.clientX - pr.left; py = ev.clientY - pr.top; }
      else { const b = g.getBoundingClientRect(); px = b.left - pr.left + b.width / 2; py = b.top - pr.top + b.height / 2; }
      placeTip(tip, plot, px, py);
    }
    function out() { svg.querySelectorAll(".unit").forEach((x) => (x.style.opacity = "")); tip.classList.remove("on"); }
    svg.querySelectorAll(".unit").forEach((g) => {
      g.addEventListener("pointermove", (ev) => hover(g, ev));
      g.addEventListener("pointerleave", out);
      g.addEventListener("focus", () => hover(g));
      g.addEventListener("blur", out);
    });
    slider.min = YEARS[0]; slider.max = YEARS[YEARS.length - 1];
    slider.addEventListener("input", () => { yi = YEARS.indexOf(+slider.value); paint(); });
    btns.forEach((b) => b.addEventListener("click", () => { yi = YEARS.indexOf(+b.dataset.y); paint(); }));
    paint();
  })();

  /* ── 4. small multiples, one per estimation unit, sorted by the last year ── */
  (function multiples() {
    const box = document.getElementById("sm");
    if (!box) return;
    const last = YEARS.length - 1;
    const units = [...UNITS].sort((a, b) => b.valori[last] - a.valori[last]);
    const ymax = 70;
    const SHORT = { "PIE-VDA": "Piemonte e Valle d'Aosta", "TAA-FVG": "Trentino-A. A. e Friuli-V. G." };
    box.innerHTML = units.map((u) => `<div class="cell"><h4 title="${esc(u.nome)}">${esc(SHORT[u.id] || u.nome)}</h4><div class="plot sm-plot" data-u="${u.id}"></div></div>`).join("");
    box.querySelectorAll(".sm-plot").forEach((plot) => {
      const u = UNITS.find((x) => x.id === plot.dataset.u);
      onWidth(plot, (W) => {
        const H = Math.round(W * 0.66), m = { l: 2, r: 30, t: 8, b: 16 };
        const iw = W - m.l - m.r, ih = H - m.t - m.b;
        const x = (i) => m.l + (i / last) * iw, y = (v) => m.t + ih - (v / ymax) * ih;
        const line = (arr) => arr.map((v, i) => (i ? "L" : "M") + x(i).toFixed(1) + " " + y(v).toFixed(1)).join("");
        let s = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(u.nome)}: da ${f1(u.valori[0])} nel ${YEARS[0]} a ${f1(u.valori[last])} nel ${YEARS[last]}"><g class="grid">`;
        for (const v of [0, 35, 70]) s += `<line x1="${m.l}" x2="${m.l + iw}" y1="${y(v)}" y2="${y(v)}"/>`;
        s += `</g><path class="ln-it" d="${line(A.Italia)}"/>`;
        s += `<path class="area" d="${line(u.valori)}L${x(last)} ${y(0)}L${x(0)} ${y(0)}Z"/><path class="ln" d="${line(u.valori)}"/>`;
        s += `<circle class="dot" cx="${x(last)}" cy="${y(u.valori[last])}" r="4"/>`;
        s += `<text class="v" x="${x(last) + 7}" y="${y(u.valori[last]) + 4}">${f1(u.valori[last])}</text>`;
        s += `<text x="${m.l}" y="${H - 3}">${YEARS[0]}</text><text x="${x(last)}" y="${H - 3}" text-anchor="end">${YEARS[last]}</text>`;
        s += `<line class="cross" x1="0" x2="0" y1="${m.t}" y2="${m.t + ih}" visibility="hidden"/><circle class="hdot" r="3.5" fill="var(--s-sud)" stroke="var(--paper)" stroke-width="2" visibility="hidden"/>`;
        s += `<rect x="${m.l}" y="${m.t}" width="${iw}" height="${ih}" fill="transparent"/></svg>`;
        plot.innerHTML = s;
        const svg = plot.querySelector("svg"), tip = tipFor(plot), cross = svg.querySelector(".cross"), hd = svg.querySelector(".hdot");
        svg.addEventListener("pointermove", (ev) => {
          const r = svg.getBoundingClientRect(), px = ((ev.clientX - r.left) / r.width) * W;
          const i = Math.max(0, Math.min(last, Math.round(((px - m.l) / iw) * last)));
          cross.setAttribute("x1", x(i)); cross.setAttribute("x2", x(i)); cross.setAttribute("visibility", "visible");
          hd.setAttribute("cx", x(i)); hd.setAttribute("cy", y(u.valori[i])); hd.setAttribute("visibility", "visible");
          tip.innerHTML = `<b>${esc(u.nome)}, ${YEARS[i]}</b><div class="row"><span>Abusive ogni 100</span><b>${f1(u.valori[i])}</b></div><div class="row"><span>Italia</span><b>${f1(A.Italia[i])}</b></div>`;
          tip.classList.add("on");
          placeTip(tip, plot, x(i) * (r.width / W), y(u.valori[i]) * (r.width / W));
        });
        svg.addEventListener("pointerleave", () => { cross.setAttribute("visibility", "hidden"); hd.setAttribute("visibility", "hidden"); tip.classList.remove("on"); });
      });
    });
  })();

  /* ── 5. demolitions: Legambiente's table, read from data/demolizioni.csv ── */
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
  (async function demolitions() {
    const plot = document.getElementById("plot-dem");
    if (!plot) return;
    let R;
    try { R = parseCSV(await fetch("data/demolizioni.csv").then((r) => { if (!r.ok) throw new Error(r.status); return r.text(); })); }
    catch (e) { console.error("data/demolizioni.csv", e); return; }
    R.forEach((r) => { r.p = +r.percentuale_eseguite; r.em = +r.ordinanze_emesse; r.es = +r.ordinanze_eseguite; r.ci = +r.comuni_interpellati; r.cr = +r.comuni_risposte_complete; });
    const tot = R.find((r) => r.regione === "Totale");
    const regs = R.filter((r) => r !== tot).sort((a, b) => b.p - a.p);
    const rows = [...regs, tot];
    const name = (r) => (r === tot ? "Cinque regioni" : r.regione);
    table(document.getElementById("tbl-dem"), ["Regione", "Comuni interpellati", "Risposte complete", "Ordinanze emesse", "Ordinanze eseguite", "% eseguite"],
      rows.map((r) => [name(r), fInt(r.ci), fInt(r.cr), fInt(r.em), fInt(r.es) + (r.nota ? " *" : ""), f1(r.p)]));
    const tb = document.querySelector("#tbl-dem table");
    tb.insertAdjacentHTML("beforeend", `<caption>${rows.filter((r) => r.nota).map((r) => "* " + esc(name(r)) + ": " + esc(r.nota)).join(". ")}.</caption>`);
    function draw(W) {
      const narrow = W < 520;
      const lw = narrow ? 0 : 150, rowH = narrow ? 52 : 40, bh = 16, gapTot = 14;
      const m = { l: lw, r: narrow ? 4 : 10, t: 4, b: 22 };
      const iw = W - m.l - m.r;
      const H = m.t + rows.length * rowH + gapTot + m.b;
      const x = (v) => m.l + (v / 100) * iw;
      const yRow = (i) => m.t + i * rowH + (i === rows.length - 1 ? gapTot : 0);
      let s = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-labelledby="t-dem"><g class="ax">`;
      for (const v of [0, 20, 40, 60, 80, 100]) s += `<text x="${x(v)}" y="${H - 6}" text-anchor="${v === 0 ? "start" : v === 100 ? "end" : "middle"}">${v}${v === 100 ? "%" : ""}</text>`;
      s += `<line x1="${m.l}" x2="${W - m.r}" y1="${yRow(rows.length - 1) - gapTot / 2 - 2}" y2="${yRow(rows.length - 1) - gapTot / 2 - 2}"/></g>`;
      rows.forEach((r, i) => {
        const y0 = yRow(i), by = narrow ? y0 + 20 : y0 + (rowH - bh) / 2 - 2;
        const isT = r === tot;
        if (narrow) s += `<text x="0" y="${y0 + 13}" class="${isT ? "lab" : "lab-n"}">${esc(name(r))} <tspan class="lab-s">· ${fInt(r.cr)} Comuni su ${fInt(r.ci)}</tspan></text>`;
        else s += `<text x="0" y="${by + 9}" class="${isT ? "lab" : "lab-n"}">${esc(name(r))}</text><text x="0" y="${by + 23}" class="lab-s">${fInt(r.cr)} Comuni su ${fInt(r.ci)}</text>`;
        const xe = x(r.p), rr = 4;
        // executed: rounded at the free end only; the rest of the orders: the remaining track, 2px apart
        s += `<path class="dem-es" d="M${m.l} ${by}H${xe - rr}Q${xe} ${by} ${xe} ${by + rr}V${by + bh - rr}Q${xe} ${by + bh} ${xe - rr} ${by + bh}H${m.l}Z" data-i="${i}"/>`;
        s += `<rect class="dem-rest" x="${xe + 2}" y="${by}" width="${Math.max(0, x(100) - xe - 2)}" height="${bh}" data-i="${i}"/>`;
        s += `<text x="${xe + 8}" y="${by + 12.5}" class="${isT ? "lab" : "lab-v2"}">${f1(r.p)}%</text>`;
        s += `<text x="${x(100) - 6}" y="${by + 12.5}" text-anchor="end" class="lab-s">${fInt(r.em)} ordinanze</text>`;
      });
      s += `<g class="hits">` + rows.map((r, i) => `<rect x="0" y="${yRow(i)}" width="${W}" height="${rowH}" fill="transparent" data-i="${i}"/>`).join("") + `</g></svg>`;
      plot.innerHTML = s;
      const svg = plot.querySelector("svg"), tip = tipFor(plot);
      svg.querySelectorAll(".hits rect").forEach((h) => {
        h.addEventListener("pointermove", (ev) => {
          const i = +h.dataset.i, r = rows[i];
          svg.querySelectorAll("[data-i]").forEach((p) => { if (p.closest(".hits")) return; p.style.opacity = +p.dataset.i === i ? 1 : 0.4; });
          tip.innerHTML = `<b>${esc(name(r))}</b><div class="row"><span>Ordinanze emesse</span><b>${fInt(r.em)}</b></div><div class="row"><span>Eseguite</span><b>${fInt(r.es)}</b></div><div class="row"><span>% eseguite</span><b>${f1(r.p)}</b></div><div class="row"><span>Comuni con risposte complete</span><b>${fInt(r.cr)} su ${fInt(r.ci)}</b></div>` + (r.nota ? `<div class="note">${esc(r.nota)}</div>` : "");
          tip.classList.add("on");
          const pr = plot.getBoundingClientRect();
          placeTip(tip, plot, ev.clientX - pr.left, ev.clientY - pr.top);
        });
      });
      svg.addEventListener("pointerleave", () => { tip.classList.remove("on"); svg.querySelectorAll("[data-i]").forEach((p) => (p.style.opacity = "")); });
    }
    onWidth(plot, draw);
  })();

  /* ── 6. ecomostri: the cases on a map of the South, linked to the list ── */
  (function eco() {
    const plot = document.getElementById("plot-eco"), list = document.getElementById("cases"), key = document.getElementById("eco-key");
    if (!plot || !list || !E) return;
    const P = G.proiezione;
    const pj = (lon, lat) => [(lon * P.k - P.minx) * P.scala, (-lat - P.miny) * P.scala];
    const CL = { abbattuto: "down", "in corso": "part", "in giudizio": "pend" };
    // the crop: the Mezzogiorno, from southern Lazio to Sicily and Apulia
    const [x0, y0] = pj(12.25, 42.05), [x1, y1] = pj(18.65, 36.55);
    // badges moved off their point where two cases sit a few pixels apart (px, at any width)
    const OFF = { alimuri: [-18, 7], fuenti: [9, 16], licata: [12, 14], "valle-dei-templi": [-5, -18] };
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    key.innerHTML = Object.entries(E.stati).map(([st, l]) => `<li><svg viewBox="-10 -10 20 20" aria-hidden="true" class="pt ${CL[st]}"><circle class="m" r="8"/></svg>${esc(l)}</li>`).join("");
    list.innerHTML = E.casi.map((c, i) => `<li class="case" id="caso-${esc(c.id)}" data-i="${i}">
      <h4><span class="n ${CL[c.stato]}">${i + 1}</span><span>${esc(c.nome)}</span></h4>
      <div class="where">${esc(c.comune)} (${esc(c.provincia)})</div>
      <span class="st ${CL[c.stato]}">${esc(c.etichetta)}</span>
      <p>${esc(c.testo)}</p>
      <p class="fonti">Fonti: ${c.fonti.map((f) => `<a href="${esc(f.url)}" target="_blank" rel="noopener">${esc(f.titolo)}</a>`).join(" · ")}</p>
    </li>`).join("");
    const set = (i, on) => {
      plot.querySelector(`.pt[data-i="${i}"]`)?.classList.toggle("hl", on);
      list.querySelector(`.case[data-i="${i}"]`)?.classList.toggle("hl", on);
    };
    const go = (i) => document.getElementById("caso-" + E.casi[i].id).scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "center" });
    function draw(W) {
      const k = W / (x1 - x0), H = Math.round((y1 - y0) * k);
      let s = `<svg viewBox="0 0 ${W} ${H}" role="group" aria-label="Carta dei sette casi"><g class="land" transform="translate(${(-x0 * k).toFixed(2)} ${(-y0 * k).toFixed(2)}) scale(${k.toFixed(5)})">${G.regioni.map((r) => `<path d="${r.d}" fill-rule="evenodd"/>`).join("")}</g>`;
      E.casi.forEach((c, i) => {
        let [x, y] = pj(c.lon, c.lat); x = (x - x0) * k; y = (y - y0) * k;
        const [dx, dy] = OFF[c.id] || [0, 0];
        if (dx || dy) s += `<line class="lead" x1="${x.toFixed(1)}" y1="${y.toFixed(1)}" x2="${(x + dx).toFixed(1)}" y2="${(y + dy).toFixed(1)}"/><circle class="spot" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="2.4"/>`;
        s += `<g class="pt ${CL[c.stato]}" data-i="${i}" transform="translate(${(x + dx).toFixed(1)} ${(y + dy).toFixed(1)})" tabindex="0" role="link" aria-label="${i + 1}. ${esc(c.nome)}, ${esc(c.comune)}: ${esc(c.etichetta)}"><circle class="hit" r="15"/><circle class="m" r="9"/><text y="3.8" text-anchor="middle">${i + 1}</text></g>`;
      });
      s += `</svg>`;
      plot.innerHTML = s;
      plot.querySelectorAll(".pt").forEach((g) => {
        const i = +g.dataset.i;
        g.addEventListener("pointerenter", () => set(i, true));
        g.addEventListener("pointerleave", () => set(i, false));
        g.addEventListener("focus", () => set(i, true));
        g.addEventListener("blur", () => set(i, false));
        g.addEventListener("click", () => go(i));
        g.addEventListener("keydown", (ev) => { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); go(i); } });
      });
    }
    onWidth(plot, draw);
    list.querySelectorAll(".case").forEach((li) => {
      const i = +li.dataset.i;
      li.addEventListener("pointerenter", () => set(i, true));
      li.addEventListener("pointerleave", () => set(i, false));
    });
  })();
})();
