import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../lib/auth";
import { CITIES, fmtStamp, lek, SERVICES, todayISO } from "../lib/format";
import { useI18n } from "../lib/i18n";
import { channelName, clientPublic, errorMessage, supabase } from "../lib/supabase";
import type { ClientPublic, JobApplication, JobRequest, Service } from "../lib/types";
import { ApplicationPill, ClientBadge, ConfirmButton, Empty, JobFacts, JobPill, Status } from "../components/ui";
import RequireLogin from "../components/RequireLogin";

type Msg = { ok: boolean; text: string } | null;

function ApplyForm({ job, onSent }: { job: JobRequest; onSent: () => void }) {
  const { t } = useI18n();
  const { userId } = useAuth();
  const [price, setPrice] = useState(job.budget != null ? String(job.budget) : "");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<Msg>(null);

  async function send() {
    const p = Math.round(Number(price));
    if (!p || p < 100) return setMsg({ ok: false, text: t("jobs.needPrice") });
    setBusy(true);
    setMsg(null);
    const { error } = await supabase.from("job_applications").insert({ request_id: job.id, sitter_id: userId, price: p, message: message.trim() });
    setBusy(false);
    if (error) return setMsg({ ok: false, text: errorMessage(error) });
    setMsg({ ok: true, text: t("jobs.sent") });
    onSent();
  }

  return (
    <div className="book">
      <label className="field"><span>{t("jobs.yourPrice")}</span>
        <input type="number" min={100} step={100} inputMode="numeric" value={price} onChange={(e) => setPrice(e.target.value)} />
      </label>
      <label className="field full"><span>{t("jobs.message")}</span>
        <textarea rows={3} maxLength={1000} placeholder={t("jobs.messagePh")} value={message} onChange={(e) => setMessage(e.target.value)} />
      </label>
      <div className="full actions">
        <button className="btn btn-sm" type="button" disabled={busy} onClick={send}>{busy ? t("saving") : t("jobs.send")}</button>
        <Status msg={msg} />
      </div>
    </div>
  );
}

function JobCard({ job, mine, canApply, onChange, client }: {
  job: JobRequest; mine?: JobApplication; canApply: boolean; onChange: () => void; client?: ClientPublic;
}) {
  const { t, lang } = useI18n();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");

  async function withdraw() {
    const { error: e } = await supabase.from("job_applications").delete().eq("id", mine!.id);
    if (e) setError(errorMessage(e));
    onChange();
  }

  return (
    <div className="req">
      <div className="req-head">
        <div>
          <strong className="sitter-name">{t(`svc.${job.service}`)} · {job.city}</strong>
          <div className="muted" style={{ fontSize: ".85rem" }}>{t("reqs.posted")} {fmtStamp(job.created_at, lang)}</div>
        </div>
        {mine ? <ApplicationPill status={mine.status} /> : <JobPill status={job.status} />}
      </div>
      {/* who posted it: photo and first name, linking to their profile */}
      <ClientBadge id={job.client_id} name={job.client_first_name} client={client} />
      <JobFacts job={job} />
      {error && <div className="warn">{error}</div>}
      {mine ? (
        <div className="actions">
          <span className="muted">{t("jobs.applied", { price: lek(mine.price) })}</span>
          <Link className="btn btn-ghost btn-sm" to={`/messages?with=${job.client_id}`}>{t("chat.message")}</Link>
          {mine.status === "pending" && (
            <ConfirmButton label={t("jobs.withdraw")} confirmLabel={t("jobs.withdrawConfirm")} className="btn btn-ghost btn-sm" onConfirm={withdraw} />
          )}
          {mine.status === "accepted" && <Link className="btn btn-sm" to="/my?tab=bookings">{t("reqs.viewBooking")}</Link>}
        </div>
      ) : canApply && job.status === "open" ? (
        open ? <ApplyForm job={job} onSent={onChange} /> : (
          <div className="actions"><button className="btn btn-sm" type="button" onClick={() => setOpen(true)}>{t("jobs.apply")}</button></div>
        )
      ) : null}
    </div>
  );
}

