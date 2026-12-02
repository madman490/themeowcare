import { useCallback, useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useAuth } from "../lib/auth";
import { fmtStamp, todayISO } from "../lib/format";
import { useI18n } from "../lib/i18n";
import { DOCS_BUCKET, errorMessage, supabase } from "../lib/supabase";
import type { ProviderApplication } from "../lib/types";
import { Status } from "../components/ui";
import RequireLogin from "../components/RequireLogin";
import { GalleryEditor } from "../components/Gallery";
import { SitterForm } from "./Dashboard";

type Msg = { ok: boolean; text: string } | null;
type QKey = "experience" | "not_eating" | "medication" | "escape" | "grooming_stress";
const STEPS = [1, 2, 3, 4, 5, 6] as const;
const MIN_ANSWER = 40;
const MAX_DOC = 10 * 1024 * 1024;

const blank = (id: string): ProviderApplication => ({
  id, date_of_birth: null, answers: {}, id_front_path: null, id_back_path: null, selfie_path: null, record_path: null,
  cert_paths: [], interview_slots: [], interview_mode: null, agreed_conduct: false, agreed_truth: false, agreed_checks: false,
  submitted_at: null, interview_at: null, updated_at: "",
});

/** yyyy-mm-dd of the latest birthday that makes someone 18 today */
const eighteenYearsAgo = () => { const d = new Date(); d.setFullYear(d.getFullYear() - 18); return d.toISOString().slice(0, 10); };
const toLocalInput = (iso: string) => { const d = new Date(iso); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16); };

