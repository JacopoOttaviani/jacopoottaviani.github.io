/* Moka che si colora: the loading placeholder of Jacopo's sites. A pencil sketch of the octagonal Moka pot turns on itself;
   a wet wash climbs it from the bottom, a second pigment running into the accent, holds, dries away, and the turn starts again.
   Painted live on a <canvas>, no libraries, no images. Chosen on 2026-12-10, option C of moka-loader-options.html.

   Use:
     <canvas data-moka style="width:84px;height:84px"></canvas>
     <script src="/assets/moka-loader.js" defer></script>
   Canvases added later: MokaLoader.mount(element). A canvas taken out of the page stops by itself.

   Ground, data-moka-ground on the canvas or an ancestor:
     (none) or "light"  watercolour on paper (multiply)
     "dark"             light paint on a dark ground (screen), lit faces carry more paint
     "auto"             follows <html data-theme="dark|light">, else the system setting, like the project pages
   Pigment: the custom property --moka-pigment, else --orange (this site's accent), else coral #FF6F61;
            the second pigment is yellow #E8A317, or coral when the accent is yellow.
   Label: role="img" and "Caricamento…" / "Loading…" (from <html lang>) unless the canvas has its own label or aria-hidden.
   Reduced motion: one still frame, the pot full of colour.
   Every frame is a pure function of u in [0,1), one 7-second loop: canvas.moka.draw(u).
   Proportions from assets/brand/moka-source.py (the brand mark), turned into an octagonal solid. */
