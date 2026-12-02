import { useCallback, useEffect, useState } from "react";
import { useI18n } from "../lib/i18n";
import { errorMessage, photoUrl, PHOTO_BUCKET, supabase } from "../lib/supabase";
import type { ProviderPhoto } from "../lib/types";
import { ConfirmButton, Status } from "./ui";

export const GALLERY_MAX = 30;
const MAX_BYTES = 5 * 1024 * 1024;
type Msg = { ok: boolean; text: string } | null;

async function loadPhotos(sitterId: string) {
  const { data } = await supabase.from("provider_photos").select("*").eq("sitter_id", sitterId).order("created_at", { ascending: false });
  return (data as ProviderPhoto[]) ?? [];
}

// ------------------------------------------------------------------ the provider (or an admin) manages the photos
function PhotoRow({ p, onChange }: { p: ProviderPhoto; onChange: () => void }) {
  const { t } = useI18n();
  const [caption, setCaption] = useState(p.caption);
  const [service, setService] = useState<string>(p.service ?? "");
  const [msg, setMsg] = useState<Msg>(null);
  const dirty = caption !== p.caption || service !== (p.service ?? "");

  async function save() {
    const { error } = await supabase.from("provider_photos").update({ caption: caption.trim(), service: service || null }).eq("id", p.id);
    setMsg(error ? { ok: false, text: errorMessage(error) } : { ok: true, text: t("gal.saved") });
    if (!error) onChange();
  }
  async function remove() {
    const { error } = await supabase.from("provider_photos").delete().eq("id", p.id);
    if (error) return setMsg({ ok: false, text: errorMessage(error) });
    await supabase.storage.from(PHOTO_BUCKET).remove([p.path]);
    onChange();
  }

  return (
    <div className="gal-edit">
      <img src={photoUrl(p.path) ?? ""} alt="" />
      <input maxLength={140} placeholder={t("gal.caption")} value={caption} onChange={(e) => { setCaption(e.target.value); setMsg(null); }} />
      <select className="select-sm" aria-label={t("gal.service")} value={service} onChange={(e) => { setService(e.target.value); setMsg(null); }}>
        <option value="">—</option>
        <option value="sitting">{t("cat.sitting")}</option>
        <option value="grooming">{t("cat.grooming")}</option>
      </select>
      <div className="actions">
        {dirty && <button className="btn btn-sm" type="button" onClick={save}>{t("gal.save")}</button>}
        <ConfirmButton label={t("gal.delete")} confirmLabel={t("gal.deleteConfirm")} className="btn btn-danger btn-sm" onConfirm={remove} />
        <Status msg={msg} />
      </div>
    </div>
  );
}

