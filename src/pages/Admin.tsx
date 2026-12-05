import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useAuth } from "../lib/auth";
import { fmtClock, fmtDay, fmtStamp, lek, normalizePhone } from "../lib/format";
import { useI18n } from "../lib/i18n";
import { BOOKING_COLUMNS, DOCS_BUCKET, errorMessage, PHOTO_BUCKET, PROFILE_BUCKET, SITTER_COLUMNS, sitterContacts, supabase } from "../lib/supabase";
import type { AdminAccount, Announcement, Booking, BookingStatus, ChatReport, JobRequest, Lang, Profile, ProviderApplication, Review, Sitter } from "../lib/types";
import { ConfirmButton, Empty, JobPill, Status, StatusPill, Verified } from "../components/ui";
import RequireLogin from "../components/RequireLogin";
import { GalleryEditor } from "../components/Gallery";
import { Availability, SitterForm } from "./Dashboard";
import BlogAdmin from "./AdminBlog";

type Msg = { ok: boolean; text: string } | null;
type Tab = "overview" | "accounts" | "bookings" | "jobs" | "chats" | "reviews" | "news" | "blog";
const TABS: Tab[] = ["overview", "accounts", "bookings", "jobs", "chats", "reviews", "news", "blog"];
const STATUSES: BookingStatus[] = ["pending", "accepted", "declined", "cancelled", "completed"];

/** "3 Dec → 5 Dec" for sitting, "3 Dec, 10:00" for a grooming appointment. */
const whenText = (x: { service: string; start_date: string; end_date: string; appointment_time: string | null }, lang: Lang) =>
  x.service === "grooming"
    ? `${fmtDay(x.start_date, lang)}${x.appointment_time ? `, ${fmtClock(x.appointment_time)}` : ""}`
    : `${fmtDay(x.start_date, lang)} → ${fmtDay(x.end_date, lang)}`;

// ================================================================== overview
function Overview({ go }: { go: (tab: Tab) => void }) {
  const { t } = useI18n();
  const [n, setN] = useState<Record<string, number> | null>(null);

  useEffect(() => {
    (async () => {
      const head = { count: "exact", head: true } as const;
      const [accounts, bookings, pending, jobs, chats, reports, apps] = await Promise.all([
        supabase.rpc("admin_accounts"),
        supabase.from("bookings").select("id", head),
        supabase.from("bookings").select("id", head).eq("status", "pending"),
        supabase.from("job_requests").select("id", head).eq("status", "open"),
        supabase.from("conversations").select("id", head),
        supabase.from("chat_reports").select("id", head).is("resolved_at", null),
        supabase.from("sitters").select("id", head).in("approval_status", ["pending", "interview"]),
      ]);
      const list = (accounts.data as AdminAccount[]) ?? [];
      setN({
        clients: list.filter((a) => !a.is_sitter && !a.is_admin).length,
        sitters: list.filter((a) => a.is_sitter).length,
        verified: list.filter((a) => a.verified).length,
        suspended: list.filter((a) => a.suspended_at).length,
        applications: apps.count ?? 0,
        bookings: bookings.count ?? 0, pending: pending.count ?? 0, jobs: jobs.count ?? 0,
        chats: chats.count ?? 0, reports: reports.count ?? 0,
      });
    })();
  }, []);

  if (!n) return <p className="muted">{t("loading")}</p>;
  const stat = (k: string, label: string, tab: Tab) => (
    <button type="button" className="stat stat-btn" onClick={() => go(tab)}><strong>{n[k]}</strong>{label}</button>
  );
  return (
    <div className="stats adm-stats">
      {stat("clients", t("adm.clients"), "accounts")}
      {stat("sitters", t("adm.sitters"), "accounts")}
      {stat("verified", t("adm.verified"), "accounts")}
      {stat("applications", t("adm.appsN"), "accounts")}
      {stat("suspended", t("adm.suspendedN"), "accounts")}
      {stat("bookings", t("adm.bookings"), "bookings")}
      {stat("pending", t("adm.pendingN"), "bookings")}
      {stat("jobs", t("adm.openJobs"), "jobs")}
      {stat("chats", t("adm.chats"), "chats")}
      {stat("reports", t("adm.reports"), "chats")}
    </div>
  );
}

// ================================================================== accounts
function SuspendForm({ account, onDone }: { account: AdminAccount; onDone: () => void }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [msg, setMsg] = useState<Msg>(null);

  async function set(suspended: boolean) {
    const { error } = await supabase.rpc("admin_set_suspended", { p_user: account.id, p_suspended: suspended, p_reason: reason.trim() || null });
    if (error) return setMsg({ ok: false, text: errorMessage(error) });
    setOpen(false); setReason("");
    onDone();
  }

  if (account.is_admin) return null;
  if (account.suspended_at) {
    return <button className="btn btn-ghost btn-sm" type="button" onClick={() => set(false)}>{t("adm.unsuspend")}</button>;
  }
  if (!open) return <button className="btn btn-danger btn-sm" type="button" onClick={() => setOpen(true)}>{t("adm.suspend")}</button>;
  return (
    <div className="suspend-form">
      <input maxLength={500} placeholder={t("adm.suspendReason")} value={reason} onChange={(e) => setReason(e.target.value)} />
      <button className="btn btn-danger btn-sm" type="button" onClick={() => set(true)}>{t("adm.suspendConfirm")}</button>
      <button className="btn btn-ghost btn-sm" type="button" onClick={() => setOpen(false)}>{t("chat.cancel")}</button>
      <Status msg={msg} />
    </div>
  );
}

