import { useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { avatarColor, fmtDay, lek, lowestPrice, priceOf } from "../lib/format";
import { useI18n } from "../lib/i18n";
import { photoUrl } from "../lib/supabase";
import type { AppNotification, ApplicationStatus, BookingStatus, JobRequest, JobStatus, Lang, Rating, Service, Sitter } from "../lib/types";

export function Avatar({ sitter, large }: { sitter: Pick<Sitter, "id" | "display_name" | "photo_path">; large?: boolean }) {
  const url = photoUrl(sitter.photo_path);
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

export function SitterCard({ sitter, rating, service }: { sitter: Sitter; rating?: Rating; service?: Service | "" }) {
  const { t } = useI18n();
  const price = service ? priceOf(sitter, service) : lowestPrice(sitter);
  const offered = (["short", "long", "night"] as Service[]).filter((k) => priceOf(sitter, k) != null);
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
        {sitter.price_meds != null && <span className="chip">{t("svcShort.meds")}</span>}
      </div>
      <div className="from">
        <span className="muted">{t("from")}</span>
        <span>
          <strong>{price != null ? lek(price) : "—"}</strong>{" "}
          <span className="muted">{service ? t(`unit.${service}`) : t("perVisit")}</span>
        </span>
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

/** The facts of a job request as a definition list (service, dates, cats, ...). */
export function JobFacts({ job, children }: { job: JobRequest; children?: ReactNode }) {
  const { t, lang } = useI18n();
  return (
    <dl>
      <dt>{t("book.service")}</dt><dd>{t(`svc.${job.service}`)}</dd>
      <dt>{t("trips.dates")}</dt><dd>{fmtDay(job.start_date, lang)} → {fmtDay(job.end_date, lang)}</dd>
      <dt>{t("f.city")}</dt><dd>{job.city}{job.area ? ` · ${job.area}` : ""}</dd>
      <dt>{t("book.cats")}</dt><dd>{job.cats}</dd>
      {job.service !== "night" && <><dt>{t("book.visits")}</dt><dd>{job.visits_per_day}</dd></>}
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
  if (n.kind === "job_application") return "/my?tab=requests";
  if (n.kind === "job_declined") return "/my?tab=jobs";
  if (n.kind === "booking_new" || n.kind === "booking_cancelled" || n.kind === "job_hired") return "/my?tab=bookings";
  if (n.kind === "announcement") return "/dashboard?tab=news";
  if (n.kind === "sitter_verified") return "/dashboard?tab=profile";
  return "/my?tab=bookings";
}
