import { useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { addDays, avatarColor, locale, fmtClock, fmtDay, lek, lowestGroomPrice, lowestPrice, priceOf, SERVICES, todayISO } from "../lib/format";
import { useI18n } from "../lib/i18n";
import { errorMessage, photoUrl, profilePhotoUrl, supabase } from "../lib/supabase";
import type { AppNotification, ApplicationStatus, Booking, BookingStatus, ClientPublic, GroomLocation, GroomService, JobRequest, JobStatus, Lang, Rating, Service, Sitter } from "../lib/types";

/** A round photo or initial. `client`: the photo is a client profile photo (another bucket than sitter photos). */
export function Avatar({ sitter, large, client }: { sitter: Pick<Sitter, "id" | "display_name" | "photo_path">; large?: boolean; client?: boolean }) {
  const url = client ? profilePhotoUrl(sitter.photo_path) : photoUrl(sitter.photo_path);
  return (
    <div className={"avatar" + (large ? " lg" : "")} style={{ background: avatarColor(sitter.id) }} aria-hidden="true">
      {url ? <img src={url} alt="" /> : (sitter.display_name.trim()[0] || "?").toUpperCase()}
    </div>
  );
}

export function Stars({ rating }: { rating?: Rating }) {
  const { t } = useI18n();
  if (!rating || !rating.count) return <span className="stars"><span>{t("noReviews")}</span></span>;
  const full = Math.round(rating.average);
  return (
    <span className="stars" aria-label={`${rating.average} / 5`}>
      {"★".repeat(full) + "☆".repeat(5 - full)}{" "}
      <span>{Number(rating.average).toFixed(1)} · {rating.count} {rating.count === 1 ? t("review1") : t("reviewN")}</span>
    </span>
  );
}

export function StatusPill({ status }: { status: BookingStatus }) {
  const { t } = useI18n();
  const cls = status === "pending" ? "new" : status === "completed" ? "done" : status;
  return <span className={`status-pill st-${cls}`}>{t(`st.${status}`)}</span>;
}

export function Verified({ long }: { long?: boolean }) {
  const { t } = useI18n();
  return <span className="verified">{t(long ? "verified.long" : "verified")}</span>;
}

export function SitterCard({ sitter, rating, service, photos }: { sitter: Sitter; rating?: Rating; service?: Service | ""; photos?: number }) {
  const { t } = useI18n();
  const sitLowest = sitter.offers_sitting ? lowestPrice(sitter) : null;
  const groomLowest = lowestGroomPrice(sitter);
  // the "from" price follows the chosen filter; with none, sitting first (per visit), else grooming (per service)
  const unit: Service | "visit" = service || (sitLowest != null ? "visit" : "grooming");
  const price = unit === "grooming" ? groomLowest : unit === "visit" ? sitLowest : priceOf(sitter, unit);
  const offered = sitter.offers_sitting ? SERVICES.filter((k) => priceOf(sitter, k) != null) : [];
  return (
    <Link to={`/sitter/${sitter.id}`} className="sitter sitter-link">
      <div className="sitter-head">
        <Avatar sitter={sitter} />
        <div style={{ minWidth: 0 }}>
          <div className="sitter-name">{sitter.display_name}</div>
          <div className="sitter-loc">{sitter.city}{sitter.areas ? ` · ${sitter.areas}` : ""}</div>
        </div>
      </div>
      {sitter.verified && <div><Verified /></div>}
      {sitter.tagline && <p className="tagline">{sitter.tagline}</p>}
      <Stars rating={rating} />
      <div className="chips">
        {offered.map((k) => <span key={k} className="chip">{t(`svcShort.${k}`)}</span>)}
        {sitter.offers_sitting && sitter.price_meds != null && <span className="chip">{t("svcShort.meds")}</span>}
        {groomLowest != null && <span className="chip skill">{t("svcShort.grooming")}</span>}
        {!!photos && <span className="chip">📷 {t("gal.count", { n: photos })}</span>}
      </div>
      <div className="from">
        <span className="muted">{t("from")}</span>
        <span>
          <strong>{price != null ? lek(price) : "—"}</strong>{" "}
          <span className="muted">{unit === "visit" ? t("perVisit") : t(`unit.${unit}`)}</span>
        </span>
      </div>
    </Link>
  );
}

/** The safety points people read before contacting each other outside The Meowcare. */
export function ContactWarning({ compact, line = "cw.short" }: { compact?: boolean; line?: "cw.short" | "cw.bookings" }) {
  const { t } = useI18n();
  return (
    <div className="contact-warning" role="note">
      <strong>⚠️ {t("cw.title")}</strong>
      {/* the responsibility notice comes first, for clients and sitters alike (see the terms, section 11) */}
      <span className="contact-warning-lead">{t("cw.liability")}</span>
      {compact ? <span>{t(line)}</span> : (
        <ul>{(["cw.1", "cw.2", "cw.3", "cw.4"] as const).map((k) => <li key={k}>{t(k)}</li>)}</ul>
      )}
    </div>
  );
}

/**
 * A phone / WhatsApp number behind one click: the person first reads the safety warning,
 * then sees the number and can open WhatsApp.
 */
export function ContactReveal({ phone, label }: { phone: string; label: string }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  if (!open) return <button className="btn btn-ghost btn-sm" type="button" onClick={() => setOpen(true)}>📞 {label}</button>;
  return (
    <div className="contact-reveal">
      <ContactWarning />
      <div className="actions">
        <a className="btn btn-sm" href={`https://wa.me/${phone}`} target="_blank" rel="noopener">{t("cw.openWa")}</a>
        <a className="btn btn-ghost btn-sm" href={`tel:+${phone}`}>+{phone}</a>
        <button className="linkbtn plain" type="button" onClick={() => setOpen(false)}>{t("cw.hide")}</button>
      </div>
    </div>
  );
}

/**
 * Completing an accepted booking takes both sides: each marks it as done from the last day on.
 * If only one side did, it completes by itself 3 days after the end date, unless the client
 * reported a problem. `side` is who is looking; `other` is the other person's name.
 */
export function CompletionPanel({ b, side, other, onChange }: {
  b: Booking; side: "client" | "sitter"; other: string; onChange: () => void;
}) {
  const { t, lang } = useI18n();
  const [reporting, setReporting] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  if (b.status !== "accepted") return null;

  const mine = side === "sitter" ? b.sitter_done_at : b.client_done_at;
  const theirs = side === "sitter" ? b.client_done_at : b.sitter_done_at;
  const ended = b.end_date <= todayISO();
  const autoOn = fmtDay(addDays(b.end_date, 3), lang);

  async function markDone() {
    const { error: e } = await supabase.rpc("mark_booking_done", { p_booking: b.id });
    if (e) return setError(errorMessage(e));
    onChange();
  }
  async function report() {
    const { error: e } = await supabase.rpc("report_booking_problem", { p_booking: b.id, p_reason: reason });
    if (e) return setError(errorMessage(e));
    setReporting(false);
    onChange();
  }

  return (
    <div className="completion">
      {b.problem_at && <div className="notice" style={{ margin: 0 }}>{t("done.problemSent", { reason: b.problem_reason ?? "" })}</div>}
      {!ended && <span className="muted">{t("done.notYet", { date: fmtDay(b.end_date, lang) })}</span>}
      {ended && theirs && !mine && <strong>{t(side === "client" ? "done.other.client" : "done.other.sitter", { name: other })}</strong>}
      {ended && mine && !theirs && (
        <span className="muted">
          {t("done.waiting", { name: other })}{!b.problem_at && <> {t("done.auto", { name: other, date: autoOn })}</>}
        </span>
      )}
      {ended && !mine && (
        <div className="actions">
          <ConfirmButton label={`✓ ${t("done.mark")}`} confirmLabel={t("done.confirm")} className="btn btn-sm" onConfirm={markDone} />
          {side === "client" && !b.problem_at && !reporting && (
            <button className="btn btn-ghost btn-sm" type="button" onClick={() => setReporting(true)}>{t("done.problem")}</button>
          )}
        </div>
      )}
      {reporting && (
        <div className="suspend-form">
          <input maxLength={1000} placeholder={t("done.problemPh")} value={reason} onChange={(e) => setReason(e.target.value)} />
          <button className="btn btn-danger btn-sm" type="button" disabled={!reason.trim()} onClick={report}>{t("done.problemSend")}</button>
          <button className="btn btn-ghost btn-sm" type="button" onClick={() => setReporting(false)}>{t("chat.cancel")}</button>
        </div>
      )}
      {error && <span className="warn">{error}</span>}
    </div>
  );
}

/** A client as sitters see them: photo and first name, linking to their profile. */
export function ClientBadge({ id, name, client }: { id: string; name: string; client?: ClientPublic }) {
  const shown = client?.first_name || name || "—";
  return (
    <Link to={`/client/${id}`} className="sitter-head sitter-link client-badge">
      <Avatar sitter={{ id, display_name: shown, photo_path: client?.photo_path ?? null }} client />
      <div style={{ minWidth: 0 }}>
        <strong className="sitter-name">{name || shown}</strong>
        {client?.city && <div className="sitter-loc">{client.city}{client.area ? ` · ${client.area}` : ""}</div>}
      </div>
    </Link>
  );
}

/** A button that asks for a second click before doing something destructive. */
export function ConfirmButton({ label, confirmLabel, className, onConfirm }: {
  label: string; confirmLabel: string; className: string; onConfirm: () => Promise<unknown> | void;
}) {
  const [armed, setArmed] = useState(false);
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      className={className}
      disabled={busy}
      onClick={async () => {
        if (!armed) return setArmed(true);
        setBusy(true);
        try { await onConfirm(); } finally { setBusy(false); setArmed(false); }
      }}
    >
      {armed ? confirmLabel : label}
    </button>
  );
}