function AccountRow({ a, onChange, onEdit, approval }: { a: AdminAccount; onChange: () => void; onEdit: () => void; approval?: Sitter["approval_status"] }) {
  const { t, lang } = useI18n();
  const [error, setError] = useState("");

  const [deleting, setDeleting] = useState(false);
  const [reason, setReason] = useState("");

  async function remove() {
    // sitter photos aren't tied to the database rows, so remove the files first
    if (a.is_sitter) {
      const { data: files } = await supabase.storage.from(PHOTO_BUCKET).list(a.id);
      if (files?.length) await supabase.storage.from(PHOTO_BUCKET).remove(files.map((f) => `${a.id}/${f.name}`));
    }
    // work photos sit one folder deeper ("<id>/gallery/")
    const { data: gallery } = await supabase.storage.from(PHOTO_BUCKET).list(`${a.id}/gallery`);
    if (gallery?.length) await supabase.storage.from(PHOTO_BUCKET).remove(gallery.map((f) => `${a.id}/gallery/${f.name}`));
    const { data: own } = await supabase.storage.from(PROFILE_BUCKET).list(a.id);
    if (own?.length) await supabase.storage.from(PROFILE_BUCKET).remove(own.map((f) => `${a.id}/${f.name}`));
    // identity documents and certificates go with the account
    const { data: docs } = await supabase.storage.from(DOCS_BUCKET).list(a.id);
    if (docs?.length) await supabase.storage.from(DOCS_BUCKET).remove(docs.map((f) => `${a.id}/${f.name}`));
    // the person gets an email with this reason
    const { error: e } = await supabase.rpc("admin_delete_account", { p_user: a.id, p_reason: reason.trim() || null });
    if (e) return setError(errorMessage(e));
    onChange();
  }

  async function update(fields: Partial<Sitter>) {
    const { error: e } = await supabase.from("sitters").update(fields).eq("id", a.id);
    if (e) return setError(errorMessage(e));
    onChange();
  }

  return (
    <div className={"row adm-account" + (a.suspended_at ? " is-suspended" : "")}>
      <div>
        <strong>{a.is_sitter ? a.sitter_name : a.full_name || "—"}</strong>
        {a.is_sitter && a.full_name && a.full_name !== a.sitter_name && <span className="muted"> ({a.full_name})</span>}
        {a.verified && <> <Verified /></>}
        {a.is_sitter && !a.is_listed && <span className="chip off" style={{ marginLeft: 6 }}>{t("adm.hidden")}</span>}
        {a.suspended_at && <span className="chip off" style={{ marginLeft: 6 }}>{t("adm.suspendedChip")}</span>}
        {(approval === "pending" || approval === "interview") && <span className="chip new" style={{ marginLeft: 6 }}>{t("adm.pendingChip")}</span>}
        {approval === "rejected" && <span className="chip off" style={{ marginLeft: 6 }}>{t("adm.rejectedChip")}</span>}
        {a.is_admin && <span className="chip skill" style={{ marginLeft: 6 }}>{t("nav.admin")}</span>}
        <div className="muted adm-meta">
          {a.email}{a.phone ? ` · +${a.phone}` : ""}{a.sitter_city ? ` · ${a.sitter_city}` : ""}
        </div>
        <div className="muted adm-meta">
          {t("adm.joined")} {fmtStamp(a.created_at, lang)}
          {a.last_sign_in_at ? ` · ${t("adm.lastSeen")} ${fmtStamp(a.last_sign_in_at, lang)}` : ""}
          {` · ${t("adm.bookingsN", { n: a.is_sitter ? a.bookings_as_sitter : a.bookings_as_client })}`}
        </div>
        {a.suspended_at && a.suspended_reason && <div className="warn adm-meta">{t("susp.reason")} {a.suspended_reason}</div>}
        {error && <div className="warn">{error}</div>}
      </div>
      <div className="actions">
        <button className="btn btn-sm" type="button" onClick={onEdit}>{t("adm.edit")}</button>
        {a.is_sitter && <>
          <button className="btn btn-ghost btn-sm" type="button" onClick={() => update({ verified: !a.verified })}>{a.verified ? t("adm.unverify") : t("adm.verify")}</button>
          <button className="btn btn-ghost btn-sm" type="button" onClick={() => update({ is_listed: !a.is_listed })}>{a.is_listed ? t("adm.hide") : t("adm.show")}</button>
          <Link className="btn btn-ghost btn-sm" to={`/sitter/${a.id}`}>{t("adm.open")}</Link>
        </>}
        <SuspendForm account={a} onDone={onChange} />
        {!a.is_admin && !deleting && <button className="btn btn-danger btn-sm" type="button" onClick={() => setDeleting(true)}>{t("adm.deleteAccount")}</button>}
        {deleting && (
          <div className="suspend-form">
            <input maxLength={500} placeholder={t("adm.deleteReason")} value={reason} onChange={(e) => setReason(e.target.value)} />
            <ConfirmButton label={t("adm.deleteAccount")} confirmLabel={t("adm.deleteConfirm")} className="btn btn-danger btn-sm" onConfirm={remove} />
            <button className="btn btn-ghost btn-sm" type="button" onClick={() => { setDeleting(false); setReason(""); }}>{t("chat.cancel")}</button>
          </div>
        )}
      </div>
    </div>
  );
}

