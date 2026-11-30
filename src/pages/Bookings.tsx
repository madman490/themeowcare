import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../lib/auth";
import { lek } from "../lib/format";
import { useI18n } from "../lib/i18n";
import { BOOKING_COLUMNS, errorMessage, sitterContacts, supabase } from "../lib/supabase";
import type { Booking, Review, Sitter } from "../lib/types";
import { Avatar, CompletionPanel, ConfirmButton, ContactReveal, ContactWarning, Empty, Status, StatusPill, WhenRows } from "../components/ui";

type Row = Booking & { sitter: Pick<Sitter, "id" | "display_name" | "whatsapp" | "photo_path"> | null };

function ReviewForm({ booking, existing, onSaved }: { booking: Row; existing?: Review; onSaved: () => void }) {
  const { t } = useI18n();
  const { userId } = useAuth();
  const [stars, setStars] = useState(existing?.stars ?? 0);
  const [body, setBody] = useState(existing?.body ?? "");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function save() {
    if (!stars) return setMsg({ ok: false, text: t("rev.pick") });
    setBusy(true);
    const { error } = existing
      ? await supabase.from("reviews").update({ stars, body: body.trim() }).eq("booking_id", booking.id)
      : await supabase.from("reviews").insert({ booking_id: booking.id, client_id: userId, stars, body: body.trim() });
    setBusy(false);
    if (error) return setMsg({ ok: false, text: errorMessage(error) });
    setMsg({ ok: true, text: t("rev.saved") });
    onSaved();
  }

  return (
    <div className="book">
      <strong className="full">{existing ? t("rev.yours") : t("rev.add")}</strong>
      <div className="star-pick full">
        {[1, 2, 3, 4, 5].map((i) => (
          <button key={i} type="button" className={i <= stars ? "on" : ""} aria-label={`${i} / 5`} onClick={() => setStars(i)}>★</button>
        ))}
      </div>
      <label className="field full">
        <textarea rows={3} maxLength={1000} placeholder={t("rev.text")} value={body} onChange={(e) => setBody(e.target.value)} />
      </label>
      <div className="full actions">
        <button className="btn btn-sm" type="button" disabled={busy} onClick={save}>{t("rev.save")}</button>
        <Status msg={msg} />
      </div>
    </div>
  );
}

/** `extra`: shown under a sitter's own bookings, so it has a small heading and disappears when empty. */
function BookingsInner({ extra }: { extra?: boolean }) {
  const { t } = useI18n();
  const { userId, notifications, markKindsRead } = useAuth();
  const [rows, setRows] = useState<Row[] | null>(null);
  useEffect(() => { markKindsRead(["booking_accepted", "booking_declined", "booking_completed", "booking_done_by_sitter"]); }, [markKindsRead]);
  const [reviews, setReviews] = useState<Map<string, Review>>(new Map());
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    if (!userId) return;
    const [b, r] = await Promise.all([
      supabase.from("bookings").select(`${BOOKING_COLUMNS}, sitter:sitters(id, display_name, photo_path)`).eq("client_id", userId).order("created_at", { ascending: false }),
      supabase.from("reviews").select("*").eq("client_id", userId),
    ]);
    if (b.error) setError(errorMessage(b.error));
    const list = (b.data as unknown as Row[]) ?? [];
    // sitters' WhatsApp numbers: the database only gives them for accepted bookings
    const contacts = await sitterContacts([...new Set(list.filter((x) => x.status === "accepted").map((x) => x.sitter_id))]);
    setRows(list.map((x) => (x.sitter ? { ...x, sitter: { ...x.sitter, whatsapp: contacts.get(x.sitter_id) } } : x)));
    setReviews(new Map(((r.data as Review[]) ?? []).map((x) => [x.booking_id, x])));
  }, [userId]);

  // every change to a booking sends the other side a notification, so a new one means: reload
  const latest = notifications[0]?.id;
  useEffect(() => { load(); }, [load, latest]);

  async function cancel(id: string) {
    const { error: e } = await supabase.rpc("set_booking_status", { p_booking: id, p_status: "cancelled" });
    if (e) setError(errorMessage(e));
    load();
  }

  if (extra && !rows?.length) return null;
  return (
    <section id="bookings" className="dash-section">
      {extra ? <h3>{t("my.asClient")}</h3> : <p className="muted">{t("trips.lead")}</p>}
      {/* clients see the responsibility notice up front, not only behind "Contact the sitter" */}
      {!extra && rows != null && rows.length > 0 && <ContactWarning compact line="cw.bookings" />}
      {error && <div className="notice">{error}</div>}
      <div className="panel">
        {rows == null && <p className="muted">{t("loading")}</p>}
        {rows?.length === 0 && (
          <Empty title={t("trips.none.t")} text={t("trips.none.p")} action={<Link className="btn" to="/">{t("nav.find")}</Link>} />
        )}
        {rows?.map((b) => (
          <div className="req" key={b.id}>
            <div className="req-head">
              <div className="sitter-head">
                {b.sitter && <Avatar sitter={b.sitter} />}
                <Link className="sitter-name sitter-link" to={`/sitter/${b.sitter_id}`}>{b.sitter?.display_name ?? "—"}</Link>
              </div>
              <StatusPill status={b.status} />
            </div>
            <dl>
              <dt>{t("book.service")}</dt><dd>{t(`svc.${b.service}`)}</dd>
              <WhenRows item={b} />
              <dt>{t("book.cats")}</dt><dd>{b.cats}</dd>
              <dt>{t("book.est")}</dt><dd>{lek(b.estimated_total)}</dd>
            </dl>
            <div className="actions">
              <Link className="btn btn-ghost btn-sm" to={`/messages?with=${b.sitter_id}`}>{t("chat.message")}</Link>
              {b.sitter?.whatsapp && b.status === "accepted" && (
                <ContactReveal phone={b.sitter.whatsapp} label={t("cw.sitter")} />
              )}
              {["pending", "accepted"].includes(b.status) && (
                <ConfirmButton label={t("trips.cancel")} confirmLabel={t("trips.cancelConfirm")} className="btn btn-danger btn-sm" onConfirm={() => cancel(b.id)} />
              )}
            </div>
            <CompletionPanel b={b} side="client" other={b.sitter?.display_name ?? "—"} onChange={load} />
            {b.status === "completed" && <ReviewForm booking={b} existing={reviews.get(b.id)} onSaved={load} />}
          </div>
        ))}
      </div>
    </section>
  );
}

/** The client's bookings, shown as a section of the Dashboard page. */
export default BookingsInner;
