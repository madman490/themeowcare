import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "../lib/auth";
import { useI18n } from "../lib/i18n";
import { errorMessage, supabase } from "../lib/supabase";
import { Status } from "../components/ui";

type Mode = "login" | "signup";

/** Only allow redirects inside this site: browsers read "/\evil.com" like "//evil.com", so backslashes are refused too. */
const safeNext = (v: string | null) =>
  v && v.startsWith("/") && !v.startsWith("//") && !v.includes("\\") && !/[\u0000-\u001f]/.test(v) ? v : "/";

export default function Login() {
  const { t, lang } = useI18n();
  const { userId } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const next = safeNext(params.get("next"));
  const urlMode: Mode = params.get("mode") === "signup" ? "signup" : "login";
  const [mode, setMode] = useState<Mode>(urlMode);
  // The header's Log in / Sign up links can be clicked while this page is already open.
  useEffect(() => {
    setMode(urlMode);
    setMsg(null);
  }, [urlMode]);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [asSitter, setAsSitter] = useState(params.get("sitter") === "1");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    // "landing": a sitter arriving after login goes on to their open jobs (see Layout)
    if (userId) navigate(next, { replace: true, state: { landing: true } });
  }, [userId, next, navigate]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    if (mode === "login") {
      const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
      if (error) setMsg({ ok: false, text: errorMessage(error) });
    } else {
      const target = asSitter ? "/dashboard" : next;
      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: { data: { full_name: name.trim(), language: lang }, emailRedirectTo: window.location.origin + target },
      });
      if (error) setMsg({ ok: false, text: errorMessage(error) });
      else if (data.session) navigate(target, { replace: true });
      else setMsg({ ok: true, text: t("auth.checkEmail") });
    }
    setBusy(false);
  }

  async function forgot() {
    if (!email.trim()) return setMsg({ ok: false, text: t("auth.needEmail") });
    setBusy(true);
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: window.location.origin + "/reset-password" });
    setBusy(false);
    setMsg(error ? { ok: false, text: errorMessage(error) } : { ok: true, text: t("auth.resetSent") });
  }

  return (
    <div className="wrap">
      <form className="auth-card" onSubmit={submit} noValidate>
        <h1>{mode === "login" ? t("auth.loginTitle") : t("auth.signupTitle")}</h1>
        {mode === "signup" && (
          <label className="field"><span>{t("auth.name")}</span>
            <input id="a-name" required maxLength={80} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} />
          </label>
        )}
        <label className="field"><span>{t("auth.email")}</span>
          <input id="a-email" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label className="field"><span>{t("auth.password")}</span>
          <input id="a-password" type="password" required minLength={8} autoComplete={mode === "login" ? "current-password" : "new-password"}
            value={password} onChange={(e) => setPassword(e.target.value)} />
          {mode === "signup" && <small>{t("auth.passwordHint")}</small>}
        </label>
        {mode === "signup" && (
          <label className="check"><input type="checkbox" checked={asSitter} onChange={(e) => setAsSitter(e.target.checked)} /> <span>{t("auth.asSitter")}</span></label>
        )}
        {mode === "signup" && (
          <p className="muted" style={{ margin: 0, fontSize: ".88rem" }}>
            {t("auth.consentA")}
            <Link to="/terms" target="_blank">{t("auth.consentTerms")}</Link>
            {t("auth.consentAnd")}
            <Link to="/privacy" target="_blank">{t("auth.consentPrivacy")}</Link>
            {t("auth.consentEnd")}
          </p>
        )}
        <button className="btn" type="submit" disabled={busy}>{busy ? t("saving") : mode === "login" ? t("auth.login") : t("auth.signup")}</button>
        <Status msg={msg} />
        <div className="actions" style={{ justifyContent: "space-between" }}>
          <button type="button" className="linkbtn plain" onClick={() => { setMode(mode === "login" ? "signup" : "login"); setMsg(null); }}>
            {mode === "login" ? t("auth.toSignup") : t("auth.toLogin")}
          </button>
          {mode === "login" && <button type="button" className="linkbtn plain" onClick={forgot}>{t("auth.forgot")}</button>}
        </div>
      </form>
    </div>
  );
}

export function ResetPassword() {
  const { t } = useI18n();
  const { userId } = useAuth();
  const [password, setPassword] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function save(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password });
    setBusy(false);
    setMsg(error ? { ok: false, text: errorMessage(error) } : { ok: true, text: t("auth.passwordSaved") });
  }

  if (!userId) return <div className="wrap"><div className="auth-card"><p>{t("needLogin")}</p><Link className="btn" to="/login">{t("nav.login")}</Link></div></div>;
  return (
    <div className="wrap">
      <form className="auth-card" onSubmit={save}>
        <h1>{t("acc.changePassword")}</h1>
        <label className="field"><span>{t("auth.newPassword")}</span>
          <input id="a-newpass" type="password" required minLength={8} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
          <small>{t("auth.passwordHint")}</small>
        </label>
        <button className="btn" type="submit" disabled={busy || password.length < 8}>{t("auth.setPassword")}</button>
        <Status msg={msg} />
      </form>
    </div>
  );
}