/** An admin reads a provider's application: documents, answers, photos, proposed times; confirms an interview and decides. */
function ApplicationReview({ sitter, onChange }: { sitter: Sitter; onChange: () => void }) {
  const { t, lang } = useI18n();
  const [app, setApp] = useState<ProviderApplication | null | undefined>(undefined);
  const [photos, setPhotos] = useState(0);
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    const [a, p] = await Promise.all([
      supabase.from("provider_applications").select("*").eq("id", sitter.id).maybeSingle(),
      supabase.from("provider_photos").select("id", { count: "exact", head: true }).eq("sitter_id", sitter.id),
    ]);
    setApp((a.data as ProviderApplication) ?? null);
    setPhotos(p.count ?? 0);
  }, [sitter.id]);
  useEffect(() => { load(); }, [load]);

  async function open(path: string) {
    const { data } = await supabase.storage.from(DOCS_BUCKET).createSignedUrl(path, 120);
    if (data?.signedUrl) window.open(data.signedUrl, "_blank", "noopener");
  }
  async function confirm(at: string) {
    const { error: e } = await supabase.rpc("admin_schedule_interview", { p_sitter: sitter.id, p_at: at });
    if (e) return setError(errorMessage(e));
    onChange(); load();
  }
  async function review(approve: boolean) {
    const { error: e } = await supabase.rpc("admin_review_provider", { p_sitter: sitter.id, p_approve: approve, p_note: approve ? null : reason.trim() || null });
    if (e) return setError(errorMessage(e));
    setRejecting(false); onChange(); load();
  }

  if (app === undefined) return <p className="muted">{t("loading")}</p>;
  if (app === null) return <p className="muted">{t("adm.noApplication")}</p>;
  const when = (iso: string) => new Date(iso).toLocaleString(lang === "sq" ? "sq-AL" : "en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Tirane" });
  const age = app.date_of_birth ? Math.floor((Date.now() - new Date(app.date_of_birth).getTime()) / (365.25 * 86400000)) : null;
  const docs: [string, string | null][] = [[t("app.idFront"), app.id_front_path], [t("app.idBack"), app.id_back_path], [t("app.selfie"), app.selfie_path], [t("app.record"), app.record_path]];
  const keys = ["experience", "not_eating", "medication", "escape", "grooming_stress"] as const;
  const decidable = sitter.approval_status === "pending" || sitter.approval_status === "interview";

  return (
    <div className="panel" style={{ marginTop: 0 }}>
      <div className="actions">
        <span className={"chip " + (sitter.approval_status === "approved" ? "skill" : sitter.approval_status === "rejected" ? "off" : "new")}>{t(({ draft: "adm.draftChip", pending: "adm.pendingChip", interview: "adm.interviewChip", approved: "adm.approvedChip", rejected: "adm.rejectedChip" } as const)[sitter.approval_status])}</span>
        {app.submitted_at && <span className="muted">{t("adm.submittedOn", { date: fmtStamp(app.submitted_at, lang) })}</span>}
        {app.date_of_birth && <span className="muted">{t("adm.age", { n: age ?? "?" })} · {fmtStamp(app.date_of_birth, lang)}</span>}
        <span className="muted">{t("adm.photosN", { n: photos })}</span>
      </div>
      <h3>{t("adm.docs")}</h3>
      {docs.map(([label, p]) => (
        <div className="doc-row" key={label}>
          <span>{label}</span>
          {p ? <button className="btn btn-ghost btn-sm" type="button" onClick={() => open(p)}>{t("app.view")}</button> : <span className="muted">—</span>}
        </div>
      ))}
      {app.cert_paths.map((p, i) => (
        <div className="doc-row" key={p}><span>📎 {i + 1}</span><button className="btn btn-ghost btn-sm" type="button" onClick={() => open(p)}>{t("app.view")}</button></div>
      ))}
      <h3>{t("adm.answers")}</h3>
      {keys.filter((k) => app.answers[k]).map((k) => (
        <div key={k} className="adm-answer"><strong>{t(`app.q.${k}`)}</strong><p>{app.answers[k]}</p></div>
      ))}
      <h3>{t("adm.slots")} {app.interview_mode && <span className="muted">· {t(`app.mode.${app.interview_mode}`)}</span>}</h3>
      {app.interview_at && <div className="notice" style={{ margin: 0 }}>📅 {when(app.interview_at)}</div>}
      {app.interview_slots.map((s) => (
        <div className="doc-row" key={s}>
          <span>{when(s)}</span>
          {decidable && app.interview_at !== s && <button className="btn btn-sm" type="button" onClick={() => confirm(s)}>{t("adm.confirmSlot")}</button>}
        </div>
      ))}
      {error && <div className="warn">{error}</div>}
      {decidable && (
        <div className="actions">
          <button className="btn" type="button" onClick={() => review(true)}>✓ {t("adm.approve")}</button>
          {!rejecting && <button className="btn btn-danger" type="button" onClick={() => setRejecting(true)}>{t("adm.reject")}</button>}
          {rejecting && (
            <div className="suspend-form">
              <input maxLength={500} placeholder={t("adm.suspendReason")} value={reason} onChange={(e) => setReason(e.target.value)} />
              <button className="btn btn-danger btn-sm" type="button" onClick={() => review(false)}>{t("adm.rejectConfirm")}</button>
              <button className="btn btn-ghost btn-sm" type="button" onClick={() => setRejecting(false)}>{t("chat.cancel")}</button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/** Edit one account: their details, and for providers their application, public profile, prices and availability. */
function AccountEditor({ id, onBack, initialPart = "details" }: { id: string; onBack: () => void; initialPart?: "details" | "application" }) {
  const { t } = useI18n();
  const [profile, setProfile] = useState<Profile | null | undefined>(undefined);
  const [sitter, setSitter] = useState<Sitter | null>(null);
  const [part, setPart] = useState<"details" | "application" | "sitter" | "avail" | "gallery">(initialPart);
  const [f, setF] = useState({ full_name: "", phone: "", language: "sq" as Lang, email_notifications: true });
  const [msg, setMsg] = useState<Msg>(null);

  const load = useCallback(async () => {
    const [p, s] = await Promise.all([
      supabase.from("profiles").select("*").eq("id", id).maybeSingle(),
      supabase.from("sitters").select(SITTER_COLUMNS).eq("id", id).maybeSingle(),
    ]);
    const pr = (p.data as Profile) ?? null;
    setProfile(pr);
    if (pr) setF({ full_name: pr.full_name, phone: pr.phone ? `+${pr.phone}` : "", language: pr.language, email_notifications: pr.email_notifications });
    if (s.data) {
      const whatsapp = (await sitterContacts([id])).get(id);
      setSitter({ ...(s.data as unknown as Sitter), whatsapp });
    } else setSitter(null);
  }, [id]);

  useEffect(() => { load(); }, [load]);

  async function saveDetails() {
    const phone = f.phone.trim() ? normalizePhone(f.phone) : null;
    if (f.phone.trim() && !phone) return setMsg({ ok: false, text: t("book.needContact") });
    const { error } = await supabase.from("profiles")
      .update({ full_name: f.full_name.trim(), phone, language: f.language, email_notifications: f.email_notifications }).eq("id", id);
    if (error) return setMsg({ ok: false, text: errorMessage(error) });
    setMsg({ ok: true, text: t("acc.saved") });
    load();
  }

  if (profile === undefined) return <p className="muted">{t("loading")}</p>;
  if (profile === null) return <><button className="linkbtn plain" type="button" onClick={onBack}>← {t("reqs.back")}</button><p>{t("adm.notFound")}</p></>;

  return (
    <div className="panel">
      <button className="linkbtn plain" type="button" onClick={onBack} style={{ justifySelf: "start" }}>← {t("adm.backToAccounts")}</button>
      <h2 style={{ marginTop: 0 }}>{sitter?.display_name ?? profile.full_name ?? "—"}</h2>
      {profile.suspended_at && <div className="notice">{t("adm.suspendedChip")}{profile.suspended_reason ? ` · ${profile.suspended_reason}` : ""}</div>}
      {sitter && (
        <nav className="subtabs">
          {(["application", "details", "sitter", "avail", "gallery"] as const).map((k) => (
            <button key={k} type="button" aria-selected={part === k} onClick={() => { setPart(k); setMsg(null); }}>
              {t(k === "application" ? "adm.application" : k === "details" ? "adm.details" : k === "sitter" ? "dash.profile" : k === "avail" ? "dash.avail" : "gal.tab")}
            </button>
          ))}
        </nav>
      )}
      {part === "details" && (
        <div className="form">
          <label className="field"><span>{t("acc.name")}</span><input maxLength={80} value={f.full_name} onChange={(e) => setF({ ...f, full_name: e.target.value })} /></label>
          <label className="field"><span>{t("acc.phone")}</span><input type="tel" placeholder="+355 6X XXX XXXX" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></label>
          <label className="field"><span>{t("acc.language")}</span>
            <select value={f.language} onChange={(e) => setF({ ...f, language: e.target.value as Lang })}>
              <option value="sq">Shqip</option><option value="en">English</option>
            </select>
          </label>
          <label className="check full"><input type="checkbox" checked={f.email_notifications} onChange={(e) => setF({ ...f, email_notifications: e.target.checked })} /> <span>{t("acc.emailNotif")}</span></label>
          <div className="full actions"><button className="btn" type="button" onClick={saveDetails}>{t("acc.save")}</button><Status msg={msg} /></div>
        </div>
      )}
      {part === "sitter" && sitter && <SitterForm key={sitter.id} existing={sitter} ownerId={id} onSaved={load} />}
      {part === "avail" && sitter && <Availability sitter={sitter} />}
      {part === "gallery" && sitter && <GalleryEditor sitterId={sitter.id} />}
      {part === "application" && sitter && <ApplicationReview sitter={sitter} onChange={load} />}
    </div>
  );
}

type Approval = Pick<Sitter, "approval_status" | "approval_note">;

/** A submitted application: open it to read the documents, set the interview and decide. */
function ApplicationRow({ a, status, onReview }: { a: AdminAccount; status: Sitter["approval_status"]; onReview: () => void }) {
  const { t, lang } = useI18n();
  return (
    <div className="row adm-account">
      <div>
        <strong>{a.sitter_name ?? a.full_name}</strong> <span className="chip new">{status === "interview" ? t("adm.interviewChip") : t("adm.pendingChip")}</span>
        <div className="muted adm-meta">{a.email}{a.phone ? ` · +${a.phone}` : ""}{a.sitter_city ? ` · ${a.sitter_city}` : ""}</div>
        <div className="muted adm-meta">{t("adm.joined")} {fmtStamp(a.created_at, lang)}</div>
      </div>
      <div className="actions">
        <button className="btn btn-sm" type="button" onClick={onReview}>{t("adm.review")}</button>
        <Link className="btn btn-ghost btn-sm" to={`/sitter/${a.id}`}>{t("adm.open")}</Link>
      </div>
    </div>
  );
}

function Accounts() {
  const { t } = useI18n();
  const [params, setParams] = useSearchParams();
  const [list, setList] = useState<AdminAccount[] | null>(null);
  const [approval, setApproval] = useState<Map<string, Approval>>(new Map());
  const [q, setQ] = useState("");
  const [error, setError] = useState("");
  const editing = params.get("edit");

  const load = useCallback(async () => {
    const [acc, st] = await Promise.all([
      supabase.rpc("admin_accounts"),
      supabase.from("sitters").select("id, approval_status, approval_note"),
    ]);
    if (acc.error) setError(errorMessage(acc.error));
    setList((acc.data as AdminAccount[]) ?? []);
    setApproval(new Map(((st.data as unknown as (Approval & { id: string })[]) ?? []).map((s) => [s.id, s])));
  }, []);
  useEffect(() => { load(); }, [load]);

  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return (list ?? []).filter((a) => !s || [a.full_name, a.sitter_name, a.email, a.phone, a.sitter_city].some((v) => v?.toLowerCase().includes(s)));
  }, [list, q]);

  if (editing) return <AccountEditor id={editing} initialPart={params.get("part") === "application" ? "application" : "details"} onBack={() => { setParams({ tab: "accounts" }); load(); }} />;
  if (list == null) return <p className="muted">{t("loading")}</p>;

  const groups: [string, AdminAccount[]][] = [
    [t("adm.clients"), shown.filter((a) => !a.is_sitter && !a.is_admin)],
    [t("adm.sitters"), shown.filter((a) => a.is_sitter)],
    [t("adm.admins"), shown.filter((a) => a.is_admin && !a.is_sitter)],
  ];
  // submitted applications and scheduled interviews; unfinished drafts only as a count
  const waiting = (list ?? []).filter((a) => ["pending", "interview"].includes(approval.get(a.id)?.approval_status ?? ""));
  const drafts = (list ?? []).filter((a) => approval.get(a.id)?.approval_status === "draft").length;
  return (
    <>
      {error && <div className="notice">{error}</div>}
      {/* applications first: every provider waits here until approved */}
      <section className="panel adm-group adm-applications">
        <h2>{t("adm.applications")} <span className="muted">({waiting.length})</span></h2>
        {waiting.length === 0 && <p className="muted" style={{ margin: 0 }}>{t("adm.noApplications")}</p>}
        {waiting.map((a) => <ApplicationRow key={a.id} a={a} status={approval.get(a.id)!.approval_status} onReview={() => setParams({ tab: "accounts", edit: a.id, part: "application" })} />)}
        {drafts > 0 && <p className="muted" style={{ margin: 0 }}>{t("adm.draftsN", { n: drafts })}</p>}
      </section>
      <input className="adm-search" type="search" placeholder={t("adm.search")} value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="adm-columns">
        {groups.map(([title, rows]) => (
          <section className="panel adm-group" key={title}>
            <h2>{title} <span className="muted">({rows.length})</span></h2>
            {rows.length === 0 && <p className="muted" style={{ margin: 0 }}>{t("adm.none")}</p>}
            {rows.map((a) => <AccountRow key={a.id} a={a} approval={approval.get(a.id)?.approval_status} onChange={load} onEdit={() => setParams({ tab: "accounts", edit: a.id })} />)}
          </section>
        ))}
      </div>
    </>
  );
}

// ================================================================== bookings
type BookingRow = Booking & { sitter: { display_name: string } | null };

function Bookings() {
  const { t, lang } = useI18n();
  const [rows, setRows] = useState<BookingRow[] | null>(null);
  const [filter, setFilter] = useState<BookingStatus | "">("");
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    let q = supabase.from("bookings").select(`${BOOKING_COLUMNS}, sitter:sitters(display_name)`).order("created_at", { ascending: false }).limit(200);
    if (filter) q = q.eq("status", filter);
    const { data, error: e } = await q;
    if (e) setError(errorMessage(e));
    setRows((data as unknown as BookingRow[]) ?? []);
  }, [filter]);
  useEffect(() => { load(); }, [load]);

  async function setStatus(id: string, status: BookingStatus) {
    const { error: e } = await supabase.rpc("set_booking_status", { p_booking: id, p_status: status });
    if (e) setError(errorMessage(e));
    load();
  }

  return (
    <section className="panel">
      <div className="req-head">
        <h2 style={{ marginTop: 0 }}>{t("adm.bookingsT")}</h2>
        <select className="select-sm" value={filter} onChange={(e) => setFilter(e.target.value as BookingStatus | "")}>
          <option value="">{t("adm.allStatuses")}</option>
          {STATUSES.map((s) => <option key={s} value={s}>{t(`st.${s}`)}</option>)}
        </select>
      </div>
      {error && <div className="notice">{error}</div>}
      {rows == null && <p className="muted">{t("loading")}</p>}
      {rows?.length === 0 && <p className="muted" style={{ margin: 0 }}>{t("adm.none")}</p>}
      {rows?.map((b) => (
        <div className="row" key={b.id}>
          <div>
            <strong>{b.client_name}</strong> → {b.sitter?.display_name ?? "—"} {b.request_id && <span className="chip">{t("adm.fromJob")}</span>}
            {b.problem_at && <span className="chip off" style={{ marginLeft: 6 }}>{t("adm.problem")}</span>}
            {b.status === "accepted" && (b.sitter_done_at || b.client_done_at) && (
              <span className="chip" style={{ marginLeft: 6 }}>{[b.sitter_done_at && t("adm.sitterDone"), b.client_done_at && t("adm.clientDone")].filter(Boolean).join(" · ")}</span>
            )}
            {b.problem_reason && <div className="warn adm-meta">{b.problem_reason}</div>}
            <div className="muted adm-meta">{t(`svc.${b.service}`)} · {whenText(b, lang)} · {b.cats} 🐈 · {lek(b.estimated_total)}</div>
            <div className="muted adm-meta">{t("req.received")} {fmtStamp(b.created_at, lang)}</div>
          </div>
          <div className="actions">
            <StatusPill status={b.status} />
            <select className="select-sm" aria-label={t("adm.changeStatus")} value={b.status} onChange={(e) => setStatus(b.id, e.target.value as BookingStatus)}>
              {STATUSES.map((s) => <option key={s} value={s}>{t(`st.${s}`)}</option>)}
            </select>          </div>
        </div>
      ))}
    </section>
  );
}

// ================================================================== job requests
type JobRow = JobRequest & { applications: { id: string }[] };

function Jobs() {
  const { t, lang } = useI18n();
  const [rows, setRows] = useState<JobRow[] | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    const { data, error: e } = await supabase.from("job_requests").select("*, applications:job_applications(id)").order("created_at", { ascending: false }).limit(200);
    if (e) setError(errorMessage(e));
    setRows((data as JobRow[]) ?? []);
  }, []);
  useEffect(() => { load(); }, [load]);

  async function close(id: string) {
    const { error: e } = await supabase.rpc("close_job_request", { p_request: id });
    if (e) setError(errorMessage(e));
    load();
  }

  return (
    <section className="panel">
      <h2 style={{ marginTop: 0 }}>{t("adm.jobsT")}</h2>
      {error && <div className="notice">{error}</div>}
      {rows == null && <p className="muted">{t("loading")}</p>}
      {rows?.length === 0 && <p className="muted" style={{ margin: 0 }}>{t("adm.none")}</p>}
      {rows?.map((r) => (
        <div className="row" key={r.id}>
          <div>
            <strong>{t(`svc.${r.service}`)} · {r.city}{r.area ? ` · ${r.area}` : ""}</strong>
            <div className="muted adm-meta">{r.client_first_name || "—"} · {whenText(r, lang)} · {r.cats} 🐈{r.budget != null ? ` · ${lek(r.budget)}` : ""}</div>
            <div className="muted adm-meta">{t("reqs.posted")} {fmtStamp(r.created_at, lang)} · {t("reqs.apps")}: {r.applications.length}</div>
            {r.notes && <div className="adm-meta" style={{ whiteSpace: "pre-line" }}>{r.notes}</div>}
          </div>
          <div className="actions">
            <JobPill status={r.status} />
            {r.status === "open" && <ConfirmButton label={t("reqs.close")} confirmLabel={t("reqs.closeConfirm")} className="btn btn-danger btn-sm" onConfirm={() => close(r.id)} />}
          </div>
        </div>
      ))}
    </section>
  );
}