/** Upload, caption and delete photos of past work. `sitterId` is whose gallery (the provider, or an admin editing them). */
export function GalleryEditor({ sitterId, onCount }: { sitterId: string; onCount?: (n: number) => void }) {
  const { t } = useI18n();
  const [photos, setPhotos] = useState<ProviderPhoto[] | null>(null);
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<Msg>(null);

  const load = useCallback(async () => setPhotos(await loadPhotos(sitterId)), [sitterId]);
  useEffect(() => { load(); }, [load]);
  // lets the application step show the live count
  useEffect(() => { if (photos) onCount?.(photos.length); }, [photos, onCount]);

  async function upload(files: FileList) {
    setMsg(null);
    const room = GALLERY_MAX - (photos?.length ?? 0);
    const list = [...files].slice(0, Math.max(0, room));
    if (list.some((f) => !/^image\/(jpeg|png|webp)$/.test(f.type) || f.size > MAX_BYTES)) return setMsg({ ok: false, text: t("gal.badType") });
    setBusy(true);
    for (const f of list) {
      const ext = f.type === "image/png" ? "png" : f.type === "image/webp" ? "webp" : "jpg";
      const path = `${sitterId}/gallery/${crypto.randomUUID()}.${ext}`;
      const up = await supabase.storage.from(PHOTO_BUCKET).upload(path, f, { contentType: f.type });
      if (up.error) { setMsg({ ok: false, text: errorMessage(up.error) }); break; }
      const { error } = await supabase.from("provider_photos").insert({ sitter_id: sitterId, path });
      if (error) {
        await supabase.storage.from(PHOTO_BUCKET).remove([path]);
        setMsg({ ok: false, text: errorMessage(error) });
        break;
      }
    }
    setBusy(false);
    load();
  }

  if (photos == null) return <p className="muted">{t("loading")}</p>;
  const full = photos.length >= GALLERY_MAX;
  return (
    <div className="panel" style={{ marginTop: 0 }}>
      <p className="muted" style={{ margin: 0 }}>{t("gal.lead")}</p>
      <div className="note">{t("gal.rules")}</div>
      <label className="check"><input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} /> <span>{t("gal.consent")}</span></label>
      <div className="actions">
        <label className={"btn btn-sm" + (!consent || full || busy ? " is-disabled" : "")} aria-disabled={!consent || full || busy}>
          {busy ? t("gal.uploading") : `📷 ${t("gal.add")}`}
          <input type="file" accept="image/jpeg,image/png,image/webp" multiple hidden disabled={!consent || full || busy}
            onChange={(e) => { if (e.target.files?.length) upload(e.target.files); e.target.value = ""; }} />
        </label>
        <span className="muted">{t("gal.max", { n: GALLERY_MAX, count: photos.length })}</span>
        <Status msg={msg} />
      </div>
      {photos.length === 0 ? <p className="muted" style={{ margin: 0 }}>{t("gal.none")}</p> : (
        <div className="gal-edit-grid">{photos.map((p) => <PhotoRow key={p.id} p={p} onChange={load} />)}</div>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ what clients see on the profile
export function GalleryView({ sitterId }: { sitterId: string }) {
  const { t } = useI18n();
  const [photos, setPhotos] = useState<ProviderPhoto[]>([]);
  const [open, setOpen] = useState<number | null>(null);
  useEffect(() => { loadPhotos(sitterId).then(setPhotos); }, [sitterId]);

  // arrow keys and Escape in the enlarged view
  useEffect(() => {
    if (open == null) return;
    const h = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(null);
      if (e.key === "ArrowRight") setOpen((i) => (i == null ? i : (i + 1) % photos.length));
      if (e.key === "ArrowLeft") setOpen((i) => (i == null ? i : (i - 1 + photos.length) % photos.length));
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [open, photos.length]);

  if (!photos.length) return null;
  const cur = open != null ? photos[open] : null;
  return (
    <div className="card-block">
      <h2 style={{ fontSize: "1.4rem" }}>{t("gal.public")} <span className="muted" style={{ fontSize: "1rem" }}>({photos.length})</span></h2>
      <div className="gal-grid">
        {photos.map((p, i) => (
          <button key={p.id} type="button" className="gal-thumb" onClick={() => setOpen(i)} aria-label={p.caption || t("gal.public")}>
            <img src={photoUrl(p.path) ?? ""} alt={p.caption} loading="lazy" />
          </button>
        ))}
      </div>
      {cur && (
        <div className="gal-lightbox" role="dialog" aria-modal="true" onClick={() => setOpen(null)}>
          <figure onClick={(e) => e.stopPropagation()}>
            <img src={photoUrl(cur.path) ?? ""} alt={cur.caption} />
            {(cur.caption || cur.service) && (
              <figcaption>
                {cur.service && <span className="chip skill">{t(cur.service === "grooming" ? "cat.grooming" : "cat.sitting")}</span>} {cur.caption}
              </figcaption>
            )}
            <div className="actions" style={{ justifyContent: "center" }}>
              {photos.length > 1 && <button className="btn btn-ghost btn-sm" type="button" onClick={() => setOpen((open! - 1 + photos.length) % photos.length)}>←</button>}
              <button className="btn btn-sm" type="button" onClick={() => setOpen(null)}>{t("gal.close")}</button>
              {photos.length > 1 && <button className="btn btn-ghost btn-sm" type="button" onClick={() => setOpen((open! + 1) % photos.length)}>→</button>}
            </div>
          </figure>
        </div>
      )}
    </div>
  );
}
