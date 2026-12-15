// Drive a running scratch Obsidian (scripts/live/start.sh) over the Chrome
// DevTools protocol: node scripts/live/drive.mjs <scenario.mjs>. A scenario
// default-exports async ({ ev, click, type, key, sleep, rect, shot }) => {…}:
// ev runs JavaScript in the app (the global `app` is Obsidian), click/type/key
// send real input, rect finds an element, shot saves a PNG.
const PORT = process.env.VFC_LIVE_PORT ?? "9333";
import path from "node:path";
const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
const page = list.find((t) => t.type === "page" && t.url.startsWith("app://"));
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let id = 0; const pending = new Map();
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && pending.has(d.id)) { pending.get(d.id)(d); pending.delete(d.id); } };
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ev = async (src) => {
  const res = await send("Runtime.evaluate", { expression: `(async () => { ${src} })()`, awaitPromise: true, returnByValue: true });
  if (res.result?.exceptionDetails) throw new Error(res.result.exceptionDetails.exception?.description ?? JSON.stringify(res.result.exceptionDetails));
  return res.result.result.value;
};
const mouse = (type, x, y, extra = {}) => send("Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: 1, ...extra });
const click = async (x, y, count = 1) => { await mouse("mouseMoved", x, y); await mouse("mousePressed", x, y, { clickCount: count }); await mouse("mouseReleased", x, y, { clickCount: count }); await sleep(150); };
const type = async (text) => { await send("Input.insertText", { text }); await sleep(150); };
const MOD = { alt: 1, ctrl: 2, meta: 4, shift: 8 };
const key = async (k, mods = [], code, vk) => {
  const modifiers = mods.reduce((a, m) => a | MOD[m], 0);
  const base = { key: k, code: code ?? (k.length === 1 ? "Key" + k.toUpperCase() : k), windowsVirtualKeyCode: vk ?? (k.length === 1 ? k.toUpperCase().charCodeAt(0) : 0), modifiers };
  await send("Input.dispatchKeyEvent", { type: "rawKeyDown", ...base });
  await send("Input.dispatchKeyEvent", { type: "keyUp", ...base });
  await sleep(150);
};
const rect = (sel, n = 0) => ev(`const e=[...document.querySelectorAll(${JSON.stringify(sel)})][${n}]; if(!e) return null; e.scrollIntoView({block:"center"}); const r=e.getBoundingClientRect(); return {x:r.x,y:r.y,w:r.width,h:r.height};`);
const shot = async (file) => { const r = await send("Page.captureScreenshot", { format: "png" }); (await import("node:fs")).writeFileSync(file, Buffer.from(r.result.data, "base64")); };
const mod = await import(path.resolve(process.argv[2]));
try { await mod.default({ ev, click, type, key, sleep, rect, shot, send }); } catch (e) { console.log("ERR", e.message); process.exitCode = 1; }
ws.close();