// ================================================================== chats & reports
type ConversationRow = {
  id: string; created_at: string; last_message_at: string | null; blocked_by: string | null;
  sitter: { display_name: string } | null; client: { full_name: string } | null;
};

function Chats() {
  const { t, lang } = useI18n();
  const [reports, setReports] = useState<ChatReport[]>([]);
  const [chats, setChats] = useState<ConversationRow[] | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    const [rp, cv] = await Promise.all([
      supabase.from("chat_reports").select("*").is("resolved_at", null).order("created_at", { ascending: false }),
      supabase.from("conversations")
        .select("id, created_at, last_message_at, blocked_by, sitter:sitters(display_name), client:profiles!conversations_client_id_fkey(full_name)")
        .order("last_message_at", { ascending: false, nullsFirst: false }).order("created_at", { ascending: false }).limit(200),
    ]);
    if (rp.error || cv.error) setError(errorMessage((rp.error ?? cv.error)!));
    setReports((rp.data as ChatReport[]) ?? []);
    setChats((cv.data as unknown as ConversationRow[]) ?? []);
  }, []);
  useEffect(() => { load(); }, [load]);

  async function resolve(id: string) {
    const { error: e } = await supabase.from("chat_reports").update({ resolved_at: new Date().toISOString() }).eq("id", id);
    if (e) setError(errorMessage(e));
    load();
  }

  return (
    <>
      {error && <div className="notice">{error}</div>}
      <section className="panel">
        <h2 style={{ marginTop: 0 }}>{t("adm.reports")}</h2>
        {reports.length === 0 && <p className="muted" style={{ margin: 0 }}>{t("adm.noReports")}</p>}
        {reports.map((r) => (
          <div className="row" key={r.id}>
            <div>
              <div style={{ whiteSpace: "pre-line", overflowWrap: "anywhere" }}>{r.reason}</div>
              <div className="muted">{fmtStamp(r.created_at, lang)}</div>
            </div>
            <div className="actions">
              <Link className="btn btn-sm" to={`/messages/${r.conversation_id}`}>{t("adm.openChat")}</Link>
              <button className="btn btn-ghost btn-sm" type="button" onClick={() => resolve(r.id)}>{t("adm.resolve")}</button>
            </div>
          </div>
        ))}
      </section>
      <section className="panel">
        <h2>{t("adm.chats")}</h2>
        {chats == null && <p className="muted">{t("loading")}</p>}
        {chats?.length === 0 && <p className="muted" style={{ margin: 0 }}>{t("adm.noChats")}</p>}
        {chats?.map((c) => (
          <div className="row" key={c.id}>
            <div>
              <strong>{c.client?.full_name || "—"}</strong> ↔ {c.sitter?.display_name ?? "—"}
              {c.blocked_by && <span className="chip off" style={{ marginLeft: 6 }}>{t("adm.blocked")}</span>}
              <div className="muted">{c.last_message_at ? `${t("adm.lastMessage")} ${fmtStamp(c.last_message_at, lang)}` : t("adm.noMessages")}</div>
            </div>
            <div className="actions">
              <Link className="btn btn-ghost btn-sm" to={`/messages/${c.id}`}>{t("adm.openChat")}</Link>
            </div>
          </div>
        ))}
      </section>
    </>
  );
}

