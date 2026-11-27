import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../lib/auth";
import { fmtDay, fmtStamp, lek } from "../lib/format";
import { useI18n } from "../lib/i18n";
import { BOOKING_COLUMNS, errorMessage, SITTER_COLUMNS, sitterContacts, supabase } from "../lib/supabase";
import type { Announcement, Booking, ChatReport, Sitter } from "../lib/types";
import { ConfirmButton, Status, StatusPill, Verified } from "../components/ui";
import RequireLogin from "../components/RequireLogin";

type BookingRow = Booking & { sitter: { display_name: string } | null };

function AdminInner() {
  const { t, lang } = useI18n();
  const { profile } = useAuth();
  const [sitters, setSitters] = useState<Sitter[]>([]);
  const [anns, setAnns] = useState<Announcement[]>([]);
  const [bookings, setBookings] = useState<BookingRow[]>([]);
  const [bookingCount, setBookingCount] = useState(0);
  const [reports, setReports] = useState<ChatReport[]>([]);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    const [s, a, b] = await Promise.all([
      supabase.from("sitters").select(SITTER_COLUMNS).order("display_name"),
      supabase.from("announcements").select("*").order("created_at", { ascending: false }),
      supabase.from("bookings").select(`${BOOKING_COLUMNS}, sitter:sitters(display_name)`, { count: "exact" }).order("created_at", { ascending: false }).limit(30),
    ]);
    const err = s.error || a.error || b.error;
    if (err) setError(errorMessage(err));
    const list = (s.data as unknown as Sitter[]) ?? [];
    // admins may see every sitter's WhatsApp number, through the same function the app uses elsewhere
    const contacts = await sitterContacts(list.map((x) => x.id));
    setSitters(list.map((x) => ({ ...x, whatsapp: contacts.get(x.id) })));
    setAnns((a.data as Announcement[]) ?? []);
    setBookings((b.data as unknown as BookingRow[]) ?? []);
    setBookingCount(b.count ?? 0);
    const rp = await supabase.from("chat_reports").select("*").is("resolved_at", null).order("created_at", { ascending: false });
    setReports((rp.data as ChatReport[]) ?? []);
  }, []);

  useEffect(() => { if (profile?.is_admin) load(); }, [profile?.is_admin, load]);

  if (!profile) return <div className="wrap join"><p className="muted">{t("loading")}</p></div>;
  if (!profile.is_admin) return <div className="wrap join"><p>{t("page404")}</p><Link to="/">{t("home")}</Link></div>;

  async function send() {
    if (!title.trim()) return setMsg({ ok: false, text: t("adm.needTitle") });
    const { error: e } = await supabase.from("announcements").insert({ title: title.trim(), body: body.trim() });
    if (e) return setMsg({ ok: false, text: errorMessage(e) });
    setTitle(""); setBody("");
    setMsg({ ok: true, text: t("adm.sent") });
    load();
  }

  async function setVerified(id: string, verified: boolean) {
    const { error: e } = await supabase.from("sitters").update({ verified }).eq("id", id);
    if (e) setError(errorMessage(e));
    load();
  }

  async function resolve(id: string) {
    const { error: e } = await supabase.from("chat_reports").update({ resolved_at: new Date().toISOString() }).eq("id", id);
    if (e) setError(errorMessage(e));
    load();
  }

  const stat = (n: number, label: string) => <div className="stat"><strong>{n}</strong>{label}</div>;

  return (
    <div className="wrap join">
      <h1 className="page-title">{t("adm.title")}</h1>
      <p className="muted">{t("adm.lead")}</p>
      {error && <div className="notice">{error}</div>}
      <div className="stats" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(120px, 1fr))" }}>
        {stat(sitters.length, t("adm.sitters"))}
        {stat(sitters.filter((s) => s.verified).length, t("adm.verified"))}
        {stat(bookingCount, t("adm.bookings"))}
        {stat(anns.length, t("adm.anns"))}
      </div>

      <section className="panel">
        <h2>{t("adm.reports")}</h2>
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
        <h2>{t("adm.sendT")}</h2>
        <div className="form" style={{ marginTop: 0 }}>
          <label className="field full"><span>{t("adm.annTitle")}</span><input id="adm-title" maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} /></label>
          <label className="field full"><span>{t("adm.annBody")}</span><textarea id="adm-body" rows={4} maxLength={4000} value={body} onChange={(e) => setBody(e.target.value)} /></label>
          <div className="full actions"><button className="btn" type="button" onClick={send}>{t("adm.send")}</button><Status msg={msg} /></div>
        </div>
      </section>

      <section className="panel">
        <h2>{t("adm.sittersT")}</h2>
        {sitters.map((s) => (
          <div className="row" key={s.id}>
            <div>
              <strong>{s.display_name} </strong>{s.verified && <Verified />}{!s.is_listed && <span className="chip off" style={{ marginLeft: 6 }}>{t("adm.hidden")}</span>}
              <div className="muted">{s.city}{s.whatsapp ? ` · +${s.whatsapp}` : ""}</div>
            </div>
            <div className="actions">
              <button className={"btn btn-sm" + (s.verified ? " btn-ghost" : "")} type="button" onClick={() => setVerified(s.id, !s.verified)}>
                {s.verified ? t("adm.unverify") : t("adm.verify")}
              </button>
              <Link className="btn btn-ghost btn-sm" to={`/sitter/${s.id}`}>{t("adm.open")}</Link>
            </div>
          </div>
        ))}
      </section>

      <section className="panel">
        <h2>{t("adm.bookingsT")}</h2>
        {bookings.map((b) => (
          <div className="row" key={b.id}>
            <div>
              <strong>{b.client_name}</strong> → {b.sitter?.display_name ?? "—"}
              <div className="muted">{t(`svc.${b.service}`)} · {fmtDay(b.start_date, lang)} → {fmtDay(b.end_date, lang)} · {lek(b.estimated_total)}</div>
            </div>
            <StatusPill status={b.status} />
          </div>
        ))}
      </section>

      <section className="panel">
        <h2>{t("adm.annsT")}</h2>
        {anns.map((a) => (
          <div className="row" key={a.id}>
            <div><strong>{a.title}</strong><div className="muted">{fmtStamp(a.created_at, lang)}</div></div>
            <ConfirmButton label={t("adm.delete")} confirmLabel={t("adm.confirm")} className="btn btn-danger btn-sm"
              onConfirm={async () => { await supabase.from("announcements").delete().eq("id", a.id); load(); }} />
          </div>
        ))}
      </section>
    </div>
  );
}

export default function Admin() {
  return <RequireLogin><AdminInner /></RequireLogin>;
}
