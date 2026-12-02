import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, Navigate, useSearchParams } from "react-router-dom";
import { useAuth } from "../lib/auth";
import { CITIES, datesBetween, GROOM_SERVICES, fmtDay, fmtStamp, lek, normalizePhone, SKILLS, SPOKEN, todayISO, toISO, WEEK, locale } from "../lib/format";
import { useI18n } from "../lib/i18n";
import { BOOKING_COLUMNS, bookingPhones, clientPublic, errorMessage, PHOTO_BUCKET, supabase } from "../lib/supabase";
import type { Announcement, Booking, BookingStatus, ClientPublic, GroomService, Sitter, Skill, SpokenLanguage } from "../lib/types";
import { Avatar, ClientBadge, CompletionPanel, ContactReveal, Empty, Status, StatusPill, Verified, WhenRows } from "../components/ui";
import RequireLogin from "../components/RequireLogin";
import { GalleryEditor } from "../components/Gallery";

type Tab = "avail" | "profile" | "gallery" | "news";
type Msg = { ok: boolean; text: string } | null;

// ------------------------------------------------------------------ bookings inbox
export function Inbox() {
  const { t, lang } = useI18n();
  const { userId, notifications, markKindsRead } = useAuth();
  const [rows, setRows] = useState<Booking[] | null>(null);
  const [clients, setClients] = useState<Map<string, ClientPublic>>(new Map());
  const [error, setError] = useState("");
  useEffect(() => { markKindsRead(["booking_new", "booking_cancelled", "job_hired", "booking_done_by_client"]); }, [markKindsRead]);

  const load = useCallback(async () => {
    const { data, error: e } = await supabase.from("bookings").select(BOOKING_COLUMNS).eq("sitter_id", userId!).order("created_at", { ascending: false });
    if (e) setError(errorMessage(e));
    const list = (data as unknown as Booking[]) ?? [];
    // clients' phone numbers: the database only gives them once the sitter has accepted
    const phones = await bookingPhones(list.filter((b) => b.status === "accepted").map((b) => b.id));
    setRows(list.map((b) => ({ ...b, client_phone: phones.get(b.id) })));
    setClients(await clientPublic(list.map((b) => b.client_id)));
  }, [userId]);

  // every new or cancelled booking sends the sitter a notification, so a new one means: reload
  const latest = notifications[0]?.id;
  useEffect(() => { load(); }, [load, latest]);

  async function setStatus(id: string, status: BookingStatus) {
    const { error: e } = await supabase.rpc("set_booking_status", { p_booking: id, p_status: status });
    if (e) setError(errorMessage(e));
    load();
  }

  if (rows == null) return <p className="muted">{t("loading")}</p>;
  const order: Record<BookingStatus, number> = { pending: 0, accepted: 1, completed: 2, declined: 3, cancelled: 4 };
  const sorted = [...rows].sort((a, b) => order[a.status] - order[b.status] || b.created_at.localeCompare(a.created_at));
  return (
    <>
      {error && <div className="notice">{error}</div>}
      {rows.length === 0 && <Empty title={t("inbox.none.t")} text={t("inbox.none.p")} />}
      {sorted.map((b) => (
        <div className="req" key={b.id}>
          <div className="req-head"><ClientBadge id={b.client_id} name={b.client_name} client={clients.get(b.client_id)} /><StatusPill status={b.status} /></div>
          <dl>
            <dt>{t("book.service")}</dt><dd>{t(`svc.${b.service}`)}</dd>
            <WhenRows item={b} />
            <dt>{t("book.cats")}</dt><dd>{b.cats}</dd>
            {b.service !== "night" && b.service !== "grooming" && <><dt>{t("book.visits")}</dt><dd>{b.visits_per_day}</dd></>}
            {b.medication && <><dt>{t("req.meds")}</dt><dd>{t("yes")}</dd></>}
            <dt>{t("req.phone")}</dt><dd>{b.client_phone ? <span className="muted">{t("cw.behind")}</span> : <span className="muted">{t("req.phoneAfter")}</span>}</dd>
            <dt>{t("book.est")}</dt><dd>{lek(b.estimated_total)}</dd>
            {b.notes && <><dt>{t("req.notes")}</dt><dd>{b.notes}</dd></>}
            <dt>{t("req.received")}</dt><dd>{fmtStamp(b.created_at, lang)}</dd>
          </dl>
          <div className="actions">
            <Link className="btn btn-ghost btn-sm" to={`/messages?with=${b.client_id}`}>{t("chat.message")}</Link>
            {b.status === "pending" && <>
              <button className="btn btn-sm" type="button" onClick={() => setStatus(b.id, "accepted")}>{t("act.accept")}</button>
              <button className="btn btn-ghost btn-sm" type="button" onClick={() => setStatus(b.id, "declined")}>{t("act.decline")}</button>
            </>}
            {b.status === "accepted" && b.client_phone && (
              <ContactReveal phone={b.client_phone} label={t("cw.client")} />
            )}
          </div>
          {/* completing takes both sides; the client confirms too */}
          <CompletionPanel b={b} side="sitter" other={b.client_name} onChange={load} />
        </div>
      ))}
    </>
  );
}