export function Empty({ title, text, action }: { title: string; text: string; action?: ReactNode }) {
  return (
    <div className="empty">
      <h3>{title}</h3>
      <p className="muted" style={{ margin: 0 }}>{text}</p>
      {action}
    </div>
  );
}

export function Status({ msg }: { msg: { ok: boolean; text: string } | null }) {
  if (!msg) return <span className="status" role="status" />;
  return <span className={"status " + (msg.ok ? "ok" : "err")} role="status">{msg.text}</span>;
}

/** Notification text, rendered in the viewer's language from the stored kind + data. */
export function notificationText(n: AppNotification, t: ReturnType<typeof useI18n>["t"], lang: Lang): string {
  const d = n.data as Record<string, string>;
  const dates = d.start_date && d.end_date
    ? d.start_date === d.end_date ? fmtDay(d.start_date, lang) : `${fmtDay(d.start_date, lang)} → ${fmtDay(d.end_date, lang)}`
    : "";
  return t(`n.${n.kind}`, {
    client: d.client_name ?? "",
    sitter: d.sitter_name ?? "",
    service: d.service ? t(`svc.${d.service as Service}`) : "",
    dates,
    title: d.title ?? d.reason ?? "",
    sender: d.sender_name ?? "",
    name: d.name ?? "",
    when: d.at ? new Date(d.at).toLocaleString(locale(lang), { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Tirane" }) : "",
  });
}

export function JobPill({ status }: { status: JobStatus }) {
  const { t } = useI18n();
  const cls = status === "open" ? "new" : status === "filled" ? "accepted" : "cancelled";
  return <span className={`status-pill st-${cls}`}>{t(`jst.${status}`)}</span>;
}

/** `forClient`: the client's view of someone else's application, so "Chosen" instead of "You were chosen". */
export function ApplicationPill({ status, forClient }: { status: ApplicationStatus; forClient?: boolean }) {
  const { t } = useI18n();
  const cls = status === "pending" ? "new" : status;
  return <span className={`status-pill st-${cls}`}>{t(forClient && status === "accepted" ? "ast.chosen" : `ast.${status}`)}</span>;
}

type WhenItem = {
  service: Service; start_date: string; end_date: string; appointment_time: string | null;
  grooming_services: GroomService[]; location?: GroomLocation | null; location_pref?: GroomLocation | "either";
};

/** The "when" rows of a booking or job request: a date range for sitting; date, time, services and place for grooming. */
export function WhenRows({ item }: { item: WhenItem }) {
  const { t, lang } = useI18n();
  if (item.service !== "grooming") {
    return <><dt>{t("trips.dates")}</dt><dd>{fmtDay(item.start_date, lang)} → {fmtDay(item.end_date, lang)}</dd></>;
  }
  const where = item.location ?? (item.location_pref && item.location_pref !== "either" ? item.location_pref : null);
  return (
    <>
      <dt>{t("book.date")}</dt><dd>{fmtDay(item.start_date, lang)}{item.appointment_time ? `, ${fmtClock(item.appointment_time)}` : ""}</dd>
      <dt>{t("req.groomServices")}</dt><dd>{item.grooming_services.map((k) => t(`gs.${k}`)).join(", ") || "—"}</dd>
      <dt>{t("req.where")}</dt>
      <dd>{where ? t(`loc.${where}`) : item.location_pref === "either" ? t("loc.either") : t("req.whereAgree")}</dd>
    </>
  );
}

/** The facts of a job request as a definition list (service, dates, cats, ...). */
export function JobFacts({ job, children }: { job: JobRequest; children?: ReactNode }) {
  const { t } = useI18n();
  return (
    <dl>
      <dt>{t("book.service")}</dt><dd>{t(`svc.${job.service}`)}</dd>
      <WhenRows item={job} />
      <dt>{t("f.city")}</dt><dd>{job.city}{job.area ? ` · ${job.area}` : ""}</dd>
      <dt>{t("book.cats")}</dt><dd>{job.cats}</dd>
      {job.service !== "night" && job.service !== "grooming" && <><dt>{t("book.visits")}</dt><dd>{job.visits_per_day}</dd></>}
      {job.medication && <><dt>{t("req.meds")}</dt><dd>{t("yes")}</dd></>}
      {job.budget != null && <><dt>{t("reqs.budget")}</dt><dd>{lek(job.budget)}</dd></>}
      {job.notes && <><dt>{t("req.notes")}</dt><dd>{job.notes}</dd></>}
      {children}
    </dl>
  );
}

export function notificationLink(n: AppNotification): string {
  if (n.kind === "message_new" || n.kind === "chat_report") return `/messages/${(n.data as Record<string, string>).conversation_id}`;
  if (n.kind.startsWith("account_")) return "/account";
  if (n.kind === "booking_problem") return "/admin?tab=bookings";
  if (n.kind.startsWith("admin_")) return "/admin?tab=accounts";
  if (n.kind.startsWith("application_")) return "/dashboard";
  if (n.kind === "welcome_client") return "/profile";
  if (n.kind === "job_application") return "/my?tab=requests";
  if (n.kind === "job_declined") return "/my?tab=jobs";
  if (n.kind === "booking_new" || n.kind === "booking_cancelled" || n.kind === "job_hired") return "/my?tab=bookings";
  if (n.kind === "announcement") return "/dashboard?tab=news";
  if (n.kind === "sitter_verified") return "/dashboard?tab=profile";
  return "/my?tab=bookings";
}