(function () {
  'use strict';
  if (window.MokaLoader) return;
  const TAU = Math.PI * 2;
  const PERIOD = 7, FPS = 30, STILL = 0.7;

  // ---------- noise: integer hash, value noise ----------
  function ih(x, y, z, s) {
    let h = Math.imul(x | 0, 0x27d4eb2d) ^ Math.imul(y | 0, 0x165667b1) ^ Math.imul(z | 0, 0x1b873593) ^ Math.imul(s | 0, 0x85ebca6b);
    h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
    h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
    return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
  }
  const sm = t => t * t * (3 - 2 * t);
  const lerp = (a, b, t) => a + (b - a) * t;
  const clamp01 = t => t < 0 ? 0 : t > 1 ? 1 : t;
  function vn(x, y, z, s) {
    const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), u = sm(x - X), v = sm(y - Y), w = sm(z - Z);
    return lerp(
      lerp(lerp(ih(X, Y, Z, s), ih(X + 1, Y, Z, s), u), lerp(ih(X, Y + 1, Z, s), ih(X + 1, Y + 1, Z, s), u), v),
      lerp(lerp(ih(X, Y, Z + 1, s), ih(X + 1, Y, Z + 1, s), u), lerp(ih(X, Y + 1, Z + 1, s), ih(X + 1, Y + 1, Z + 1, s), u), v), w);
  }
  function vn2(x, y, s) {
    const X = Math.floor(x), Y = Math.floor(y), u = sm(x - X), v = sm(y - Y);
    return lerp(lerp(ih(X, Y, 0, s), ih(X + 1, Y, 0, s), u), lerp(ih(X, Y + 1, 0, s), ih(X + 1, Y + 1, 0, s), u), v);
  }
  const fbm = (x, y, z, s) => 0.62 * vn(x, y, z, s) + 0.38 * vn(x * 2.3 + 5.1, y * 2.3 + 1.7, z * 2.3, s + 13);

  // ---------- the pot: seven solids, y up, units of the brand mark (54 tall) ----------
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const mean = P => { const c = [0, 0, 0]; for (const p of P) { c[0] += p[0]; c[1] += p[1]; c[2] += p[2]; } return c.map(v => v / P.length); };
  function newell(P) {
    let x = 0, y = 0, z = 0;
    for (let i = 0; i < P.length; i++) {
      const a = P[i], b = P[(i + 1) % P.length];
      x += (a[1] - b[1]) * (a[2] + b[2]); y += (a[2] - b[2]) * (a[0] + b[0]); z += (a[0] - b[0]) * (a[1] + b[1]);
    }
    const L = Math.hypot(x, y, z) || 1;
    return [x / L, y / L, z / L];
  }
  // faces are re-wound so that their Newell normal points out: front faces then share one winding on screen
  function build(role, v, f, outs) {
    const c = mean(v);
    const faces = f.map((idx, n) => {
      const P = idx.map(i => v[i]);
      let N = newell(P);
      if (dot(N, outs ? outs[n] : sub(mean(P), c)) < 0) { idx = idx.slice().reverse(); N = N.map(x => -x); }
      return { i: idx, n: N };
    });
    const seen = new Map(), edges = [];
    faces.forEach((F, fi) => F.i.forEach((a, k) => {
      const b = F.i[(k + 1) % F.i.length], lo = Math.min(a, b), hi = Math.max(a, b), key = lo + '-' + hi;
      let e = seen.get(key);
      if (!e) { e = { a: lo, b: hi, f: [] }; seen.set(key, e); edges.push(e); }
      e.f.push(fi);
    }));
    return { role, v, faces, edges };
  }
  const C8 = Math.cos(Math.PI / 8);
  function ring(y, a) {   // octagon of apothem a; a flat face looks down +x (the spout) and -x (the handle)
    const R = a / C8, out = [];
    for (let i = 0; i < 8; i++) { const t = -Math.PI / 8 + i * TAU / 8; out.push([R * Math.cos(t), y, R * Math.sin(t)]); }
    return out;
  }
  function frustum(role, y0, a0, y1, a1, cap) {
    const v = ring(y0, a0).concat(ring(y1, a1)), f = [];
    for (let i = 0; i < 8; i++) { const j = (i + 1) % 8; f.push([i, j, 8 + j, 8 + i]); }
    if (cap) f.push([8, 9, 10, 11, 12, 13, 14, 15]);
    return build(role, v, f);
  }
  function makePot() {
    const parts = [
      frustum('body', 0, 14.5, 26, 11),                 // boiler
      frustum('seam', 26, 10.4, 28, 10.4),              // the screw joint
      frustum('body', 28, 11, 43, 14),                  // collector
      frustum('body', 43, 14.6, 47.2, 10.2, true),      // lid
      frustum('bakelite', 47.2, 3.4, 53.4, 2.7, true),  // knob
      build('body', [[21.4, 44, 0], [13.9, 43.1, 3.8], [13.9, 43.1, -3.8], [12.6, 36.6, 0]], [[0, 1, 2], [0, 3, 1], [0, 2, 3]]),   // spout
    ];
    // the handle: a C in the (r, y) plane, pushed out 2.3 either side, on the -x face
    const H = [[13.4, 42.6], [22.4, 42.6], [18.2, 29], [11, 29], [11, 31.8], [15.67, 31.8], [18.14, 39.8], [13.4, 39.8]];
    const T = 2.3, hv = [], hf = [], ho = [];
    for (const [r, y] of H) hv.push([-r, y, T]);
    for (const [r, y] of H) hv.push([-r, y, -T]);
    hf.push([0, 1, 2, 3, 4, 5, 6, 7]); ho.push([0, 0, 1]);
    hf.push([8, 9, 10, 11, 12, 13, 14, 15]); ho.push([0, 0, -1]);
    let area = 0;
    for (let k = 0; k < 8; k++) { const j = (k + 1) % 8; area += H[k][0] * H[j][1] - H[j][0] * H[k][1]; }
    for (let k = 0; k < 8; k++) {
      const j = (k + 1) % 8, dr = H[j][0] - H[k][0], dy = H[j][1] - H[k][1], L = Math.hypot(dr, dy);
      let nr = dy / L, ny = -dr / L;
      if (area < 0) { nr = -nr; ny = -ny; }
      hf.push([k, j, 8 + j, 8 + k]); ho.push([-nr, ny, 0]);
    }
    parts.push(build('bakelite', hv, hf, ho));

    // wobble for every edge, fixed to the pot so it turns with it: four channels for the washes, two for the pencil
    const FREQ = 0.3;
    const wob = (q, s) => (fbm(q[0] * FREQ + s * 3.7, q[1] * FREQ, q[2] * FREQ, s) - 0.5) * 2.6;
    const at = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
    for (const p of parts) {
      for (const F of p.faces) {
        const n = F.i.length, pts = [];
        F.ns = []; F.minE = Infinity;
        for (let k = 0; k < n; k++) {
          const a = p.v[F.i[k]], b = p.v[F.i[(k + 1) % n]], L = Math.hypot(...sub(b, a)), N = Math.max(2, Math.round(L / 1.5));
          F.minE = Math.min(F.minE, L); F.ns.push(N);
          for (let m = 0; m < N; m++) pts.push(at(a, b, m / N));
        }
        F.d = [1, 2, 3, 4].map(s => Float32Array.from(pts, q => wob(q, s)));
      }
      for (const E of p.edges) {
        const a = p.v[E.a], b = p.v[E.b], N = Math.max(2, Math.round(Math.hypot(...sub(b, a)) / 1.5)), pts = [];
        for (let m = 0; m <= N; m++) pts.push(at(a, b, m / N));
        E.N = N;
        E.d = [11, 12].map(s => Float32Array.from(pts, q => wob(q, s)));
      }
    }
    return parts;
  }
  let POT = null;

  // ---------- the view: the eye 20.6 degrees above the pot, orthographic; the light fixed, up and to the left ----------
  const PHI = 0.36, CP = Math.cos(PHI), SP = Math.sin(PHI);
  const LT = (() => { const l = [-0.72, 0.5, 0.48], L = Math.hypot(...l); return l.map(v => v / L); })();   // right, up, toward the eye
  const TOP = 53.4 * CP + (2.7 / C8) * SP, BOT = -(14.5 / C8) * SP;   // the pot's reach on screen, in units
  const MID = (TOP + BOT) / 2, SPAN = TOP - BOT;
  const A0 = 3.9;   // the still: spout to the front left, handle to the back right
  function view(ang, k, ox, oy) {
    const ca = Math.cos(ang), sa = Math.sin(ang);
    let y0 = Infinity, y1 = -Infinity;
    for (const p of POT) {
      let ds = 0;
      p.P = p.v.map(([x, y, z]) => {
        const xr = x * ca + z * sa, zr = -x * sa + z * ca, sy = oy - (y * CP - zr * SP) * k, d = y * SP + zr * CP;
        ds += d; if (sy < y0) y0 = sy; if (sy > y1) y1 = sy;
        return [ox + xr * k, sy, d];
      });
      p.depth = ds / p.v.length;
      for (const F of p.faces) {
        const [nx, ny, nz] = F.n, xr = nx * ca + nz * sa, zr = -nx * sa + nz * ca, up = ny * CP - zr * SP;
        F.tw = ny * SP + zr * CP;
        F.ndl = xr * LT[0] + up * LT[1] + F.tw * LT[2];
        let d = 0; for (const i of F.i) d += p.P[i][2];
        F.dz = d / F.i.length;
      }
    }
    return { order: POT.slice().sort((a, b) => a.depth - b.depth), y0, y1 };
  }
  const front = p => p.faces.filter(F => F.tw > 0).sort((a, b) => a.dz - b.dz);
  const shadeOf = F => clamp01((1 - F.ndl) / 2);                 // 0 lit, 1 in shadow
  const visOf = F => sm(clamp01(F.tw / 0.22));                  // faces turning edge-on fade out instead of popping

  // ---------- drawing helpers ----------
  function pull(A, cx, cy, px) {   // move a corner toward the face's centre (px > 0) or away from it (px < 0)
    if (!px) return A;
    const vx = cx - A[0], vy = cy - A[1], L = Math.hypot(vx, vy) || 1, t = (px > 0 ? Math.min(px, L * 0.35) : px) / L;
    return [A[0] + vx * t, A[1] + vy * t];
  }
  function trace(g, P, F, D, amp, inset) {
    const idx = F.i, n = idx.length;
    let cx = 0, cy = 0, s = 0;
    for (const i of idx) { cx += P[i][0]; cy += P[i][1]; }
    cx /= n; cy /= n;
    g.beginPath();
    for (let k = 0; k < n; k++) {
      const a = pull(P[idx[k]], cx, cy, inset), b = pull(P[idx[(k + 1) % n]], cx, cy, inset);
      const ex = b[0] - a[0], ey = b[1] - a[1], L = Math.hypot(ex, ey) || 1, nx = ey / L, ny = -ex / L, N = F.ns[k];
      for (let m = 0; m < N; m++) {
        const t = m / N, d = D[s++] * amp, x = a[0] + ex * t + nx * d, y = a[1] + ey * t + ny * d;
        if (k || m) g.lineTo(x, y); else g.moveTo(x, y);
      }
    }
    g.closePath();
  }
  function poly(g, P, idx) { g.moveTo(P[idx[0]][0], P[idx[0]][1]); for (let k = 1; k < idx.length; k++) g.lineTo(P[idx[k]][0], P[idx[k]][1]); g.closePath(); }
  function erase(g, p) {   // a part hides whatever was painted behind it, and the canvas stays transparent
    g.globalCompositeOperation = 'destination-out'; g.globalAlpha = 1; g.fillStyle = '#000';
    g.beginPath();
    for (const F of p.faces) if (F.tw > 0) poly(g, p.P, F.i);
    g.fill();
  }
  function glaze(g, p, F, ch, amp, inset, fill, alpha, pool, rim) {
    if (alpha <= 0.004) return;
    trace(g, p.P, F, F.d[ch], amp, inset);
    g.globalAlpha = Math.min(1, alpha); g.fillStyle = fill; g.fill();
    if (pool) { g.globalAlpha = Math.min(1, alpha * 0.8); g.strokeStyle = rim || fill; g.lineWidth = pool; g.stroke(); }   // pigment gathers at the rim
  }
  function faceGrad(g, P, F, col, top) {   // a graded wash: thin at the top of the facet, the bead at the bottom
    let y0 = Infinity, y1 = -Infinity;
    for (const i of F.i) { const y = P[i][1]; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    const gr = g.createLinearGradient(0, y0, 0, y1 + 0.01);
    gr.addColorStop(0, rgba(col, top)); gr.addColorStop(1, rgba(col, 1));
    return gr;
  }
  function edgePath(path, P, E, D, amp, over) {
    const a = P[E.a], b = P[E.b], ex = b[0] - a[0], ey = b[1] - a[1], L = Math.hypot(ex, ey);
    if (L < 0.3) return;
    const ux = ex / L, uy = ey / L, nx = uy, ny = -ux, N = E.N, o = Math.min(over, L * 0.25);
    path.moveTo(a[0] - ux * o + nx * D[0] * amp, a[1] - uy * o + ny * D[0] * amp);
    for (let m = 0; m <= N; m++) { const t = m / N, d = D[m] * amp; path.lineTo(a[0] + ex * t + nx * d, a[1] + ey * t + ny * d); }
    path.lineTo(b[0] + ux * o + nx * D[N] * amp, b[1] + uy * o + ny * D[N] * amp);
  }
  function lines(g, p, ch, amp, over, widths, color, alpha) {   // a part's visible edges: creases, open rims, silhouette
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = alpha; g.strokeStyle = color;
    g.lineCap = 'round'; g.lineJoin = 'round';
    const paths = [new Path2D(), new Path2D(), new Path2D()];
    for (const E of p.edges) {
      let fr = 0;
      for (const fi of E.f) if (p.faces[fi].tw > 0) fr++;
      if (!fr) continue;
      edgePath(paths[E.f.length === 1 ? 1 : fr === 1 ? 2 : 0], p.P, E, E.d[ch], amp, over);
    }
    for (let c = 0; c < 3; c++) { g.lineWidth = widths[c]; g.stroke(paths[c]); }
  }
  function grain(I, g) {   // the paper's tooth lifts the pigment; a few granules settle in it
    g.globalCompositeOperation = 'destination-out'; g.globalAlpha = 1; g.drawImage(I.grain.holes, 0, 0);
    g.globalCompositeOperation = 'source-atop'; g.drawImage(I.grain.specks, 0, 0);
    g.globalCompositeOperation = 'source-over';
  }
  const GRAINS = new Map();
  function grainFor(w, h, d, dark) {
    const key = w + 'x' + h + '@' + d + (dark ? 'd' : 'l');
    if (GRAINS.has(key)) return GRAINS.get(key);
    const holes = canvas(w, h), specks = canvas(w, h);
    const hc = holes.getContext('2d'), sc = specks.getContext('2d'), hi = hc.createImageData(w, h), si = sc.createImageData(w, h);
    const f1 = 0.2 / d, f2 = 0.55 / d, f3 = 4.5 / Math.min(w, h), gc = dark ? [255, 250, 240] : [52, 30, 44];
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const o = (j * w + i) * 4;
      const tooth = 0.6 * vn2(i * f1, j * f1, 3) + 0.4 * vn2(i * f2, j * f2, 5), blot = vn2(i * f3, j * f3, 9);
      hi.data[o + 3] = Math.min(255, (Math.max(0, tooth - 0.6) * 1.4 + Math.max(0, blot - 0.5) * 0.7) * (dark ? 120 : 170));
      const r = ih(Math.floor(i / d), Math.floor(j / d), 0, 77);
      if (r > 0.994) { si.data[o] = gc[0]; si.data[o + 1] = gc[1]; si.data[o + 2] = gc[2]; si.data[o + 3] = (r - 0.994) / 0.006 * 130; }
    }
    hc.putImageData(hi, 0, 0); sc.putImageData(si, 0, 0);
    const G = { holes, specks };
    GRAINS.set(key, G);
    if (GRAINS.size > 12) GRAINS.delete(GRAINS.keys().next().value);   // sizes seen while a window is dragged
    return G;
  }

  // ---------- colour ----------
  const hex = h => { h = String(h || '').trim().replace('#', ''); if (h.length === 3) h = [...h].map(c => c + c).join(''); if (!/^[0-9a-f]{6}$/i.test(h)) return null; const n = parseInt(h, 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
  const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
  const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
  const WHITE = [255, 255, 255], INDIGO = hex('3A4796'), PAYNE = hex('2E3344'), STEEL = hex('A9AFC2'), YELLOW = hex('E8A317'), CORAL = hex('FF6F61');
  const near = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < 70;

  // ---------- the wash: glazes facet by facet, the body filled with the pot's wet-in-wet gradient ----------
  function wash(I, g, order, pot) {
    const { dark, P, lw } = I;
    for (const p of order) {
      erase(g, p);
      g.globalCompositeOperation = dark ? 'screen' : 'multiply';
      for (const F of front(p)) {
        const sh = shadeOf(F), v = visOf(F), amp = Math.min(I.amp, F.minE * I.k * 0.16), role = p.role;
        let col, t;
        if (!dark) {
          col = role === 'bakelite' ? PAYNE : role === 'seam' ? mix(P, PAYNE, 0.45) : P;
          t = role === 'bakelite' ? 0.3 + 0.45 * sh : role === 'seam' ? 0.5 + 0.3 * sh : 0.08 + 0.62 * Math.pow(sh, 1.25);
        } else {
          col = role === 'bakelite' ? STEEL : role === 'seam' ? mix(P, PAYNE, 0.3) : mix(P, WHITE, 0.15);
          t = role === 'bakelite' ? 0.14 + 0.3 * (1 - sh) : role === 'seam' ? 0.2 : 0.2 + 0.5 * (1 - sh);
        }
        t *= v;
        const fill = role === 'body' ? pot : faceGrad(g, p.P, F, col, 0.5);
        const rim = dark ? null : rgba(mix(col, PAYNE, 0.3), 1);
        const pw = dark ? 0 : lw, a2 = dark ? amp * 1.2 : amp * 2.6;   // on a dark ground a light rim reads as a cut edge: none
        glaze(g, p, F, 0, amp, -0.6 * lw, fill, t, 1.1 * pw, rim);
        glaze(g, p, F, 1, amp, 1.4 * lw, fill, t * 0.85, 0.9 * pw, rim);
        glaze(g, p, F, 2, a2, 6 * lw, fill, t * 0.55, 0);                    // a darker pool inside the wash
        if (!dark && role !== 'bakelite' && sh > 0.42) glaze(g, p, F, 3, amp, 1.0 * lw, rgba(INDIGO, 1), (sh - 0.42) * 1.0 * v, 0.7 * lw);   // cool shadow
        if (!dark && role === 'body' && I.warm && sh < 0.45) glaze(g, p, F, 3, amp * 1.5, 2 * lw, rgba(YELLOW, 1), (0.45 - sh) * 0.5 * v, 0);   // warm light
        if (dark && role === 'body' && sh < 0.4) glaze(g, p, F, 3, amp, 1.6 * lw, rgba(mix(P, WHITE, 0.8), 1), (0.4 - sh) * 1.3 * v, 0);
      }
    }
  }

  // ---------- one frame: pencil, then the rising wash ----------
  const ease = t => t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
  const levelOf = u => u < 0.06 ? 0 : u < 0.6 ? ease((u - 0.06) / 0.54) : 1;     // the wet front climbs
  const fadeOf = u => u < 0.8 ? 1 : u < 0.97 ? 1 - ease((u - 0.8) / 0.17) : 0;   // it holds, then dries away
  function paint(I, u) {
    const { w, h, S, dark, P, lw } = I, g = I.wg, l = I.lg;
    const vw = view(A0 + (u - STILL) * TAU, I.k, w / 2, I.oy);
    // pencil: a construction axis, then two light passes over every visible edge
    reset(l, w, h);
    const pen = dark ? '#D4CFC4' : '#5A5A60', lwP = Math.max(I.dpr * 0.55, lw * 0.55);
    l.globalAlpha = 0.22; l.strokeStyle = pen; l.lineWidth = lwP;
    l.beginPath(); l.moveTo(w / 2, vw.y0 - 0.05 * S); l.lineTo(w / 2, vw.y1 + 0.05 * S); l.stroke();
    for (const p of vw.order) {
      erase(l, p);
      lines(l, p, 0, I.amp * 0.4, 0.016 * S, [lwP, lwP, lwP * 1.3], pen, dark ? 0.5 : 0.55);
      lines(l, p, 1, I.amp * 0.55, 0.01 * S, [lwP * 0.8, lwP * 0.8, lwP], pen, dark ? 0.3 : 0.35);
    }
    reset(I.g, w, h);
    I.g.drawImage(I.L, 0, 0);
    const level = levelOf(u), fade = fadeOf(u);
    if (!level || !fade) return;
    // the wash: wet in wet, a second pigment at the bottom running into the accent at the top
    reset(g, w, h);
    const sec = near(P, YELLOW) ? CORAL : YELLOW;
    const a = dark ? mix(sec, WHITE, 0.12) : sec, b = dark ? mix(P, WHITE, 0.12) : P;
    const pot = g.createLinearGradient(0, vw.y1, 0, vw.y0);
    pot.addColorStop(0, rgba(a, 1)); pot.addColorStop(0.3, rgba(a, 1)); pot.addColorStop(0.62, rgba(b, 1)); pot.addColorStop(1, rgba(b, 1));
    wash(I, g, vw.order, pot);
    // the wet front climbs the paper; pigment gathers along it in a tide line
    const m = 0.06 * S, yl = vw.y1 + m - level * (vw.y1 - vw.y0 + 2 * m);
    const cu = Math.cos(u * TAU) * 1.4, su = Math.sin(u * TAU) * 1.4;
    const edge = new Path2D(), N = 40;
    for (let i = 0; i <= N; i++) {
      const x = i / N * w, y = yl + (vn(i / N * 4, cu, su, 21) - 0.5) * 0.12 * S + (vn(i / N * 13, cu, su, 23) - 0.5) * 0.03 * S;
      if (i) edge.lineTo(x, y); else edge.moveTo(x, y);
    }
    const below = new Path2D(edge); below.lineTo(w, h + 1); below.lineTo(0, h + 1); below.closePath();
    g.globalCompositeOperation = 'destination-in'; g.globalAlpha = 1; g.fillStyle = '#000'; g.fill(below);
    if (level < 1) {
      g.globalCompositeOperation = 'source-atop'; g.strokeStyle = rgba(dark ? mix(b, WHITE, 0.5) : mix(b, PAYNE, 0.35), 1);
      g.globalAlpha = 0.35; g.lineWidth = 0.03 * S; g.stroke(edge);
      g.globalAlpha = 0.7; g.lineWidth = Math.max(I.dpr * 0.9, 0.006 * S); g.stroke(edge);
    }
    grain(I, g);
    I.g.globalCompositeOperation = dark ? 'screen' : 'multiply';
    I.g.globalAlpha = fade;
    I.g.drawImage(I.W, 0, 0);
    I.g.globalCompositeOperation = 'source-over'; I.g.globalAlpha = 1;
  }
  function reset(g, w, h) { g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.clearRect(0, 0, w, h); }
  function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }

  // ---------- instances and the one clock ----------
  const all = new Set();
  const reduce = matchMedia('(prefers-reduced-motion: reduce)'), sysDark = matchMedia('(prefers-color-scheme: dark)');
  const onChange = (mq, fn) => mq.addEventListener ? mq.addEventListener('change', fn) : mq.addListener(fn);
  let raf = 0, held = null;
  const wake = () => { if (!raf) raf = requestAnimationFrame(tick); };
  function tick(now) {
    raf = 0;
    let any = false;
    for (const m of all) {
      if (!m.cv.isConnected) { m.stop(); continue; }
      if (!m.vis || document.hidden || reduce.matches || held !== null) continue;
      any = true;
      const n = PERIOD * FPS, f = Math.floor(now / 1000 * FPS) % n;
      if (f !== m.last) { m.last = f; m.draw(f / n); }
    }
    if (any) wake();
  }
  class Moka {
    constructor(cv) {
      if (!POT) POT = makePot();
      this.cv = cv; this.u = STILL; this.last = -1; this.vis = true;
      this.g = cv.getContext('2d');
      this.W = canvas(1, 1); this.wg = this.W.getContext('2d');
      this.L = canvas(1, 1); this.lg = this.L.getContext('2d');
      if (!cv.hasAttribute('aria-hidden') && !cv.hasAttribute('aria-label') && !cv.hasAttribute('aria-labelledby')) {
        cv.setAttribute('role', 'img');
        cv.setAttribute('aria-label', /^it\b/i.test(document.documentElement.lang) ? 'Caricamento…' : 'Loading…');
      }
      this.pigment();
      let rt = 0;
      this.ro = new ResizeObserver(() => { clearTimeout(rt); rt = setTimeout(() => this.resize(), 120); });
      this.ro.observe(cv);
      this.io = new IntersectionObserver(es => { this.vis = es[es.length - 1].isIntersecting; wake(); });
      this.io.observe(cv);
      cv.moka = this;
      all.add(this);
      this.resize();
      wake();
    }
    ground() {   // dark or light, from data-moka-ground on the canvas or an ancestor
      const el = this.cv.closest('[data-moka-ground]'), v = el ? el.getAttribute('data-moka-ground') : 'light';
      if (v === 'dark') return true;
      if (v !== 'auto') return false;
      const t = document.documentElement.dataset.theme;
      return t === 'dark' || (t !== 'light' && sysDark.matches);
    }
    pigment() {
      const cs = getComputedStyle(this.cv);
      this.P = hex(cs.getPropertyValue('--moka-pigment')) || hex(cs.getPropertyValue('--orange')) || CORAL;
      this.warm = this.P[0] > this.P[2] + 40;   // a warm pigment gets a yellow glaze in the light; a cool one stays clean
      const dark = this.ground();
      if (dark !== this.dark) { this.dark = dark; if (this.w) this.grain = grainFor(this.w, this.h, this.dpr, dark); }
    }
    resize() {
      const r = this.cv.getBoundingClientRect(), d = Math.min(2, window.devicePixelRatio || 1);
      const w = Math.max(1, Math.round(r.width * d)), h = Math.max(1, Math.round(r.height * d));
      if (w === this.w && h === this.h) return;
      for (const c of [this.cv, this.W, this.L]) { c.width = w; c.height = h; }
      Object.assign(this, { w, h, dpr: d, S: Math.min(w, h) });
      this.k = this.S * 0.8 / SPAN;
      this.oy = h / 2 + MID * this.k;
      this.lw = Math.max(0.9 * d, this.S * 0.0042);
      this.amp = Math.max(0.5 * d, this.S * 0.0105);
      this.grain = grainFor(w, h, d, this.dark);
      this.draw(this.u);
    }
    draw(u) { this.u = u; if (this.w) paint(this, u); }
    stop() { this.ro.disconnect(); this.io.disconnect(); all.delete(this); delete this.cv.moka; }
  }
  function mount(root) {
    (root || document).querySelectorAll('canvas[data-moka]').forEach(cv => { if (!cv.moka) new Moka(cv); });
  }
  const repaint = () => all.forEach(m => { m.pigment(); m.draw(m.u); });
  // the accent picker (data-accent) and the project pages' theme button (data-theme) change <html>: repaint
  new MutationObserver(repaint).observe(document.documentElement, { attributes: true, attributeFilter: ['data-accent', 'data-theme', 'style', 'class'] });
  onChange(sysDark, repaint);
  onChange(reduce, () => { all.forEach(m => m.draw(STILL)); wake(); });
  document.addEventListener('visibilitychange', wake);
  window.MokaLoader = {
    mount,
    hold(u) { held = u; all.forEach(m => m.draw(u)); },          // stop the clock and show every canvas at u
    play() { held = null; all.forEach(m => { m.last = -1; }); wake(); },
  };
  if (reduce.matches) setTimeout(() => all.forEach(m => m.draw(STILL)));
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => mount()); else mount();
})();
