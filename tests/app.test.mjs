// Prüft die App im Browser: node tests/app.test.mjs [Filter]
// Braucht Playwright (npm i playwright). Alle Daten sind erfunden, der Server ist nachgebaut.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { extname, join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
const { chromium } = createRequire(import.meta.url)("playwright");

const ROOT = process.env.APP || join(dirname(fileURLToPath(import.meta.url)), "..");
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".woff2": "font/woff2", ".svg": "image/svg+xml", ".png": "image/png", ".webmanifest": "application/json", ".sql": "text/plain" };
const server = createServer(async (q, r) => {
  const p = new URL(q.url, "http://x").pathname;
  try { let f = await readFile(join(ROOT, p === "/" ? "index.html" : p)); if (p === "/") f = String(f).replace(/<\/script>(?![\s\S]*<\/script>)/, "window.T = (x) => eval(x);</script>"); // Tests kommen so an die Funktionen der App
  r.writeHead(200, { "content-type": TYPES[extname(p)] || "text/html" }); r.end(f); } catch { r.writeHead(404); r.end(); }
}).listen(0);
const BASE = `http://localhost:${server.address().port}/`;
const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
const HANDY = [390, 844], IPAD = [1024, 748], TABLET = [1280, 800];
const SONNTAG = "2026-12-27T10:30:00+01:00", MITTWOCH = "2026-12-30T10:30:00+01:00";

async function open(size, { hash = "demo", at = SONNTAG, ls = {}, demo = true, api = null, wait = 500, meteo = null, reduced = "reduce", ctx = null } = {}) {
  const c = ctx || await browser.newContext({ viewport: { width: size[0], height: size[1] }, hasTouch: true, isMobile: size[0] < 500, serviceWorkers: "block", locale: "de-DE", timezoneId: "Europe/Berlin", reducedMotion: reduced });
  if (!ctx) {
    await c.addInitScript((o) => { try { if (sessionStorage.ft_test) return; sessionStorage.ft_test = "1"; for (const [k, v] of Object.entries(o)) if (localStorage.getItem(k) === null) localStorage.setItem(k, v); } catch (e) {} }, demo ? { ft_demo: "1", ...ls } : ls);
    await c.route((u) => !u.href.startsWith(BASE), (r) => (api && r.request().url().startsWith("https://abc.supabase.co") ? api.handle(r) : meteo && r.request().url().includes("/v1/forecast") ? r.fulfill({ status: 200, headers: { "access-control-allow-origin": "*" }, body: JSON.stringify(meteo) }) : r.abort()));
  }
  const p = await c.newPage(); p.setDefaultTimeout(4000); p.errs = []; p.on("pageerror", (e) => { if (!/localStorage/.test(e.message)) p.errs.push(e.message); });
  if (at) await p.clock.install({ time: new Date(at) });
  await p.goto(BASE + "#" + hash); await p.waitForTimeout(wait); return p;
}
/* Nachgebautes Supabase: zwei Tabellen, Kalender, Anmeldung */
function fakeApi({ ics = {}, delay = 0 } = {}) {
  const db = { shopping_items: [], todos: [] }, a = { db, down: false, log: [] };
  a.handle = async (route) => {
    const q = route.request(), u = new URL(q.url()), m = q.method(), h = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*", "content-type": "application/json" };
    if (a.down) return route.abort();
    const ok = (b, status = 200) => route.fulfill({ status, headers: h, body: b === undefined ? "" : JSON.stringify(b) }).catch(() => {});
    if (m === "OPTIONS") return ok({});
    if (delay) await new Promise((x) => setTimeout(x, delay));
    if (u.pathname.startsWith("/auth/")) return ok({ version: "x" });
    if (u.pathname.endsWith("/kalender_abrufen")) { const k = q.postDataJSON().p_name; return ok(ics[k] ? { ics: ics[k] } : { fehler: "kein_link" }); }
    if (u.pathname.endsWith("/kalender_speichern")) { a.log.push(q.postDataJSON()); return ok(q.postDataJSON().p_url ? { ics: ics.familie } : { getrennt: true }); }
    const t = u.pathname.split("/").pop(); if (!db[t]) return ok({}, 404);
    a.log.push(m + " " + t);
    if (m === "GET") return ok(db[t]);
    const id = u.searchParams.get("id") || "";
    if (m === "POST") { for (const r of [].concat(q.postDataJSON())) if (!db[t].some((x) => x.id === r.id)) db[t].push({ done: false, done_at: null, ...r }); return ok([], 201); }
    if (m === "PATCH") { db[t].filter((x) => id === "eq." + x.id).forEach((x) => Object.assign(x, q.postDataJSON())); return ok([]); }
    if (m === "DELETE") { db[t] = db[t].filter((x) => !id.includes(x.id)); return ok([]); }
  };
  return a;
}
const jwt = (o) => ["{}", JSON.stringify(o), "x"].map((s) => Buffer.from(s).toString("base64url")).join(".");
const KONTO = { ft_url: "https://abc.supabase.co", ft_key: "sb_test", "sb-abc-auth-token": JSON.stringify({ access_token: jwt({ exp: 4e9, sub: "u" }), refresh_token: "r", token_type: "bearer", expires_at: 4e9, expires_in: 1e9, user: { id: "u", email: "a@example.org" } }) };
const ics = (evs) => ["BEGIN:VCALENDAR", "VERSION:2.0", ...evs.flatMap(([t, s, e], i) => ["BEGIN:VEVENT", `UID:${i}@t`, `SUMMARY:${t}`, `DTSTART:${s}`, `DTEND:${e}`, "END:VEVENT"]), "END:VCALENDAR"].join("\r\n");
const go = async (p, h) => { await p.evaluate((x) => { location.hash = x; }, h); await p.waitForTimeout(250); };
const sees = (p, sel, text) => p.evaluate(([s, t]) => [...document.querySelectorAll(s)].some((e) => { const r = e.getBoundingClientRect(); const box = e.closest(".tdlist,.scroll"), b = box ? box.getBoundingClientRect() : { top: 0, bottom: innerHeight }; return e.textContent.includes(t) && r.height > 0 && r.top >= b.top - 1 && r.bottom <= b.bottom + 1; }), [sel, text]);
const titles = (p) => p.evaluate(() => JSON.parse(localStorage.ft_demo_todos).map((t) => t.title));
const add = async (p, kind, text) => { await p.tap("#plus"); if (kind === "einkauf") await p.tap('#plusKind [data-v="einkauf"]'); await p.fill("#plusInput", text); await p.keyboard.press("Enter"); await p.waitForTimeout(150); };

