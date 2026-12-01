import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useAuth } from "../lib/auth";
import { CITIES, fmtStamp, SPOKEN } from "../lib/format";
import { useI18n } from "../lib/i18n";
import { clientPublic, errorMessage, PROFILE_BUCKET, supabase } from "../lib/supabase";
import type { ClientProfile, ClientPublic, SpokenLanguage } from "../lib/types";
import { Avatar, Status } from "../components/ui";
import RequireLogin from "../components/RequireLogin";

type Msg = { ok: boolean; text: string } | null;

// ------------------------------------------------------------------ the client edits their public profile
function ProfileEditorInner() {
  const { t } = useI18n();
  const { userId, profile } = useAuth();
  const [loaded, setLoaded] = useState(false);
  const [photo, setPhoto] = useState<string | null>(null);
  const [f, setF] = useState({ city: "", area: "", about: "", cats: "", cats_about: "", languages: new Set<SpokenLanguage>(["sq"]) });
  const [uploading, setUploading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<Msg>(null);
  const set = (k: keyof typeof f, v: unknown) => setF((o) => ({ ...o, [k]: v }));

  const load = useCallback(async () => {
    if (!userId) return;
    const { data } = await supabase.from("client_profiles").select("*").eq("id", userId).maybeSingle();
    const c = data as ClientProfile | null;
    if (c) {
      setPhoto(c.photo_path);
      setF({ city: c.city ?? "", area: c.area, about: c.about, cats: c.cats ? String(c.cats) : "", cats_about: c.cats_about, languages: new Set(c.languages.length ? c.languages : ["sq"]) });
    }
    setLoaded(true);
  }, [userId]);
  useEffect(() => { load(); }, [load]);

  async function upload(file: File) {
    if (!userId) return;
    setUploading(true); setMsg(null);
    const ext = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
    const path = `${userId}/photo-${Date.now()}.${ext}`;
    const { error } = await supabase.storage.from(PROFILE_BUCKET).upload(path, file, { contentType: file.type });
    if (error) { setUploading(false); return setMsg({ ok: false, text: errorMessage(error) }); }
    // save the new photo right away and remove the old file
    const old = photo;
    const { error: e2 } = await supabase.from("client_profiles").upsert({ id: userId, photo_path: path });
    setUploading(false);
    if (e2) return setMsg({ ok: false, text: errorMessage(e2) });
    setPhoto(path);
    if (old) supabase.storage.from(PROFILE_BUCKET).remove([old]);
  }

  async function save() {
    setBusy(true); setMsg(null);
    const cats = Math.round(Number(f.cats));
    const { error } = await supabase.from("client_profiles").upsert({
      id: userId, photo_path: photo, city: f.city || null, area: f.area.trim(), about: f.about.trim(),
      cats: cats >= 1 && cats <= 10 ? cats : null, cats_about: f.cats_about.trim(), languages: [...f.languages],
    });
    setBusy(false);
    if (error) return setMsg({ ok: false, text: errorMessage(error) });
    setMsg({ ok: true, text: t("j.saved") });
  }

  if (!loaded) return <div className="wrap join"><p className="muted">{t("loading")}</p></div>;
  const firstName = (profile?.full_name ?? "").split(" ")[0] || "?";

  return (
    <div className="wrap join">
      <h1 className="page-title">{t("cp.title")}</h1>
      <p className="muted">{t("cp.lead")}</p>
      <div className="form">
        <div className="field full">
          <span>{t("j.photo")}</span>
          <div className="photo-row">
            <Avatar sitter={{ id: userId ?? "x", display_name: firstName, photo_path: photo }} large client />
            <label className="btn btn-ghost btn-sm">
              {uploading ? t("j.photoUploading") : t("j.photoUpload")}
              <input type="file" accept="image/jpeg,image/png,image/webp" hidden
                onChange={(e) => { const file = e.target.files?.[0]; if (file) upload(file); e.target.value = ""; }} />
            </label>
            <small className="muted">{t("j.photoHint")}</small>
          </div>
        </div>
        <label className="field"><span>{t("f.city")}</span>
          <select value={f.city} onChange={(e) => set("city", e.target.value)}>
            <option value="">—</option>
            {CITIES.map((c) => <option key={c}>{c}</option>)}
          </select>
        </label>
        <label className="field"><span>{t("post.area")}</span>
          <input maxLength={80} value={f.area} onChange={(e) => set("area", e.target.value)} />
        </label>
        <label className="field full"><span>{t("cp.about")}</span>
          <textarea rows={3} maxLength={600} placeholder={t("cp.aboutPh")} value={f.about} onChange={(e) => set("about", e.target.value)} />
        </label>
        <label className="field"><span>{t("book.cats")}</span>
          <input type="number" min={1} max={10} value={f.cats} onChange={(e) => set("cats", e.target.value)} />
        </label>
        <label className="field full"><span>{t("cp.catsAbout")}</span>
          <textarea rows={3} maxLength={600} placeholder={t("cp.catsAboutPh")} value={f.cats_about} onChange={(e) => set("cats_about", e.target.value)} />
        </label>
        <fieldset className="full"><legend>{t("j.langs")}</legend>
          <div className="checks">{SPOKEN.map((k) => (
            <label className="check" key={k}>
              <input type="checkbox" checked={f.languages.has(k)} onChange={() => setF((o) => { const n = new Set(o.languages); n.has(k) ? n.delete(k) : n.add(k); return { ...o, languages: n }; })} />
              <span>{t(`lang.${k}`)}</span>
            </label>
          ))}</div>
        </fieldset>
        <div className="full actions">
          <button className="btn" type="button" disabled={busy} onClick={save}>{busy ? t("saving") : t("j.save")}</button>
          {userId && <Link className="btn btn-ghost" to={`/client/${userId}`}>{t("cp.preview")}</Link>}
          <Status msg={msg} />
        </div>
      </div>
    </div>
  );
}

export default function ProfileEditor() {
  return <RequireLogin><ProfileEditorInner /></RequireLogin>;
}

// ------------------------------------------------------------------ what sitters (and admins) see
function ClientPublicInner() {
  const { id } = useParams();
  const { t, lang } = useI18n();
  const [c, setC] = useState<ClientPublic | null | undefined>(undefined);

  useEffect(() => {
    if (!id) return;
    clientPublic([id]).then((m) => setC(m.get(id) ?? null));
  }, [id]);

  if (c === undefined) return <div className="wrap sitter-page"><p className="muted">{t("loading")}</p></div>;
  if (c === null) return <div className="wrap sitter-page"><p>{t("cpub.notFound")}</p><Link to="/">{t("home")}</Link></div>;

  const empty = !c.about && !c.cats && !c.cats_about && !c.city;
  return (
    <div className="wrap sitter-page">
      <div className="card-block">
        <div className="dlg-head">
          <Avatar sitter={{ id: c.id, display_name: c.first_name || "?", photo_path: c.photo_path }} large client />
          <div>
            <h1 style={{ fontSize: "clamp(1.6rem, 4vw, 2.2rem)" }}>{c.first_name || "—"}</h1>
            <div className="sitter-loc">{t("cpub.client")}{c.city ? ` · ${c.city}` : ""}{c.area ? ` · ${c.area}` : ""}</div>
            <div className="muted" style={{ fontSize: ".85rem" }}>{t("cpub.member", { date: fmtStamp(c.member_since, lang) })}</div>
          </div>
        </div>
        <div className="chips">
          {c.cats ? <span className="chip skill">🐈 {t("cpub.catsN", { n: c.cats })}</span> : null}
          {c.languages.length > 0 && <span className="chip">{c.languages.map((l) => t(`lang.${l}`)).join(", ")}</span>}
        </div>
        {empty && <p className="muted" style={{ margin: 0 }}>{t("cpub.empty")}</p>}
        {c.about && <section><h3>{t("cp.about")}</h3><p className="bio">{c.about}</p></section>}
        {c.cats_about && <section><h3>{t("cp.catsAbout")}</h3><p className="bio">{c.cats_about}</p></section>}
      </div>
    </div>
  );
}

export function ClientPublicPage() {
  return <RequireLogin><ClientPublicInner /></RequireLogin>;
}
