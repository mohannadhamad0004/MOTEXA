import { createHash } from "node:crypto";
import { COMPANY_DOC_KINDS, PURPOSE_OF, missingForSubmit, shapeInfo, type App } from "../provider-onboarding.js";
import { readImages, type Reading } from "./reader.js";

type Doc = App["row"]["files"][number];
export type Finding = { field: string; code: string; truck?: number };
const vehicle = ["TRUCK_REGISTRATION", "TRUCK_INSURANCE", "TRUCK_OPERATING_LICENSE", "TRUCK_PHOTO"];
const headings: Record<string, RegExp> = {
  COMMERCIAL_REGISTRATION: /commercial regis|business regis|سجل تجاري|السجل التجاري/,
  TRADE_LICENCE: /(?:trade|business) licen[sc]e|رخصة (?:تجارية|مهن|محل)/,
  OWNER_ID: /identity|national id|بطاقة هوية|هويه|هوية/,
  DRIVER_LICENCE: /driv(?:er s|er|ing) licen[sc]e|رخصة (?:قيادة|سياقة)/,
  TRUCK_REGISTRATION: /vehicle (?:regis|licen)|truck regis|رخصة (?:مركبة|المركبة)|تسجيل مركبة/,
  TRUCK_INSURANCE: /insurance|تامين/,
  TRUCK_OPERATING_LICENSE: /operating licen[sc]e|رخصة تشغيل|تصريح تشغيل/,
};
const digit = (s: string) => s.replace(/[٠-٩]/g, n => String(n.charCodeAt(0) - 1632)).replace(/[۰-۹]/g, n => String(n.charCodeAt(0) - 1776));
const clean = (s: string) => digit(s.normalize("NFKC")).toLowerCase().replace(/[أإآ]/g, "ا")
  .replace(/[\u064B-\u065Fـ]/g, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
export const today = (date = new Date()) => new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Hebron" }).format(date);

export function compareText(field: string, reading: Reading, expected: string[], expiry: string | null, day: string) {
  if (expiry && expiry < day) return "EXPIRED";
  if ("issue" in reading) return reading.issue;
  if ("photo" in reading) return "PHOTO";
  if (!Number.isFinite(reading.confidence) || reading.confidence < 65 || !reading.text.trim()) return "UNCLEAR";
  const text = clean(reading.text);
  if (!headings[field]?.test(text)) return "TYPE";
  const plate = field.startsWith("TRUCK_");
  const normalize = (s: string) => plate ? clean(s).replace(/(?<=\d) (?=\d)/g, "") : clean(s);
  if (!expected.some(s => normalize(s).length >= 3 && (" " + normalize(text) + " ").includes(" " + normalize(s) + " "))) return "NAME";
  const dates = [...digit(reading.text).matchAll(/(?:expir(?:es|y|ation)(?: date)?|valid (?:until|through)|انتهاء(?: الصلاحية)?|صالح حتى)\s*[:\-]?\s*(\d{4}|\d{2})[-/.](\d{2})[-/.](\d{4}|\d{2})\b/gi)]
    .map(([,a,b,c]) => {
      if (a.length === 4 && c.length === 2) return [a,b,c].join("-");
      // OCR can reverse RTL date groups. Ambiguous day/month order needs a person.
      if (c.length === 4 && a.length === 2 && (+a > 12 || a === b || expiry === [c,b,a].join("-"))) return [c,b,a].join("-");
      return "";
    });
  if (dates.length !== 1 || !Number.isFinite(Date.parse(dates[0]!)) || new Date(dates[0]!).toISOString().slice(0, 10) !== dates[0]) return "DATE";
  if (dates[0]! < day) return "EXPIRED";
  if (expiry && dates[0] !== expiry) return "DATE";
  return reading.confidence < 85 ? "UNCERTAIN" : "MATCH";
}

function documents(app: App) {
  const info = shapeInfo(app);
  const items: { doc: Doc; field: string; expected: string[]; truck?: number }[] = [];
  for (const doc of app.row.files) {
    if (doc.purpose !== PURPOSE_OF[app.kind] || doc.messageId || !doc.docKind) continue;
    const field = doc.docKind;
    if (!COMPANY_DOC_KINDS[app.kind].includes(field) && !(app.kind === "PARTS" && field === "STOREFRONT_PHOTO")) continue;
    const expected = ["OWNER_ID","DRIVER_LICENCE"].includes(field) ? [info.ownerName] : [info.name, info.nameAr ?? ""];
    items.push({ doc, field, expected });
  }
  if (app.kind === "TOW") {
    app.row.trucks.forEach((truck, index) => {
      for (const doc of truck.files) if (!doc.messageId && vehicle.includes(doc.purpose)) {
        items.push({ doc, field: doc.purpose, expected: [truck.plateNumber], truck: index + 1 });
      }
    });
  }
  return items;
}

// Changing an upload or the compared fields invalidates the evidence, even within the same version.
export function fingerprint(app: App) {
  const docs = documents(app).map(({doc,field,truck}) => [doc.id, field, truck, doc.sha256, doc.storageKey, doc.expiresAt])
    .sort((a,b) => String(a[0]).localeCompare(String(b[0])));
  const fleet = app.kind === "TOW" ? app.row.trucks.map(t => [t.id,t.plateNumber,t.truckType,t.make,t.model,t.year,t.archivedAt])
    .sort((a,b) => String(a[0]).localeCompare(String(b[0]))) : [];
  return createHash("sha256").update(JSON.stringify([app.kind,app.row.id,app.row.userId,app.row.user.email,shapeInfo(app),fleet,docs])).digest("hex");
}

export async function assess(app: App, day = today()): Promise<Finding[]> {
  const items = documents(app);
  const findings: Finding[] = [];
  const seen = new Set<string>();
  if (missingForSubmit(app).length) findings.push({ field: "PROFILE", code: "INCOMPLETE" });
  if (items.length > 12) return [...findings, { field: "PROFILE", code: "LIMIT" }];
  const inputs = items.filter(({doc}) => doc.mimeType.startsWith("image/")).map(({doc,field}) =>
    ({ storageKey: doc.storageKey, sha256: doc.sha256, photo: field.endsWith("_PHOTO") }));
  const readings = await readImages(inputs).catch(() => [] as Reading[]);
  let i = 0;
  for (const {doc,field,expected,truck} of items) {
    const reading = doc.mimeType.startsWith("image/") ? readings[i++] : null;
    const expiry = doc.expiresAt?.toISOString().slice(0,10) ?? null;
    const code = doc.ownerUserId !== app.row.userId ? "UNAVAILABLE"
      : seen.has(doc.sha256) ? "DUPLICATE"
      : expiry && expiry < day ? "EXPIRED"
      : reading === null ? "PDF"
      : !reading ? "UNAVAILABLE" : compareText(field, reading, expected, expiry, day);
    seen.add(doc.sha256);
    findings.push({ field, code, ...(truck ? {truck} : {}) });
  }
  return findings;
}

export function recommendation(findings: Finding[]) {
  if (findings.some(f => ["EXPIRED", "DUPLICATE", "INCOMPLETE", "UNCLEAR"].includes(f.code))) return "CORRECTION";
  return findings.length && findings.every(f => ["MATCH","PHOTO"].includes(f.code)) ? "CONSISTENT" : "REVIEW";
}