const tests = [];
const test = (n, f) => tests.push([n, f]);
const eq = (a, b, m = "") => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${m} erwartet ${JSON.stringify(b)}, bekommen ${JSON.stringify(a)}`); };
const ok = (a, m) => { if (!a) throw new Error(m); };

test("Rückgängig löscht nur die eigene Aufgabe, auch wenn gleichzeitig eine andere kommt", async () => {
  const p = await open(IPAD, { hash: "wand" });
  await add(p, "aufgabe", "Meine Aufgabe");
  await p.evaluate(() => { const l = JSON.parse(localStorage.ft_demo_todos); l.push({ id: "fremd", title: "Von Kiara", assignee: "kiara", due: null, repeat: "none", done: false, done_at: null, created_at: new Date(Date.now() + 1000).toISOString() }); const v = JSON.stringify(l); localStorage.ft_demo_todos = v; dispatchEvent(new StorageEvent("storage", { key: "ft_demo_todos", newValue: v })); });
  await p.waitForTimeout(100); await p.tap("#toastBtn"); await p.waitForTimeout(100);
  const t = await titles(p); ok(t.includes("Von Kiara"), "fremde Aufgabe weg"); ok(!t.includes("Meine Aufgabe"), "eigene noch da");
});
test("Neue Aufgabe ist auf der Wand sofort sichtbar", async () => {
  for (const s of [IPAD, TABLET, HANDY]) { const p = await open(s, { hash: "wand" }); await add(p, "aufgabe", "Neu von der Wand"); ok(await sees(p, "#famTdList .ttl", "Neu von der Wand"), s + " nicht sichtbar"); }
});
test("Plus: Aufgabe mit einem Tipper, Einkauf mit zwei, nur in der Übersicht", async () => {
  const p = await open(HANDY, { hash: "wand" });
  await p.tap("#plus"); eq(await p.evaluate(() => document.activeElement.id), "plusInput", "Feld sofort aktiv");
  await p.tap('#plusWho [data-v="stefan"]'); await p.tap('#plusWhen [data-v="0"]'); await p.fill("#plusInput", "Reifen"); await p.keyboard.press("Enter"); await p.waitForTimeout(100);
  const t = await p.evaluate(() => JSON.parse(localStorage.ft_demo_todos).find((x) => x.title === "Reifen")); eq([t.assignee, t.due], ["stefan", "2026-12-27"]);
  await add(p, "einkauf", "Tomaten, Milch"); ok(/Tomaten/.test(await p.innerText("#toast")) && /Milch/.test(await p.innerText("#toast")), "Hinweis fehlt: " + await p.innerText("#toast"));
  eq(await p.evaluate(() => JSON.parse(localStorage.ft_demo_items).filter((x) => /Tomaten|Milch/.test(x.name)).length), 2, "doppelte Milch");
  for (const h of ["todos", "einkaufen", "ausflug", "kind", "kochen"]) { await go(p, h); ok(!(await p.locator("#plus").isVisible()), "Plus sichtbar in " + h); }
});
test("Einkauf-Rückgängig legt wieder aufgenommene Artikel zurück in den Wagen", async () => {
  const p = await open(HANDY, { hash: "wand" }); await p.evaluate(() => 0);
  await add(p, "einkauf", "Kaffee, Senf"); await p.tap("#toastBtn"); await p.waitForTimeout(100);
  const l = await p.evaluate(() => JSON.parse(localStorage.ft_demo_items)); eq(l.some((x) => x.name === "Senf"), false, "Senf"); eq(l.find((x) => x.name === "Kaffee")?.done, true, "Kaffee");
});
test("Abhaken lässt sich überall rückgängig machen", async () => {
  const p = await open(HANDY, { hash: "todos", reduced: "no-preference" });
  const row = p.locator(".trow", { hasText: "Wäsche waschen" }).locator("visible=true").first(); await row.locator("[data-tchk]").tap(); await p.waitForTimeout(500);
  ok(!(await p.innerText("#tdList")).includes("Wäsche"), "nicht erledigt"); await p.tap("#toastBtn"); await p.waitForTimeout(500);
  ok((await p.innerText("#tdList")).includes("Wäsche"), "nicht zurück");
  await p.locator("#tdList .trow", { hasText: "Müll" }).locator("[data-tchk]").tap(); await p.waitForTimeout(400); ok(/Sonntag|So/.test(await p.innerText("#toast")), "nächster Termin fehlt"); await p.tap("#toastBtn"); await p.waitForTimeout(400);
  eq(await p.evaluate(() => JSON.parse(localStorage.ft_demo_todos).find((x) => /Müll/.test(x.title)).due), "2026-12-27");
  await go(p, "einkaufen"); await p.locator("#sfList .item", { hasText: "Brot" }).tap(); await p.waitForTimeout(400);
  await p.locator("#sfList .item", { hasText: "Brot" }).tap(); await p.waitForTimeout(400);
  eq(await p.locator("#sfList .item", { hasText: "Brot" }).getAttribute("aria-pressed"), "false");
  await p.tap("#sfDone"); await p.tap("#toastBtn"); await p.waitForTimeout(100); ok((await p.innerText("#sfList")).replace(/\u00AD/g, "").includes("Haferflocken"), "Erledigte weg");
});
test("Einkauf: Mengen, Gänge und Bilder", async () => {
  const p = await open(HANDY, { hash: "einkaufen" }), v = (l) => p.evaluate((l) => l.map(T("mitMenge")), l), gang = (l) => p.evaluate((l) => l.map(T("(n) => GAENGE[aisleOf(n)][0]")), l);
  eq(await v(["2 Milch", "500 g hack", "1,5 l Milch", "Eier 10 Stück", "3x Joghurt", "Tomaten 500g", "Milch 3,5 %", "7 Up", "Mehl (500 g)", "Butter", "2 Gläser Pesto", "2 Lauch"]),
    ["Milch (2)", "Hack (500 g)", "Milch (1,5 l)", "Eier (10 Stück)", "Joghurt (3)", "Tomaten (500 g)", "Milch 3,5 %", "7 Up", "Mehl (500 g)", "Butter", "Pesto (2 Gläser)", "Lauch (2)"]);
  eq((await p.evaluate(() => T("GAENGE").map((g) => g[0]))).slice(0, 4), ["Obst & Gemüse", "Fleisch & Fisch", "Brot & Backwaren", "Kühlregal"]);
  eq(await gang(["Salami", "Schinken", "Wiener Würstchen", "Speck", "Käse"]), Array(5).fill("Kühlregal")); eq(await gang(["Bratwurst", "Hackfleisch", "Lachs", "Hähnchenbrust"]), Array(4).fill("Fleisch & Fisch")); eq(await gang(["Brot", "Toast"]), Array(2).fill("Brot & Backwaren"));
  eq(await p.evaluate(() => T("ARTIKEL.map((a) => a[1]).filter((k) => k && !BILDER.has(k))")), [], "Bild fehlt");
  await p.fill("#sfInput", "1,5 l Milch, Senf"); await p.keyboard.press("Enter"); await p.waitForTimeout(100);
  eq(await p.evaluate(() => T("items").filter((i) => !i.done).map((i) => i.name)), ["Milch (1,5 l)", "Brot", "Bananen", "Äpfel", "Senf"], "Menge ersetzt, nicht doppelt"); eq(p.errs, []);
});
test("Einkauf: Vorschläge beim Tippen", async () => {
  const p = await open(HANDY, { hash: "einkaufen" }); await p.fill("#sfInput", "Senf, 3 but"); await p.waitForTimeout(50);
  eq((await p.locator("[data-vor]").first().getAttribute("data-vor")), "Butter"); await p.locator("[data-vor]").first().tap(); await p.waitForTimeout(100);
  eq(await p.inputValue("#sfInput"), "Senf,"); ok(await p.evaluate(() => T("items").some((i) => i.name === "Butter (3)")), "Menge fehlt"); ok(await p.evaluate(() => document.activeElement.id === "sfInput"), "Tastatur geht zu");
  await p.fill("#sfInput", "xyzq"); eq(await p.locator("[data-vor]").count(), 0); await p.keyboard.press("Enter"); ok((await p.innerText("#sfList")).includes("Sonstiges"), "Unbekanntes"); eq(await p.locator("#sfList .item .abc").count(), 1, "Buchstabe");
  ok(await p.locator("#sfChips [data-add]").count() > 5, "oft gekauft"); eq(p.errs, []);
});
test("Rezept lässt eine vorhandene Menge stehen", async () => {
  const p = await open(HANDY, { hash: "einkaufen" }); const r = await p.evaluate(() => { const r = T("addNames")(["Milch (200 ml)"]); return [r.dup, T("items").find((i) => /^Milch/.test(i.name)).name]; }); eq(r, [["Milch"], "Milch (2)"]);
  const u = await p.evaluate(() => { T("undoAdd")(T("addNames")(["Milch (5)"], true))(); const m = T("items").find((i) => /^Milch/.test(i.name)); return [m.name, m.done]; }); eq(u, ["Milch (2)", false], "Rückgängig");
});
test("Abhaken baut die Liste nicht neu auf", async () => {
  const p = await open(HANDY, { hash: "einkaufen", reduced: "no-preference" });
  await p.evaluate(() => { document.querySelectorAll("#sfList :is(.item,.bi,.abc),#sfChips :is(.vor,.bi,.abc)").forEach((e) => { e.alt = 1; }); window.neu = 0; new MutationObserver((l) => l.forEach((m) => m.addedNodes.forEach((n) => { if (n.nodeType === 1) window.neu += [n, ...n.querySelectorAll("*")].filter((e) => e.matches(".bi,.abc") && !e.alt).length; }))).observe(document.querySelector("#vShop"), { childList: true, subtree: true }); });
  const brot = p.locator("#sfList .item", { hasText: "Brot" }), imWagen = () => p.evaluate(() => [...document.querySelectorAll("#sfList > .kach .item .n")].map((e) => e.textContent.replace(/\u00AD/g, ""))), n = await p.locator("#sfList .item").count();
  ok(!(await imWagen()).includes("Brot"), "schon im Wagen"); await brot.tap(); await p.waitForTimeout(150); eq(await brot.getAttribute("aria-pressed"), "true"); ok(!(await imWagen()).includes("Brot"), "Haken nicht zu sehen");
  await p.waitForTimeout(1200); eq((await imWagen())[0], "Brot", "nicht ans Ende gewandert"); eq(await p.locator("#sfList .gaenge .item.done").count(), 0); eq(await p.locator(".hit").count(), 0);
  await p.tap("#toastBtn"); await p.waitForTimeout(400); ok(!(await imWagen()).includes("Brot"), "Rückgängig"); await brot.tap(); await p.waitForTimeout(1200); await brot.tap(); await p.waitForTimeout(400); eq(await brot.getAttribute("aria-pressed"), "false", "Antippen im Wagen holt zurück");
  await p.evaluate(() => { const b = document.querySelector("#sfList .item"); b.click(); b.click(); }); eq(await p.locator("#sfList .gaenge .item.done").count(), 1, "Doppeltipp");
  await p.evaluate(() => { for (const i of [0, 1]) document.querySelector("#sfList .item:not(.done)").click(); }); await p.waitForTimeout(1200); eq(await p.locator("#sfList .gaenge .item.done").count(), 0, "schnell hintereinander"); eq(await p.locator("#sfList .item").count(), n);
  eq(await p.evaluate(() => window.neu), 0, "Bilder neu angelegt"); eq(p.errs, []);
  await go(p, "todos"); await p.evaluate(() => document.querySelectorAll("#tdList .trow").forEach((e) => { e.alt = 1; })); await p.locator("#tdList .trow", { hasText: "Wäsche" }).locator("[data-tchk]").tap(); await p.waitForTimeout(900);
  ok(await p.evaluate(() => [...document.querySelectorAll("#tdList .trow")].every((e) => e.alt)), "Aufgaben ersetzt"); eq(p.errs, []);
});
test("Doppelt getippt zählt nur einmal", async () => {
  const p = await open(HANDY, { hash: "todos", reduced: "no-preference" }); await p.evaluate(() => { const b = [...document.querySelectorAll("#tdList .trow")].find((x) => /Müll/.test(x.textContent)).querySelector("[data-tchk]"); b.click(); b.click(); });
  await p.waitForTimeout(500); eq(await p.evaluate(() => JSON.parse(localStorage.ft_demo_todos).find((x) => /Müll/.test(x.title)).due), "2027-01-03");
});
test("Woche zeigt die nächsten sechs Tage, lange Titel ganz", async () => {
  for (const at of [SONNTAG, MITTWOCH]) for (const s of [IPAD, TABLET]) {
    const p = await open(s, { hash: "wand", at }); const d = await p.locator("#kidWeek .wd .top").allInnerTexts();
    eq(d.length, 6, "Tage"); ok(d[0].includes(at === SONNTAG ? "28" : "31"), "beginnt nicht morgen: " + d[0]);
    eq(await p.evaluate(() => [...document.querySelectorAll("#kidWeek .ww")].filter((e) => e.scrollHeight > e.clientHeight + 2 || e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent)), [], "abgeschnitten");
  }
});
test("Woche hält auch volle Tage und sehr lange Titel aus", async () => {
  const D = "20261228T", kind = ics([["Kita", D + "080000", D + "150000"], ["Geburtstagsfeier bei Maximilian", D + "150000", D + "170000"], ["Schwimmunterricht Seepferdchen", D + "170000", D + "180000"], ["Vorlesen", D + "183000", D + "190000"], ["Oma", D + "190000", D + "193000"]]);
  for (const s of [IPAD, TABLET, HANDY]) {
    const p = await open(s, { hash: s === HANDY ? "kind" : "wand", demo: false, ls: KONTO, api: fakeApi({ ics: { kind, familie: kind } }), wait: 900 });
    const id = s === HANDY ? "#kWeek" : "#kidWeek"; const t = await p.innerText(id + " .wd >> nth=0"); ok(s === HANDY ? t.includes("Oma") : t.includes("+2"), "weitere fehlen: " + t);
    eq(await p.evaluate((i) => [...document.querySelectorAll(i + " .wd")].filter((e) => e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1).map((e) => [e.scrollWidth, e.clientWidth, e.scrollHeight, e.clientHeight]), id), [], s + " läuft über");
  }
});
test("Abends bleibt ein noch offener Kindertermin von heute stehen", async () => {
  const kind = ics([["Laternenumzug", "20261227T183000", "20261227T193000"], ["Turnen", "20261228T150000", "20261228T160000"]]);
  let p = await open(IPAD, { hash: "wand", at: "2026-12-27T18:10:00+01:00", demo: false, ls: KONTO, api: fakeApi({ ics: { kind } }), wait: 900 });
  ok((await p.innerText("#kidToday")).replace(/\u00AD/g, "").includes("Laternenumzug"), "Termin von heute fehlt");
  p = await open(IPAD, { hash: "wand", at: "2026-12-27T20:10:00+01:00", demo: false, ls: KONTO, api: fakeApi({ ics: { kind } }), wait: 900 });
  ok((await p.innerText("#kidToday")).replace(/\u00AD/g, "").includes("Turnen"), "morgen fehlt"); ok((await p.innerText("#kidWeek .top >> nth=0")).includes("29"), "Tag doppelt");
});
test("Viel Kleidung bei Regen verdrängt keine Kindertermine", async () => {
  const T = Array.from({ length: 15 }, (_, i) => new Date(Date.UTC(2026, 11, 20 + i)).toISOString().slice(0, 10)), all = (v) => T.map(() => v), H = T.flatMap((d) => Array.from({ length: 24 }, (_, h) => `${d}T${String(h).padStart(2, "0")}:00`));
  const meteo = { current: { temperature_2m: 1, apparent_temperature: -1, weather_code: 63, is_day: 1, wind_speed_10m: 40 }, hourly: { time: H, apparent_temperature: H.map(() => 1), precipitation_probability: H.map(() => 90) },
    daily: { time: T, weather_code: all(63), temperature_2m_max: all(4), temperature_2m_min: all(1), precipitation_probability_max: all(90), uv_index_max: all(1), wind_speed_10m_max: all(40), wind_gusts_10m_max: all(60), sunrise: T.map((d) => d + "T08:30"), sunset: T.map((d) => d + "T16:30") } };
  for (const s of [IPAD, TABLET]) { const p = await open(s, { hash: "wand", at: "2026-12-27T18:10:00+01:00", meteo, wait: 900 }); ok(await p.locator("#clothes .cloth").count() >= 7, "Kleidung"); eq(await p.evaluate(() => ["kidToday", "clothes"].filter((i) => { const e = document.getElementById(i); return e.scrollWidth > e.clientWidth + 1; })), [], String(s)); }
});
test("Handy-Übersicht: Streifen fürs Kind, Termine und Aufgaben ohne Scrollen", async () => {
  const p = await open(HANDY, { hash: "wand" });
  ok(await p.locator("#kidStrip").isVisible(), "Streifen fehlt"); ok(!(await p.locator(".kidzone").isVisible()), "alter Kopf da");
  const y = async (s) => (await p.locator(s).boundingBox()).y; ok(await y(".famcal") < 220, "Termine zu tief"); ok(await y(".famtd") + 150 < 780, "Aufgaben nicht sichtbar");
  await p.tap("#kidStrip"); await p.waitForTimeout(150); ok(await p.locator("#vKid").isVisible(), "öffnet Kind nicht");
});
test("Handy-Leiste: fünf Knöpfe, Mehr öffnet Kochen, Ausflug, Einstellungen", async () => {
  const p = await open(HANDY, { hash: "wand" });
  eq((await p.locator(".modes button:visible").allInnerTexts()).map((s) => s.trim()), ["Übersicht", "Kind", "Aufgaben", "Einkaufen", "Mehr"]);
  await p.tap('.modes [data-more]'); await p.tap('#dlgMore [data-mode="out"]'); await p.waitForTimeout(150); ok(await p.locator("#vOut").isVisible(), "Ausflug");
  eq(await p.locator(".modes button.on:visible").innerText().then((s) => s.trim()), "Mehr");
  await p.tap('.modes [data-more]'); await p.tap("#moreSet"); ok(await p.locator("#dlgSettings").isVisible(), "Einstellungen"); ok(!(await p.locator("#dlgMore").isVisible()), "Mehr noch offen");
  const t = await open(IPAD, { hash: "wand" }); eq(await t.locator(".modes button:visible").count(), 6, "Tablet");
});
test("Alle Direktlinks und der Siri-Link funktionieren", async () => {
  for (const s of [HANDY, IPAD]) { const p = await open(s); for (const [h, id] of [["wand", "app"], ["kind", "vKid"], ["todos", "vTodo"], ["einkaufen", "vShop"], ["kochen", "vCook"], ["ausflug", "vOut"]]) { await go(p, h); ok(await p.locator("#" + id).isVisible(), h); eq(await p.locator("#app:visible,#vKid:visible,#vTodo:visible,#vShop:visible,#vCook:visible,#vOut:visible").count(), 1, h); } eq(p.errs, []); }
  const p = await open(HANDY); await p.goto(BASE + "?todo=Blumen%20kaufen&wer=stefan"); await p.waitForTimeout(500);
  const t = await p.evaluate(() => JSON.parse(localStorage.ft_demo_todos).filter((x) => x.title === "Blumen kaufen")); eq(t.map((x) => x.assignee), ["stefan"]); ok(p.url().endsWith("#todos"), p.url());
  await p.tap("#toastBtn"); await p.waitForTimeout(100); ok(!(await titles(p)).includes("Blumen kaufen"), "Rückgängig");
});
test("Aufgaben: Optionen in einer Zeile, Heute steht nur einmal", async () => {
  const p = await open(HANDY, { hash: "todos" }); eq((await p.innerText("#tdList")).split("\n").filter((l) => /^Heute/.test(l.trim())).length, 1, "Heute");
  await p.tap("#tdInput"); await p.waitForTimeout(100); eq(await p.evaluate(() => new Set([...document.querySelectorAll("#tdAdd .tdopts button")].map((b) => { const r = b.getBoundingClientRect(); return Math.round((r.top + r.height / 2) / 10); })).size), 1, "Zeilen");
  await p.tap('#tdWho [data-v="kiara"]'); await p.tap('#tdWhen [data-v="1"]'); await p.fill("#tdInput", "Kuchen backen"); await p.keyboard.press("Enter"); await p.waitForTimeout(100);
  const t = await p.evaluate(() => JSON.parse(localStorage.ft_demo_todos).find((x) => x.title === "Kuchen backen")); eq([t.assignee, t.due], ["kiara", "2026-12-28"]);
  await p.locator("#tdList .tmain", { hasText: "Kuchen backen" }).tap(); await p.fill("#teDue", "2027-01-31"); await p.selectOption("#teRepeat", "monthly"); await p.tap("#tdEdit button[type=submit]"); await p.waitForTimeout(100);
  eq(await p.evaluate(() => { const x = JSON.parse(localStorage.ft_demo_todos).find((x) => x.title === "Kuchen backen"); return [x.due, x.repeat]; }), ["2027-01-31", "monthly"]);
});
test("Ausflug: Termine sofort sichtbar, Filter und Links eingeklappt", async () => {
  const p = await open(HANDY, { hash: "ausflug" }); ok((await p.locator("#outList .ev").first().boundingBox()).y < 260, "erster Termin zu tief");
  eq(await p.evaluate(() => new Set([...document.querySelectorAll("#outDays [data-day]")].map((b) => Math.round(b.getBoundingClientRect().top))).size), 1, "Tageszeilen");
  ok(!(await p.locator("#outSrc .links").first().isVisible()), "Links offen"); ok(!(await p.locator("#outFlt").isVisible()), "Filter offen");
  await p.tap("#outFltBtn"); await p.tap("#outFree"); await p.waitForTimeout(100); eq(await p.locator("#outList .ev").count(), 1, "kostenlos"); ok(/2/.test(await p.innerText("#outFltBtn")), "Filterzahl");
  await p.tap("#outSrc summary"); ok(await p.locator("#outSrc .links").first().isVisible(), "Links gehen nicht auf");
  await p.fill("#outDate", "2027-01-05"); await p.waitForTimeout(100); ok((await p.innerText("#outList")).includes("5. Januar"), "Datum");
});
test("Sonne und Mond liegen nie hinter Text", async () => {
  for (const s of [IPAD, TABLET, HANDY]) for (const h of ["08:30", "10:30", "13:00", "16:00", "21:00"]) {
    const p = await open(s, { hash: s === HANDY ? "kind" : "wand", at: `2026-12-27T${h}:00+01:00`, wait: 350 });
    eq(await p.evaluate(() => { const hero = [...document.querySelectorAll(".hero")].find((x) => x.offsetHeight && x.querySelector(".orb,.moon")); if (!hero) return "keine Sonne"; const o = hero.querySelector(".orb,.moon").getBoundingClientRect();
      const w = document.createTreeWalker(hero, 4); let n; while ((n = w.nextNode())) { if (!n.data.trim()) continue; const g = document.createRange(); g.selectNodeContents(n); for (const r of g.getClientRects()) if (r.width && r.left < o.right && r.right > o.left && r.top < o.bottom && r.bottom > o.top) return n.data.trim(); } return ""; }), "", `${s} ${h}`);
  }
});
test("Tippflächen, Kontrast, kein seitliches Rollen, Wand ohne Scrollen", async () => {
  const bad = [];
  for (const s of [HANDY, IPAD, TABLET]) for (const at of ["10:30", "21:00"]) {
    const p = await open(s, { at: `2026-12-27T${at}:00+01:00`, reduced: "reduce" });
    const check = async (h) => { for (const x of await p.evaluate(AUDIT)) bad.push(`${s[0]} ${at} ${h}: ${x}`); };
    for (const h of ["wand", "kind", "todos", "einkaufen", "ausflug"]) { await go(p, h); await check(h);
      if (s !== HANDY && ["wand", "kind"].includes(h) && await p.evaluate(() => document.documentElement.scrollHeight > innerHeight + 1)) bad.push(`${s[0]} ${h} scrollt`); }
    await go(p, "wand"); await p.tap("#plus"); await p.waitForTimeout(250); await check("plus"); await p.keyboard.press("Escape");
    if (s === HANDY) { await p.tap(".modes [data-more]"); await p.waitForTimeout(150); await check("mehr"); await p.tap("#moreSet"); } else await p.tap("#btnSettings"); await p.waitForTimeout(250); await check("einstellungen");
  }
  eq([...new Set(bad)], []);
});
const AUDIT = () => {
  const out = [], P = (s) => (s.match(/[\d.]+/g) || []).map(Number), L = (c) => { const a = c.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * a[0] + 0.7152 * a[1] + 0.0722 * a[2]; };
  if (document.documentElement.scrollWidth > innerWidth + 1) out.push("rollt seitlich");
  const top = [...document.querySelectorAll(".overlay:not(.hidden)")].pop() || document.body, vis = (e) => { const r = e.getBoundingClientRect(); return r.width && r.height && getComputedStyle(e).visibility !== "hidden"; };
  top.querySelectorAll("button,a[href],select,summary,[role=button],input:not(#outDate)").forEach((e) => { if (!vis(e)) return; const r = e.getBoundingClientRect(), min = e.closest("#vKid .ktask") ? 50 : 43.5; if (r.height < min || r.width < 43.5) out.push(`klein ${e.id || e.className || e.tagName} ${Math.round(r.width)}x${Math.round(r.height)}`); });
  const w = document.createTreeWalker(top, 4); let t;
  while ((t = w.nextNode())) { const e = t.parentElement; if (!t.data.trim() || !e || !vis(e) || e.closest(".emo,script,style,option")) continue;
    let op = 1, bg = null, x = e; while (x) { const c = getComputedStyle(x); op *= +c.opacity; if (!bg && c.backgroundImage !== "none") bg = "img"; const q = P(c.backgroundColor); if (!bg && q.length && (q[3] === undefined || q[3] > 0.9)) bg = q.slice(0, 3); x = x.parentElement; }
    if (!bg || bg === "img" || e.closest(".sw .on,.modes .on")) continue; const s = getComputedStyle(e), fg = P(s.color).slice(0, 3).map((v, i) => v * op + bg[i] * (1 - op)); let a = L(fg), b = L(bg); if (a < b) [a, b] = [b, a];
    const r = (a + 0.05) / (b + 0.05), f = parseFloat(s.fontSize), big = f >= 24 || (f >= 18.7 && +s.fontWeight >= 700); if (r < (big ? 3 : 4.5)) out.push(`Kontrast ${r.toFixed(1)} „${t.data.trim().slice(0, 20)}“`); }
  return out;
};
test("Abgleich mit dem Server: anlegen, abhaken, rückgängig, offline nachholen", async () => {
  const api = fakeApi(), p = await open(HANDY, { hash: "wand", demo: false, ls: KONTO, api, at: null, wait: 900 }), W = () => p.waitForTimeout(400);
  await add(p, "aufgabe", "Paket holen"); await W(); eq(api.db.todos.map((t) => t.title), ["Paket holen"]);
  await p.locator("#famTdList [data-tchk]").first().tap(); await W(); eq(api.db.todos[0].done, true); await p.tap("#toastBtn"); await W(); eq(api.db.todos[0].done, false, "Rückgängig am Server");
  api.down = true; await p.context().setOffline(true); await add(p, "einkauf", "Milch"); await W(); eq(api.db.shopping_items.length, 0);
  await p.reload().catch(() => {}); await p.context().setOffline(false); api.down = false; await p.goto(BASE + "#einkaufen"); await p.waitForTimeout(1200); eq(api.db.shopping_items.map((t) => t.name), ["Milch"], "nachgeholt"); ok((await p.innerText("#sfList")).includes("Milch"), "Anzeige");
  api.db.todos.push({ id: "k1", title: "Von Kiara", assignee: "kiara", due: null, repeat: "none", done: false, done_at: null, created_at: "2026-12-27T09:00:00Z" });
  await go(p, "todos"); await p.evaluate(() => dispatchEvent(new Event("online"))); await W(); ok((await p.innerText("#tdList")).includes("Von Kiara"), "fremde Aufgabe fehlt"); eq(p.errs, []);
});
test("Abhaken mit Konto: ein ruhiger Umzug, Hinweis nur wenn es hakt", async () => {
  const api = fakeApi({ delay: 350 }); ["Milch", "Brot", "Gurke"].forEach((name, i) => api.db.shopping_items.push({ id: "x" + i, name, done: false, done_at: null, created_at: `2026-12-27T09:0${i}:00Z` }));
  const p = await open(HANDY, { hash: "einkaufen", demo: false, ls: KONTO, api, at: null, wait: 2500, reduced: "no-preference" });
  const r = await p.evaluate(() => new Promise((fertig) => {
    const l = (w) => [...document.querySelectorAll(w)].map((e) => { const r = e.getBoundingClientRect(); return [r.x, r.y, r.width].join(); }).join("|"), K = "#vShop h2,#sfAdd", A = "#sfList .item,#sfList .aisle", k = l(K), t = performance.now(); let a = l(A), kopf = 0; const zeit = [];
    document.querySelectorAll("#sfList .item")[1].click(); const g = () => { const d = performance.now() - t, x = l(A); if (l(K) !== k) kopf++; if (x !== a) { zeit.push(Math.round(d)); a = x; } if (d < 2500) requestAnimationFrame(g); else fertig({ kopf, von: zeit[0], bis: zeit.at(-1) }); }; g(); }));
  eq(r.kopf, 0, "Kopf bewegt sich"); ok(r.von > 600 && r.bis < 1400, "nicht genau ein Umzug: " + JSON.stringify(r)); eq(api.db.shopping_items.filter((i) => i.done).length, 1);
  api.handle = ((h) => async (q) => { await new Promise((x) => setTimeout(x, 6000)); return h(q); })(api.handle); await p.locator("#sfList .item").first().tap(); await p.waitForTimeout(1000); eq(await p.innerText("#vShop .netinfo"), ""); await p.waitForTimeout(3600); eq(await p.innerText("#vShop .netinfo"), "Wird abgeglichen");
});
test("Rückgängig wirkt auch, wenn inzwischen neu geladen wurde", async () => {
  const api = fakeApi(); api.db.todos.push({ id: "w1", title: "Blumen", assignee: "beide", due: "2026-12-27", repeat: "weekly", done: false, done_at: null, created_at: "2026-12-20T09:00:00Z" });
  const p = await open(HANDY, { hash: "todos", demo: false, ls: KONTO, api, wait: 900 });
  await p.locator("#tdList [data-tchk]").first().tap(); await p.waitForTimeout(300); await p.evaluate(() => dispatchEvent(new Event("online"))); await p.waitForTimeout(400);
  await p.tap("#toastBtn"); await p.waitForTimeout(50); eq(await p.evaluate(() => JSON.parse(localStorage.ft_todos_cache)[0].due), "2026-12-27", "Anzeige"); await p.waitForTimeout(300); eq(api.db.todos[0].due, "2026-12-27", "Server");
});
test("Platzhalter nur beim allerersten Laden", async () => {
  let p = await open(HANDY, { hash: "wand", demo: false, ls: KONTO, api: fakeApi({ delay: 1500 }), wait: 300 }); ok(await p.locator(".skel:visible").count() > 0, "kein Platzhalter"); ok(!(await p.innerText("#famTdList")).includes("Alles erledigt"), "falsche Meldung");
  await p.waitForTimeout(6000); eq(await p.locator(".skel:visible").count(), 0, "Platzhalter bleibt");
  p = await open(HANDY, { hash: "wand", demo: false, ls: { ...KONTO, ft_todos_cache: "[]", ft_items_cache: "[]", ft_kalender: JSON.stringify({ familie: { ev: [], name: "", at: 1, quelle: "app" }, kind: { ev: [], name: "", at: 1, quelle: "app" } }) }, api: fakeApi({ delay: 1500 }), wait: 300 }); eq(await p.locator(".skel:visible").count(), 0, "trotz gemerkter Daten");
  const a = fakeApi(); a.down = true; p = await open(HANDY, { hash: "wand", demo: false, ls: KONTO, api: a, at: null, wait: 2500 }); eq(await p.locator(".skel:visible").count(), 0, "Platzhalter ohne Server"); ok(!(await p.innerText("#famTdList")).includes("Alles erledigt"), "falsche Meldung ohne Server");
});
test("Endgültiges nur durch Gedrückthalten", async () => {
  const api = fakeApi({ ics: { familie: ics([["Test", "20261228T100000", "20261228T110000"]]) } }), p = await open(IPAD, { hash: "wand", demo: false, ls: KONTO, api, wait: 900, at: null });
  let dialogs = 0; p.on("dialog", (d) => { dialogs++; d.dismiss(); });
  await p.tap("#btnSettings"); await p.tap('[data-caledit="familie"]'); const off = p.locator("#calOff"); ok(/Gedrückt halten/.test(await off.innerText()), "Hinweis fehlt");
  await off.click(); await p.waitForTimeout(300); eq(api.log.filter((x) => x.p_url === "").length, 0, "kurzer Tipper trennt");
  await off.hover(); await p.mouse.down(); await p.waitForTimeout(1500); await p.mouse.up(); await p.waitForTimeout(400); eq(api.log.filter((x) => x.p_url === "").length, 1, "Halten trennt nicht");
  await p.locator("#btnReset").click(); await p.waitForTimeout(300); ok(await p.evaluate(() => localStorage.ft_url), "kurzer Tipper löscht"); eq(dialogs, 0, "Browser-Dialog");
  await p.locator("#btnReset").hover(); await p.mouse.down(); await p.waitForTimeout(1500); await p.mouse.up(); await p.waitForTimeout(600); ok(await p.locator("#dlgSetup").isVisible(), "nicht zurückgesetzt");
});
test("Weiteres Gerät per QR-Code: zeigen, scannen, anmelden", async () => {
  const K = { ...KONTO, ft_key: "sb_publishable_KindDemoKochen-1234567890_abcdef" }, a = await open(HANDY, { hash: "einkaufen", demo: false, ls: K, api: fakeApi(), at: null });
  await a.evaluate(() => T("openSettings")()); await a.tap("#btnQr"); await a.waitForSelector("#qrPic svg"); await a.waitForTimeout(400); eq(await a.evaluate(AUDIT), []); const bild = (await a.locator("#qrPic").screenshot()).toString("base64"), link = await a.evaluate(() => T("zugangLink")()); eq(a.errs, []);
  ok(link.includes("a%40example.org") && !/access_token|refresh/.test(link), link);
  const kamera = (p, src) => p.evaluate(async (src) => { const i = new Image(); i.src = src; await i.decode(); const c = document.createElement("canvas"); c.width = 1280; c.height = 720; const g = c.getContext("2d"); setInterval(() => { g.fillStyle = "#987"; g.fillRect(0, 0, 1280, 720); g.translate(640, 360); g.rotate(0.12); g.drawImage(i, -210, -210, 420, 420); g.setTransform(1, 0, 0, 1, 0, 0); }, 60); window.strom = c.captureStream(15); navigator.mediaDevices.getUserMedia = async () => window.strom; }, src);
  const api = fakeApi(), h = api.handle; api.handle = (r) => (/\/token/.test(r.request().url()) ? (api.log.push(r.request().postDataJSON()), r.fulfill({ status: 200, headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "content-type": "application/json" }, body: K["sb-abc-auth-token"] })) : h(r));
  for (const s of [HANDY, IPAD]) {
    const b = await open(s, { hash: "", demo: false, api, at: null }); eq(await b.evaluate(AUDIT), []); await kamera(b, "data:image/png;base64," + bild); await b.tap("#btnScan"); await b.waitForSelector("#dlgLogin:not(.hidden)", { timeout: 8000 });
    eq(await b.evaluate(() => [localStorage.ft_url, localStorage.ft_key, document.querySelector("#loginMail").value, window.strom.getTracks()[0].readyState]), [K.ft_url, K.ft_key, "a@example.org", "ended"]); eq(await b.evaluate(AUDIT), []);
    await b.fill("#loginPw", "geheim"); await b.tap("#loginForm [type=submit]"); await b.waitForSelector("#app:not(.hidden)"); eq(api.log.find((x) => x.password).email, "a@example.org"); eq(b.errs, []);
  }
  // mit der Kamera-App geöffnet: gleiche Daten, nichts bleibt in der Adresse
  const c = await open(HANDY, { hash: link.split("#")[1], demo: false, api, at: null }); ok(await c.locator("#dlgLogin").isVisible(), "kein Login"); eq(await c.evaluate(() => [localStorage.ft_key, location.hash]), [K.ft_key, ""]);
});
test("QR-Code: fremde Codes, geheimer Schlüssel, anderer Server, ohne Kamera", async () => {
  const p = await open(HANDY, { hash: "", demo: false, api: fakeApi(), at: null }), z = (t) => p.evaluate((t) => T("zugangLesen")(t), t);
  for (const t of ["https://example.org", "x#verbinden?u=abc", "x#verbinden?u=abcdefghijklmnopqrst&k=sb_secret_x", "x#verbinden?u=http%3A%2F%2Fboese.example&k=sb_publishable_x"]) eq(await z(t), null, t);
  eq(await p.evaluate(() => T("geheim")(`x.${btoa('{"role":"service_role"}')}.x`)), true); eq(await p.evaluate(() => T("geheim")(`x.${btoa('{"role":"anon"}')}.x`)), false);
  await p.tap("#cfgHand summary"); await p.fill("#cfgUrl", "abcdefghijklmnopqrst"); await p.fill("#cfgKey", "sb_secret_abc"); await p.tap("#setupForm [type=submit]"); ok(/geheime Schlüssel/.test(await p.innerText("#setupErr")), "nicht gewarnt"); eq(await p.evaluate(() => localStorage.ft_key), undefined);
  await p.evaluate(() => { navigator.mediaDevices.getUserMedia = async () => { throw new DOMException("x", "NotAllowedError"); }; }); await p.tap("#btnScan"); await p.waitForSelector("#scanFoto:not(.hidden)"); eq(await p.evaluate(AUDIT), []); eq(p.errs, []);
  for (const ja of [false, true]) { const q = await open(HANDY, { hash: "wand", demo: false, ls: { ...KONTO, ft_queue: "[]" }, api: fakeApi(), at: null }); let n = 0; q.on("dialog", (d) => { n++; return ja ? d.accept() : d.dismiss(); });
    await q.evaluate(() => { location.hash = "#verbinden?u=zzzzzzzzzzzzzzzzzzzz&k=sb_publishable_z"; }); await q.waitForTimeout(1200); eq(n, 1, "Rückfrage"); eq(await q.evaluate(() => [localStorage.ft_url, !!localStorage["sb-abc-auth-token"]]), ja ? ["https://zzzzzzzzzzzzzzzzzzzz.supabase.co", false] : [KONTO.ft_url, true]); }
});
test("Passwort ändern am angemeldeten Handy, nicht am Wandgerät", async () => {
  const api = fakeApi(), h = api.handle, H = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*", "content-type": "application/json" }; let schlecht = true;
  api.handle = (r) => { const q = r.request(); if (!/\/auth\/v1\/user/.test(q.url()) || q.method() !== "PUT") return h(r); api.log.push(q.postDataJSON()); return r.fulfill(schlecht ? { status: 422, headers: H, body: '{"code":422,"error_code":"same_password","msg":"x"}' } : { status: 200, headers: H, body: '{"id":"u","email":"a@example.org"}' }); };
  const p = await open(HANDY, { hash: "wand", demo: false, ls: KONTO, api, at: null, wait: 900 }); await p.evaluate(() => T("openSettings")()); await p.tap("#btnPw"); await p.waitForTimeout(300); eq(await p.evaluate(AUDIT), []); eq(await p.inputValue("#pwMail"), "a@example.org");
  await p.fill("#pwNeu", "kurz"); await p.tap("#pwForm [type=submit]"); await p.waitForTimeout(200); eq(api.log.filter((x) => x.password).length, 0, "zu kurz gesendet");
  await p.fill("#pwNeu", "Sommer-Regen-42"); await p.tap("#pwZeig"); eq(await p.getAttribute("#pwNeu", "type"), "text"); await p.tap("#pwForm [type=submit]"); await p.waitForTimeout(500); ok(/schon das aktuelle/.test(await p.innerText("#pwErr")), await p.innerText("#pwErr"));
  schlecht = false; await p.tap("#pwForm [type=submit]"); await p.waitForTimeout(500); ok(!(await p.locator("#dlgPw").isVisible()), "bleibt offen"); ok(/gespeichert/.test(await p.innerText("#toast")), "Hinweis"); eq(api.log.filter((x) => x.password).pop().password, "Sommer-Regen-42");
  eq(await p.evaluate(() => [document.querySelector("#pwNeu").value, document.querySelector("#pwNeu").type, T("hasStoredSession")(), JSON.stringify(localStorage).includes("Sommer")]), ["", "password", true, false]); eq(p.errs, []);
  const w = await open(IPAD, { hash: "wand", demo: false, ls: KONTO, api, at: null, wait: 900 }); await w.evaluate(() => T("openSettings")()); ok(!(await w.locator("#setPw").isVisible()), "am Wandgerät sichtbar");
});
test("Gesperrte Tabellen: sichtbar melden, nichts verlieren, nach der Freigabe hochladen", async () => {
  for (const [code, message, status] of [["42501", "permission denied for table todos", 403], ["PGRST205", "Could not find the table 'public.todos' in the schema cache", 404]]) {
    const api = fakeApi(), h = api.handle; let zu = true;
    api.handle = (r) => (zu && /rest\/v1\/(todos|shopping_items)/.test(r.request().url()) && r.request().method() !== "OPTIONS" ? r.fulfill({ status, headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "content-type": "application/json" }, body: JSON.stringify({ code, message }) }) : h(r));
    const alt = (o) => JSON.stringify([{ id: "11111111-1111-4111-8111-111111111111", done: false, done_at: null, created_at: "2026-12-30T10:00:00Z", ...o }]); // mit der alten Version nur lokal gespeichert
    const ls = { ...KONTO, ft_items_cache: alt({ name: "Senf" }), ft_todos_cache: alt({ title: "Keller", assignee: "beide", due: null, repeat: "none" }) };
    const p = await open(HANDY, { hash: "einkaufen", demo: false, ls, api, at: null, wait: 1200 }); ok((await p.innerText("#vShop .dbhint")).includes(code), "kein Hinweis"); eq(await p.evaluate(AUDIT), []);
    await p.fill("#sfInput", "Milch"); await p.keyboard.press("Enter"); await go(p, "todos"); ok(await p.locator("#vTodo .dbhint [data-act=dbsql]").isVisible(), "kein Knopf"); ok(/grant select/.test(await p.evaluate(() => T("dbSql"))), "SQL fehlt");
    await p.waitForTimeout(300); eq(await p.evaluate(() => T("getQ")().length), 1, "verworfen");
    const leer = await open(IPAD, { hash: "einkaufen", demo: false, ls: KONTO, api, at: null, wait: 1200 }); eq(await leer.locator(".skel:visible").count(), 0, "lädt ewig"); await go(leer, "wand"); ok((await leer.innerText("#famTdList")).includes("nicht abgeglichen"), "Wand schweigt");
    zu = false; for (const x of [leer, p, leer]) { await x.evaluate(() => T("reloadAll")()); await x.waitForTimeout(900); }
    eq(api.db.shopping_items.map((x) => x.name).sort(), ["Milch", "Senf"]); eq(api.db.todos.map((x) => x.title), ["Keller"]);
    eq(await p.innerText("#vTodo .dbhint"), "", "Hinweis bleibt"); ok((await leer.innerText("#famTdList")).includes("Keller"), "iPad leer"); eq(await p.evaluate(() => [T("getQ")().length, T("gerettet")().length, T("items").length]), [0, 0, 2]);
    api.db.shopping_items = api.db.shopping_items.filter((x) => x.name !== "Senf"); await p.evaluate(() => T("reloadAll")()); await p.waitForTimeout(600); eq(api.db.shopping_items.length, 1, "Gelöschtes kommt zurück"); eq(p.errs, []);
  }
});
test("Freigabe kam vor dem Update: nur lokal gespeicherte Einträge gehen trotzdem nicht verloren", async () => {
  const api = fakeApi(), c = (o) => JSON.stringify([{ id: "22222222-2222-4222-8222-222222222222", done: false, done_at: null, created_at: "2026-12-30T10:00:00Z", ...o }]);
  const p = await open(HANDY, { hash: "wand", demo: false, ls: { ...KONTO, ft_items_cache: c({ name: "Senf" }), ft_todos_cache: c({ title: "Keller", assignee: "beide", due: null, repeat: "none" }) }, api, at: null, wait: 1500 });
  eq([api.db.shopping_items.map((x) => x.name), api.db.todos.map((x) => x.title)], [["Senf"], ["Keller"]]); ok((await p.innerText("#famTdList")).includes("Keller"), "verschwunden");
  api.db.todos = []; await p.reload(); await p.waitForTimeout(1200); eq(api.db.todos.length, 0, "nur einmal"); eq(p.errs, []);
});
test("Routine füllt das Herz Schritt für Schritt", async () => {
  const p = await open(IPAD, { hash: "kind", at: "2026-12-28T07:30:00+01:00" }); const v = () => p.locator("#kTask .heart").getAttribute("data-n");
  eq(await v(), "0"); for (let i = 0; i < 5; i++) await p.locator(".rstep").nth(i).tap(); eq(await v(), "5"); ok((await p.innerText("#kTask")).includes("Alles geschafft"), "Lob fehlt"); await p.locator(".rstep").nth(0).tap(); eq(await v(), "4");
});
test("Übungen laufen weiter", async () => {
  const p = await open(IPAD, { hash: "kind" }); for (const t of ["read", "count", "sound", "memo"]) { await p.tap(`.ktab[data-task="${t}"]`); ok(await p.locator("#kTask button").count() > 1, t); } eq(p.errs, []);
});

const only = process.argv[2]; let fail = 0;
for (const [n, f] of tests) { if (only && !n.includes(only)) continue; try { await f(); console.log("ok    " + n); } catch (e) { fail++; console.log("FEHLT " + n + "\n        " + String(e.message).split("\n").slice(0, 14).join(" ").slice(0, 1800)); } for (const c of browser.contexts()) await c.close(); }
console.log(fail ? `${fail} fehlgeschlagen` : "Alles bestanden"); await browser.close(); server.close(); process.exit(fail ? 1 : 0);