// ================================================================== reviews
type ReviewRow = Review & { sitter: { display_name: string } | null };

function Reviews() {
  const { t, lang } = useI18n();
  const [rows, setRows] = useState<ReviewRow[] | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    const { data, error: e } = await supabase.from("reviews").select("*, sitter:sitters(display_name)").order("created_at", { ascending: false }).limit(200);
    if (e) setError(errorMessage(e));
    setRows((data as ReviewRow[]) ?? []);
  }, []);
  useEffect(() => { load(); }, [load]);

  async function remove(id: string) {
    const { error: e } = await supabase.from("reviews").delete().eq("booking_id", id);
    if (e) setError(errorMessage(e));
    load();
  }

  return (
    <section className="panel">
      <h2 style={{ marginTop: 0 }}>{t("adm.reviewsT")}</h2>
      {error && <div className="notice">{error}</div>}
      {rows == null && <p className="muted">{t("loading")}</p>}
      {rows?.length === 0 && <p className="muted" style={{ margin: 0 }}>{t("adm.none")}</p>}
      {rows?.map((r) => (
        <div className="row" key={r.booking_id}>
          <div>
            <strong>{"★".repeat(r.stars)}{"☆".repeat(5 - r.stars)}</strong> {r.reviewer_name || "—"} → {r.sitter?.display_name ?? "—"}
            {r.body && <div className="adm-meta" style={{ whiteSpace: "pre-line" }}>{r.body}</div>}
            <div className="muted adm-meta">{fmtStamp(r.created_at, lang)}</div>
          </div>
          <ConfirmButton label={t("adm.delete")} confirmLabel={t("adm.confirm")} className="btn btn-danger btn-sm" onConfirm={() => remove(r.booking_id)} />
        </div>
      ))}
    </section>
  );
}

