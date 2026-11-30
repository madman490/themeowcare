import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../lib/auth";
import { CITIES, fmtStamp, GROOM_SERVICES, lek, normalizePhone, SERVICES, todayISO } from "../lib/format";
import { useI18n } from "../lib/i18n";
import { channelName, errorMessage, supabase } from "../lib/supabase";
import type { GroomLocation, GroomService, JobApplication, JobRequest, Rating, Service, Sitter } from "../lib/types";
import { ApplicationPill, Avatar, ConfirmButton, ContactWarning, Empty, JobFacts, JobPill, Stars, Status, Verified } from "../components/ui";
import RequireLogin from "../components/RequireLogin";

type Msg = { ok: boolean; text: string } | null;
type App = JobApplication & { sitter: Pick<Sitter, "id" | "display_name" | "photo_path" | "city" | "verified" | "tagline"> | null };
type Row = JobRequest & { applications: App[] };

// ------------------------------------------------------------------ post a request
function NewRequestInner() {
  const { t } = useI18n();
  const { userId } = useAuth();
  const navigate = useNavigate();
  const today = todayISO();
  const [service, setService] = useState<Service>("short");
  const [city, setCity] = useState("");
  const [area, setArea] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [cats, setCats] = useState(1);
  const [visits, setVisits] = useState(1);
  const [meds, setMeds] = useState(false);
  const [time, setTime] = useState("10:00");
  const [groom, setGroom] = useState<Set<GroomService>>(new Set());
  const [where, setWhere] = useState<GroomLocation | "either">("either");
  const [budget, setBudget] = useState("");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<Msg>(null);
  const grooming = service === "grooming";
  // grooming is one appointment (a date and a time); sitting is a range of dates
  const datesWrong = !grooming && from && to && (to < from || (service === "night" && to === from));

  async function submit() {
    if (!city) return setMsg({ ok: false, text: t("post.needCity") });
    if (!from || (!grooming && !to)) return setMsg({ ok: false, text: t("post.needDates") });
    if (grooming && (!time || !groom.size)) return setMsg({ ok: false, text: t("book.pickGroom") });
    setBusy(true);
    setMsg(null);
    const b = Math.round(Number(budget));
    const common = { client_id: userId, service, city, area: area.trim(), start_date: from, cats, budget: b >= 100 ? b : null, notes: notes.trim() };
    const { error } = await supabase.from("job_requests").insert(grooming
      ? { ...common, end_date: from, appointment_time: time, grooming_services: [...groom], location_pref: where, visits_per_day: 0 }
      : { ...common, end_date: to, visits_per_day: service === "night" ? 0 : visits, medication: meds });
    setBusy(false);
    if (error) return setMsg({ ok: false, text: errorMessage(error) });
    navigate("/my?tab=requests");
  }

  return (
    <div className="wrap join">
      <Link className="back" to="/my?tab=requests">← {t("reqs.back")}</Link>
      <h1 className="page-title">{t("post.title")}</h1>
      <p className="muted">{t("post.lead")}</p>
      <div className="spacer" style={{ height: 16 }} />
      <div className="book">
        <label className="field full"><span>{t("book.what")}</span>
          <select value={service} onChange={(e) => setService(e.target.value as Service)}>
            {SERVICES.map((k) => <option key={k} value={k}>{t(`svc.${k}`)}</option>)}
            <option value="grooming">{t("cat.grooming")}</option>
          </select>
        </label>
        <label className="field"><span>{t("f.city")}</span>
          <select value={city} onChange={(e) => setCity(e.target.value)}>
            <option value="">—</option>
            {CITIES.map((c) => <option key={c}>{c}</option>)}
          </select>
        </label>
        <label className="field"><span>{t("post.area")}</span>
          <input maxLength={80} value={area} onChange={(e) => setArea(e.target.value)} />
        </label>
        {grooming ? <>
          <label className="field"><span>{t("book.date")}</span>
            <input type="date" min={today} value={from} onChange={(e) => setFrom(e.target.value)} />
          </label>
          <label className="field"><span>{t("book.time")}</span>
            <input type="time" step={900} value={time} onChange={(e) => setTime(e.target.value)} />
          </label>
          <fieldset className="full">
            <legend>{t("book.groomServices")}</legend>
            <div className="checks">
              {GROOM_SERVICES.map((k) => (
                <label className="check" key={k}>
                  <input type="checkbox" checked={groom.has(k)} onChange={() => setGroom((o) => { const n = new Set(o); n.has(k) ? n.delete(k) : n.add(k); return n; })} />
                  <span>{t(`gs.${k}`)}</span>
                </label>
              ))}
            </div>
          </fieldset>
          <fieldset className="full">
            <legend>{t("post.where")}</legend>
            <div className="checks">
              {(["client_home", "provider_place", "either"] as const).map((k) => (
                <label className="check" key={k}><input type="radio" name="p-where" checked={where === k} onChange={() => setWhere(k)} /> <span>{t(`loc.${k}`)}</span></label>
              ))}
            </div>
          </fieldset>
        </> : <>
          <label className="field"><span>{t("book.from")}</span>
            <input type="date" min={today} value={from} onChange={(e) => setFrom(e.target.value)} />
          </label>
          <label className="field"><span>{t("book.to")}</span>
            <input type="date" min={from || today} value={to} onChange={(e) => setTo(e.target.value)} />
          </label>
        </>}
        <label className="field"><span>{t("book.cats")}</span>
          <input type="number" min={1} max={10} value={cats} onChange={(e) => setCats(Math.min(10, Math.max(1, Number(e.target.value) || 1)))} />
        </label>
        {!grooming && service !== "night" && (
          <label className="field"><span>{t("book.visits")}</span>
            <select value={visits} onChange={(e) => setVisits(Number(e.target.value))}>
              <option value={1}>1</option><option value={2}>2</option>
            </select>
          </label>
        )}
        {!grooming && <label className="check full"><input type="checkbox" checked={meds} onChange={(e) => setMeds(e.target.checked)} /> <span>{t("book.meds")}</span></label>}
        <label className="field full"><span>{t("post.budget")}</span>
          <input type="number" min={100} step={100} inputMode="numeric" value={budget} onChange={(e) => setBudget(e.target.value)} />
          <small>{t("post.budgetHint")}</small>
        </label>
        <label className="field full"><span>{t("post.notes")}</span>
          <textarea rows={3} maxLength={1000} value={notes} onChange={(e) => setNotes(e.target.value)} />
          <small>{t("post.notesHint")} {t("cw.liability")}</small>
        </label>
        {datesWrong && <div className="full warn">{t("book.badDates")}</div>}
        <button className="btn full" type="button" disabled={busy || !!datesWrong} onClick={submit}>{busy ? t("saving") : t("post.submit")}</button>
        <div className="full"><Status msg={msg} /></div>
      </div>
    </div>
  );
}