// ------------------------------------------------------------------ availability
/** A sitter's working days and blocked dates; admins use it for any sitter. */
export function Availability({ sitter }: { sitter: Sitter }) {
  const { t, lang } = useI18n();
  const { refreshSitter } = useAuth();
  const [weekdays, setWeekdays] = useState<Set<number>>(new Set(sitter.weekdays));
  const [blocked, setBlocked] = useState<Set<string>>(new Set());
  const [saved, setSaved] = useState<Set<string>>(new Set());
  const [booked, setBooked] = useState<Set<string>>(new Set());
  const [month, setMonth] = useState(() => { const d = new Date(); return { y: d.getFullYear(), m: d.getMonth() }; });
  const [dirty, setDirty] = useState(false);
  const [msg, setMsg] = useState<Msg>(null);
  const today = todayISO();

  useEffect(() => {
    (async () => {
      const [b, acc] = await Promise.all([
        supabase.from("sitter_blocked_dates").select("day").eq("sitter_id", sitter.id).gte("day", today),
        supabase.from("bookings").select("start_date, end_date").eq("sitter_id", sitter.id).eq("status", "accepted"),
      ]);
      const days = new Set(((b.data as { day: string }[]) ?? []).map((x) => x.day));
      setBlocked(days); setSaved(new Set(days));
      const bk = new Set<string>();
      ((acc.data as { start_date: string; end_date: string }[]) ?? []).forEach((r) => datesBetween(r.start_date, r.end_date).forEach((d) => bk.add(d)));
      setBooked(bk);
    })();
  }, [sitter.id, today]);

  const toggle = <T,>(set: Set<T>, v: T) => { const n = new Set(set); n.has(v) ? n.delete(v) : n.add(v); return n; };

  async function save() {
    setMsg(null);
    const add = [...blocked].filter((d) => !saved.has(d) && d >= today).map((day) => ({ sitter_id: sitter.id, day }));
    const remove = [...saved].filter((d) => !blocked.has(d));
    const results = await Promise.all([
      supabase.from("sitters").update({ weekdays: [...weekdays].sort() }).eq("id", sitter.id),
      add.length ? supabase.from("sitter_blocked_dates").insert(add) : Promise.resolve({ error: null }),
      remove.length ? supabase.from("sitter_blocked_dates").delete().eq("sitter_id", sitter.id).in("day", remove) : Promise.resolve({ error: null }),
    ]);
    const err = results.find((r) => r.error)?.error;
    if (err) return setMsg({ ok: false, text: errorMessage(err) });
    setSaved(new Set(blocked)); setDirty(false);
    setMsg({ ok: true, text: t("avail.saved") });
    refreshSitter();
  }

  const first = new Date(Date.UTC(month.y, month.m, 1));
  const daysIn = new Date(Date.UTC(month.y, month.m + 1, 0)).getUTCDate();
  const lead = (first.getUTCDay() + 6) % 7;
  const go = (delta: number) => setMonth(({ y, m }) => { let mm = m + delta, yy = y; if (mm < 0) { mm = 11; yy--; } if (mm > 11) { mm = 0; yy++; } return { y: yy, m: mm }; });

  return (
    <>
      <section className="panel">
        <h3>{t("avail.weekdays")}</h3>
        <p className="muted" style={{ margin: 0 }}>{t("avail.weekdaysP")}</p>
        <div className="wd">
          {WEEK.map((d) => (
            <button key={d} type="button" className={weekdays.has(d) ? "on" : ""} aria-pressed={weekdays.has(d)}
              onClick={() => { setWeekdays(toggle(weekdays, d)); setDirty(true); setMsg(null); }}>
              {t(`dow.${d}` as "dow.1")}
            </button>
          ))}
        </div>
      </section>
      <section className="panel">
        <h3>{t("avail.dates")}</h3>
        <p className="muted" style={{ margin: 0 }}>{t("avail.datesP")}</p>
        <div className="cal">
          <div className="cal-head">
            <button className="btn btn-ghost btn-sm" type="button" aria-label={t("avail.prev")} onClick={() => go(-1)}>←</button>
            <strong>{first.toLocaleDateString(locale(lang), { month: "long", year: "numeric", timeZone: "UTC" })}</strong>
            <button className="btn btn-ghost btn-sm" type="button" aria-label={t("avail.next")} onClick={() => go(1)}>→</button>
          </div>
          <div className="cal-grid">
            {WEEK.map((d) => <div key={`h${d}`} className="dow">{t(`dow.${d}` as "dow.1")}</div>)}
            {Array.from({ length: lead }, (_, i) => <div key={`e${i}`} />)}
            {Array.from({ length: daysIn }, (_, i) => {
              const date = new Date(Date.UTC(month.y, month.m, i + 1));
              const iso = toISO(date);
              const past = iso < today;
              const isBlocked = blocked.has(iso);
              const cls = ["day", past && "past", isBlocked ? "blocked" : !weekdays.has(date.getUTCDay()) && "off", booked.has(iso) && "booked", iso === today && "today"]
                .filter(Boolean).join(" ");
              return (
                <button key={iso} type="button" className={cls} disabled={past} aria-pressed={isBlocked} aria-label={fmtDay(iso, lang)}
                  onClick={() => { setBlocked(toggle(blocked, iso)); setDirty(true); setMsg(null); }}>
                  {i + 1}
                </button>
              );
            })}
          </div>
        </div>
        <div className="legend">
          <span className="lg-free">{t("avail.free")}</span><span className="lg-blocked">{t("avail.blocked")}</span>
          <span className="lg-off">{t("avail.off")}</span><span className="lg-booked">{t("avail.booked")}</span>
        </div>
      </section>
      <div className="actions">
        <button className="btn" type="button" onClick={save}>{t("avail.save")}</button>
        {dirty && !msg ? <span className="status">{t("avail.unsaved")}</span> : <Status msg={msg} />}
      </div>
    </>
  );
}