// ================================================================== updates to sitters
function News() {
  const { t, lang } = useI18n();
  const [anns, setAnns] = useState<Announcement[]>([]);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [msg, setMsg] = useState<Msg>(null);

  const load = useCallback(async () => {
    const { data } = await supabase.from("announcements").select("*").order("created_at", { ascending: false });
    setAnns((data as Announcement[]) ?? []);
  }, []);
  useEffect(() => { load(); }, [load]);

  async function send() {
    if (!title.trim()) return setMsg({ ok: false, text: t("adm.needTitle") });
    const { error: e } = await supabase.from("announcements").insert({ title: title.trim(), body: body.trim() });
    if (e) return setMsg({ ok: false, text: errorMessage(e) });
    setTitle(""); setBody("");
    setMsg({ ok: true, text: t("adm.sent") });
    load();
  }

  return (
    <>
      <section className="panel">
        <h2 style={{ marginTop: 0 }}>{t("adm.sendT")}</h2>
        <div className="form" style={{ marginTop: 0 }}>
          <label className="field full"><span>{t("adm.annTitle")}</span><input maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} /></label>
          <label className="field full"><span>{t("adm.annBody")}</span><textarea rows={4} maxLength={4000} value={body} onChange={(e) => setBody(e.target.value)} /></label>
          <div className="full actions"><button className="btn" type="button" onClick={send}>{t("adm.send")}</button><Status msg={msg} /></div>
        </div>
      </section>
      <section className="panel">
        <h2>{t("adm.annsT")}</h2>
        {anns.length === 0 && <p className="muted" style={{ margin: 0 }}>{t("adm.none")}</p>}
        {anns.map((a) => (
          <div className="row" key={a.id}>
            <div><strong>{a.title}</strong><div className="muted">{fmtStamp(a.created_at, lang)}</div></div>
            <ConfirmButton label={t("adm.delete")} confirmLabel={t("adm.confirm")} className="btn btn-danger btn-sm"
              onConfirm={async () => { await supabase.from("announcements").delete().eq("id", a.id); load(); }} />
          </div>
        ))}
      </section>
    </>
  );
}