/** The sitter's applications (waiting, chosen, not chosen): the "My jobs" tab of the Dashboard. */
export function MyJobs() {
  const { t } = useI18n();
  const { userId, markKindsRead } = useAuth();
  const [rows, setRows] = useState<(JobApplication & { request: JobRequest | null })[] | null>(null);
  const [clients, setClients] = useState<Map<string, ClientPublic>>(new Map());
  const [error, setError] = useState("");
  useEffect(() => { markKindsRead(["job_declined"]); }, [markKindsRead]);

  const load = useCallback(async () => {
    if (!userId) return;
    const { data, error: e } = await supabase.from("job_applications").select("*, request:job_requests(*)")
      .eq("sitter_id", userId).order("created_at", { ascending: false });
    if (e) setError(errorMessage(e));
    const list = ((data as (JobApplication & { request: JobRequest | null })[]) ?? []).filter((a) => a.request);
    setRows(list);
    setClients(await clientPublic(list.map((a) => a.request!.client_id)));
  }, [userId]);

  useEffect(() => {
    load();
    if (!userId) return;
    const ch = supabase.channel(channelName(`my-jobs-${userId}`))
      .on("postgres_changes", { event: "*", schema: "public", table: "job_applications", filter: `sitter_id=eq.${userId}` }, () => load())
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [userId, load]);

  return (
    <section id="jobs" className="dash-section">
      <div className="req-head">
        <p className="muted">{t("myjobs.lead")}</p>
        {/* with no applications yet, the empty message below carries the button instead */}
        {!!rows?.length && <Link className="btn btn-sm" to="/jobs">{t("myjobs.find")}</Link>}
      </div>
      {error && <div className="notice">{error}</div>}
      <div className="panel">
        {rows == null && <p className="muted">{t("loading")}</p>}
        {rows?.length === 0 && (
          <Empty title={t("myjobs.none.t")} text={t("myjobs.none.p")} action={<Link className="btn" to="/jobs">{t("myjobs.find")}</Link>} />
        )}
        {rows?.map((a) => <JobCard key={a.id} job={a.request!} mine={a} canApply={false} onChange={load} client={clients.get(a.request!.client_id)} />)}
      </div>
    </section>
  );
}

function JobsInner() {
  const { t } = useI18n();
  const { userId, mySitter, markKindsRead } = useAuth();
  const [jobs, setJobs] = useState<JobRequest[] | null>(null);
  const [clients, setClients] = useState<Map<string, ClientPublic>>(new Map());
  const [applied, setApplied] = useState<(JobApplication & { request: JobRequest | null })[]>([]);
  // starts on the sitter's own city (once their profile has loaded) until they pick another
  const [picked, setCity] = useState<string | null>(null);
  const city = picked ?? mySitter?.city ?? "";
  const [service, setService] = useState<Service | "">("");
  const [error, setError] = useState("");
  useEffect(() => { if (mySitter) markKindsRead(["job_declined"]); }, [mySitter, markKindsRead]);

  const load = useCallback(async () => {
    if (!userId || !mySitter) return;
    const [j, a] = await Promise.all([
      supabase.from("job_requests").select("*").eq("status", "open").gte("start_date", todayISO()).neq("client_id", userId).order("start_date"),
      supabase.from("job_applications").select("*, request:job_requests(*)").eq("sitter_id", userId).order("created_at", { ascending: false }),
    ]);
    if (j.error || a.error) setError(errorMessage((j.error ?? a.error)!));
    const jobsList = (j.data as JobRequest[]) ?? [];
    const appliedList = (a.data as (JobApplication & { request: JobRequest | null })[]) ?? [];
    setJobs(jobsList);
    setApplied(appliedList);
    setClients(await clientPublic([...jobsList.map((x) => x.client_id), ...appliedList.filter((x) => x.request).map((x) => x.request!.client_id)]));
  }, [userId, mySitter]);

  useEffect(() => {
    load();
    if (!userId || !mySitter) return;
    const ch = supabase.channel(channelName(`jobs-${userId}`))
      .on("postgres_changes", { event: "*", schema: "public", table: "job_requests" }, () => load())
      .on("postgres_changes", { event: "*", schema: "public", table: "job_applications", filter: `sitter_id=eq.${userId}` }, () => load())
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [userId, mySitter, load]);

  const mineByRequest = useMemo(() => new Map(applied.map((a) => [a.request_id, a])), [applied]);
  // only requests for a service this provider offers (they could not apply to the others)
  const offers = (j: JobRequest) => (j.service === "grooming" ? !!mySitter?.offers_grooming : !!mySitter?.offers_sitting);
  const list = useMemo(
    () => (jobs ?? []).filter((j) => !mineByRequest.has(j.id) && offers(j) && (!city || j.city === city) && (!service || j.service === service)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [jobs, mineByRequest, city, service, mySitter?.offers_grooming, mySitter?.offers_sitting],
  );

  if (!mySitter) {
    return (
      <div className="wrap join">
        <h1 className="page-title">{t("jobs.title")}</h1>
        <div className="spacer" />
        <Empty title={t("jobs.needSitter.t")} text={t("jobs.needSitter.p")} action={<Link className="btn" to="/dashboard">{t("nav.becomeSitter")}</Link>} />
      </div>
    );
  }

  // job requests open up once the application is approved
  if (mySitter.approval_status !== "approved") {
    return (
      <div className="wrap join">
        <h1 className="page-title">{t("jobs.title")}</h1>
        <div className="spacer" />
        <Empty title={mySitter.approval_status === "rejected" ? t("appr.rejected") : t("adm.pendingChip")} text={t("appr.jobs")}
          action={<Link className="btn" to="/apply">{mySitter.approval_status === "draft" || mySitter.approval_status === "rejected" ? t("app.continue") : t("app.title")}</Link>} />
      </div>
    );
  }

  const live = applied.filter((a) => a.request);
  return (
    <div className="wrap join">
      <div className="req-head">
        <h1 className="page-title">{t("jobs.title")}</h1>
        <Link className="btn btn-ghost btn-sm" to="/dashboard">{t("nav.sitterProfile")}</Link>
      </div>
      <p className="muted">{t("jobs.lead")}</p>
      {!mySitter.is_listed && <div className="notice">{t("jobs.hidden")} <Link to="/dashboard?tab=profile">{t("nav.sitterProfile")}</Link></div>}
      {error && <div className="notice">{error}</div>}

      {live.length > 0 && (
        <div className="panel">
          <h2>{t("jobs.mine")}</h2>
          {live.map((a) => <JobCard key={a.id} job={a.request!} mine={a} canApply={false} onChange={load} client={clients.get(a.request!.client_id)} />)}
        </div>
      )}

      <div className="panel">
        <h2>{t("jobs.open")}</h2>
        <div className="filters" role="search">
          <label className="field"><span>{t("f.city")}</span>
            <select value={city} onChange={(e) => setCity(e.target.value)}>
              <option value="">{t("all.cities")}</option>
              {CITIES.map((c) => <option key={c}>{c}</option>)}
            </select>
          </label>
          <label className="field"><span>{t("f.service")}</span>
            <select value={service} onChange={(e) => setService(e.target.value as Service | "")}>
              <option value="">{t("all.services")}</option>
              {mySitter.offers_sitting && SERVICES.map((k) => <option key={k} value={k}>{t(`svc.${k}`)}</option>)}
              {mySitter.offers_grooming && <option value="grooming">{t("cat.grooming")}</option>}
            </select>
          </label>
        </div>
        {jobs == null && <p className="muted">{t("loading")}</p>}
        {jobs != null && list.length === 0 && <Empty title={t("jobs.none.t")} text={t("jobs.none.p")} />}
        {list.map((j) => <JobCard key={j.id} job={j} canApply={mySitter.is_listed} onChange={load} client={clients.get(j.client_id)} />)}
      </div>
    </div>
  );
}

export default function Jobs() {
  const { t } = useI18n();
  return <RequireLogin message={t("jobs.signin")}><JobsInner /></RequireLogin>;
}