export function NewRequest() {
  const { t } = useI18n();
  return <RequireLogin message={t("post.signin")}><NewRequestInner /></RequireLogin>;
}

// ------------------------------------------------------------------ my requests
function ChooseForm({ app, onDone }: { app: App; onDone: () => void }) {
  const { t } = useI18n();
  const { userId, profile, refreshProfile } = useAuth();
  const [name, setName] = useState(profile?.full_name ?? "");
  const [phone, setPhone] = useState(profile?.phone ? `+${profile.phone}` : "");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<Msg>(null);

  async function confirm() {
    const p = normalizePhone(phone);
    if (!name.trim() || !p) return setMsg({ ok: false, text: t("book.needContact") });
    setBusy(true);
    const { error } = await supabase.rpc("accept_job_application", { p_application: app.id, p_name: name.trim(), p_phone: p });
    setBusy(false);
    if (error) return setMsg({ ok: false, text: errorMessage(error) });
    if (profile && (!profile.phone || !profile.full_name)) {
      await supabase.from("profiles").update({ phone: profile.phone || p, full_name: profile.full_name || name.trim() }).eq("id", userId);
      refreshProfile();
    }
    onDone();
  }

  return (
    <div className="book">
      <p className="full muted" style={{ margin: 0 }}>{t("reqs.confirmP")}</p>
      {/* choosing shares the client's phone with the sitter: the full warning first */}
      <div className="full"><ContactWarning /></div>
      <label className="field"><span>{t("book.name")}</span>
        <input maxLength={80} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} />
      </label>
      <label className="field"><span>{t("book.phone")}</span>
        <input type="tel" maxLength={20} autoComplete="tel" placeholder="+355 6X XXX XXXX" value={phone} onChange={(e) => setPhone(e.target.value)} />
      </label>
      <div className="full actions">
        <button className="btn btn-sm" type="button" disabled={busy} onClick={confirm}>{busy ? t("saving") : t("reqs.confirm")}</button>
        <Status msg={msg} />
      </div>
    </div>
  );
}