// ================================================================== page
function AdminInner() {
  const { t } = useI18n();
  const { profile, notifications, markKindsRead } = useAuth();
  const [params, setParams] = useSearchParams();
  const tab = (TABS.includes(params.get("tab") as Tab) ? params.get("tab") : "overview") as Tab;
  const newReports = notifications.filter((n) => !n.read_at && n.kind === "chat_report").length;
  useEffect(() => { if (tab === "chats") markKindsRead(["chat_report"]); }, [tab, markKindsRead]);

  if (!profile) return <div className="wrap join"><p className="muted">{t("loading")}</p></div>;
  if (!profile.is_admin) return <div className="wrap join"><Empty title="404" text={t("page404")} action={<Link className="btn" to="/">{t("home")}</Link>} /></div>;

  const go = (k: Tab) => setParams({ tab: k });
  return (
    <div className="wrap admin-page">
      <h1 className="page-title">{t("adm.title")}</h1>
      <p className="muted">{t("adm.lead")}</p>
      <nav className="subtabs">
        {TABS.map((k) => (
          <button key={k} type="button" aria-selected={tab === k} onClick={() => go(k)}>
            {t(`adm.tab.${k}`)}{k === "chats" && newReports > 0 && <span className="badge">{newReports}</span>}
          </button>
        ))}
      </nav>
      <div className="panel">
        {tab === "overview" && <Overview go={go} />}
        {tab === "accounts" && <Accounts />}
        {tab === "bookings" && <Bookings />}
        {tab === "jobs" && <Jobs />}
        {tab === "chats" && <Chats />}
        {tab === "reviews" && <Reviews />}
        {tab === "news" && <News />}
        {tab === "blog" && <BlogAdmin />}
      </div>
    </div>
  );
}

export default function Admin() {
  return <RequireLogin><AdminInner /></RequireLogin>;
}
