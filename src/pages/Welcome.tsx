import { useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { useAuth } from "../lib/auth";
import { CITIES, normalizePhone } from "../lib/format";
import { useI18n } from "../lib/i18n";
import { errorMessage, supabase } from "../lib/supabase";
import { Status } from "../components/ui";
import RequireLogin from "../components/RequireLogin";
import { SitterForm } from "./Dashboard";

type Msg = { ok: boolean; text: string } | null;
type Path = "choose" | "client" | "provider" | "sent";

/** Clients: phone (required) and the basics of their public profile. */
function ClientStep({ onBack }: { onBack: () => void }) {
  const { t } = useI18n();
  const { userId, profile, refreshProfile } = useAuth();
  const navigate = useNavigate();
  const [phone, setPhone] = useState(profile?.phone ? `+${profile.phone}` : "");
  const [city, setCity] = useState("");
  const [area, setArea] = useState("");
  const [cats, setCats] = useState("1");
  const [catsAbout, setCatsAbout] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<Msg>(null);

  async function finish() {
    const p = normalizePhone(phone);
    if (!p) return setMsg({ ok: false, text: t("wel.needPhone") });
    setBusy(true); setMsg(null);
    const n = Math.round(Number(cats));
    const steps = [
      () => supabase.from("profiles").update({ phone: p }).eq("id", userId!),
      () => supabase.from("client_profiles").upsert({
        id: userId, city: city || null, area: area.trim(), cats: n >= 1 && n <= 10 ? n : null, cats_about: catsAbout.trim(),
      }),
      () => supabase.rpc("complete_onboarding", { p_type: "client" }),
    ];
    for (const step of steps) {
      const { error } = await step();
      if (error) { setBusy(false); return setMsg({ ok: false, text: errorMessage(error) }); }
    }
    await refreshProfile();
    navigate("/", { replace: true });
  }

  return (
    <>
      <button className="linkbtn plain" type="button" onClick={onBack}>{t("wel.back")}</button>
      <h2>{t("wel.clientT")}</h2>
      <p className="muted" style={{ margin: 0 }}>{t("wel.clientLead")}</p>
      <div className="form" style={{ marginTop: 8 }}>
        <label className="field full"><span>{t("wel.phone")} *</span>
          <input type="tel" autoComplete="tel" placeholder="+355 6X XXX XXXX" value={phone} onChange={(e) => setPhone(e.target.value)} />
        </label>
        <label className="field"><span>{t("f.city")}</span>
          <select value={city} onChange={(e) => setCity(e.target.value)}>
            <option value="">—</option>
            {CITIES.map((c) => <option key={c}>{c}</option>)}
          </select>
        </label>
        <label className="field"><span>{t("post.area")}</span>
          <input maxLength={80} value={area} onChange={(e) => setArea(e.target.value)} />
        </label>
        <label className="field"><span>{t("book.cats")}</span>
          <input type="number" min={1} max={10} value={cats} onChange={(e) => setCats(e.target.value)} />
        </label>
        <label className="field full"><span>{t("cp.catsAbout")}</span>
          <textarea rows={3} maxLength={600} placeholder={t("cp.catsAboutPh")} value={catsAbout} onChange={(e) => setCatsAbout(e.target.value)} />
        </label>
        <div className="full actions">
          <button className="btn" type="button" disabled={busy} onClick={finish}>{busy ? t("saving") : t("wel.finish")}</button>
          <Status msg={msg} />
        </div>
      </div>
    </>
  );
}

function WelcomeInner() {
  const { t } = useI18n();
  const { profile, mySitter, sitterReady, refreshProfile, refreshSitter } = useAuth();
  const navigate = useNavigate();
  const [path, setPath] = useState<Path>("choose");
  const [error, setError] = useState("");

  if (!profile || !sitterReady) return <div className="wrap join"><p className="muted">{t("loading")}</p></div>;
  // already set up (or an admin): nothing to do here
  if ((profile.onboarded_at || profile.is_admin) && path !== "sent") return <Navigate to={mySitter ? (mySitter.approval_status === "draft" ? "/apply" : "/dashboard") : "/"} replace />;

  async function applied() {
    await refreshSitter();
    const { error: e } = await supabase.rpc("complete_onboarding", { p_type: "provider" });
    if (e) return setError(errorMessage(e));
    await refreshProfile();
    // the profile is step 1 of the application; the rest (identity, experience, photos, interview) follows
    navigate("/apply?step=2", { replace: true });
  }

  return (
    <div className="wrap join welcome">
      {path === "choose" && <>
        <h1 className="page-title">{t("wel.title")}</h1>
        <p className="muted">{t("wel.lead")}</p>
        <div className="welcome-choices">
          <button type="button" className="welcome-choice" onClick={() => setPath("client")}>
            <strong>{t("wel.client")}</strong>
            <span>{t("wel.clientP")}</span>
          </button>
          <button type="button" className="welcome-choice" onClick={() => setPath("provider")}>
            <strong>{t("wel.provider")}</strong>
            <span>{t("wel.providerP")}</span>
          </button>
        </div>
      </>}

      {path === "client" && <ClientStep onBack={() => setPath("choose")} />}

      {path === "provider" && <>
        <button className="linkbtn plain" type="button" onClick={() => setPath("choose")}>{t("wel.back")}</button>
        <h2>{t("wel.providerT")}</h2>
        <p className="muted" style={{ margin: 0 }}>{t("wel.providerLead")}</p>
        {error && <div className="notice">{error}</div>}
        {/* the provider form is the application; the phone is the WhatsApp number in it */}
        <SitterForm existing={null} onSaved={applied} />
      </>}

      {path === "sent" && (
        <div className="empty">
          <h3>✅ {t("wel.sentT")}</h3>
          <p className="muted" style={{ margin: 0 }}>{t("wel.sentP")}</p>
          <Link className="btn" to="/dashboard">{t("wel.toProfile")}</Link>
        </div>
      )}
    </div>
  );
}

export default function Welcome() {
  const { t } = useI18n();
  // arriving here logged out usually means: the email is confirmed, now log in to continue
  return <RequireLogin message={t("wel.loginFirst")}><WelcomeInner /></RequireLogin>;
}
