import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useAuth } from "../lib/auth";
import { locale } from "../lib/format";
import { useI18n } from "../lib/i18n";
import { CHAT_BUCKET, CHAT_MAX_BYTES, channelName, clientPublic, errorMessage, supabase } from "../lib/supabase";
import type { ChatMessage, ClientPublic, Conversation, Lang } from "../lib/types";
import { Avatar, ConfirmButton, ContactWarning, Empty, Status } from "../components/ui";
import RequireLogin from "../components/RequireLogin";

type Msg = { ok: boolean; text: string } | null;

/** "14:05" today, otherwise "27 Nov, 14:05". */
function fmtTime(iso: string, lang: Lang) {
  const d = new Date(iso);
  const time = d.toLocaleTimeString(locale(lang), { hour: "2-digit", minute: "2-digit" });
  return d.toDateString() === new Date().toDateString()
    ? time
    : `${d.toLocaleDateString(locale(lang), { day: "numeric", month: "short" })}, ${time}`;
}

/** The other person in a conversation, as the viewer sees them (admins see the sitter). */
function other(c: Conversation, userId: string | null, clients?: Map<string, ClientPublic>) {
  return userId === c.sitter_id
    ? { id: c.client_id, display_name: c.client_name || "—", photo_path: clients?.get(c.client_id)?.photo_path ?? null, isClient: true }
    : { id: c.sitter_id, display_name: c.sitter_name, photo_path: c.sitter_photo, isClient: false };
}

