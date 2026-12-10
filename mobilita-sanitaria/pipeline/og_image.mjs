// Photographs the page as it opens, at 1200x630, for ../og-image.jpg, the link preview (WhatsApp, Slack…), as ecomostri/pipeline/og_image.mjs does.
// Headless Chrome's --screenshot shoots on a virtual clock and often catches the map before its tiles arrive, so this
// drives Chrome over the DevTools protocol and shoots after a real wait. Needs Node 22+ (fetch, WebSocket) and the
// local server on the site's root:  node og_image.mjs /tmp/og.png [http://localhost:8765/mobilita-sanitaria/]; then
// sips -s format jpeg -s formatOptions 82 /tmp/og.png --out ../og-image.jpg
import { spawn } from "child_process";
import fs from "fs";
import os from "os";
import path from "path";

const out = process.argv[2];
const url = process.argv[3] || "http://localhost:8765/mobilita-sanitaria/";
if (!out) { console.error("usage: node og_image.mjs out.png [url]"); process.exit(1); }
const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const PORT = 9333;
const wait = (t) => new Promise((r) => setTimeout(r, t));

const profile = fs.mkdtempSync(path.join(os.tmpdir(), "og-chrome-"));
const chrome = spawn(CHROME, ["--headless=new", "--hide-scrollbars", `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`,
  "--window-size=1200,630", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "about:blank"], { stdio: "ignore" });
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
  await send("Page.enable");
  await send("Page.navigate", { url });
  // wait for the map's canvas, then give the tiles time to arrive and the map a settled frame
  for (let i = 0; i < 60; i++) {
    const r = await send("Runtime.evaluate", { expression: "document.querySelector('#map canvas')?.width || 0", returnByValue: true });
    if (r.result?.result?.value > 0) break;
    await wait(500);
  }
  await wait(15000);
  const shot = await send("Page.captureScreenshot", { format: "png" });
  fs.writeFileSync(out, Buffer.from(shot.result.data, "base64"));
  console.log("saved", out);
  ws.close();
} finally {
  chrome.kill();
  await wait(800);   // let Chrome let go of its profile before removing it
  try { fs.rmSync(profile, { recursive: true, force: true }); } catch {}
}
