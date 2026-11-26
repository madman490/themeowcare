import { useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { avatarColor, fmtDay, lek, lowestPrice, priceOf } from "../lib/format";
import { useI18n } from "../lib/i18n";
import { photoUrl } from "../lib/supabase";
import type { AppNotification, BookingStatus, Lang, Rating, Service, Sitter } from "../lib/types";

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
    title: d.title ?? "",
  });
}

export function notificationLink(n: AppNotification): string {
  if (n.kind === "booking_new" || n.kind === "booking_cancelled") return "/dashboard?tab=bookings";
  if (n.kind === "announcement") return "/dashboard?tab=news";
  if (n.kind === "sitter_verified") return "/dashboard?tab=profile";
  return "/bookings";
}
