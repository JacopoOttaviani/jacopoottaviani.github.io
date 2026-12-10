// Photographs the four link-preview cards of og.html at 1200x630 and saves them as JPEGs in ../img/:
// og-mappa-it.jpg, og-mappa-en.jpg (the map pages) and og-costi-it.jpg, og-costi-en.jpg (the cost pages).
// Same approach as ../../ecomostri/pipeline/og_image.mjs: headless Chrome over the DevTools protocol, shooting once the
// card says it is ready (fonts, data, photo). Needs Node 22+ and the local server on the site's root:
//   node og_image.mjs [http://localhost:8765/alcol/pipeline/og.html]
import { spawn, execFileSync } from "child_process";
import fs from "fs";
import os from "os";
import path from "path";
import { fileURLToPath } from "url";

const base = process.argv[2] || "http://localhost:8765/alcol/pipeline/og.html";
const IMG = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "img");
const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const PORT = 9334;
const wait = (t) => new Promise((r) => setTimeout(r, t));

const profile = fs.mkdtempSync(path.join(os.tmpdir(), "og-chrome-"));
const chrome = spawn(CHROME, ["--headless=new", "--hide-scrollbars", `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`,
  "--window-size=1200,630", "about:blank"], { stdio: "ignore" });
try {
  let up = false;
  for (let i = 0; i < 50 && !up; i++) { try { up = (await fetch(`http://127.0.0.1:${PORT}/json/version`)).ok; } catch { await wait(200); } }
  const tab = await (await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, { method: "PUT" })).json();
  const ws = new WebSocket(tab.webSocketDebuggerUrl);
  await new Promise((r) => (ws.onopen = r));
  let id = 0;
  const pending = new Map();
  ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } };
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });

  await send("Emulation.setDeviceMetricsOverride", { width: 1200, height: 630, deviceScaleFactor: 1, mobile: false });
  await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: "light" }] });
  await send("Page.enable");
  for (const p of ["mappa", "costi"]) for (const l of ["it", "en"]) {
    await send("Page.navigate", { url: `${base}?p=${p}&l=${l}&t=${Date.now()}` });
    let ready = false;
    for (let i = 0; i < 60 && !ready; i++) {
      await wait(250);
      const r = await send("Runtime.evaluate", { expression: "document.body && document.body.dataset.ready === '1'", returnByValue: true });
      ready = r.result?.result?.value === true;
    }
    if (!ready) throw new Error(`card ${p}/${l} never got ready`);
    await wait(400);
    const shot = await send("Page.captureScreenshot", { format: "png", clip: { x: 0, y: 0, width: 1200, height: 630, scale: 1 } });
    const png = path.join(profile, `${p}-${l}.png`), jpg = path.join(IMG, `og-${p}-${l}.jpg`);
    fs.writeFileSync(png, Buffer.from(shot.result.data, "base64"));
    execFileSync("sips", ["-s", "format", "jpeg", "-s", "formatOptions", "84", png, "--out", jpg], { stdio: "ignore" });
    console.log("saved", jpg, Math.round(fs.statSync(jpg).size / 1024) + " KB");
  }
  ws.close();
} finally {
  chrome.kill();
  await wait(800);
  try { fs.rmSync(profile, { recursive: true, force: true }); } catch {}
}