function Application({ app, open, rating, onChange }: { app: App; open: boolean; rating?: Rating; onChange: () => void }) {
  const { t } = useI18n();
  const [choosing, setChoosing] = useState(false);
  return (
    <div className="ann">
      <div className="req-head">
        <div className="sitter-head">
          {app.sitter && <Avatar sitter={app.sitter} />}
          <div style={{ minWidth: 0 }}>
            <Link className="sitter-name sitter-link" to={`/sitter/${app.sitter_id}`}>{app.sitter?.display_name ?? "—"}</Link>
            <div><Stars rating={rating} /></div>
          </div>
        </div>
        <ApplicationPill status={app.status} forClient />
      </div>
      {app.sitter?.verified && <div style={{ marginTop: 8 }}><Verified /></div>}
      <p><strong>{t("reqs.price")}: {lek(app.price)}</strong></p>
      <p><Link className="btn btn-ghost btn-sm" to={`/messages?with=${app.sitter_id}`}>{t("chat.message")}</Link></p>
      {app.message && <p>{app.message}</p>}
      {open && app.status === "pending" && (
        <div style={{ marginTop: 12 }}>
          {choosing ? <ChooseForm app={app} onDone={onChange} /> : (
            <div className="actions">
              <button className="btn btn-sm" type="button" onClick={() => setChoosing(true)}>{t("reqs.choose")}</button>
              <Link className="btn btn-ghost btn-sm" to={`/sitter/${app.sitter_id}`}>{t("adm.open")}</Link>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function RequestsInner() {
  const { t, lang } = useI18n();
  const { userId, markKindsRead } = useAuth();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [ratings, setRatings] = useState<Map<string, Rating>>(new Map());
  const [error, setError] = useState("");
  useEffect(() => { markKindsRead(["job_application"]); }, [markKindsRead]);

  const load = useCallback(async () => {
    if (!userId) return;
    const { data, error: e } = await supabase
      .from("job_requests")
      .select("*, applications:job_applications(*, sitter:sitters(id, display_name, photo_path, city, verified, tagline))")
      .eq("client_id", userId)
      .order("created_at", { ascending: false });
    if (e) setError(errorMessage(e));
    const list = (data as Row[]) ?? [];
    setRows(list);
    const ids = [...new Set(list.flatMap((r) => r.applications.map((a) => a.sitter_id)))];
    if (ids.length) {
      const { data: rs } = await supabase.from("sitter_ratings").select("*").in("sitter_id", ids);
      setRatings(new Map(((rs as Rating[]) ?? []).map((r) => [r.sitter_id, r])));
    }
  }, [userId]);

  useEffect(() => {
    load();
    if (!userId) return;
    const ch = supabase.channel(channelName(`my-requests-${userId}`))
      .on("postgres_changes", { event: "*", schema: "public", table: "job_applications" }, () => load())
      .on("postgres_changes", { event: "*", schema: "public", table: "job_requests", filter: `client_id=eq.${userId}` }, () => load())
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [userId, load]);

  async function close(id: string) {
    const { error: e } = await supabase.rpc("close_job_request", { p_request: id });
    if (e) setError(errorMessage(e));
    load();
  }

  return (
    <section id="requests" className="dash-section">
      <div className="req-head">
        <p className="muted">{t("reqs.lead")}</p>
        {/* with no requests yet, the empty message below carries the button instead */}
        {!!rows?.length && <Link className="btn btn-sm" to="/requests/new">{t("post.btn")}</Link>}
      </div>
      {error && <div className="notice">{error}</div>}
      <div className="panel">
        {rows == null && <p className="muted">{t("loading")}</p>}
        {rows?.length === 0 && (
          <Empty title={t("reqs.none.t")} text={t("reqs.none.p")} action={<Link className="btn" to="/requests/new">{t("post.btn")}</Link>} />
        )}
        {rows?.map((r) => {
          const isOpen = r.status === "open" && r.start_date >= todayISO();
          const apps = [...r.applications].sort((a, b) => a.created_at.localeCompare(b.created_at));
          return (
            <div className="req" key={r.id}>
              <div className="req-head">
                <div>
                  <strong className="sitter-name">{t(`svc.${r.service}`)} · {r.city}</strong>
                  <div className="muted" style={{ fontSize: ".85rem" }}>{t("reqs.posted")} {fmtStamp(r.created_at, lang)}</div>
                </div>
                <JobPill status={isOpen || r.status !== "open" ? r.status : "closed"} />
              </div>
              <JobFacts job={r} />
              {r.status === "filled" && (
                <div className="actions"><span className="muted">{t("reqs.hired")}</span><Link className="btn btn-sm btn-ghost" to="/my?tab=bookings">{t("nav.bookings")}</Link></div>
              )}
              <h3>{t("reqs.apps")} ({apps.length})</h3>
              {apps.length === 0 && <p className="muted" style={{ margin: 0 }}>{t("reqs.noApps")}</p>}
              {apps.map((a) => <Application key={a.id} app={a} open={isOpen} rating={ratings.get(a.sitter_id)} onChange={load} />)}
              {isOpen && (
                <div className="actions">
                  <ConfirmButton label={t("reqs.close")} confirmLabel={t("reqs.closeConfirm")} className="btn btn-danger btn-sm" onConfirm={() => close(r.id)} />
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}

/** The client's job requests, shown as a section of the Dashboard page. */
export default RequestsInner;