// ------------------------------------------------------------------ one conversation
function Thread({ id, onChange, clients }: { id: string; onChange: () => void; clients: Map<string, ClientPublic> }) {
  const { t, lang } = useI18n();
  const { userId } = useAuth();
  const [info, setInfo] = useState<Conversation | null | undefined>(undefined);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [urls, setUrls] = useState<Map<string, string>>(new Map());
  const [text, setText] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<Msg>(null);
  const [reporting, setReporting] = useState(false);
  const [reason, setReason] = useState("");
  const [reportMsg, setReportMsg] = useState<Msg>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const loadInfo = useCallback(async () => {
    const { data } = await supabase.rpc("conversation_details", { p_conversation: id });
    setInfo(((data as Conversation[]) ?? [])[0] ?? null);
  }, [id]);

  const markRead = useCallback(async () => {
    await supabase.rpc("mark_conversation_read", { p_conversation: id });
    onChange();
  }, [id, onChange]);

  // signed links for photos and videos (the bucket is private); valid for an hour
  const sign = useCallback(async (list: ChatMessage[]) => {
    const paths = list.map((m) => m.attachment_path).filter((p): p is string => !!p);
    if (!paths.length) return;
    const { data } = await supabase.storage.from(CHAT_BUCKET).createSignedUrls(paths, 3600);
    setUrls((old) => {
      const next = new Map(old);
      for (const r of data ?? []) if (r.path && r.signedUrl) next.set(r.path, r.signedUrl);
      return next;
    });
  }, []);

  const add = useCallback((m: ChatMessage) => {
    setMessages((list) => (list.some((x) => x.id === m.id) ? list.map((x) => (x.id === m.id ? m : x)) : [...list, m]));
    sign([m]);
  }, [sign]);

  useEffect(() => {
    setInfo(undefined);
    setMessages([]);
    loadInfo();
    (async () => {
      const { data } = await supabase.from("messages").select("*").eq("conversation_id", id).order("created_at").limit(500);
      const list = (data as ChatMessage[]) ?? [];
      setMessages(list);
      sign(list);
      markRead();
    })();
    const ch = supabase.channel(channelName(`chat-${id}`))
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages", filter: `conversation_id=eq.${id}` }, (p) => {
        const m = p.new as ChatMessage;
        add(m);
        if (m.sender_id !== userId) markRead();
      })
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "messages", filter: `conversation_id=eq.${id}` }, (p) => add(p.new as ChatMessage))
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "conversations", filter: `id=eq.${id}` }, () => loadInfo())
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [id, userId, loadInfo, markRead, sign, add]);

  useEffect(() => { endRef.current?.scrollIntoView({ block: "end" }); }, [messages.length]);

  if (info === undefined) return <p className="muted chat-pad">{t("loading")}</p>;
  if (info === null) return <p className="muted chat-pad">{t("chat.notFound")}</p>;

  const participant = userId === info.client_id || userId === info.sitter_id;
  const them = other(info, userId, clients);
  const blocked = !!info.blocked_by;
  // in the admin view, the sitter's messages sit on the right
  const mine = (m: ChatMessage) => (participant ? m.sender_id === userId : m.sender_id === info.sitter_id);
  const lastMineRead = [...messages].reverse().find((m) => mine(m));

  function pick(f: File | null) {
    setMsg(null);
    if (!f) return setFile(null);
    if (!/^(image|video)\//.test(f.type)) return setMsg({ ok: false, text: t("chat.badType") });
    if (f.size > CHAT_MAX_BYTES) return setMsg({ ok: false, text: t("chat.tooBig") });
    setFile(f);
  }

  async function send() {
    if (busy || (!text.trim() && !file)) return;
    setBusy(true);
    setMsg(null);
    let attachment_path: string | null = null;
    let attachment_type: "image" | "video" | null = null;
    if (file) {
      const ext = (file.name.split(".").pop() || "bin").toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 5);
      attachment_path = `${id}/${crypto.randomUUID()}.${ext}`;
      attachment_type = file.type.startsWith("video/") ? "video" : "image";
      const up = await supabase.storage.from(CHAT_BUCKET).upload(attachment_path, file, { contentType: file.type });
      if (up.error) {
        setBusy(false);
        return setMsg({ ok: false, text: errorMessage(up.error) });
      }
    }
    const { data, error } = await supabase.from("messages")
      .insert({ conversation_id: id, body: text.trim(), attachment_path, attachment_type })
      .select("*").single();
    setBusy(false);
    if (error) return setMsg({ ok: false, text: errorMessage(error) });
    add(data as ChatMessage);
    setText("");
    setFile(null);
    if (fileRef.current) fileRef.current.value = "";
    onChange();
  }

  async function block(on: boolean) {
    const { error } = await supabase.rpc("block_conversation", { p_conversation: id, p_block: on });
    if (error) setMsg({ ok: false, text: errorMessage(error) });
    await loadInfo();
    onChange();
  }

  async function report() {
    if (!reason.trim()) return;
    const { error } = await supabase.from("chat_reports").insert({ conversation_id: id, reason: reason.trim() });
    if (error) return setReportMsg({ ok: false, text: errorMessage(error) });
    setReportMsg({ ok: true, text: t("chat.reported") });
    setReason("");
    setReporting(false);
  }

  return (
    <>
      <div className="chat-head">
        <Link className="chat-back" to="/messages">{t("chat.back")}</Link>
        <div className="sitter-head">
          <Avatar sitter={them} client={them.isClient} />
          <div style={{ minWidth: 0 }}>
            {userId === info.client_id
              ? <Link className="sitter-name sitter-link" to={`/sitter/${info.sitter_id}`}>{them.display_name}</Link>
              : userId === info.sitter_id
                ? <Link className="sitter-name sitter-link" to={`/client/${info.client_id}`}>{them.display_name}</Link>
                : <strong className="sitter-name">{them.display_name}</strong>}
          </div>
        </div>
        {participant && (
          <div className="actions">
            <button className="btn btn-ghost btn-sm" type="button" onClick={() => { setReporting(!reporting); setReportMsg(null); }}>{t("chat.report")}</button>
            {!blocked && <ConfirmButton label={t("chat.block")} confirmLabel={t("chat.blockConfirm")} className="btn btn-danger btn-sm" onConfirm={() => block(true)} />}
            {info.blocked_by === userId && <button className="btn btn-ghost btn-sm" type="button" onClick={() => block(false)}>{t("chat.unblock")}</button>}
          </div>
        )}
      </div>

      {!participant && <div className="notice chat-note">{t("chat.adminView", { client: info.client_name || "—", sitter: info.sitter_name })}</div>}
      {participant && !info.contact_allowed && <div className="note chat-note">{t("chat.hiddenNote")}</div>}
      {/* once a booking is accepted numbers can be shared here, so remind both sides how to stay safe */}
      {participant && info.contact_allowed && <div className="chat-note"><ContactWarning compact /></div>}
      {reporting && (
        <div className="book chat-note">
          <label className="field full"><span>{t("chat.reportReason")}</span>
            <textarea rows={2} maxLength={1000} value={reason} onChange={(e) => setReason(e.target.value)} />
          </label>
          <div className="full actions">
            <button className="btn btn-sm" type="button" disabled={!reason.trim()} onClick={report}>{t("chat.reportSend")}</button>
            <button className="btn btn-ghost btn-sm" type="button" onClick={() => setReporting(false)}>{t("chat.cancel")}</button>
          </div>
        </div>
      )}
      {reportMsg && <div className="chat-note"><Status msg={reportMsg} /></div>}

      <div className="chat-messages" aria-live="polite">
        {messages.map((m) => (
          <div key={m.id} className={"bubble-row" + (mine(m) ? " mine" : "")}>
            <div className="bubble">
              {/* admins read both sides, so every message says who sent it */}
              {!participant && (
                <small className="bubble-sender">
                  {m.sender_id === info.sitter_id
                    ? `${info.sitter_name} · ${t("chat.roleSitter")}`
                    : m.sender_id === info.client_id
                      ? `${info.client_name || "—"} · ${t("chat.roleClient")}`
                      : "—"}
                </small>
              )}
              {m.attachment_path && m.attachment_type === "image" && urls.get(m.attachment_path) && (
                <a href={urls.get(m.attachment_path)} target="_blank" rel="noopener"><img src={urls.get(m.attachment_path)} alt="" /></a>
              )}
              {m.attachment_path && m.attachment_type === "video" && urls.get(m.attachment_path) && (
                <video src={urls.get(m.attachment_path)} controls preload="metadata" />
              )}
              {m.body && <p>{m.body}</p>}
              {m.contact_hidden && <small className="bubble-note">{t("chat.hiddenMsg")}</small>}
              <small className="bubble-time">
                {fmtTime(m.created_at, lang)}
                {participant && m.id === lastMineRead?.id && m.read_at && ` · ${t("chat.seen")}`}
              </small>
            </div>
          </div>
        ))}
        <div ref={endRef} />
      </div>

      {participant && (blocked ? (
        <div className="notice chat-note">{info.blocked_by === userId ? t("chat.blockedByMe") : t("chat.blockedByOther")}</div>
      ) : (
        <div className="composer">
          {file && <div className="composer-file">{file.type.startsWith("video/") ? t("chat.video") : t("chat.photo")} · {file.name}
            <button type="button" className="linkbtn" onClick={() => { setFile(null); if (fileRef.current) fileRef.current.value = ""; }}>✕</button></div>}
          <div className="composer-row">
            <label className="icon-btn attach" title={t("chat.attach")} aria-label={t("chat.attach")}>
              📎
              <input ref={fileRef} type="file" accept="image/*,video/*" hidden onChange={(e) => pick(e.target.files?.[0] ?? null)} />
            </label>
            <textarea rows={1} maxLength={2000} placeholder={t("chat.placeholder")} value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }} />
            <button className="btn btn-sm" type="button" disabled={busy || (!text.trim() && !file)} onClick={send}>
              {busy ? (file ? t("chat.uploading") : t("saving")) : t("chat.send")}
            </button>
          </div>
          <Status msg={msg} />
        </div>
      ))}
    </>
  );
}

