import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../lib/auth";
import { normalizePhone } from "../lib/format";
import { useI18n } from "../lib/i18n";
import { DOCS_BUCKET, errorMessage, PHOTO_BUCKET, PROFILE_BUCKET, supabase } from "../lib/supabase";
import type { Lang } from "../lib/types";
import { Status } from "../components/ui";
import RequireLogin from "../components/RequireLogin";

function AccountInner() {
  const { t, setLang } = useI18n();
  const { profile, email, userId, refreshProfile } = useAuth();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [language, setLanguage] = useState<Lang>("sq");
  const [emails, setEmails] = useState(true);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    if (!profile) return;
    setName(profile.full_name);
    setPhone(profile.phone ? `+${profile.phone}` : "");
    setLanguage(profile.language);
    setEmails(profile.email_notifications);
  }, [profile]);

  async function save() {
    const p = phone.trim() ? normalizePhone(phone) : null;
    if (phone.trim() && !p) return setMsg({ ok: false, text: t("book.needContact") });
    const { error } = await supabase.from("profiles")
      .update({ full_name: name.trim(), phone: p, language, email_notifications: emails }).eq("id", userId!);
    if (error) return setMsg({ ok: false, text: errorMessage(error) });
    setLang(language);
    setMsg({ ok: true, text: t("acc.saved") });
    refreshProfile();
  }

  return (
    <div className="wrap join">
      <h1 className="page-title">{t("acc.title")}</h1>
      <p className="muted">{t("acc.lead")}</p>
      <div className="form">
        <div className="field full"><span>{t("acc.email")}</span><span className="muted" style={{ fontWeight: 400 }}>{email}</span></div>
        <label className="field"><span>{t("acc.name")}</span><input id="acc-name" maxLength={80} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} /></label>
        <label className="field"><span>{t("acc.phone")}</span><input id="acc-phone" type="tel" autoComplete="tel" placeholder="+355 6X XXX XXXX" value={phone} onChange={(e) => setPhone(e.target.value)} /></label>
        <label className="field"><span>{t("acc.language")}</span>
          <select id="acc-lang" value={language} onChange={(e) => setLanguage(e.target.value as Lang)}>
            <option value="sq">Shqip</option><option value="en">English</option>
          </select>
        </label>
        <label className="check full"><input type="checkbox" checked={emails} onChange={(e) => setEmails(e.target.checked)} /> <span>{t("acc.emailNotif")}</span></label>
        <div className="full actions">
          <button className="btn" type="button" onClick={save}>{t("acc.save")}</button>
          <Link className="btn btn-ghost" to="/reset-password">{t("acc.changePassword")}</Link>
          <Status msg={msg} />
        </div>
      </div>
      <DeleteAccount />
    </div>
  );
}

function DeleteAccount() {
  const { t } = useI18n();
  const { email, userId, mySitter } = useAuth();
  const navigate = useNavigate();
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const matches = !!email && typed.trim().toLowerCase() === email.toLowerCase();

  async function remove() {
    setBusy(true);
    setMsg(null);
    // photo files are not linked to the database rows, so remove them first
    if (mySitter && userId) {
      const { data: files } = await supabase.storage.from(PHOTO_BUCKET).list(userId);
      if (files?.length) await supabase.storage.from(PHOTO_BUCKET).remove(files.map((f) => `${userId}/${f.name}`));
    }
    if (userId) {
      // work photos sit one folder deeper ("<id>/gallery/")
      const { data: gallery } = await supabase.storage.from(PHOTO_BUCKET).list(`${userId}/gallery`);
      if (gallery?.length) await supabase.storage.from(PHOTO_BUCKET).remove(gallery.map((f) => `${userId}/gallery/${f.name}`));
      const { data: own } = await supabase.storage.from(PROFILE_BUCKET).list(userId);
      if (own?.length) await supabase.storage.from(PROFILE_BUCKET).remove(own.map((f) => `${userId}/${f.name}`));
      const { data: docs } = await supabase.storage.from(DOCS_BUCKET).list(userId);
      if (docs?.length) await supabase.storage.from(DOCS_BUCKET).remove(docs.map((f) => `${userId}/${f.name}`));
    }
    const { error } = await supabase.rpc("delete_my_account");
    if (error) {
      setBusy(false);
      return setMsg({ ok: false, text: errorMessage(error) });
    }
    await supabase.auth.signOut({ scope: "local" });
    navigate("/", { replace: true });
  }

  return (
    <div className="danger-zone">
      <h2>{t("del.title")}</h2>
      <p>{mySitter ? t("del.leadSitter") : t("del.lead")}</p>
      <label className="field"><span>{t("del.type", { email: email ?? "" })}</span>
        <input autoComplete="off" spellCheck={false} value={typed} onChange={(e) => setTyped(e.target.value)} />
      </label>
      <div className="actions">
        <button className="btn btn-danger" type="button" disabled={!matches || busy} onClick={remove}>
          {busy ? t("saving") : t("del.button")}
        </button>
        <Status msg={msg} />
      </div>
    </div>
  );
}

export default function Account() {
  return <RequireLogin><AccountInner /></RequireLogin>;
}
