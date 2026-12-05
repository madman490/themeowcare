import type { GroomService, Lang, SitService, Sitter } from "./types";

export const CITIES = [
  "Tiranë", "Durrës", "Vlorë", "Shkodër", "Elbasan", "Korçë", "Fier", "Berat",
  "Sarandë", "Lushnjë", "Kavajë", "Pogradec", "Gjirokastër", "Lezhë", "Kamëz",
] as const;
/** Cat sitting services, in display order. */
export const SERVICES: SitService[] = ["short", "long", "night"];
/** Grooming services, in display order. */
export const GROOM_SERVICES: GroomService[] = ["groom_full", "groom_bath", "groom_cut", "groom_nails", "groom_ears", "groom_brush"];
export const SKILLS = ["pills", "drops", "injections", "fluids"] as const;
export const SPOKEN = ["sq", "en", "it", "el", "de"] as const;
/** Monday-first display order; values are JavaScript/Postgres day numbers (0 = Sunday). */
export const WEEK = [1, 2, 3, 4, 5, 6, 0];

export const lek = (n: number) => `${Math.round(n).toLocaleString("en-US")} L`;

export function priceOf(s: Sitter, service: SitService): number | null {
  return service === "short" ? s.price_short : service === "long" ? s.price_long : s.price_night;
}

export function lowestPrice(s: Sitter): number | null {
  const all = SERVICES.map((k) => priceOf(s, k)).filter((x): x is number => x != null);
  return all.length ? Math.min(...all) : null;
}

/** Normalises an Albanian or international phone number to digits with country code, or "" if invalid. */
export function normalizePhone(v: string): string {
  let d = v.replace(/\D/g, "");
  if (d.startsWith("00")) d = d.slice(2);
  if (d.startsWith("0")) d = "355" + d.slice(1);
  else if (d.length === 9 && d.startsWith("6")) d = "355" + d;
  return d.length >= 10 && d.length <= 15 ? d : "";
}

// ---- dates (all as YYYY-MM-DD strings, handled in UTC so they never shift a day) ----
const pad = (n: number) => String(n).padStart(2, "0");
export const todayISO = () => {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};
export const parseISO = (s: string) => new Date(`${s}T00:00:00Z`);
export const toISO = (d: Date) => d.toISOString().slice(0, 10);
export const addDays = (s: string, n: number) => toISO(new Date(parseISO(s).getTime() + n * 86400000));

export function datesBetween(a: string, b: string): string[] {
  const out: string[] = [];
  if (!a || !b || b < a) return out;
  for (let d = a; d <= b && out.length < 400; d = addDays(d, 1)) out.push(d);
  return out;
}

export const locale = (lang: Lang) => (lang === "sq" ? "sq-AL" : "en-GB");

// Albanian dates are written out by hand: many browsers have no Albanian date data and would
// otherwise show "Dec 5, 2026, 3:30 PM". English uses the browser (en-GB is always available).
const SQ_MONTHS = ["janar", "shkurt", "mars", "prill", "maj", "qershor", "korrik", "gusht", "shtator", "tetor", "nëntor", "dhjetor"];
const SQ_MONTHS_SHORT = ["jan", "shk", "mar", "pri", "maj", "qer", "korr", "gush", "sht", "tet", "nën", "dhj"];

/** Day, month (0-11), year and "HH:MM" of a moment, in the given time zone (the browser's by default). */
function dateParts(d: Date, timeZone?: string) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", {
    timeZone, year: "numeric", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(d).map((x) => [x.type, x.value]));
  return { day: Number(p.day), month: Number(p.month) - 1, year: Number(p.year), time: `${p.hour}:${p.minute}` };
}

/** A calendar day ("2026-12-05") as "5 dhj" / "5 Dec". */
export const fmtDay = (s: string, lang: Lang) => {
  if (lang !== "sq") return parseISO(s).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
  const p = dateParts(parseISO(s), "UTC");
  return `${p.day} ${SQ_MONTHS_SHORT[p.month]}`;
};
/** A moment as a date: "5 dhjetor 2026" / "5 Dec 2026". */
export const fmtStamp = (s: string, lang: Lang) => {
  if (lang !== "sq") return new Date(s).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
  const p = dateParts(new Date(s));
  return `${p.day} ${SQ_MONTHS[p.month]} ${p.year}`;
};
/** A moment with its time: "5 dhjetor 2026, 15:30" / "5 Dec 2026, 15:30". */
export const fmtDateTime = (s: string, lang: Lang, timeZone?: string) => {
  if (lang !== "sq") return new Date(s).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone });
  const p = dateParts(new Date(s), timeZone);
  return `${p.day} ${SQ_MONTHS[p.month]} ${p.year}, ${p.time}`;
};
/** For chat: just "15:30" today, otherwise "5 dhj, 15:30" / "5 Dec, 15:30". */
export const fmtChatTime = (s: string, lang: Lang) => {
  const d = new Date(s), p = dateParts(d);
  if (d.toDateString() === new Date().toDateString()) return p.time;
  const day = lang === "sq" ? `${p.day} ${SQ_MONTHS_SHORT[p.month]}` : d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
  return `${day}, ${p.time}`;
};
/** A month heading for calendars: "Dhjetor 2026" / "December 2026" (the date is read in UTC). */
export const fmtMonth = (d: Date, lang: Lang) => {
  if (lang !== "sq") return d.toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
  const p = dateParts(d, "UTC"), m = SQ_MONTHS[p.month];
  return `${m[0].toUpperCase()}${m.slice(1)} ${p.year}`;
};

/** Dates in the range the sitter does not work (weekday off or blocked). */
export function unavailableDates(s: Pick<Sitter, "weekdays">, blocked: Set<string>, a: string, b: string): string[] {
  return datesBetween(a, b).filter((x) => blocked.has(x) || !s.weekdays.includes(parseISO(x).getUTCDay()));
}

/** Same formula the database uses, so the estimate shown always matches what is saved. */
export function estimate(s: Sitter, service: SitService, a: string, b: string, cats: number, visits: number, meds: boolean) {
  const price = priceOf(s, service);
  if (price == null || !a || !b || b < a) return null;
  const days = datesBetween(a, b).length;
  const units = service === "night" ? days - 1 : days * Math.max(1, visits);
  if (units <= 0) return null;
  const total = units * (price + (cats - 1) * s.extra_cat_price) + (meds && s.price_meds != null ? units * s.price_meds : 0);
  return { total, days, units };
}

const AVATAR_COLORS = ["#3b2a1f", "#8a5f36", "#6b4a35", "#557258", "#9a6a4a", "#7a5c48", "#5e4b3c"];
export function avatarColor(id: string) {
  let h = 0;
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return AVATAR_COLORS[h % AVATAR_COLORS.length];
}

// ---- grooming ----
/** Lowest grooming price this provider offers, or null if they don't groom. */
export function lowestGroomPrice(s: Sitter): number | null {
  if (!s.offers_grooming || !s.grooming) return null;
  const all = Object.values(s.grooming).filter((x): x is number => typeof x === "number");
  return all.length ? Math.min(...all) : null;
}

/** Same formula the database uses for grooming: the chosen services' prices, per cat. */
export function groomEstimate(s: Sitter, services: GroomService[], cats: number): number | null {
  if (!services.length || !s.grooming) return null;
  let sum = 0;
  for (const k of services) {
    const p = s.grooming[k];
    if (p == null) return null;
    sum += p;
  }
  return sum * Math.max(1, cats);
}

/** "14:30:00" -> "14:30" */
export const fmtClock = (t: string | null | undefined) => (t ? t.slice(0, 5) : "");
