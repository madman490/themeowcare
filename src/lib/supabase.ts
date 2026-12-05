import { createClient } from "@supabase/supabase-js";
import type { ClientPublic, GroomService } from "./types";

const url = import.meta.env.VITE_SUPABASE_URL as string;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string;

if (!url || !key) {
  throw new Error("Missing VITE_SUPABASE_URL or VITE_SUPABASE_PUBLISHABLE_KEY. See .env");
}

/**
 * If an email link (confirm sign-up, reset password) came back with an error, e.g. it was already used
 * or expired, Supabase puts it in the address after "#". Read it before the client clears the address.
 */
export const authLinkError: string | null = (() => {
  try {
    const h = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    return h.get("error_code") || h.get("error") || null;
  } catch {
    return null;
  }
})();

export const supabase = createClient(url, key, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
});

export const PHOTO_BUCKET = "sitter-photos";
/** Private bucket for chat photos and videos; files live under "<conversation id>/". */
export const CHAT_BUCKET = "chat-files";
export const CHAT_MAX_BYTES = 50 * 1024 * 1024;

// Contact numbers (sitters.whatsapp, bookings.client_phone) can't be selected directly: the database hands them
// out only after a booking is accepted (see supabase/migrations/20261128020000_private_contacts.sql).
// So queries list their columns instead of "*".
export const SITTER_COLUMNS =
  "id, display_name, tagline, bio, city, areas, years_experience, max_cats, languages, skills, has_own_cats, " +
  "works_holidays, is_listed, price_short, price_long, price_night, price_meds, extra_cat_price, weekdays, " +
  "verified, photo_path, created_at, updated_at, offers_sitting, offers_grooming, groom_at_home, groom_at_place, groom_place_area, " +
  "approval_status, approval_note, reviewed_at";
export const BOOKING_COLUMNS =
  "id, client_id, sitter_id, service, start_date, end_date, cats, visits_per_day, medication, client_name, " +
  "notes, estimated_total, status, request_id, created_at, updated_at, appointment_time, grooming_services, location, " +
  "sitter_done_at, client_done_at, problem_at, problem_reason";

/** WhatsApp numbers of these sitters that the viewer may see (themselves, admin, or an accepted booking). */
export async function sitterContacts(ids: string[]): Promise<Map<string, string>> {
  if (!ids.length) return new Map();
  const { data } = await supabase.rpc("sitter_contacts", { p_sitters: ids });
  return new Map(((data as { sitter_id: string; whatsapp: string }[]) ?? []).map((r) => [r.sitter_id, r.whatsapp]));
}

/** Client phone numbers of these bookings that the viewer may see (the client, admin, or the sitter once accepted). */
export async function bookingPhones(ids: string[]): Promise<Map<string, string>> {
  if (!ids.length) return new Map();
  const { data } = await supabase.rpc("booking_phones", { p_bookings: ids });
  return new Map(((data as { booking_id: string; phone: string }[]) ?? []).map((r) => [r.booking_id, r.phone]));
}

/**
 * A fresh name for each live-updates channel. supabase.channel() hands back an existing channel with the
 * same name, and removing one finishes in the background, so reusing a name right after removing it
 * (a page re-rendering, React's double effects in development) fails with "cannot add callbacks after subscribe()".
 */
export const channelName = (base: string) => `${base}-${Math.random().toString(36).slice(2, 10)}`;

export function photoUrl(path: string | null | undefined): string | null {
  if (!path) return null;
  return supabase.storage.from(PHOTO_BUCKET).getPublicUrl(path).data.publicUrl;
}

/** Turns a Supabase/Postgres error into a message people can act on. */
export function errorMessage(e: unknown): string {
  if (e && typeof e === "object" && "message" in e && typeof (e as { message: unknown }).message === "string") {
    return (e as { message: string }).message;
  }
  return String(e);
}

/** Grooming prices for these providers (public), as provider id -> { service: price }. */
export async function groomingPrices(ids: string[]): Promise<Map<string, Partial<Record<GroomService, number>>>> {
  const out = new Map<string, Partial<Record<GroomService, number>>>();
  if (!ids.length) return out;
  const { data } = await supabase.from("provider_services").select("sitter_id, service, price").in("sitter_id", ids);
  for (const r of (data as { sitter_id: string; service: GroomService; price: number }[]) ?? []) {
    out.set(r.sitter_id, { ...(out.get(r.sitter_id) ?? {}), [r.service]: r.price });
  }
  return out;
}

/** Public bucket for clients' profile photos; files live under "<user id>/". */
export const PROFILE_BUCKET = "profile-photos";

export function profilePhotoUrl(path: string | null | undefined): string | null {
  if (!path) return null;
  return supabase.storage.from(PROFILE_BUCKET).getPublicUrl(path).data.publicUrl;
}

/** Clients' public profiles (first name, photo, city, cats, ...) as id -> profile; only sitters, admins and the client get them. */
export async function clientPublic(ids: string[]): Promise<Map<string, ClientPublic>> {
  if (!ids.length) return new Map();
  const { data } = await supabase.rpc("client_public", { p_ids: [...new Set(ids)] });
  return new Map(((data as ClientPublic[]) ?? []).map((c) => [c.id, c]));
}

/** Private bucket for applicants' documents (ID, selfie, criminal record, certificates): applicant and admins only. */
export const DOCS_BUCKET = "applicant-docs";

/** Public bucket for blog cover photos (admins upload). */
export const BLOG_BUCKET = "blog-covers";

export function blogCoverUrl(path: string | null | undefined): string | null {
  if (!path) return null;
  return supabase.storage.from(BLOG_BUCKET).getPublicUrl(path).data.publicUrl;
}