// ------------------------------------------------------------------ page
function MessagesInner() {
  const { t, lang } = useI18n();
  const { userId, notifications } = useAuth();
  const { id } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [list, setList] = useState<Conversation[] | null>(null);
  const [clients, setClients] = useState<Map<string, ClientPublic>>(new Map());
  const withId = params.get("with");

  const load = useCallback(async () => {
    const { data } = await supabase.rpc("conversation_details", { p_conversation: null });
    const convs = (data as Conversation[]) ?? [];
    setList(convs);
    // a sitter sees their clients with their profile photos
    setClients(await clientPublic(convs.filter((c) => c.sitter_id === userId).map((c) => c.client_id)));
  }, [userId]);

  // refresh the list when a message notification arrives (covers conversations that aren't open)
  const latest = notifications[0]?.id;
  useEffect(() => { load(); }, [load, latest]);

  // /messages?with=<person> opens the conversation with that person, if there is one
  const match = withId && list?.find((c) => (c.client_id === userId && c.sitter_id === withId) || (c.sitter_id === userId && c.client_id === withId));
  useEffect(() => { if (match) navigate(`/messages/${match.id}`, { replace: true }); }, [match, navigate]);

  return (
    <div className="wrap chat-page">
      <h1 className="page-title">{t("chat.title")}</h1>
      <div className={"chat-layout" + (id ? " has-thread" : "")}>
        <aside className="chat-list">
          {list == null && <p className="muted chat-pad">{t("loading")}</p>}
          {list?.length === 0 && <Empty title={t("chat.none.t")} text={t("chat.none.p")} />}
          {list?.map((c) => {
            const them = other(c, userId, clients);
            const preview = c.last_body || (c.last_has_attachment ? t("chat.photo") : "");
            return (
              <Link key={c.id} to={`/messages/${c.id}`} className={"chat-item" + (c.id === id ? " active" : "") + (c.unread ? " unread" : "")}>
                <Avatar sitter={them} client={them.isClient} />
                <div className="chat-item-text">
                  <div className="chat-item-top">
                    <strong>{them.display_name}</strong>
                    {c.last_message_at && <small className="muted">{fmtTime(c.last_message_at, lang)}</small>}
                  </div>
                  <div className="chat-item-bottom">
                    <span className="muted">{preview ? (c.last_sender === userId ? t("chat.you") : "") + preview : "—"}</span>
                    {c.unread > 0 && <span className="badge">{c.unread}</span>}
                  </div>
                </div>
              </Link>
            );
          })}
        </aside>
        <section className="chat-thread">
          {id ? <Thread key={id} id={id} onChange={load} clients={clients} />
            : withId && list && !match ? <p className="notice chat-pad">{t("chat.noneWith")}</p>
            : <p className="muted chat-pad">{list?.length ? t("chat.pick") : ""}</p>}
        </section>
      </div>
    </div>
  );
}

export default function Messages() {
  return <RequireLogin><MessagesInner /></RequireLogin>;
}
