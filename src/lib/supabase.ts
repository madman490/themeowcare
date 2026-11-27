import { createClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL as string;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string;

if (!url || !key) {
  throw new Error("Missing VITE_SUPABASE_URL or VITE_SUPABASE_PUBLISHABLE_KEY. See .env");
}

export const supabase = createClient(url, key, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
});

export const PHOTO_BUCKET = "sitter-photos";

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