// ------------------------------------------------------------------ profile & prices
const priceKeys = ["short", "long", "night", "meds"] as const;
const priceField = { short: "price_short", long: "price_long", night: "price_night", meds: "price_meds" } as const;
const defaults = { short: 1000, long: 1600, night: 3500, meds: 200 };
// suggested starting prices for grooming (Lek, per cat); groomers change them
const groomDefaults: Record<GroomService, number> = { groom_full: 3500, groom_bath: 2000, groom_cut: 3000, groom_nails: 600, groom_ears: 600, groom_brush: 1200 };

/** The sitter profile form. `ownerId` lets an admin edit someone else's profile (defaults to the signed-in sitter). */
export function SitterForm({ existing, onSaved, ownerId }: { existing: Sitter | null; onSaved: () => void; ownerId?: string }) {
  const { t } = useI18n();
  const { userId: me, profile } = useAuth();
  const userId = ownerId ?? me;
  const [f, setF] = useState(() => ({
    display_name: existing?.display_name ?? profile?.full_name ?? "",
    whatsapp: existing ? `+${existing.whatsapp}` : profile?.phone ? `+${profile.phone}` : "",
    city: existing?.city ?? "Tiranë",
    areas: existing?.areas ?? "",
    tagline: existing?.tagline ?? "",
    bio: existing?.bio ?? "",
    years_experience: existing?.years_experience ?? 1,
    max_cats: existing?.max_cats ?? 3,
    extra_cat_price: existing?.extra_cat_price ?? 300,
    languages: new Set<SpokenLanguage>(existing?.languages ?? ["sq"]),
    skills: new Set<Skill>(existing?.skills ?? []),
    has_own_cats: existing?.has_own_cats ?? false,
    works_holidays: existing?.works_holidays ?? false,
    is_listed: existing?.is_listed ?? true,
    offers_sitting: existing?.offers_sitting ?? true,
    offers_grooming: existing?.offers_grooming ?? false,
    groom_at_home: existing?.groom_at_home ?? true,
    groom_at_place: existing?.groom_at_place ?? false,
    groom_place_area: existing?.groom_place_area ?? "",
  }));
  // grooming prices: one per grooming service the provider ticks
  const [groom, setGroom] = useState(() => Object.fromEntries(GROOM_SERVICES.map((k) => {
    const v = existing?.grooming?.[k];
    return [k, { on: v != null, value: String(v ?? groomDefaults[k]) }];
  })) as Record<GroomService, { on: boolean; value: string }>);
  const [prices, setPrices] = useState(() => Object.fromEntries(priceKeys.map((k) => {
    const v = existing?.[priceField[k]];
    return [k, { on: existing ? v != null : k !== "meds", value: String(v ?? defaults[k]) }];
  })) as Record<(typeof priceKeys)[number], { on: boolean; value: string }>);
  const [photo, setPhoto] = useState<string | null>(existing?.photo_path ?? null);
  const [uploading, setUploading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<Msg>(null);
  const set = (k: keyof typeof f, v: unknown) => setF((o) => ({ ...o, [k]: v }));
  const toggleIn = <T,>(k: "languages" | "skills", v: T) => setF((o) => {
    const n = new Set(o[k] as Set<T>); n.has(v) ? n.delete(v) : n.add(v); return { ...o, [k]: n };
  });

  async function upload(file: File) {
    if (!userId) return;
    setUploading(true); setMsg(null);
    const ext = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
    const path = `${userId}/photo-${Date.now()}.${ext}`;
    const { error } = await supabase.storage.from(PHOTO_BUCKET).upload(path, file, { contentType: file.type, upsert: false });
    setUploading(false);
    if (error) return setMsg({ ok: false, text: errorMessage(error) });
    setPhoto(path);
    if (existing) {
      await supabase.from("sitters").update({ photo_path: path }).eq("id", userId);
      if (existing.photo_path) supabase.storage.from(PHOTO_BUCKET).remove([existing.photo_path]);
      onSaved();
    }
  }

  async function save() {
    const wa = normalizePhone(f.whatsapp);
    if (!f.display_name.trim()) return setMsg({ ok: false, text: t("j.errName") });
    if (!wa) return setMsg({ ok: false, text: t("j.errWa") });
    const p = (k: (typeof priceKeys)[number]) => (prices[k].on && Number(prices[k].value) > 0 ? Math.round(Number(prices[k].value)) : null);
    const groomRows = GROOM_SERVICES.filter((k) => groom[k].on && Number(groom[k].value) >= 100)
      .map((k) => ({ sitter_id: userId, service: k, price: Math.round(Number(groom[k].value)) }));
    if (!f.offers_sitting && !f.offers_grooming) return setMsg({ ok: false, text: t("j.errNoService") });
    if (f.offers_sitting && p("short") == null && p("long") == null && p("night") == null) return setMsg({ ok: false, text: t("j.errSvc") });
    if (f.offers_grooming && !groomRows.length) return setMsg({ ok: false, text: t("j.errGroom") });
    if (f.offers_grooming && !f.groom_at_home && !f.groom_at_place) return setMsg({ ok: false, text: t("j.errGroomWhere") });
    setBusy(true); setMsg(null);
    const row = {
      id: userId, display_name: f.display_name.trim(), whatsapp: wa, city: f.city, areas: f.areas.trim(), tagline: f.tagline.trim(),
      bio: f.bio.trim(), years_experience: Number(f.years_experience) || 0, max_cats: Number(f.max_cats) || 1,
      extra_cat_price: Number(f.extra_cat_price) || 0, languages: [...f.languages], skills: [...f.skills],
      has_own_cats: f.has_own_cats, works_holidays: f.works_holidays, is_listed: f.is_listed,
      price_short: p("short"), price_long: p("long"), price_night: p("night"), price_meds: p("meds"), photo_path: photo,
      offers_sitting: f.offers_sitting, offers_grooming: f.offers_grooming,
      groom_at_home: f.offers_grooming && f.groom_at_home, groom_at_place: f.offers_grooming && f.groom_at_place,
      groom_place_area: f.offers_grooming && f.groom_at_place ? f.groom_place_area.trim() : "",
    };
    // an existing profile is updated (that's what lets an admin save someone else's); a new one is created
    const { error } = existing
      ? await supabase.from("sitters").update({ ...row, id: undefined }).eq("id", userId!)
      // a plain insert: an upsert has to read the written values back, and nobody may read the WhatsApp column
      : await supabase.from("sitters").insert(row);
    // grooming prices live in their own table: keep the ticked ones, remove the rest
    let groomError = null;
    if (!error) {
      const keep = f.offers_grooming ? groomRows : [];
      const drop = GROOM_SERVICES.filter((k) => !keep.some((r) => r.service === k));
      if (keep.length) groomError = (await supabase.from("provider_services").upsert(keep, { onConflict: "sitter_id,service" })).error;
      if (!groomError && drop.length) groomError = (await supabase.from("provider_services").delete().eq("sitter_id", userId!).in("service", drop)).error;
    }
    setBusy(false);
    if (error || groomError) return setMsg({ ok: false, text: errorMessage(error ?? groomError) });
    setMsg({ ok: true, text: t("j.saved") });
    onSaved();
  }

  return (
    <div className="form">
      <div className="field full">
        <span>{t("j.photo")}</span>
        <div className="photo-row">
          <Avatar sitter={{ id: userId ?? "x", display_name: f.display_name || "?", photo_path: photo }} large />
          <label className="btn btn-ghost btn-sm">
            {uploading ? t("j.photoUploading") : t("j.photoUpload")}
            <input type="file" accept="image/jpeg,image/png,image/webp" hidden
              onChange={(e) => { const file = e.target.files?.[0]; if (file) upload(file); e.target.value = ""; }} />
          </label>
          <small className="muted">{t("j.photoHint")}</small>
        </div>
      </div>
      <label className="field"><span>{t("j.name")}</span><input id="j-name" maxLength={40} value={f.display_name} onChange={(e) => set("display_name", e.target.value)} /></label>
      <label className="field"><span>{t("j.wa")}</span>
        <input id="j-wa" type="tel" placeholder="+355 69 123 4567" value={f.whatsapp} onChange={(e) => set("whatsapp", e.target.value)} />
        <small>{t("j.waHint")}</small>
      </label>
      <label className="field"><span>{t("f.city")}</span>
        <select id="j-city" value={f.city} onChange={(e) => set("city", e.target.value)}>{CITIES.map((c) => <option key={c}>{c}</option>)}</select>
      </label>
      <label className="field"><span>{t("j.areas")}</span><input id="j-areas" maxLength={80} placeholder={t("j.areasPh")} value={f.areas} onChange={(e) => set("areas", e.target.value)} /></label>
      <label className="field full"><span>{t("j.tagline")}</span><input id="j-tagline" maxLength={60} placeholder={t("j.taglinePh")} value={f.tagline} onChange={(e) => set("tagline", e.target.value)} /></label>
      <label className="field full"><span>{t("j.bio")}</span><textarea id="j-bio" rows={4} maxLength={1000} placeholder={t("j.bioPh")} value={f.bio} onChange={(e) => set("bio", e.target.value)} /></label>
      <label className="field"><span>{t("j.years")}</span><input id="j-years" type="number" min={0} max={60} value={f.years_experience} onChange={(e) => set("years_experience", e.target.value)} /></label>
      <label className="field"><span>{t("j.maxCats")}</span><input id="j-maxcats" type="number" min={1} max={10} value={f.max_cats} onChange={(e) => set("max_cats", e.target.value)} /></label>
      <fieldset className="full">
        <legend>{t("j.offer")}</legend>
        <div className="checks">
          <label className="check"><input type="checkbox" checked={f.offers_sitting} onChange={(e) => set("offers_sitting", e.target.checked)} /> <span>{t("j.offerSitting")}</span></label>
          <label className="check"><input type="checkbox" checked={f.offers_grooming} onChange={(e) => set("offers_grooming", e.target.checked)} /> <span>{t("j.offerGrooming")}</span></label>
        </div>
      </fieldset>
      {f.offers_grooming && (
        <fieldset className="full">
          <legend>{t("j.groomPrices")}</legend>
          <small className="muted">{t("j.groomPricesHint")}</small>
          {GROOM_SERVICES.map((k) => (
            <div className="svc-row" key={k}>
              <label><input type="checkbox" checked={groom[k].on} onChange={(e) => setGroom((o) => ({ ...o, [k]: { ...o[k], on: e.target.checked } }))} /> <span>{t(`gs.${k}`)}</span></label>
              <input type="number" min={100} step={100} inputMode="numeric" aria-label={t(`gs.${k}`)} disabled={!groom[k].on} value={groom[k].value}
                onChange={(e) => setGroom((o) => ({ ...o, [k]: { ...o[k], value: e.target.value } }))} />
            </div>
          ))}
          <div style={{ marginTop: 10 }}><strong>{t("j.groomWhere")}</strong></div>
          <div className="checks">
            <label className="check"><input type="checkbox" checked={f.groom_at_home} onChange={(e) => set("groom_at_home", e.target.checked)} /> <span>{t("j.groomAtHome")}</span></label>
            <label className="check"><input type="checkbox" checked={f.groom_at_place} onChange={(e) => set("groom_at_place", e.target.checked)} /> <span>{t("j.groomAtPlace")}</span></label>
          </div>
          {f.groom_at_place && (
            <label className="field" style={{ marginTop: 8 }}><span>{t("j.groomArea")}</span>
              <input maxLength={80} value={f.groom_place_area} onChange={(e) => set("groom_place_area", e.target.value)} />
              <small>{t("j.groomAreaHint")}</small>
            </label>
          )}
        </fieldset>
      )}
      {f.offers_sitting && <fieldset className="full">
        <legend>{t("j.sittingPrices")}</legend>
        {priceKeys.map((k) => (
          <div className="svc-row" key={k}>
            <label><input type="checkbox" checked={prices[k].on} onChange={(e) => setPrices((o) => ({ ...o, [k]: { ...o[k], on: e.target.checked } }))} /> <span>{t(`svc.${k}`)}</span></label>
            <input type="number" min={0} step={100} inputMode="numeric" aria-label={t(`svc.${k}`)} disabled={!prices[k].on} value={prices[k].value}
              onChange={(e) => setPrices((o) => ({ ...o, [k]: { ...o[k], value: e.target.value } }))} />
          </div>
        ))}
        <div className="svc-row"><span>{t("j.extraCat")}</span>
          <input id="j-extracat" type="number" min={0} step={50} value={f.extra_cat_price} onChange={(e) => set("extra_cat_price", e.target.value)} />
        </div>
      </fieldset>}
      <fieldset className="full"><legend>{t("j.skills")}</legend>
        <div className="checks">{SKILLS.map((k) => (
          <label className="check" key={k}><input type="checkbox" checked={f.skills.has(k)} onChange={() => toggleIn("skills", k)} /> <span>{t(`skill.${k}`)}</span></label>
        ))}</div>
      </fieldset>
      <fieldset className="full"><legend>{t("j.langs")}</legend>
        <div className="checks">{SPOKEN.map((k) => (
          <label className="check" key={k}><input type="checkbox" checked={f.languages.has(k)} onChange={() => toggleIn("languages", k)} /> <span>{t(`lang.${k}`)}</span></label>
        ))}</div>
      </fieldset>
      <div className="full checks">
        <label className="check"><input type="checkbox" checked={f.has_own_cats} onChange={(e) => set("has_own_cats", e.target.checked)} /> <span>{t("j.ownCats")}</span></label>
        <label className="check"><input type="checkbox" checked={f.works_holidays} onChange={(e) => set("works_holidays", e.target.checked)} /> <span>{t("j.holidays")}</span></label>
        <label className="check"><input type="checkbox" checked={f.is_listed} onChange={(e) => set("is_listed", e.target.checked)} /> <span>{t("j.listed")}</span></label>
      </div>
      <div className="full actions">
        <button className="btn" type="button" disabled={busy} onClick={save}>{busy ? t("saving") : t("j.save")}</button>
        <Status msg={msg} />
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ updates from the team
function News() {
  const { t, lang } = useI18n();
  const { notifications, userId } = useAuth();
  const [items, setItems] = useState<Announcement[] | null>(null);
  useEffect(() => {
    supabase.from("announcements").select("*").order("created_at", { ascending: false }).limit(50)
      .then(({ data }) => setItems((data as Announcement[]) ?? []));
  }, []);
  const unreadIds = useMemo(() => new Set(notifications.filter((n) => n.kind === "announcement" && !n.read_at).map((n) => String(n.data.announcement_id))), [notifications]);
  useEffect(() => {
    // opening this tab marks the team's updates as read
    if (userId && unreadIds.size) {
      supabase.from("notifications").update({ read_at: new Date().toISOString() }).eq("user_id", userId).eq("kind", "announcement").is("read_at", null).then(() => {});
    }
  }, [userId, unreadIds]);
  if (items == null) return <p className="muted">{t("loading")}</p>;
  if (!items.length) return <p className="muted">{t("news.none")}</p>;
  return (
    <>
      {items.map((a) => (
        <article key={a.id} className={"ann" + (unreadIds.has(a.id) ? " unread" : "")}>
          <div className="review-meta">{fmtStamp(a.created_at, lang)}</div>
          <h3>{a.title}</h3>
          {a.body && <p>{a.body}</p>}
        </article>
      ))}
    </>
  );
}

// ------------------------------------------------------------------ application status
/** Pending: being reviewed, not public yet. Rejected: the reason, and a way to send it again. */
function ApprovalBanner({ sitter }: { sitter: Sitter; onChange?: () => void }) {
  const { t } = useI18n();
  if (sitter.approval_status === "approved") return null;
  if (sitter.approval_status === "pending" || sitter.approval_status === "interview") {
    return <div className="notice" style={{ marginTop: 12 }}>⏳ {t("appr.pending")} <Link to="/apply">{t("app.title")}</Link></div>;
  }
  // a draft, or a rejected application to fix and send again: both continue in the application
  return (
    <div className="notice" style={{ marginTop: 12, display: "grid", gap: 8 }}>
      <strong>{sitter.approval_status === "rejected" ? t("appr.rejected") : t("app.status.draft")}</strong>
      {sitter.approval_status === "rejected" && sitter.approval_note && <span>{t("appr.reason")} {sitter.approval_note}</span>}
      <div className="actions"><Link className="btn btn-sm" to="/apply">{t("app.continue")}</Link></div>
    </div>
  );
}

// ------------------------------------------------------------------ page
function DashboardInner() {
  const { t } = useI18n();
  const { mySitter, refreshSitter, notifications, markKindsRead } = useAuth();
  const [params, setParams] = useSearchParams();
  const hasMySitter = !!mySitter;
  useEffect(() => { if (hasMySitter) markKindsRead(["sitter_verified"]); }, [hasMySitter, markKindsRead]);
  const tab = (["avail", "profile", "gallery", "news"].includes(params.get("tab") ?? "") ? params.get("tab") : "profile") as Tab;
  const newNews = notifications.filter((n) => !n.read_at && n.kind === "announcement").length;

  // bookings live on the Dashboard page now; older links (emails already sent) still go there
  if (params.get("tab") === "bookings") return <Navigate to="/my?tab=bookings" replace />;

  if (!mySitter) {
    return (
      <div className="wrap join">
        <h1 className="page-title">{t("join.title")}</h1>
        <p className="muted">{t("join.lead")}</p>
        <div className="note" style={{ marginTop: 16 }}><strong>{t("join.verifyT")}</strong><span>{t("join.verifyP")}</span></div>
        <div className="spacer" />
        <SitterForm existing={null} onSaved={refreshSitter} />
      </div>
    );
  }

  const tabs: [Tab, string, number][] = [["profile", t("dash.profile"), 0], ["avail", t("dash.avail"), 0], ["gallery", t("gal.tab"), 0], ["news", t("dash.news"), newNews]];
  return (
    <div className="wrap join">
      <h1 className="page-title">{t("dash.title")}</h1>
      <p className="muted">{t("dash.lead")}</p>
      <ApprovalBanner sitter={mySitter} onChange={refreshSitter} />
      {mySitter.verified ? (
        <div className="note" style={{ marginTop: 12 }}><Verified long /><div style={{ marginTop: 6 }}>{t("dash.isVerified")}</div></div>
      ) : (
        <div className="note" style={{ marginTop: 12 }}><strong>{t("join.verifyT")}</strong><span>{t("join.verifyP")}</span></div>
      )}
      <nav className="subtabs">
        {tabs.map(([k, label, n]) => (
          <button key={k} type="button" aria-selected={tab === k} onClick={() => setParams({ tab: k })}>
            {label}{n > 0 && <span className="badge">{n}</span>}
          </button>
        ))}
      </nav>
      <div className="panel">
        {tab === "avail" && <Availability sitter={mySitter} />}
        {tab === "profile" && <SitterForm existing={mySitter} onSaved={refreshSitter} />}
        {tab === "gallery" && <GalleryEditor sitterId={mySitter.id} />}
        {tab === "news" && <News />}
      </div>
    </div>
  );
}

export default function Dashboard() {
  const { t } = useI18n();
  return <RequireLogin message={t("join.signin")}><DashboardInner /></RequireLogin>;
}
