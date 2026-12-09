/* "Quanto costa l'alcol": the figures and charts of the cost page, it/costi/ and en/costs/ (the page's lang picks the words
   and the number format). Every figure is read from data/costi.json, written by pipeline/build_costi.py from the WHO and
   OECD files and from data/costi_italia.csv; the numbers in the HTML are the same values, there for readers without
   JavaScript, and are rewritten here. WHO (all drinking, 2019) and the OECD (drinking above a threshold, simulated for
   2020-2050) never share a chart. */

/* light/dark button in the menu bar, as on the map (localStorage "theme", shared with the site's other projects) */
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

(function () {
  const V = "2026-12-09d";
  const EN = document.documentElement.lang === "en";
  const tr = (it, en) => (EN ? en : it);
  const BASE = new URL(".", document.currentScript.src);
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const fInt = (v) => String(Math.round(v)).replace(/\B(?=(\d{3})+(?!\d))/g, EN ? "," : ".");
  const fN = (v, d) => { const [a, b] = v.toFixed(d).split("."); return fInt(+a) + (b ? (EN ? "." : ",") + b : ""); };
  const f1 = (v) => fN(v, 1), f2 = (v) => fN(v, 2);
  const fact = (k, v) => document.querySelectorAll(`[data-fact="${k}"]`).forEach((e) => { e.textContent = v; });
  const list = (a) => (a.length < 2 ? a.join("") : a.slice(0, -1).join(", ") + tr(" e ", " and ") + a[a.length - 1]);

  const PAESI = { AT: "Austria", BE: "Belgio", BG: "Bulgaria", CY: "Cipro", CZ: "Cechia", DE: "Germania", DK: "Danimarca", EE: "Estonia",
    EL: "Grecia", ES: "Spagna", FI: "Finlandia", FR: "Francia", HR: "Croazia", HU: "Ungheria", IE: "Irlanda", IT: "Italia", LT: "Lituania",
    LU: "Lussemburgo", LV: "Lettonia", MT: "Malta", NL: "Paesi Bassi", PL: "Polonia", PT: "Portogallo", RO: "Romania", SE: "Svezia",
    SI: "Slovenia", SK: "Slovacchia" };
  const PAESI_EN = { AT: "Austria", BE: "Belgium", BG: "Bulgaria", CY: "Cyprus", CZ: "Czechia", DE: "Germany", DK: "Denmark", EE: "Estonia",
    EL: "Greece", ES: "Spain", FI: "Finland", FR: "France", HR: "Croatia", HU: "Hungary", IE: "Ireland", IT: "Italy", LT: "Lithuania",
    LU: "Luxembourg", LV: "Latvia", MT: "Malta", NL: "Netherlands", PL: "Poland", PT: "Portugal", RO: "Romania", SE: "Sweden",
    SI: "Slovenia", SK: "Slovakia" };
  const cName = (c) => (EN ? PAESI_EN : PAESI)[c];

  fetch(new URL("data/costi.json", BASE) + "?v=" + V).then((r) => r.json()).then(draw).catch((e) => console.error(e));

  function draw(D) {
    const I = Object.fromEntries(Object.entries(D.italia).map(([k, o]) => [k, o.v]));
    const Q = Object.fromEntries(D.quote.map((q) => [q.k, q]));
    const P = D.oms.paesi, O = D.ocse;

    /* ── the figures in the text ── */
    const solo = I.morti_solo_alcol;
    fact("oms-morti-c", fInt(Math.round(I.oms_morti / 100) * 100));
    fact("oms-quota", f1(Q.tutte.v)); fact("oms-quota-lo", f1(Q.tutte.lo)); fact("oms-quota-hi", f1(Q.tutte.hi));
    fact("solo", fInt(solo)); fact("solo-anno", D.italia.morti_solo_alcol.anno);
    fact("solo-fp", fInt(((I.causa_K70 + I.causa_F10) / solo) * 100));
    fact("solo-m", f1((I.morti_solo_alcol_M / solo) * 100));
    fact("eta55", fInt(I.eta_55_M + I.eta_55_F));
    fact("daly-k", fInt(I.oms_daly / 1000)); fact("daly-q", f1(I.oms_quota_daly));
    fact("it-spesa", f1(O.spesa.IT)); fact("it-pil", f1(I.ocse_pil)); fact("it-tasse", fInt(I.ocse_tasse)); fact("it-vita", f1(O.vita.IT));
    fact("pk-costo", f1(I.ocse_pacchetto_costo)); fact("pk-risp", f1(I.ocse_pacchetto_risparmio));
    fact("pk-lav", fInt(I.ocse_pacchetto_lavoratori)); fact("pk-rit", fInt(I.ocse_pacchetto_ritorno));
    fact("ps", fInt(I.pronto_soccorso)); fact("ric", fInt(I.ricoveri)); fact("multe", fInt(I.strada_multe));
    fact("str-alcol", fInt(I.strada_incidenti_alcol_2025)); fact("str-pscc", fInt(I.strada_incidenti_pscc_2025)); fact("str-tutti", fInt(I.strada_incidenti_tutti_2025));
    fact("ue-somma-c", fInt(Math.round(D.oms.ue27_somma_morti / 1000) * 1000));
    const byRate = Object.keys(P).sort((a, b) => P[b].tasso - P[a].tasso);
    fact("it-tasso", f1(P.IT.tasso));
    fact("it-meno", list(byRate.filter((c) => P[c].tasso < P.IT.tasso).map(cName)));
    fact("max-paese", cName(byRate[0])); fact("max-tasso", f1(P[byRate[0]].tasso));
    const spesaMeno = Object.keys(O.spesa).filter((c) => c !== "UE" && O.spesa[c] < O.spesa.IT).map(cName);
    fact("spesa-meno", list(spesaMeno));
    fact("ue-spesa", f1(O.spesa.UE)); fact("ue-pil", f1(O.pil.UE));
    fact("ue-f10", fInt(D.eurostat.morti_ue)); fact("ue-f10-per", `${D.eurostat.anno - 2}–${D.eurostat.anno}`);

    /* ── charts: plain SVG at the width of their box, redrawn when it changes ── */
    const openTables = new Set();
    function niceStep(max, n) {
      const raw = max / n, p = Math.pow(10, Math.floor(Math.log10(raw))), m = raw / p;
      return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 5 ? 5 : 10) * p;
    }
    const tblLabel = (open) => (open ? tr("Nascondi la tabella", "Hide the table") : tr("Mostra la tabella", "Show the table"));
    function tableBlock(id, head, rows) {
      const open = openTables.has(id);
      return `<button type="button" class="tbl-toggle" aria-expanded="${open}" aria-controls="${id}">${tblLabel(open)}</button>
        <table class="ch-table" id="${id}"${open ? "" : " hidden"}><thead><tr>${head.map((h) => `<th scope="col">${h}</th>`).join("")}</tr></thead>
        <tbody>${rows.map((r) => `<tr>${r.map((c, i) => (i ? `<td>${c}</td>` : `<th scope="row">${c}</th>`)).join("")}</tr>`).join("")}</tbody></table>`;
    }
    function wire(el, hits, tipFor) {
      const b = el.querySelector(".tbl-toggle");
      if (b) b.addEventListener("click", () => {
        const t = $(b.getAttribute("aria-controls")), open = t.hidden;
        t.hidden = !open; b.setAttribute("aria-expanded", open); b.textContent = tblLabel(open);
        open ? openTables.add(t.id) : openTables.delete(t.id);
      });
      const tip = el.querySelector(".ch-tip"), svg = el.querySelector("svg");
      const show = (h) => {
        const [x, y, html] = tipFor(h);
        const s = svg.getBoundingClientRect(), e = el.getBoundingClientRect(), k = s.width / svg.viewBox.baseVal.width;
        tip.innerHTML = html; tip.hidden = false;
        const W = el.clientWidth, w = tip.offsetWidth, px = s.left - e.left + x * k;
        tip.style.left = Math.max(w / 2, Math.min(W - w / 2, px)) + "px"; tip.style.top = s.top - e.top + y * k + "px";
      };
      el.querySelectorAll(hits).forEach((h) => {
        h.addEventListener("pointerenter", () => show(h));
        h.addEventListener("pointerdown", () => show(h));
        h.addEventListener("pointerleave", () => { tip.hidden = true; });
      });
    }
    const frame = (W, H, label, inner) => `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${esc(label)}">${inner}</svg><div class="ch-tip" hidden></div>`;
    // a bar with a 3px rounded end, anchored at the baseline
    const hbar = (x0, x1, y, h, cls) => { const r = Math.min(3, x1 - x0); return `<path class="${cls}" d="M${x0},${y}H${x1 - r}Q${x1},${y} ${x1},${y + r}V${y + h - r}Q${x1},${y + h} ${x1 - r},${y + h}H${x0}Z"/>`; };
    const vbar = (x, w, y0, y1, cls) => { const r = Math.min(3, y0 - y1); return `<path class="${cls}" d="M${x},${y0}V${y1 + r}Q${x},${y1} ${x + r},${y1}H${x + w - r}Q${x + w},${y1} ${x + w},${y1 + r}V${y0}Z"/>`; };

    // one square for every 100 deaths: the counted deaths inside the WHO estimate
    function waffle(el) {
      const G = [
        { cls: "w1", n: I.morti_dipendenza, txt: tr(`morti l'anno per dipendenza o abuso di alcol, contati (Istat, media ${D.italia.morti_dipendenza.anno})`, `deaths a year from alcohol dependence or abuse, counted (Istat, average ${D.italia.morti_dipendenza.anno})`) },
        { cls: "w2", n: solo, txt: tr(`morti per malattie dovute solo all'alcol, compresi i precedenti, contati (ISS su dati Istat, ${D.italia.morti_solo_alcol.anno})`, `deaths from diseases caused only by alcohol, the above included, counted (ISS on Istat data, ${D.italia.morti_solo_alcol.anno})`) },
        { cls: "w3", n: I.oms_morti, txt: tr("morti dovuti all'alcol secondo la stima dell'OMS, compresi i precedenti (2019)", "deaths caused by alcohol in WHO's estimate, the above included (2019)") },
      ];
      const cut = G.map((g) => Math.round(g.n / 100)), N = cut[2];
      const W = Math.max(260, el.clientWidth), cols = W >= 560 ? 29 : W >= 400 ? 20 : 15, gap = 2;
      const cell = Math.min(22, (W - gap * (cols - 1)) / cols), rows = Math.ceil(N / cols), H = rows * (cell + gap) - gap;
      let s = "";
      for (let i = 0; i < N; i++) {
        const g = i < cut[0] ? 0 : i < cut[1] ? 1 : 2;
        s += `<rect class="cell ${G[g].cls}" data-g="${g}" x="${(i % cols) * (cell + gap)}" y="${Math.floor(i / cols) * (cell + gap)}" width="${cell}" height="${cell}" rx="2"/>`;
      }
      el.innerHTML = frame(W, H, tr(`Un quadrato ogni 100 morti: ${cut.join(", ")} quadrati`, `One square for every 100 deaths: ${cut.join(", ")} squares`), s) +
        tableBlock("t-waffle", [tr("Misura", "Measure"), tr("Morti", "Deaths"), tr("Quadrati", "Squares")], G.map((g, i) => [esc(g.txt), fInt(g.n), cut[i]]));
      $("l-waffle").innerHTML = G.map((g) => `<li><i class="k-${g.cls}"></i><span><b>${fInt(g.n)}</b> ${esc(g.txt)}</span></li>`).join("");
      wire(el, "rect.cell", (h) => { const g = G[h.dataset.g]; return [+h.getAttribute("x") + cell / 2, +h.getAttribute("y"), `<b>${fInt(g.n)}</b> ${esc(g.txt)}`]; });
    }

    // a list of bars with the label above each bar, for long labels at any width
    function barList(el, o) {
      const W = Math.max(260, el.clientWidth), rh = 38, bh = 14, vw = 48, H = rh * o.rows.length;
      const max = Math.max(...o.rows.map((r) => r.v)), X = (v) => (v / max) * (W - vw);
      let s = "";
      o.rows.forEach((r, i) => {
        const y = i * rh;
        s += `<text class="row-txt big" x="0" y="${y + 13}">${esc(r.label)}</text>${hbar(0, Math.max(2, X(r.v)), y + 19, bh, "bar-a")}<text class="val" x="${Math.max(2, X(r.v)) + 6}" y="${y + 30}">${o.fmt(r.v)}</text><rect class="row-hit" data-i="${i}" x="0" y="${y}" width="${W}" height="${rh}"/>`;
      });
      el.innerHTML = frame(W, H, o.label, s) + tableBlock(o.tid, o.head, o.rows.map((r) => [esc(r.label), o.fmt(r.v)]));
      wire(el, "rect.row-hit", (h) => { const r = o.rows[h.dataset.i]; return [Math.max(2, X(r.v)), +h.getAttribute("y") + 19, o.tip(r)]; });
    }

    // rows with the label on the left: bars, or a dot with its uncertainty range; Italy in ink; an optional reference line
    function rowChart(el, o) {
      const W = Math.max(280, el.clientWidth), rh = o.rh || 21, narrow = W < 460;
      const lw = o.lw(narrow), m = { t: o.ref ? 22 : 4, b: 22, r: o.kind === "bar" ? 40 : o.dotVal ? 46 : 10 };
      const H = m.t + rh * o.rows.length + m.b;
      const hi = Math.max(...o.rows.map((r) => r.hi ?? r.v), o.ref ? o.ref.v : 0);
      const step = niceStep(hi, narrow ? 3 : 5), max = Math.ceil(hi / step - 1e-9) * step;
      const x0 = lw + 8, X = (v) => x0 + (v / max) * (W - m.r - x0);
      let s = "";
      if (o.ref) {
        const x = X(o.ref.v), end = x > W - 120;
        s += `<line class="bar-it" x1="${x}" x2="${x}" y1="${m.t - 6}" y2="${H - m.b}"/><text class="lab-2" x="${end ? x - 4 : x + 4}" y="${m.t - 10}" text-anchor="${end ? "end" : "start"}">${esc(o.ref.label)}</text>`;
      }
      for (let v = 0; v <= max + 1e-9; v += step) s += `<line class="${v ? "grid" : "base"}" x1="${X(v)}" x2="${X(v)}" y1="${m.t - 2}" y2="${H - m.b}"/><text class="ax" x="${X(v)}" y="${H - 6}" text-anchor="middle">${o.fmtAx(v)}</text>`;
      o.rows.forEach((r, i) => {
        const y = m.t + i * rh, cy = y + rh / 2;
        s += `<text class="row-txt${r.on ? " on" : ""}" x="${lw}" y="${cy + 4}" text-anchor="end">${esc(r.label)}</text>`;
        if (o.kind === "bar") s += hbar(x0, Math.max(x0 + 2, X(r.v)), cy - 6, 12, r.on ? "bar-sel" : "bar-a") + `<text class="val" x="${Math.max(x0 + 2, X(r.v)) + 5}" y="${cy + 4}">${o.fmt(r.v)}</text>`;
        else s += `<line class="rng" x1="${X(r.lo)}" x2="${X(r.hi)}" y1="${cy}" y2="${cy}"/><circle class="dot${r.on ? " on" : ""}" r="5" cx="${X(r.v)}" cy="${cy}"/>` + (o.dotVal ? `<text class="val" x="${X(r.hi) + 7}" y="${cy + 4}">${o.fmt(r.v)}</text>` : "");
        s += `<rect class="row-hit" data-i="${i}" x="0" y="${y}" width="${W}" height="${rh}"/>`;
      });
      el.innerHTML = frame(W, H, o.label, s) + tableBlock(o.tid, o.head, o.rows.map(o.trow));
      wire(el, "rect.row-hit", (h) => { const r = o.rows[h.dataset.i]; return [X(r.hi ?? r.v), m.t + h.dataset.i * rh + 2, o.tip(r)]; });
    }

    // vertical bars in groups of one or two series, values above the bars
    function groupBars(el, o) {
      const W = Math.max(260, el.clientWidth), H = o.h || 190, m = { l: 36, r: 4, t: 18, b: 24 };
      const hi = Math.max(...o.series.flatMap((s) => s.v)), step = niceStep(hi, 4), max = Math.ceil(hi / step - 1e-9) * step;
      const n = o.cats.length, gw = (W - m.l - m.r) / n, k = o.series.length, bw = Math.min(o.bw || 30, (gw - 16 - 2 * (k - 1)) / k);
      const Y = (v) => m.t + (1 - v / max) * (H - m.t - m.b);
      let s = "";
      for (let v = 0; v <= max + 1e-9; v += step) s += `<line class="${v ? "grid" : "base"}" x1="${m.l}" x2="${W - m.r}" y1="${Y(v)}" y2="${Y(v)}"/><text class="ax" x="${m.l - 6}" y="${Y(v) + 3.5}" text-anchor="end">${o.fmtAx(v)}</text>`;
      o.cats.forEach((c, i) => {
        const cx = m.l + gw * i + gw / 2, left = cx - (k * bw + 2 * (k - 1)) / 2;
        o.series.forEach((se, j) => {
          const x = left + j * (bw + 2), v = se.v[i];
          s += vbar(x, bw, Y(0), Math.min(Y(0) - 1, Y(v)), "bar-" + se.cls) + `<text class="val" x="${x + bw / 2}" y="${Y(v) - 5}" text-anchor="middle">${o.fmt(v)}</text>`;
        });
        s += `<text class="ax" x="${cx}" y="${H - 6}" text-anchor="middle">${esc(c)}</text><rect class="row-hit" data-i="${i}" x="${m.l + gw * i}" y="${m.t}" width="${gw}" height="${H - m.t - m.b}"/>`;
      });
      const key = k > 1 ? `<div class="ch-key">${o.series.map((se) => `<span><i class="sq ${se.cls}"></i>${esc(se.name)}</span>`).join("")}</div>` : "";
      el.innerHTML = frame(W, H, o.label, s) + key + tableBlock(o.tid, o.head, o.cats.map((c, i) => [esc(c), ...o.series.map((se) => o.fmt(se.v[i]))]));
      wire(el, "rect.row-hit", (h) => { const i = +h.dataset.i; return [m.l + gw * i + gw / 2, Y(Math.max(...o.series.map((se) => se.v[i]))) - 14, `<b>${esc(o.cats[i])}</b><br>${o.series.map((se) => (k > 1 ? esc(se.name) + ": " : "") + o.fmt(se.v[i]) + (o.unit ? " " + o.unit : "")).join("<br>")}`]; });
    }

    const CAUSE = {
      K70: tr("Malattie alcoliche del fegato", "Alcoholic liver disease"),
      F10: tr("Disturbi psichici e del comportamento", "Mental and behavioural disorders"),
      T51: tr("Effetti tossici dell'alcol", "Toxic effects of alcohol"),
      "G31.2": tr("Degenerazione del sistema nervoso", "Degeneration of the nervous system"),
      "I42.6": tr("Cardiomiopatia alcolica", "Alcoholic cardiomyopathy"),
      "G62.1": tr("Polineuropatia alcolica", "Alcoholic polyneuropathy"),
      "K86.0": tr("Pancreatite cronica da alcol", "Alcohol-induced chronic pancreatitis"),
      "K29.2": tr("Gastrite alcolica", "Alcoholic gastritis"),
    };
    const QL = { cirrosi: tr("Cirrosi del fegato", "Liver cirrhosis"), strada: tr("Incidenti stradali", "Road crashes"), tumori: tr("Tumori", "Cancers"), tutte: tr("Tutte le cause", "All causes") };
    const OCSE_M = {
      spesa: { sub: tr("Quota della spesa sanitaria per curare malattie e infortuni dovuti al bere troppo, media 2020-2050", "Share of health spending that goes on treating diseases and injuries caused by drinking too much, average 2020–2050"),
        fig: "4.7", link: "fz0htg", fmt: (v) => f1(v) + "%", ax: (v) => fN(v, v % 1 ? 1 : 0) + "%", col: tr("% della spesa sanitaria", "% of health spending") },
      pil: { sub: tr("Quanto è più basso il Pil per il bere troppo, %, media 2020-2050", "How much lower GDP is because of drinking too much, %, average 2020–2050"),
        fig: "4.12", link: "8goumy", fmt: (v) => f1(v) + "%", ax: (v) => fN(v, v % 1 ? 1 : 0) + "%", col: tr("% di Pil in meno", "% of GDP lost") },
      vita: { sub: tr("Anni di speranza di vita persi per il bere troppo, media 2020-2050", "Years of life expectancy lost to drinking too much, average 2020–2050"),
        fig: "4.6", link: "2aim5w", fmt: (v) => f2(v), ax: (v) => fN(v, v % 1 ? 1 : 0), col: tr("anni di vita persi", "years of life lost") },
    };
    let ocseK = "spesa";

    function drawAll() {
      waffle($("c-waffle"));
      const causes = Object.keys(CAUSE).map((c) => ({ label: CAUSE[c], code: c, v: I["causa_" + c] })).sort((a, b) => b.v - a.v);
      barList($("c-cause"), { rows: causes, fmt: fInt, tid: "t-cause", label: tr("Morti del 2022 per malattia dovuta solo all'alcol", "Deaths in 2022 by disease caused only by alcohol"),
        head: [tr("Malattia (ICD-10)", "Disease (ICD-10)"), tr("Morti", "Deaths")], tip: (r) => `<b>${esc(r.label)}</b> (${r.code})<br>${fInt(r.v)} ${tr("morti", "deaths")}, ${f1((r.v / solo) * 100)}%` });
      groupBars($("c-eta"), { cats: [tr("15-34 anni", "15-34"), tr("35-54 anni", "35-54"), tr("55 anni e più", "55 and over")], tid: "t-eta",
        series: [{ name: tr("Uomini", "Men"), cls: "m", v: [I.eta_15_34_M, I.eta_35_54_M, I.eta_55_M] }, { name: tr("Donne", "Women"), cls: "f", v: [I.eta_15_34_F, I.eta_35_54_F, I.eta_55_F] }],
        fmt: fInt, fmtAx: fInt, head: [tr("Età", "Age"), tr("Uomini", "Men"), tr("Donne", "Women")], label: tr("Morti per età e sesso, 2022", "Deaths by age and sex, 2022") });
      rowChart($("c-quote"), { kind: "dot", dotVal: true, rh: 30, lw: (n) => (n ? 112 : 140), tid: "t-quote",
        rows: ["cirrosi", "strada", "tumori", "tutte"].map((k) => ({ ...Q[k], label: QL[k] })), fmt: (v) => f1(v) + "%", fmtAx: (v) => fInt(v) + "%",
        label: tr("Quota dei morti dovuta all'alcol per causa, Italia, 2019", "Share of deaths caused by alcohol by cause, Italy, 2019"),
        head: [tr("Causa", "Cause"), tr("Stima", "Estimate"), tr("Minimo", "Low"), tr("Massimo", "High")], trow: (r) => [esc(r.label), f1(r.v) + "%", f1(r.lo) + "%", f1(r.hi) + "%"],
        tip: (r) => `<b>${esc(r.label)}</b><br>${f1(r.v)}% ${tr("dei morti", "of deaths")} (${tr("tra", "between")} ${f1(r.lo)} ${tr("e", "and")} ${f1(r.hi)}%)` });
      groupBars($("c-strada"), { cats: ["2019", "2024", "2025"], series: [{ name: "", cls: "a", v: [I.strada_quota_2019, I.strada_quota_2024, I.strada_quota_2025] }], h: 160, bw: 44, tid: "t-strada",
        fmt: (v) => f1(v) + "%", fmtAx: (v) => fInt(v) + "%", head: [tr("Anno", "Year"), tr("% degli incidenti", "% of crashes")],
        label: tr("Quota degli incidenti con feriti correlati all'alcol", "Share of injury crashes linked to alcohol") });
      rowChart($("c-oms"), { kind: "dot", lw: (n) => (n ? 84 : 100), tid: "t-oms",
        rows: byRate.map((c) => ({ ...P[c], v: P[c].tasso, lo: P[c].tasso_lo, hi: P[c].tasso_hi, label: cName(c), on: c === "IT" })),
        fmt: f1, fmtAx: fInt, label: tr("Morti dovuti all'alcol ogni 100.000 abitanti a parità di età, paesi dell'Ue, 2019", "Deaths caused by alcohol per 100,000 people, age-standardised, EU countries, 2019"),
        head: [tr("Paese", "Country"), tr("Ogni 100.000", "Per 100,000"), tr("Minimo", "Low"), tr("Massimo", "High"), tr("Morti", "Deaths")],
        trow: (r) => [esc(r.label), f1(r.v), f1(r.lo), f1(r.hi), fInt(r.morti)],
        tip: (r) => `<b>${esc(r.label)}</b><br>${f1(r.v)} ${tr("ogni 100.000 abitanti", "per 100,000 people")} (${tr("tra", "between")} ${f1(r.lo)} ${tr("e", "and")} ${f1(r.hi)})<br>${fInt(r.morti)} ${tr("morti", "deaths")}, ${f1(r.quota)}% ${tr("dei decessi", "of all deaths")}` });
      drawOcse();
    }
    function drawOcse() {
      const M = OCSE_M[ocseK], vals = O[ocseK];
      const rows = Object.keys(vals).filter((c) => c !== "UE").sort((a, b) => vals[b] - vals[a]).map((c) => ({ v: vals[c], label: cName(c), on: c === "IT" }));
      $("ocse-sub").textContent = M.sub;
      const miss = O.mancano[ocseK].map(cName);
      $("ocse-note").innerHTML = tr("La linea tratteggiata è la media dell'Ue a 27 dell'OCSE.", "The dashed line is the OECD's EU27 average.") + (miss.length ? " " + tr(`L'OCSE non dà ${list(miss)}.`, `The OECD gives no figure for ${list(miss)}.`) : "") +
        ` ${tr("Fonte", "Source")}: ${tr("OCSE", "OECD")}, <i>Preventing Harmful Alcohol Use</i>, 2021, ${tr("Figura", "Figure")} ${M.fig} (<a href="https://stat.link/${M.link}" target="_blank" rel="noopener">stat.link/${M.link}</a>).`;
      rowChart($("c-ocse"), { kind: "bar", lw: (n) => (n ? 84 : 100), tid: "t-ocse", rows, fmt: M.fmt, fmtAx: M.ax,
        ref: { v: vals.UE, label: tr("Media Ue a 27", "EU27 average") + ": " + M.fmt(vals.UE) }, label: M.sub,
        head: [tr("Paese", "Country"), M.col], trow: (r) => [esc(r.label), M.fmt(r.v)], tip: (r) => `<b>${esc(r.label)}</b><br>${M.fmt(r.v)} ${esc(M.col.replace(/^% /, ""))}` });
    }
    document.querySelectorAll("[data-ocse]").forEach((b) => b.addEventListener("click", () => {
      ocseK = b.dataset.ocse;
      document.querySelectorAll("[data-ocse]").forEach((x) => x.setAttribute("aria-pressed", x === b));
      drawOcse();
    }));

    drawAll();
    let lastW = document.querySelector(".page").clientWidth, t;
    addEventListener("resize", () => { clearTimeout(t); t = setTimeout(() => { const w = document.querySelector(".page").clientWidth; if (w !== lastW) { lastW = w; drawAll(); } }, 150); });
  }
})();
