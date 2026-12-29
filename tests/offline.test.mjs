// Offline-Start und Umstieg: node tests/offline.test.mjs <Ordner mit alter Version>
// Braucht openssl für ein Wegwerf-Zertifikat, weil der Service Worker nur über https läuft.
import { createServer } from "node:https";
import { readFile, mkdtemp } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { join, dirname, extname } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
const { chromium } = createRequire(import.meta.url)("playwright");
const NEU = join(dirname(fileURLToPath(import.meta.url)), ".."), ALT = process.argv[2] || NEU, d = await mkdtemp(join(tmpdir(), "fam-"));
execFileSync("openssl", ["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-keyout", d + "/k", "-out", d + "/c", "-days", "1", "-subj", "/CN=localhost"], { stdio: "ignore" });
let root = ALT; const T = { ".html": "text/html", ".js": "text/javascript", ".woff2": "font/woff2", ".svg": "image/svg+xml", ".png": "image/png", ".webmanifest": "application/json" };
const srv = createServer({ key: await readFile(d + "/k"), cert: await readFile(d + "/c") }, async (q, r) => { const p = new URL(q.url, "https://x").pathname; try { const f = await readFile(join(root, p === "/" ? "index.html" : p)); r.writeHead(200, { "content-type": T[extname(p)] || "text/html", "cache-control": "max-age=600" }); r.end(f); } catch { r.writeHead(404); r.end(); } }).listen(0);
const U = `https://localhost:${srv.address().port}/`;
const b = await chromium.launch({ ...(process.env.CHROME ? { executablePath: process.env.CHROME } : {}), args: ["--ignore-certificate-errors"] });
const c = await b.newContext({ viewport: { width: 390, height: 844 }, ignoreHTTPSErrors: true }), p = await c.newPage(), errs = []; p.on("pageerror", (e) => { if (!/localStorage/.test(e.message)) errs.push(e.message); });
const ver = async () => (await p.content()).match(/VERSION = "([^"]+)"/)[1], ok = (a, m) => { console.log((a ? "ok    " : "FEHLT ") + m); if (!a) process.exitCode = 1; };
await p.goto(U + "#demo"); await p.waitForFunction(() => navigator.serviceWorker.controller, null, { timeout: 15000 }); await p.waitForTimeout(800); const alt = await ver();
await p.evaluate(() => { const l = JSON.parse(localStorage.ft_demo_todos || "[]"); l.push({ id: "alt1", title: "Aus der alten Version", assignee: "beide", due: null, repeat: "none", done: false, done_at: null, created_at: new Date().toISOString() }); localStorage.ft_demo_todos = JSON.stringify(l); localStorage.ft_ausflug_filter = '{"age":4,"free":true}'; });
root = NEU; await p.goto(U + "#todos"); await p.reload(); await p.waitForTimeout(1500); const neu = await ver();
ok(neu.startsWith("3."), `von ${alt} auf ${neu} beim ersten Neuladen`); ok((await p.innerText("#tdList")).includes("Aus der alten Version"), "vorhandene Daten bleiben");
await p.waitForFunction(async () => (await caches.keys()).join() === "familie-v3-3-2", null, { timeout: 10000 }).catch(() => {}); const ks = await p.evaluate(async () => [(await caches.keys()).join(), (await navigator.serviceWorker.getRegistrations()).map((r) => [!!r.installing, !!r.waiting, r.active && r.active.state].join("|")).join()]); ok(ks[0] === "familie-v3-3-2", "alter Speicher aufgeräumt " + ks);
srv.closeAllConnections(); srv.close(); await c.setOffline(true);
for (const h of ["wand", "kind", "todos", "einkaufen", "ausflug"]) { await p.goto(U + "?x=" + h + "#" + h); await p.waitForTimeout(700); ok(await p.evaluate(() => !!document.querySelector("#app:not(.hidden)") && document.fonts.check("16px Nunito")), "offline: " + h); }
await p.goto(U + "?y#wand"); await p.waitForTimeout(500); await p.click("#plus"); await p.fill("#plusInput", "Offline angelegt"); await p.keyboard.press("Enter"); await p.reload(); await p.waitForTimeout(700); ok((await p.evaluate(() => localStorage.ft_demo_todos)).includes("Offline angelegt"), "offline anlegen übersteht Neuladen");
ok(!errs.length, "keine Fehler " + errs); await b.close();
