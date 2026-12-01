import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useAuth } from "../lib/auth";
import { estimate, fmtDay, fmtStamp, GROOM_SERVICES, groomEstimate, lek, normalizePhone, priceOf, SERVICES, todayISO, unavailableDates, WEEK } from "../lib/format";
import { useI18n } from "../lib/i18n";
import { errorMessage, groomingPrices, SITTER_COLUMNS, supabase } from "../lib/supabase";
import type { GroomLocation, GroomService, Rating, Review, Service, Sitter, SitService } from "../lib/types";
import { Avatar, Stars, Status, Verified } from "../components/ui";
import { GalleryView } from "../components/Gallery";

const groomLocations = (s: Sitter): GroomLocation[] =>
  [s.groom_at_home && "client_home", s.groom_at_place && "provider_place"].filter(Boolean) as GroomLocation[];

function BookingForm({ sitter, blocked }: { sitter: Sitter; blocked: Set<string> }) {
  const { t, lang } = useI18n();
  const { userId, profile, refreshProfile } = useAuth();
  const sitOffered = sitter.offers_sitting ? SERVICES.filter((k) => priceOf(sitter, k) != null) : [];
  const groomOffered = sitter.offers_grooming ? GROOM_SERVICES.filter((k) => sitter.grooming?.[k] != null) : [];
  const places = groomLocations(sitter);
  const today = todayISO();
  const [service, setService] = useState<Service>(sitOffered[0] ?? "grooming");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [time, setTime] = useState("10:00");
  const [groom, setGroom] = useState<Set<GroomService>>(new Set());
  const [place, setPlace] = useState<GroomLocation | "">(places.length === 1 ? places[0] : "");
  const [cats, setCats] = useState(1);
  const [visits, setVisits] = useState(1);
  const [meds, setMeds] = useState(false);
  const [name, setName] = useState(profile?.full_name ?? "");
  const [phone, setPhone] = useState(profile?.phone ? `+${profile.phone}` : "");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    if (profile) {
      setName((n) => n || profile.full_name);
      setPhone((p) => p || (profile.phone ? `+${profile.phone}` : ""));
    }
  }, [profile]);

  if (!userId) {
    return <div className="notice">{t("book.signin")} <Link to={`/login?next=/sitter/${sitter.id}`}>{t("nav.login")}</Link></div>;
  }
  if (userId === sitter.id) return <div className="notice">{t("book.own")}</div>;
  if (profile?.is_admin) return <div className="notice">{t("book.admin")} <Link to="/admin?tab=accounts">{t("nav.adminPanel")}</Link></div>;

  const grooming = service === "grooming";
  const sent = msg?.ok === true;

  // sitting: a date range; grooming: one date and time
  const sitEst = !grooming ? estimate(sitter, service as SitService, from, to, cats, visits, meds) : null;
  const groomEst = grooming && from && time && place ? groomEstimate(sitter, [...groom], cats) : null;
  const bad = !grooming && from && to && to >= from ? unavailableDates(sitter, blocked, from, to) : [];
  const groomBad = grooming && from ? unavailableDates(sitter, blocked, from, from).length > 0 : false;
  const datesWrong = !grooming && from && to && (to < from || (service === "night" && to === from));
  const ready = grooming ? groomEst != null && !groomBad : !!sitEst && bad.length === 0 && !datesWrong;

  async function submit() {
    const p = normalizePhone(phone);
    if (!name.trim() || !p) return setMsg({ ok: false, text: t("book.needContact") });
    setBusy(true);
    setMsg(null);
    const common = { client_id: userId, sitter_id: sitter.id, cats, client_name: name.trim(), client_phone: p, notes: notes.trim() };
    const { error } = await supabase.from("bookings").insert(grooming
      ? { ...common, service, start_date: from, end_date: from, appointment_time: time, grooming_services: [...groom], location: place, visits_per_day: 0 }
      : { ...common, service, start_date: from, end_date: to, visits_per_day: service === "night" ? 0 : visits, medication: meds && sitter.price_meds != null });
    setBusy(false);
    if (error) return setMsg({ ok: false, text: errorMessage(error) });
    setMsg({ ok: true, text: t("book.sent") });
    // remember contact details for next time
    if (profile && (!profile.phone || !profile.full_name)) {
      await supabase.from("profiles").update({ phone: profile.phone || p, full_name: profile.full_name || name.trim() }).eq("id", userId);
      refreshProfile();
    }
  }

  return (
    <div className="book">
      <label className="field full"><span>{t("book.what")}</span>
        <select id="b-svc" value={service} onChange={(e) => { setService(e.target.value as Service); setMsg(null); }}>
          {sitOffered.map((k) => <option key={k} value={k}>{t(`svc.${k}`)}</option>)}
          {groomOffered.length > 0 && <option value="grooming">{t("cat.grooming")}</option>}
        </select>
      </label>

      {grooming ? <>
        <label className="field"><span>{t("book.date")}</span>
          <input id="b-date" type="date" min={today} value={from} onChange={(e) => setFrom(e.target.value)} />
        </label>
        <label className="field"><span>{t("book.time")}</span>
          <input id="b-time" type="time" step={900} value={time} onChange={(e) => setTime(e.target.value)} />
        </label>
        <fieldset className="full">
          <legend>{t("book.groomServices")}</legend>
          <div className="checks">
            {groomOffered.map((k) => (
              <label className="check" key={k}>
                <input type="checkbox" checked={groom.has(k)} onChange={() => setGroom((o) => { const n = new Set(o); n.has(k) ? n.delete(k) : n.add(k); return n; })} />
                <span>{t(`gs.${k}`)} · {lek(sitter.grooming![k]!)}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <fieldset className="full">
          <legend>{t("book.where")}</legend>
          <div className="checks">
            {places.map((k) => (
              <label className="check" key={k}>
                <input type="radio" name="b-place" checked={place === k} onChange={() => setPlace(k)} />
                <span>{t(`loc.${k}`)}{k === "provider_place" && sitter.groom_place_area ? ` (${sitter.groom_place_area})` : ""}</span>
              </label>
            ))}
          </div>
        </fieldset>
      </> : <>
        <label className="field"><span>{t("book.from")}</span>
          <input id="b-from" type="date" min={today} value={from} onChange={(e) => setFrom(e.target.value)} />
        </label>
        <label className="field"><span>{t("book.to")}</span>
          <input id="b-to" type="date" min={from || today} value={to} onChange={(e) => setTo(e.target.value)} />
        </label>
      </>}

      <label className="field"><span>{t("book.cats")}</span>
        <input id="b-cats" type="number" min={1} max={sitter.max_cats} value={cats}
          onChange={(e) => setCats(Math.min(sitter.max_cats, Math.max(1, Number(e.target.value) || 1)))} />
      </label>
      {!grooming && service !== "night" && (
        <label className="field"><span>{t("book.visits")}</span>
          <select id="b-visits" value={visits} onChange={(e) => setVisits(Number(e.target.value))}>
            <option value={1}>1</option><option value={2}>2</option>
          </select>
        </label>
      )}
      {!grooming && sitter.price_meds != null && (
        <label className="check full"><input id="b-meds" type="checkbox" checked={meds} onChange={(e) => setMeds(e.target.checked)} />
          <span>{t("book.meds")} (+{lek(sitter.price_meds)})</span></label>
      )}
      <label className="field"><span>{t("book.name")}</span>
        <input id="b-name" maxLength={80} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} />
      </label>
      <label className="field"><span>{t("book.phone")}</span>
        <input id="b-phone" type="tel" maxLength={20} autoComplete="tel" placeholder="+355 6X XXX XXXX" value={phone} onChange={(e) => setPhone(e.target.value)} />
        <small>{t("book.phoneHint")}</small>
      </label>
      <label className="field full"><span>{t("book.notes")}</span>
        <textarea id="b-notes" rows={3} maxLength={1000} value={notes} onChange={(e) => setNotes(e.target.value)} />
      </label>

      <div className="full estimate" aria-live="polite">
        {grooming ? (
          groomEst != null ? <>
            {t("book.est")}: {lek(groomEst)}
            <div className="muted" style={{ fontWeight: 400, fontSize: ".85rem" }}>{t("book.groomNote")}</div>
          </> : <span className="muted" style={{ fontWeight: 400 }}>{t("book.pickGroom")}</span>
        ) : datesWrong ? <span className="muted">{t("book.badDates")}</span>
          : sitEst ? <>
              {t("book.est")}: {lek(sitEst.total)}{" "}
              <span className="muted">({service === "night" ? `${sitEst.units} ${t("book.nights")}` : `${sitEst.days} ${t("book.days")}`})</span>
              <div className="muted" style={{ fontWeight: 400, fontSize: ".85rem" }}>{t("book.note")}</div>
            </>
          : <span className="muted" style={{ fontWeight: 400 }}>{t("book.pick")}</span>}
      </div>
      {bad.length > 0 && (
        <div className="full warn">{t("book.unavail")} {bad.slice(0, 6).map((d) => fmtDay(d, lang)).join(", ")}{bad.length > 6 ? "…" : ""}</div>
      )}
      {groomBad && <div className="full warn">{t("book.groomUnavail")}</div>}
      <button className="btn full" type="button" disabled={busy || sent || !ready} onClick={submit}>
        {busy ? t("saving") : t("book.request")}
      </button>
      <div className="full"><Status msg={msg} /></div>
    </div>
  );
}

export default function SitterPage() {
  const { id } = useParams();
  const { t, lang } = useI18n();
  const [sitter, setSitter] = useState<Sitter | null | undefined>(undefined);
  const [blocked, setBlocked] = useState<Set<string>>(new Set());
  const [rating, setRating] = useState<Rating | undefined>();
  const [reviews, setReviews] = useState<Review[]>([]);

  useEffect(() => {
    if (!id) return;
    (async () => {
      const [s, b, r, rv, g] = await Promise.all([
        supabase.from("sitters").select(SITTER_COLUMNS).eq("id", id).maybeSingle(),
        supabase.from("sitter_blocked_dates").select("day").eq("sitter_id", id).gte("day", todayISO()),
        supabase.from("sitter_ratings").select("*").eq("sitter_id", id).maybeSingle(),
        supabase.from("reviews").select("*").eq("sitter_id", id).order("created_at", { ascending: false }).limit(50),
        groomingPrices([id]),
      ]);
      setSitter(s.data ? { ...(s.data as unknown as Sitter), grooming: g.get(id) ?? {} } : null);
      setBlocked(new Set(((b.data as { day: string }[]) ?? []).map((x) => x.day)));
      setRating((r.data as Rating) ?? undefined);
      setReviews((rv.data as Review[]) ?? []);
    })();
  }, [id]);

  const upcomingBlocked = useMemo(() => [...blocked].sort().slice(0, 8), [blocked]);

  if (sitter === undefined) return <div className="wrap sitter-page"><p className="muted">{t("loading")}</p></div>;
  if (sitter === null) return <div className="wrap sitter-page"><Link className="back" to="/">{t("back")}</Link><p>{t("notFound")}</p></div>;

  const facts = [
    sitter.years_experience === 1 ? t("year1") : t("years", { n: sitter.years_experience }),
    t("maxCats", { n: sitter.max_cats }),
    sitter.has_own_cats ? t("ownCats") : null,
    sitter.works_holidays ? t("holidays") : null,
    sitter.languages.length ? sitter.languages.map((l) => t(`lang.${l}`)).join(", ") : null,
  ].filter(Boolean) as string[];
  const groomOffered = sitter.offers_grooming ? GROOM_SERVICES.filter((k) => sitter.grooming?.[k] != null) : [];
  const services = [sitter.offers_sitting && t("cat.sitting"), groomOffered.length > 0 && t("cat.grooming")].filter(Boolean) as string[];

  return (
    <div className="wrap sitter-page">
      <Link className="back" to="/">{t("back")}</Link>
      <div className="card-block">
        <div className="dlg-head">
          <Avatar sitter={sitter} large />
          <div>
            <h1 style={{ fontSize: "clamp(1.6rem, 4vw, 2.2rem)" }}>{sitter.display_name}</h1>
            <div className="sitter-loc">{sitter.city}{sitter.areas ? ` · ${sitter.areas}` : ""}</div>
            <Stars rating={rating} />
          </div>
        </div>
        {sitter.verified && <div><Verified long /></div>}
        {sitter.tagline && <p className="tagline">“{sitter.tagline}”</p>}
        <div className="chips">
          {services.map((s) => <span key={s} className="chip skill">{s}</span>)}
          {facts.map((f) => <span key={f} className="chip">{f}</span>)}
        </div>
        {sitter.skills.length > 0 && (
          <section><h3>{t("skills")}</h3>
            <div className="chips">{sitter.skills.map((k) => <span key={k} className="chip skill">{t(`skill.${k}`)}</span>)}</div>
          </section>
        )}
        {sitter.bio && <section><h3>{t("about")}</h3><p className="bio">{sitter.bio}</p></section>}
      </div>

      {/* photos of past work, right after the introduction */}
      <GalleryView sitterId={sitter.id} />

      <div className="card-block">
        <h2 style={{ fontSize: "1.4rem" }}>{t("prices")}</h2>
        {sitter.offers_sitting && <>
          <h3>{t("cat.sitting")}</h3>
          <table className="prices"><tbody>
            {SERVICES.filter((k) => priceOf(sitter, k) != null).map((k) => (
              <tr key={k}><td>{t(`svc.${k}`)}</td><td>{lek(priceOf(sitter, k)!)} {t(`unit.${k}`)}</td></tr>
            ))}
            {sitter.price_meds != null && <tr><td>{t("svc.meds")}</td><td>+ {lek(sitter.price_meds)} {t("unit.meds")}</td></tr>}
            {sitter.extra_cat_price > 0 && <tr><td>{t("extraCat")}</td><td>+ {lek(sitter.extra_cat_price)}</td></tr>}
          </tbody></table>
        </>}
        {groomOffered.length > 0 && <>
          <h3>{t("prof.groomPrices")}</h3>
          <table className="prices"><tbody>
            {groomOffered.map((k) => <tr key={k}><td>{t(`gs.${k}`)}</td><td>{lek(sitter.grooming![k]!)}</td></tr>)}
          </tbody></table>
          <p className="muted" style={{ margin: 0 }}>
            {t("prof.groomWhere")}: {groomLocations(sitter).map((k) => t(`loc.${k}`) + (k === "provider_place" && sitter.groom_place_area ? ` (${sitter.groom_place_area})` : "")).join(" · ")}
          </p>
        </>}
        <section>
          <h3>{t("avail.summary")}</h3>
          <div className="chips">{WEEK.filter((d) => sitter.weekdays.includes(d)).map((d) => <span key={d} className="chip">{t(`dow.${d}` as "dow.1")}</span>)}</div>
          {upcomingBlocked.length > 0 && (
            <p className="muted" style={{ margin: "8px 0 0" }}>{t("avail.nextBlocked")}: {upcomingBlocked.map((d) => fmtDay(d, lang)).join(", ")}</p>
          )}
        </section>
      </div>

      <div className="card-block">
        <h2 style={{ fontSize: "1.4rem" }}>{t("book.title")}</h2>
        <div className="note"><strong>{t("health.t")}</strong>
          <ul>{(["health.1", "health.2", "health.3"] as const).map((k) => <li key={k}>{t(k)}</li>)}</ul>
        </div>
        <BookingForm sitter={sitter} blocked={blocked} />
        {/* contact details are shared only once the sitter accepts a booking */}
        <p className="wa-row" style={{ margin: 0 }}>{t("book.contactAfter")}</p>
        <p className="muted" style={{ margin: 0, fontSize: ".85rem", textAlign: "center" }}>{t("cw.liability")}</p>
      </div>

      <div className="card-block">
        <h2 style={{ fontSize: "1.4rem" }}>{t("reviews.title")}</h2>
        {reviews.length === 0 && <p className="muted">{t("noReviews")}</p>}
        {reviews.map((r) => (
          <div className="review" key={r.booking_id}>
            <div className="review-meta">
              <strong>{r.reviewer_name || "—"}</strong>
              <span className="stars">{"★".repeat(r.stars) + "☆".repeat(5 - r.stars)}</span>
              <span>{fmtStamp(r.created_at, lang)}</span>
            </div>
            {r.body && <p>{r.body}</p>}
          </div>
        ))}
      </div>
    </div>
  );
}
