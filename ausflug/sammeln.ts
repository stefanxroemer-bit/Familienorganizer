// Sammelt jede Nacht die Familien-Termine der nächsten 14 Tage (GitHub Action, siehe .github/workflows/ausflug.yml).
// Ergebnis: termine.json im Zweig "daten". Die App liest nur diese Datei. Keine Schlüssel, keine persönlichen Daten.
// Rücksicht auf die Seiten: einmal pro Nacht, nacheinander mit Pause, robots.txt beachtet (Kindaling: keine Adressen mit "q").
import { writeFileSync, mkdirSync } from "node:fs";
const TAGE_VORAUS = 14;
const KINDALING = "https://www.kindaling.de";
const LIBELLE = "https://www.stadt-kultur-familie.de";
const MUSENKUSS = "https://www.musenkuss-duesseldorf.de";
const MONATE = ["januar", "februar", "märz", "april", "mai", "juni", "juli", "august", "september", "oktober", "november", "dezember"];
const TAGE = ["sonntag", "montag", "dienstag", "mittwoch", "donnerstag", "freitag", "samstag"];
const pad = (n: number) => String(n).padStart(2, "0");

/* ---------- Datum (immer als JJJJ-MM-TT, Zeitzone Berlin) ---------- */
export const heuteBerlin = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Berlin" });
const plusTage = (d: string, n: number) => new Date(Date.parse(d + "T12:00:00Z") + n * 864e5).toISOString().slice(0, 10);
const wochentag = (d: string) => new Date(d + "T12:00:00Z").getUTCDay();

/* ---------- HTML in eine flache Folge aus Texten, Links und Überschriften zerlegen ---------- */
type Teil = { art: "text" | "link" | "linkende" | "kopf" | "kopfende"; wert: string };
const ZEICHEN: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", shy: "", auml: "ä", ouml: "ö", uuml: "ü",
  Auml: "Ä", Ouml: "Ö", Uuml: "Ü", szlig: "ß", euro: "€", ndash: "–", mdash: "–", bdquo: "„", ldquo: "“", rdquo: "”", rsquo: "’", lsquo: "‘", hellip: "…", eacute: "é", middot: "·" };
