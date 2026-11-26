import type { Lang, Service, Sitter } from "./types";

export const CITIES = [
  "Tiranë", "Durrës", "Vlorë", "Shkodër", "Elbasan", "Korçë", "Fier", "Berat",
  "Sarandë", "Lushnjë", "Kavajë", "Pogradec", "Gjirokastër", "Lezhë", "Kamëz",
] as const;
export const SERVICES: Service[] = ["short", "long", "night"];
export const SKILLS = ["pills", "drops", "injections", "fluids"] as const;
export const SPOKEN = ["sq", "en", "it", "el", "de"] as const;
/** Monday-first display order; values are JavaScript/Postgres day numbers (0 = Sunday). */
export const WEEK = [1, 2, 3, 4, 5, 6, 0];

export const lek = (n: number) => `${Math.round(n).toLocaleString("en-US")} L`;

export function priceOf(s: Sitter, service: Service): number | null {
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
export const fmtDay = (s: string, lang: Lang) =>
  parseISO(s).toLocaleDateString(locale(lang), { day: "numeric", month: "short", timeZone: "UTC" });
export const fmtStamp = (s: string, lang: Lang) =>
  new Date(s).toLocaleDateString(locale(lang), { day: "numeric", month: "short", year: "numeric" });

/** Dates in the range the sitter does not work (weekday off or blocked). */
export function unavailableDates(s: Pick<Sitter, "weekdays">, blocked: Set<string>, a: string, b: string): string[] {
  return datesBetween(a, b).filter((x) => blocked.has(x) || !s.weekdays.includes(parseISO(x).getUTCDay()));
}

/** Same formula the database uses, so the estimate shown always matches what is saved. */
export function estimate(s: Sitter, service: Service, a: string, b: string, cats: number, visits: number, meds: boolean) {
  const price = priceOf(s, service);
  if (price == null || !a || !b || b < a) return null;
  const days = datesBetween(a, b).length;
  const units = service === "night" ? days - 1 : days * Math.max(1, visits);
  if (units <= 0) return null;
  const total = units * (price + (cats - 1) * s.extra_cat_price) + (meds && s.price_meds != null ? units * s.price_meds : 0);
  return { total, days, units };
}

const AVATAR_COLORS = ["#c4633c", "#4a5a34", "#9e4827", "#5d61d6", "#6b2c2c", "#8a9b6e", "#b7791f"];
export function avatarColor(id: string) {
  let h = 0;
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return AVATAR_COLORS[h % AVATAR_COLORS.length];
}