// ------------------------------------------------------------------ one document upload (private bucket)
function DocUpload({ label, hint, path, kind, uid, disabled, onChange }: {
  label: string; hint?: string; path: string | null; kind: string; uid: string; disabled: boolean; onChange: (path: string | null) => void;
}) {
  const { t } = useI18n();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  async function upload(f: File) {
    setErr("");
    if (!/^(image\/(jpeg|png|webp)|application\/pdf)$/.test(f.type) || f.size > MAX_DOC) return setErr(t("app.fileHint"));
    setBusy(true);
    const ext = f.type === "application/pdf" ? "pdf" : f.type.split("/")[1].replace("jpeg", "jpg");
    const p = `${uid}/${kind}-${crypto.randomUUID()}.${ext}`;
    const { error } = await supabase.storage.from(DOCS_BUCKET).upload(p, f, { contentType: f.type });
    setBusy(false);
    if (error) return setErr(errorMessage(error));
    if (path) supabase.storage.from(DOCS_BUCKET).remove([path]);
    onChange(p);
  }
  async function view() {
    if (!path) return;
    const { data } = await supabase.storage.from(DOCS_BUCKET).createSignedUrl(path, 120);
    if (data?.signedUrl) window.open(data.signedUrl, "_blank", "noopener");
  }

  return (
    <div className="doc-row">
      <div>
        <strong>{label}</strong>
        {hint && <div className="muted adm-meta">{hint}</div>}
        {err && <div className="warn">{err}</div>}
      </div>
      <div className="actions">
        {path && <span className="doc-ok">{t("app.uploaded")}</span>}
        {path && <button className="btn btn-ghost btn-sm" type="button" onClick={view}>{t("app.view")}</button>}
        {!disabled && (
          <label className="btn btn-sm">
            {busy ? t("saving") : path ? t("app.replace") : t("app.upload")}
            <input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" hidden
              onChange={(e) => { const f = e.target.files?.[0]; if (f) upload(f); e.target.value = ""; }} />
          </label>
        )}
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ the application
function ApplyInner() {
  const { t, lang } = useI18n();
  const { userId, mySitter, sitterReady, refreshSitter } = useAuth();
  const [params, setParams] = useSearchParams();
  const [app, setApp] = useState<ProviderApplication | null>(null);
  const [photos, setPhotos] = useState(0);
  // the three time boxes keep their own place; the saved list just skips empty ones
  const [slots, setSlots] = useState<string[]>(["", "", ""]);
  const [msg, setMsg] = useState<Msg>(null);
  const [busy, setBusy] = useState(false);
  const step = Math.min(6, Math.max(1, Number(params.get("step")) || 1));
  const go = (n: number) => { setMsg(null); setParams({ step: String(n) }); window.scrollTo(0, 0); };

  const load = useCallback(async () => {
    if (!userId) return;
    const [a, p] = await Promise.all([
      supabase.from("provider_applications").select("*").eq("id", userId).maybeSingle(),
      supabase.from("provider_photos").select("id", { count: "exact", head: true }).eq("sitter_id", userId),
    ]);
    const loaded = (a.data as ProviderApplication) ?? blank(userId);
    setApp(loaded);
    setSlots([0, 1, 2].map((i) => (loaded.interview_slots[i] ? toLocalInput(loaded.interview_slots[i]) : "")));
    setPhotos(p.count ?? 0);
  }, [userId]);
  useEffect(() => { load(); }, [load, mySitter?.id]);

  if (!sitterReady || !userId || !app) return <div className="wrap join"><p className="muted">{t("loading")}</p></div>;

  const status = mySitter?.approval_status ?? "draft";
  const editable = status === "draft" || status === "rejected";
  const questions: QKey[] = ["experience", "not_eating", "medication", "escape", ...(mySitter?.offers_grooming ? ["grooming_stress" as QKey] : [])];
  const set = (patch: Partial<ProviderApplication>) => setApp((o) => (o ? { ...o, ...patch } : o));

  async function save(patch?: Partial<ProviderApplication>, next?: number) {
    if (!editable || !app) { if (next) go(next); return; }
    const row = { ...app, ...patch };
    setBusy(true); setMsg(null);
    const { error } = await supabase.from("provider_applications").upsert({
      id: userId, date_of_birth: row.date_of_birth, answers: row.answers, id_front_path: row.id_front_path, id_back_path: row.id_back_path,
      selfie_path: row.selfie_path, record_path: row.record_path, cert_paths: row.cert_paths, interview_slots: row.interview_slots,
      interview_mode: row.interview_mode, agreed_conduct: row.agreed_conduct, agreed_truth: row.agreed_truth, agreed_checks: row.agreed_checks,
    });
    setBusy(false);
    if (error) return setMsg({ ok: false, text: errorMessage(error) });
    if (next) go(next); else setMsg({ ok: true, text: t("app.saved") });
  }

  // what's still missing before it can be submitted (the database checks the same)
  const missing: [string, number][] = [];
  if (!mySitter) missing.push([t("app.step1"), 1]);
  if (!app.date_of_birth || app.date_of_birth > eighteenYearsAgo()) missing.push([t("app.dob"), 2]);
  if (!app.id_front_path) missing.push([t("app.idFront"), 2]);
  if (!app.selfie_path) missing.push([t("app.selfie"), 2]);
  if (!app.record_path) missing.push([t("app.record"), 2]);
  if (questions.some((k) => (app.answers[k] ?? "").trim().length < MIN_ANSWER)) missing.push([t("app.step3"), 3]);
  if (photos < 3) missing.push([t("app.photosNeed", { n: photos }), 4]);
  if (!app.interview_slots.some((s) => new Date(s) > new Date()) || !app.interview_mode) missing.push([t("app.step5"), 5]);
  if (!(app.agreed_conduct && app.agreed_truth && app.agreed_checks)) missing.push([t("app.step6"), 6]);

  async function submit() {
    setBusy(true); setMsg(null);
    await save();
    const { error } = await supabase.rpc("submit_application");
    setBusy(false);
    if (error) return setMsg({ ok: false, text: errorMessage(error) });
    await refreshSitter();
    load();
  }

  const statusLine = {
    draft: t("app.status.draft"),
    pending: t("app.status.pending", { date: app.submitted_at ? fmtStamp(app.submitted_at, lang) : "" }),
    interview: t("app.status.interview", {
      when: app.interview_at ? new Date(app.interview_at).toLocaleString(lang === "sq" ? "sq-AL" : "en-GB", { dateStyle: "medium", timeStyle: "short" }) : "",
      mode: app.interview_mode ? t(`app.mode.${app.interview_mode}`) : "",
    }),
    approved: t("app.status.approved"),
    rejected: t("app.status.rejected"),
  }[status];

  return (
    <div className="wrap join apply">
      <h1 className="page-title">{t("app.title")}</h1>
      <p className="muted">{t("app.lead")}</p>
      <div className={"notice apply-status st-" + status}>
        {statusLine}
        {status === "rejected" && mySitter?.approval_note && <div>{t("appr.reason")} {mySitter.approval_note}</div>}
      </div>

      <ol className="apply-steps">
        {STEPS.map((n) => (
          <li key={n}>
            <button type="button" className={n === step ? "on" : ""} onClick={() => go(n)}>
              <span className="num">{n}</span>{t(`app.step${n}`)}
            </button>
          </li>
        ))}
      </ol>

      {!editable && step !== 4 && <p className="muted">{t("app.locked")}</p>}

      <div className="panel apply-body">
        {step === 1 && (
          // the provider profile; creating it the first time makes the draft
          <SitterForm key={mySitter?.id ?? "new"} existing={mySitter} onSaved={async () => { await refreshSitter(); go(2); }} />
        )}

        {step === 2 && <>
          <p className="muted" style={{ margin: 0 }}>{t("app.docsPrivate")}</p>
          <label className="field" style={{ maxWidth: 260 }}><span>{t("app.dob")}</span>
            <input type="date" max={eighteenYearsAgo()} disabled={!editable} value={app.date_of_birth ?? ""} onChange={(e) => set({ date_of_birth: e.target.value || null })} />
            {app.date_of_birth && app.date_of_birth > eighteenYearsAgo() && <small className="warn">{t("app.under18")}</small>}
          </label>
          <DocUpload label={t("app.idFront")} kind="id-front" uid={userId} disabled={!editable} path={app.id_front_path} onChange={(p) => save({ id_front_path: p }).then(() => set({ id_front_path: p }))} />
          <DocUpload label={t("app.idBack")} kind="id-back" uid={userId} disabled={!editable} path={app.id_back_path} onChange={(p) => save({ id_back_path: p }).then(() => set({ id_back_path: p }))} />
          <DocUpload label={t("app.selfie")} hint={t("app.selfieHint")} kind="selfie" uid={userId} disabled={!editable} path={app.selfie_path} onChange={(p) => save({ selfie_path: p }).then(() => set({ selfie_path: p }))} />
          <DocUpload label={t("app.record")} hint={t("app.recordHint")} kind="record" uid={userId} disabled={!editable} path={app.record_path} onChange={(p) => save({ record_path: p }).then(() => set({ record_path: p }))} />
          <small className="muted">{t("app.fileHint")}</small>
        </>}

        {step === 3 && <>
          {questions.map((k) => {
            const v = app.answers[k] ?? "";
            return (
              <label className="field" key={k}><span>{t(`app.q.${k}`)}</span>
                <textarea rows={4} maxLength={2000} disabled={!editable} value={v} onChange={(e) => set({ answers: { ...app.answers, [k]: e.target.value } })} />
                <small className={v.trim().length >= MIN_ANSWER ? "muted" : "warn"}>{t("app.minChars", { n: Math.min(v.trim().length, MIN_ANSWER) })}</small>
              </label>
            );
          })}
          <div className="field"><span>{t("app.certs")}</span>
            <small className="muted">{t("app.certsHint")}</small>
            {app.cert_paths.map((p, i) => (
              <DocUpload key={p} label={`${t("app.certs").split(" (")[0]} ${i + 1}`} kind="cert" uid={userId} disabled={!editable} path={p}
                onChange={(np) => { const list = app.cert_paths.map((x) => (x === p ? np : x)).filter((x): x is string => !!x); save({ cert_paths: list }).then(() => set({ cert_paths: list })); }} />
            ))}
            {editable && app.cert_paths.length < 5 && (
              <DocUpload label="+" kind="cert" uid={userId} disabled={false} path={null}
                onChange={(np) => { if (!np) return; const list = [...app.cert_paths, np]; save({ cert_paths: list }).then(() => set({ cert_paths: list })); }} />
            )}
          </div>
        </>}

        {step === 4 && <>
          <p className={photos >= 3 ? "muted" : "warn"} style={{ margin: 0 }}>{t("app.photosNeed", { n: photos })}</p>
          {/* the same gallery as on My Profile; its count is re-read when you leave the step */}
          <GalleryEditor sitterId={userId} onCount={setPhotos} />
        </>}

        {step === 5 && <>
          <p className="muted" style={{ margin: 0 }}>{t("app.interviewLead")}</p>
          {[0, 1, 2].map((i) => (
            <label className="field" key={i} style={{ maxWidth: 300 }}><span>{t("app.slot", { n: i + 1 })}</span>
              <input type="datetime-local" disabled={!editable} min={`${todayISO()}T08:00`}
                value={slots[i]}
                onChange={(e) => {
                  const next = slots.map((v, j) => (j === i ? e.target.value : v));
                  setSlots(next);
                  set({ interview_slots: next.filter(Boolean).map((v) => new Date(v).toISOString()) });
                }} />
            </label>
          ))}
          <fieldset><legend>{t("app.mode")}</legend>
            <div className="checks">
              {(["in_person", "video"] as const).map((m) => (
                <label className="check" key={m}><input type="radio" name="mode" disabled={!editable} checked={app.interview_mode === m} onChange={() => set({ interview_mode: m })} /> <span>{t(`app.mode.${m}`)}</span></label>
              ))}
            </div>
          </fieldset>
        </>}

        {step === 6 && <>
          <div className="note">
            <strong>{t("app.conductT")}</strong>
            <ul>{([1, 2, 3, 4, 5, 6] as const).map((n) => <li key={n}>{t(`app.conduct${n}`)}</li>)}</ul>
          </div>
          <label className="check"><input type="checkbox" disabled={!editable} checked={app.agreed_conduct} onChange={(e) => set({ agreed_conduct: e.target.checked })} /> <span>{t("app.agreeConduct")}</span></label>
          <label className="check"><input type="checkbox" disabled={!editable} checked={app.agreed_truth} onChange={(e) => set({ agreed_truth: e.target.checked })} /> <span>{t("app.agreeTruth")}</span></label>
          <label className="check"><input type="checkbox" disabled={!editable} checked={app.agreed_checks} onChange={(e) => set({ agreed_checks: e.target.checked })} /> <span>{t("app.agreeChecks")}</span></label>
          {editable && missing.length > 0 && (
            <div className="notice"><strong>{t("app.missing")}</strong>
              <ul>{missing.map(([label, n]) => <li key={label}><button type="button" className="linkbtn plain" onClick={() => go(n)}>{label}</button></li>)}</ul>
            </div>
          )}
          {editable && <button className="btn" type="button" disabled={busy || missing.length > 0} onClick={submit}>{busy ? t("saving") : t("app.submit")}</button>}
        </>}

        {step !== 1 && (
          <div className="actions apply-nav">
            {step > 1 && <button className="btn btn-ghost btn-sm" type="button" onClick={() => go(step - 1)}>{t("app.back")}</button>}
            {step < 6 && <button className="btn btn-sm" type="button" disabled={busy} onClick={() => (step === 4 ? load().then(() => go(5)) : save(undefined, step + 1))}>{t("app.next")}</button>}
            {step === 6 && editable && <button className="btn btn-ghost btn-sm" type="button" disabled={busy} onClick={() => save()}>{t("gal.save")}</button>}
            <Status msg={msg} />
          </div>
        )}
      </div>
      <p className="muted" style={{ marginTop: 16 }}><Link to="/dashboard">{t("nav.sitterProfile")}</Link></p>
    </div>
  );
}

export default function Apply() {
  return <RequireLogin><ApplyInner /></RequireLogin>;
}