export function entschluesseln(s: string) {
  return s.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (ganz, k) => {
    if (k[0] === "#") {
      const n = /^#x/i.test(k) ? parseInt(k.slice(2), 16) : parseInt(k.slice(1), 10);
      return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : "";
    }
    return ZEICHEN[k] ?? ganz;
  });
}
const putz = (s: string) => entschluesseln(s).replace(/[\u00ad\u200b\ue000-\uf8ff]/g, "").replace(/\s+/g, " ").trim();
export function zerlegen(html: string): Teil[] {
  const sauber = html.replace(/<!--[\s\S]*?-->/g, "").replace(/<(script|style|svg|noscript|template)\b[\s\S]*?<\/\1\s*>/gi, "");
  const teile: Teil[] = [];
  let puffer = "";
  const leeren = () => { const t = putz(puffer); puffer = ""; if (/[\p{L}\p{N}]/u.test(t)) teile.push({ art: "text", wert: t }); };
  const re = /<(\/?)([a-z][a-z0-9]*)\b((?:"[^"]*"|'[^']*'|[^>"'])*)>|([^<]+)|</gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(sauber))) {
    if (m[4] !== undefined) { puffer += m[4]; continue; }
    if (!m[2]) { puffer += "<"; continue; }
    const zu = m[1] === "/", tag = m[2].toLowerCase();
    if (/^(b|i|em|strong|u|sup|sub|wbr|mark)$/.test(tag)) continue; // gehört zum selben Text
    leeren();
    if (tag === "a") {
      const h = zu ? null : m[3].match(/\bhref\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
      teile.push(zu ? { art: "linkende", wert: "" } : { art: "link", wert: entschluesseln(h?.[1] ?? h?.[2] ?? "") });
    } else if (/^h[1-6]$/.test(tag)) teile.push({ art: zu ? "kopfende" : "kopf", wert: tag });
  }
  leeren();
  return teile;
}

/* ---------- Alter, Ort, Preis ---------- */
const WORTZAHL: Record<string, number> = { zwei: 2, drei: 3, vier: 4, "fünf": 5, sechs: 6, sieben: 7, acht: 8, neun: 9, zehn: 10, "zwölf": 12 };
export function alterLesen(s: string): { von: number; bis: number } | null {
  const t = s.toLowerCase();
  let m = t.match(/(\d{1,2})\s*(?:-|–|bis)\s*(\d{1,3})\s*(?:j\b|jahre)/);
  if (m) return { von: +m[1], bis: +m[2] };
  m = t.match(/\bab\s+(\d{1,2})(?!\s*[:.,]?\d)(?!\s*(?:€|euro|uhr|personen|\.))/);
  if (m && +m[1] <= 18) return { von: +m[1], bis: 99 };
  m = t.match(/\bab\s+(zwei|drei|vier|fünf|sechs|sieben|acht|neun|zehn|zwölf)\b/);
  if (m) return { von: WORTZAHL[m[1]], bis: 99 };
  if (/\bteens?\b|jugendliche/.test(t)) return { von: 12, bis: 18 };
  return null;
}
const alterText = (a: { von: number; bis: number } | null) => (!a ? "" : a.bis >= 90 ? `ab ${a.von} J.` : `${a.von}–${a.bis} J.`);
const STAEDTE: [RegExp, string][] = [[/oberhausen/, "Oberhausen"], [/duisburg/, "Duisburg"], [/krefeld/, "Krefeld"], [/neuss/, "Neuss"], [/mettmann|neandert/, "Mettmann"],
  [/ratingen/, "Ratingen"], [/hilden/, "Hilden"], [/\bhaan/, "Haan"], [/erkrath|neanderh/, "Erkrath"], [/meerbusch/, "Meerbusch"], [/monheim/, "Monheim"], [/langenfeld/, "Langenfeld"],
  [/solingen/, "Solingen"], [/wuppertal/, "Wuppertal"], [/remscheid/, "Remscheid"], [/leverkusen/, "Leverkusen"], [/dormagen/, "Dormagen"], [/kaarst/, "Kaarst"], [/grevenbroich/, "Grevenbroich"],
  [/mönchengladbach|moenchengladbach/, "Mönchengladbach"], [/köln|koeln/, "Köln"], [/brühl|bruehl/, "Brühl"], [/\bbonn\b/, "Bonn"], [/bochum/, "Bochum"], [/essen(?=[\s,-]*$)|\bin essen\b|zollverein/, "Essen"],
  [/mülheim|muelheim/, "Mülheim"], [/dortmund/, "Dortmund"], [/bottrop/, "Bottrop"], [/viersen/, "Viersen"], [/velbert/, "Velbert"], [/heiligenhaus/, "Heiligenhaus"], [/willich/, "Willich"]];
export function stadtFinden(...texte: string[]) {
  for (const t of texte) { const s = t.toLowerCase(); if (/düsseldorf|duesseldorf/.test(s)) return "Düsseldorf"; for (const [re, name] of STAEDTE) if (re.test(s)) return name; }
  return "Düsseldorf"; // die Quellen sind Düsseldorfer Seiten: ohne andere Stadt im Text gilt Düsseldorf
}
// Im Titel reicht "kostenlos", im Text nur eindeutige Aussagen (nicht "kostenlos parken" oder "frei für Kinder unter 3")
const FREI = /\bkostenlos|\bkostenfrei|eintritt (?:ist )?frei|freier eintritt|ohne eintritt/i;
const FREI_TEXT = /(?:eintritt|teilnahme) (?:ist |sind )?(?:frei|kostenlos|kostenfrei)(?!\s+(?:für|bis|unter|ab|in|wäh))|\bohne eintritt\b/i;

export type Eintrag = { titel: string; ort: string; stadt: string; zeiten: string[]; alter: string; von: number | null; bis: number | null;
  preis: string; frei: boolean; hinweis: string; quelle: string; link: string };
function eintrag(quelle: string, link: string, titel: string, ort: string, extra: Partial<Eintrag> & { a?: { von: number; bis: number } | null; text?: string }): Eintrag {
  const ausTitel = alterLesen(titel), a = extra.a && ausTitel ? { von: Math.max(extra.a.von, ausTitel.von), bis: Math.min(extra.a.bis, ausTitel.bis) } : extra.a ?? ausTitel;
  const slug = decodeURIComponent(link.replace(/^https?:\/\/[^/]+/, "")).replace(/[-/]\d+/g, " ").replace(/[-/]/g, " ");
  return { titel: titel.slice(0, 160), ort: ort.slice(0, 120), stadt: extra.stadt ?? stadtFinden(`${titel} ${ort}`.replace(/düsseldorfer/gi, "Düsseldorf"), slug), zeiten: extra.zeiten ?? [], alter: alterText(a ?? null),
    von: a?.von ?? null, bis: a?.bis ?? null, preis: extra.preis ?? "", frei: extra.frei ?? (FREI.test(titel) || FREI_TEXT.test(extra.text ?? "")), hinweis: extra.hinweis ?? "", quelle, link };
}

/* ---------- Quelle 1: Kindaling (Datum steht in der Adresse) ---------- */
export function kindalingLesen(html: string, datum: string): { liste: Eintrag[]; weiter: boolean } {
  const kopf = `${TAGE[wochentag(datum)]}, ${+datum.slice(8)}. ${MONATE[+datum.slice(5, 7) - 1]}`;
  const teile = zerlegen(html), liste: Eintrag[] = [];
  let aktiv = false, weiter = false;
  for (let i = 0; i < teile.length; i++) {
    const t = teile[i];
    if (t.art === "text" && /^(montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag), \d{1,2}\. \p{L}+/iu.test(t.wert)) aktiv = t.wert.toLowerCase().startsWith(kopf);
    if (t.art !== "link") continue;
    if (/[?&]page=\d+/.test(t.wert) && !/view=/.test(t.wert)) weiter = true;
    const pfad = t.wert.replace(KINDALING, "");
    if (!aktiv || !/^\/[a-z0-9-]+\/[^/?#]+\/[^/?#]+$/.test(pfad)) continue;
    const texte: string[] = [];
    for (i++; i < teile.length && teile[i].art !== "linkende"; i++) if (teile[i].art === "text" && !texte.includes(teile[i].wert)) texte.push(teile[i].wert);
    if (!texte.length) continue;
    const [titel, ...rest] = texte;
    const preis = rest.find((x) => /€/.test(x)) ?? "", alt = rest.find((x) => /\d\s*(J|Jahre)\b\.?$/.test(x)) ?? "", zeit = rest.join(" ").match(/\b(\d{1,2}:\d{2})\s*Uhr/);
    const frei = /^(ab )?0(,00)? €/.test(preis);
    const orte = rest.filter((x) => x !== preis && x !== alt && !/Uhr|Termine|^#|^(Weiter|Jetzt buchen)$/.test(x));
    liste.push(eintrag("Kindaling", KINDALING + pfad, titel, orte[0] ?? "", { a: alterLesen(alt), preis: frei ? "" : preis, frei, zeiten: zeit ? [zeit[1].padStart(5, "0")] : [],
      stadt: stadtFinden(orte[1] ?? "", pfad.split("/")[3].replace(/-/g, " ")), hinweis: rest.includes("Mehrere Termine") ? "Mehrere Uhrzeiten, bitte auf der Seite prüfen" : "" }));
  }
  return { liste, weiter };
}
async function kindaling(datum: string, roh?: Roh) { // normale Übersicht, nach Tagen sortiert
  const liste: Eintrag[] = [];
  for (let n = 1; n <= 20; n++) {
    const html = await holen(`${KINDALING}/veranstaltungen/duesseldorf${n > 1 ? "?page=" + n : ""}`);
    if (roh && n <= 2) roh["kindaling" + n] = zerlegen(html).filter((t) => t.art === "text").map((t) => t.wert).slice(0, 400);
    if (n === 1 && !/Suchergebnis/i.test(html)) throw new Error("Seitenaufbau unbekannt");
    const e = kindalingLesen(html, datum);
    liste.push(...e.liste);
    if (!e.weiter) break;
  }
  return liste;
}

/* ---------- Quelle 2: Stadt-Kultur-Familie / Libelle ---------- */
export function libelleLesen(html: string, datum: string, heute: string): { liste: Eintrag[]; tagDa: boolean } {
  const teile = zerlegen(html), liste: Eintrag[] = [];
  const kurz = `${datum.slice(8)}.${datum.slice(5, 7)}.`;
  let aktiv = false, tagDa = false, letzter: { texte: string[]; link: string } | null = null;
  const fertig = () => {
    if (letzter && letzter.link && letzter.texte.length > 1) {
      const [zeit, titel, ...rest] = letzter.texte;
      const zielgruppe = (s = "") => /^(familien?|kinder|jugendliche|alle|erwachsene)\b|^\s*(ab|bis)\s+\S+|^\d+\s*(bis|-|–)\s*\d+\s*jahre/i.test(s) && s.length < 60;
      const ort = zielgruppe(rest[0]) ? "" : rest[0] ?? "", ziel = [rest[0], rest[1]].find(zielgruppe) ?? "";
      liste.push(eintrag("Stadt-Kultur-Familie", LIBELLE + letzter.link, titel, ort, { zeiten: [zeit], a: alterLesen(ziel), text: rest.join(" ") }));
    }
    letzter = null;
  };
  for (let i = 0; i < teile.length; i++) {
    const t = teile[i];
    if (t.art === "kopf") {
      const w = teile[i + 1]?.art === "text" ? teile[i + 1].wert : "";
      const gemeint = /^heute\b/i.test(w) ? heute : /^morgen\b/i.test(w) ? plusTage(heute, 1) : "";
      const m = w.match(/^(?:mo|di|mi|do|fr|sa|so)\p{L}*,\s*(\d{2}\.\d{2}\.)/iu);
      if (gemeint || m) { fertig(); aktiv = gemeint ? gemeint === datum : m![1] === kurz; tagDa ||= aktiv; }
      continue;
    }
    if (!aktiv) continue;
    if (t.art === "text" && /^\d{1,2}:\d{2}(\s*Uhr)?$/.test(t.wert)) { fertig(); letzter = { texte: [t.wert.replace(/\s*Uhr/, "").padStart(5, "0")], link: "" }; }
    else if (letzter && t.art === "text" && !letzter.link) letzter.texte.push(t.wert);
    else if (letzter && t.art === "link") { const p = t.wert.replace(LIBELLE, ""); if (/^\/[^/?#]+\/\d+$/.test(p)) letzter.link = p; }
  }
  fertig();
  return { liste, tagDa };
}
// Datumsformular der Seite nachbilden: das Formular suchen, in dem Tag, Monat und Jahr von heute stehen
export function formularBauen(html: string, datum: string, heute: string): { url: string; post: boolean; felder: [string, string][] } | null {
  const attr = (tag: string, n: string) => { const m = tag.match(new RegExp(`\\b${n}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, "i")); return m ? entschluesseln(m[1] ?? m[2]) : ""; };
  for (const f of html.matchAll(/<form\b([^>]*)>([\s\S]*?)<\/form>/gi)) {
    const felder: [string, string][] = [...f[2].matchAll(/<input\b[^>]*>/gi)].map((m) => m[0])
      .filter((t) => attr(t, "name") && !/^(submit|button|image|reset|file)$/i.test(attr(t, "type")) && !(/^(checkbox|radio)$/i.test(attr(t, "type")) && !/\bchecked\b/i.test(t)))
      .map((t) => [attr(t, "name"), attr(t, "value")]);
    const [j, m, t] = heute.split("-"), [nj, nm, nt] = datum.split("-");
    let i = -1;
    for (let k = 0; k + 2 < felder.length; k++) if (+felder[k][1] === +t && +felder[k + 1][1] === +m && felder[k + 2][1] === j) { i = k; break; }
    let treffer = false;
    if (i >= 0) { felder[i][1] = nt; felder[i + 1][1] = nm; felder[i + 2][1] = nj; treffer = true; }
    for (const x of felder) { if (x[1] === heute) { x[1] = datum; treffer = true; } else if (x[1] === `${t}.${m}.${j}`) { x[1] = `${nt}.${nm}.${nj}`; treffer = true; } }
    if (!treffer) continue;
    let url: URL;
    try { url = new URL(attr(f[1], "action") || "/veranstaltungen", LIBELLE); } catch (_) { continue; }
    if (url.origin !== LIBELLE) continue; // nie an fremde Adressen senden
    return { url: url.href, post: /post/i.test(attr(f[1], "method")), felder };
  }
  return null;
}
async function libelle(datum: string, roh?: Roh) {
  const heute = heuteBerlin(), seite = `${LIBELLE}/veranstaltungen`, html = await holen(seite);
  if (roh) {
    roh.libelle = ausschnitt(html, /Deine Suchergebnisse/i);
    roh.libelle_formular = (html.match(/<form\b[\s\S]*?<\/form>/gi) ?? []).map((x) => x.slice(0, 2500));
    roh.libelle_skripte = [...html.matchAll(/<script\b[^>]*\bsrc="([^"]+)"/gi)].map((m) => m[1]);
    roh.libelle_datum = ausschnitt(html, new RegExp(`value="${heute.slice(0, 4)}"`), 1500);
  }
  let e = libelleLesen(html, datum, heute);
  if (e.tagDa) return e.liste;
  const form = formularBauen(html, datum, heute);
  if (form) {
    const p = new URLSearchParams(form.felder);
    const antwort = form.post ? await holen(form.url, { method: "POST", body: p }) : await holen(form.url + (form.url.includes("?") ? "&" : "?") + p);
    if (roh) roh.libelle_antwort = antwort.slice(0, 3000);
    e = libelleLesen(antwort, datum, heute);
    if (e.tagDa) return e.liste;
  }
  throw new Error("Für diesen Tag nicht automatisch lesbar");
}

/* ---------- Quelle 3: Musenkuss (Termine stehen als Text auf der Seite) ---------- */
const ZEIT = /(\d{1,2})(?:[:.](\d{2}))?\s*(?:-|–|bis)\s*(?:ca\.\s*)?(\d{1,2})(?:[:.](\d{2}))?\s*Uhr/i;
const TAGWORT = "montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag";
export function terminPasst(text: string, datum: string, heute: string): { ja: boolean; zeiten: string[]; unsicher: boolean } {
  const nein = { ja: false, zeiten: [], unsicher: false }, s = text.toLowerCase();
  const daten = [...s.matchAll(/(\d{1,2})\.\s*(januar|februar|märz|april|mai|juni|juli|august|september|oktober|november|dezember)(?:\s+(\d{4}))?/g)].map((m) => {
    const mt = `${pad(MONATE.indexOf(m[2]) + 1)}-${pad(+m[1])}`;
    if (m[3]) return { d: `${m[3]}-${mt}`, i: m.index!, l: m[0].length };
    const j = +heute.slice(0, 4), naechstes = [j - 1, j, j + 1].map((x) => `${x}-${mt}`).sort((a, b) => Math.abs(Date.parse(a) - Date.parse(heute)) - Math.abs(Date.parse(b) - Date.parse(heute)))[0];
    return { d: naechstes, i: m.index!, l: m[0].length };
  });
  const zeit = (t: string) => { const m = t.match(ZEIT); return m ? [`${pad(+m[1])}:${m[2] ?? "00"}`] : []; };
  let rest = s;
  if (daten.length >= 2 && /^\s*(-|–|bis)\s*$/.test(s.slice(daten[0].i + daten[0].l, daten[1].i))) {
    if (datum < daten[0].d || datum > daten[1].d) return nein;
    rest = s.slice(daten[1].i + daten[1].l);
  } else if (daten.length && /\bab\s*$/.test(s.slice(0, daten[0].i))) {
    if (datum < daten[0].d || Date.parse(datum) - Date.parse(daten[0].d) > 730 * 864e5) return nein; // seit Jahren unverändert: vermutlich veraltet
    rest = s.slice(daten[0].i + daten[0].l);
  } else if (daten.length) { // einzelne Tage
    const k = daten.findIndex((x) => x.d === datum);
    return k < 0 ? nein : { ja: true, zeiten: zeit(s.slice(daten[k].i, daten[k + 1]?.i)), unsicher: false };
  }
  const nter = rest.match(new RegExp(`jeden\\s+(?:(\\d)\\.|(letzten))\\s+(?:${TAGWORT})`)), tag = +datum.slice(8), monatsende = new Date(Date.UTC(+datum.slice(0, 4), +datum.slice(5, 7), 0)).getUTCDate();
  if (nter && (nter[1] ? Math.ceil(tag / 7) !== +nter[1] : tag <= monatsende - 7)) return nein;
  const wt = wochentag(datum), unsicher = /alle \d+ wochen|14-tägig|absprache/.test(rest);
  const gruppen = [...rest.matchAll(new RegExp(`((?:(?:${TAGWORT})s?(?:\\s*(?:-|–|bis|,|und|&)\\s*)?)+)([^]*?)(?=(?:${TAGWORT})|$)`, "g"))];
  if (!gruppen.length) return daten.length ? { ja: true, zeiten: zeit(rest), unsicher: true } : nein;
  for (const g of gruppen) {
    const tage = new Set<number>(), w = [...g[1].matchAll(new RegExp(`(${TAGWORT})s?(\\s*(?:-|–|bis)\\s*(${TAGWORT}))?`, "g"))];
    for (const m of w) {
      const a = TAGE.indexOf(m[1]);
      if (!m[3]) tage.add(a); else for (let x = a; ; x = (x + 1) % 7) { tage.add(x); if (x === TAGE.indexOf(m[3])) break; }
    }
    if (tage.has(wt)) return { ja: true, zeiten: zeit(g[2]), unsicher };
  }
  return nein;
}
export function musenkussLesen(html: string, datum: string, heute: string): { liste: Eintrag[]; angebote: number; seiten: string[] } {
  const teile = zerlegen(html), liste: Eintrag[] = [], start: number[] = [];
  const seiten = [...new Set(teile.filter((t) => t.art === "link" && /tx_solr(%5B|\[)page(%5D|\])=\d+/i.test(t.wert)).map((t) => t.wert))];
  // nur die ausführliche Liste (h2), nicht die Kurzfassung für die Karte (h3)
  teile.forEach((t, i) => { if (t.art === "link" && teile[i - 1]?.wert === "h2" && /^(https:\/\/www\.musenkuss-duesseldorf\.de)?\/angebote\/[^/?#]+$/.test(t.wert) && teile[i + 1]?.art === "text") start.push(i); });
  let vorher = "";
  start.forEach((i, n) => {
    const link = MUSENKUSS + teile[i].wert.replace(MUSENKUSS, ""), titel = teile[i + 1].wert;
    if (link === vorher) return; vorher = link;
    const texte = teile.slice(i + 2, start[n + 1] ?? i + 80).filter((t) => t.art === "text").map((t) => t.wert);
    // nur die Terminzeilen direkt unter dem Titel, nicht die Beschreibung
    const termin: string[] = [];
    let anmeldung = false;
    for (const x of texte) {
      if (/voranmeldung/i.test(x) && x.length < 60) { anmeldung = true; continue; }
      if (/^zielgruppe/i.test(x) || x.length > 260 || !(new RegExp(`${TAGWORT}|\\d{1,2}\\.\\s*(${MONATE.join("|")})|\\d\\s*uhr`, "i").test(x))) break;
      termin.push(x);
    }
    const z = texte.findIndex((x) => /^zielgruppe/i.test(x)), sp = texte.findIndex((x) => /^sparte/i.test(x));
    const gruppen = z >= 0 ? texte.slice(z + 1, sp > z ? sp : undefined) : [];
    const jahre = gruppen.map((g) => g.match(/^(\d+)\s*-\s*(\d+) Jahre/)).filter((m) => m).map((m) => +m![1]), ab = jahre.length ? Math.min(...jahre) : 0;
    if (/kurs\b|kurse\b|sprechstunde|fortbildung|onleihe|schulklasse|kindergeburtstag/i.test(titel)) return; // keine Tagesausflüge
    let ort = "";
    for (let k = i - 1; k >= Math.max(0, i - 8); k--) if (teile[k].art === "link" && /\/anbieter\//.test(teile[k].wert)) { ort = teile[k + 1]?.wert ?? ""; break; }
    const p = terminPasst(termin.join(", "), datum, heute);
    if (!p.ja) return;
    const beschr = texte.slice(termin.length, z >= 0 ? z : undefined).join(" ");
    const plakette = teile.slice(Math.max(start[n - 1] ?? 0, i - 9), i).some((t) => /^kostenloses angebot$/i.test(t.wert)); // steht vor dem Eintrag
    const hin = [anmeldung ? "Mit Voranmeldung" : "", p.unsicher ? "Termin bitte auf der Seite prüfen" : ""].filter(Boolean).join(" · ");
    const a = alterLesen(beschr.match(/(?:kinder|familien)[^.]{0,25}\bab \S+ jahren?/i)?.[0] ?? "") ?? alterLesen(beschr.match(/\d{1,2}\s*-\s*\d{1,2} Jahren?/i)?.[0] ?? "") ?? (ab > 3 ? { von: ab, bis: 99 } : null);
    liste.push(eintrag("Musenkuss", link, titel, ort, { zeiten: p.zeiten, a, stadt: "Düsseldorf", hinweis: hin, frei: plakette || FREI.test(titel) || FREI_TEXT.test(beschr) }));
  });
  return { liste, angebote: start.length, seiten };
}
async function musenkuss(datum: string, roh?: Roh) {
  const basis = `${MUSENKUSS}/angebote?tx_solr%5Bfilter%5D%5B0%5D=targetGroupsToggle%3A`, heute = heuteBerlin(), liste: Eintrag[] = [];
  let gesehen = 0;
  await Promise.all(["3-6+Jahre", "Familien"].map(async (g, n) => {
    let html = await holen(basis + g);
    if (roh && !n) roh.musenkuss = zerlegen(html).map((t) => t.art[0] + (t.art.endsWith("ende") ? "/" : "") + ":" + t.wert.slice(0, 90));
    const e = musenkussLesen(html, datum, heute);
    gesehen += e.angebote; liste.push(...e.liste);
    const mehr = e.seiten.map((u) => { try { return new URL(u, MUSENKUSS); } catch (_) { return null; } }).filter((u) => u && u.origin === MUSENKUSS).slice(0, 4) as URL[];
    for (const u of mehr) { html = await holen(u.href); liste.push(...musenkussLesen(html, datum, heute).liste); }
  }));
  if (!gesehen) throw new Error("Seitenaufbau unbekannt");
  return liste;
}

/* ---------- Zusammenführen: mehrere Uhrzeiten und Doppelte ---------- */
const FUELL = new Set("der die das und in im am auf für mit ab von zum zur den dem ein eine jahren jahre familie familien kinder ausstellung düsseldorf show".split(" "));
const worte = (s: string) => new Set(s.toLowerCase().replace(/neanderthal/g, "neandertal").split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 3 && !FUELL.has(w)));
export function zusammenfuehren(alle: Eintrag[]): Eintrag[] {
  const raus: Eintrag[] = [];
  for (const e of alle) {
    const da = raus.find((r) => {
      if (r.link === e.link) return true;
      if (r.quelle === e.quelle || r.stadt !== e.stadt) return false;
      const a = worte(r.titel), b = worte(e.titel), gemeinsam = [...a].filter((w) => b.has(w)).length, ortGleich = [...worte(r.ort)].some((w) => worte(e.ort).has(w));
      return gemeinsam >= 2 && (ortGleich || gemeinsam >= Math.min(a.size, b.size)) || (gemeinsam >= 1 && gemeinsam === Math.min(a.size, b.size) && ortGleich);
    });
    if (!da) { raus.push({ ...e, zeiten: [...e.zeiten] }); continue; }
    da.zeiten = [...new Set([...da.zeiten, ...e.zeiten])].sort();
    da.preis ||= e.preis; da.frei ||= e.frei; da.ort ||= e.ort;
    if (e.von !== null && (da.von === null || e.von > da.von)) { da.von = e.von; da.bis = e.bis; da.alter = e.alter; }
    if (!da.zeiten.length) da.hinweis ||= e.hinweis;
  }
  return raus.sort((a, b) => (a.zeiten[0] ?? "99").localeCompare(b.zeiten[0] ?? "99") || a.titel.localeCompare(b.titel, "de"));
}

/* ---------- Abruf ---------- */
type Roh = Record<string, unknown>;
const ausschnitt = (html: string, re: RegExp, n = 3500) => { const i = html.search(re); return i < 0 ? `(nicht gefunden, ${html.length} Zeichen) ` + html.slice(0, 600) : html.slice(Math.max(0, i - 500), i + n); };
const geholt = new Map<string, Promise<string>>(); // jede Seite nur einmal pro Lauf
let reihe: Promise<unknown> = Promise.resolve();
function holen(url: string, init: RequestInit = {}): Promise<string> {
  const key = url + "|" + String(init.body ?? "");
  if (!geholt.has(key)) {
    const p = reihe.then(async () => {
      await new Promise((ok) => setTimeout(ok, 1200));
      const r = await fetch(url, { ...init, signal: AbortSignal.timeout(25000), headers: { "User-Agent": "Familienorganizer/2.2 (privat; +https://github.com/stefanxroemer-bit/Familienorganizer)", "Accept": "text/html", "Accept-Language": "de" } });
      console.log(r.status, init.method ?? "GET", url);
      if (!r.ok) throw new Error(`Seite antwortet mit ${r.status}`);
      return await r.text();
    });
    reihe = p.catch(() => {}); p.catch(() => {}); geholt.set(key, p);
  }
  return geholt.get(key)!;
}
async function sammeln() {
  const heute = heuteBerlin(), roh: Roh | undefined = process.env.DIAGNOSE ? {} : undefined, tage: Record<string, unknown> = {};
  const quellen: [string, (d: string, r?: Roh) => Promise<Eintrag[]>][] = [["Stadt-Kultur-Familie", libelle], ["Kindaling", kindaling], ["Musenkuss", musenkuss]];
  for (let n = 0; n < TAGE_VORAUS; n++) {
    const datum = plusTage(heute, n), erg = [];
    for (const [name, f] of quellen) {
      try { const l = await f(datum, n === 0 || n === 5 ? roh : undefined); erg.push({ name, ok: true, l, fehler: "" }); }
      catch (e) { erg.push({ name, ok: false, l: [] as Eintrag[], fehler: String((e as Error).message ?? e).slice(0, 120) }); }
    }
    tage[datum] = { quellen: erg.map(({ name, ok, l, fehler }) => ({ name, ok, anzahl: new Set(l.map((x) => x.link + x.titel)).size, fehler })), liste: zusammenfuehren(erg.flatMap((e) => e.l)) };
    console.log(datum, erg.map((e) => `${e.name}: ${e.ok ? e.l.length : e.fehler}`).join(" | "));
  }
  mkdirSync("daten", { recursive: true });
  if (roh) writeFileSync("daten/diagnose.json", JSON.stringify(roh, null, 1));
  const summe = Object.values(tage).reduce((a: number, t) => a + (t as { liste: unknown[] }).liste.length, 0);
  if (!summe) throw new Error("Keine einzige Quelle lesbar, alter Stand bleibt");
  writeFileSync("daten/termine.json", JSON.stringify({ stand: new Date().toISOString(), tage }));
}
if (process.argv[1]?.endsWith("sammeln.ts")) await sammeln();
