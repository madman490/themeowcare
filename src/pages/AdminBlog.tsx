import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { fmtStamp } from "../lib/format";
import { useI18n } from "../lib/i18n";
import { BLOG_BUCKET, blogCoverUrl, errorMessage, supabase } from "../lib/supabase";
import type { BlogPost } from "../lib/types";
import { ConfirmButton, Status } from "../components/ui";

type Msg = { ok: boolean; text: string } | null;
type Draft = Pick<BlogPost, "slug" | "title_sq" | "title_en" | "excerpt_sq" | "excerpt_en" | "body_sq" | "body_en" | "cover_path"> & { published: boolean };

const EMPTY: Draft = { slug: "", title_sq: "", title_en: "", excerpt_sq: "", excerpt_en: "", body_sq: "", body_en: "", cover_path: null, published: false };

/** "Si ta mësoni macen me transportuesin" -> "si-ta-mesoni-macen-me-transportuesin" */
export function slugify(s: string) {
  return s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80);
}

/** Admin panel tab: write, edit, publish and delete blog posts (Albanian and English). */
export default function BlogAdmin() {
  const { t, lang } = useI18n();
  const [posts, setPosts] = useState<BlogPost[]>([]);
  const [editing, setEditing] = useState<BlogPost | "new" | null>(null);

  const load = useCallback(async () => {
    const { data } = await supabase.from("blog_posts").select("*").order("created_at", { ascending: false });
    setPosts((data as BlogPost[]) ?? []);
  }, []);
  useEffect(() => { load(); }, [load]);

  if (editing) return <PostEditor post={editing === "new" ? null : editing} onDone={() => { setEditing(null); load(); }} />;

  return (
    <>
      <div className="actions" style={{ justifyContent: "space-between" }}>
        <div>
          <h2 style={{ margin: 0 }}>{t("ab.title")}</h2>
          <p className="muted" style={{ margin: "4px 0 0" }}>{t("ab.lead")}</p>
        </div>
        <div className="actions">
          <Link className="btn btn-ghost btn-sm" to="/blog" target="_blank">{t("ab.view")}</Link>
          <button className="btn btn-sm" type="button" onClick={() => setEditing("new")}>+ {t("ab.new")}</button>
        </div>
      </div>
      {posts.length === 0 && <p className="muted" style={{ margin: 0 }}>{t("ab.none")}</p>}
      {posts.map((p) => {
        const live = !!p.published_at && new Date(p.published_at) <= new Date();
        return (
          <div className="row" key={p.id}>
            <div>
              <strong>{p.title_sq}</strong>{" "}
              <span className={"chip" + (live ? "" : " off")}>{live ? t("ab.published") : t("ab.draft")}</span>
              <div className="muted">/blog/{p.slug} · {fmtStamp(p.published_at ?? p.created_at, lang)}{!p.title_en.trim() && ` · ${t("ab.noEn")}`}</div>
            </div>
            <div className="actions">
              <Link className="btn btn-ghost btn-sm" to={`/blog/${p.slug}`} target="_blank">{t("ab.open")}</Link>
              <button className="btn btn-sm" type="button" onClick={() => setEditing(p)}>{t("ab.edit")}</button>
              <ConfirmButton label={t("adm.delete")} confirmLabel={t("adm.confirm")} className="btn btn-danger btn-sm"
                onConfirm={async () => {
                  if (p.cover_path) await supabase.storage.from(BLOG_BUCKET).remove([p.cover_path]);
                  await supabase.from("blog_posts").delete().eq("id", p.id);
                  load();
                }} />
            </div>
          </div>
        );
      })}
    </>
  );
}

function PostEditor({ post, onDone }: { post: BlogPost | null; onDone: () => void }) {
  const { t } = useI18n();
  const [d, setD] = useState<Draft>(post ? { ...post, published: !!post.published_at } : EMPTY);
  const [slugTouched, setSlugTouched] = useState(!!post);
  const [msg, setMsg] = useState<Msg>(null);
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD((x) => ({ ...x, [k]: v }));

  function setTitleSq(v: string) {
    setD((x) => ({ ...x, title_sq: v, slug: slugTouched ? x.slug : slugify(v) }));
  }

  async function upload(f: File | undefined) {
    if (!f) return;
    if (!/^image\/(jpeg|png|webp)$/.test(f.type)) return setMsg({ ok: false, text: t("ab.coverType") });
    if (f.size > 5 * 1024 * 1024) return setMsg({ ok: false, text: t("ab.coverSize") });
    setBusy(true);
    const path = `${crypto.randomUUID()}.${f.type.split("/")[1].replace("jpeg", "jpg")}`;
    const up = await supabase.storage.from(BLOG_BUCKET).upload(path, f, { contentType: f.type });
    setBusy(false);
    if (up.error) return setMsg({ ok: false, text: errorMessage(up.error) });
    if (d.cover_path && d.cover_path !== post?.cover_path) await supabase.storage.from(BLOG_BUCKET).remove([d.cover_path]);
    set("cover_path", path);
    setMsg(null);
  }

  async function save() {
    const slug = slugify(d.slug);
    if (!d.title_sq.trim()) return setMsg({ ok: false, text: t("ab.needTitle") });
    if (slug.length < 3) return setMsg({ ok: false, text: t("ab.needSlug") });
    if (!d.body_sq.trim()) return setMsg({ ok: false, text: t("ab.needBody") });
    setBusy(true);
    const row = {
      slug, title_sq: d.title_sq.trim(), title_en: d.title_en.trim(), excerpt_sq: d.excerpt_sq.trim(), excerpt_en: d.excerpt_en.trim(),
      body_sq: d.body_sq.trim(), body_en: d.body_en.trim(), cover_path: d.cover_path,
      // keep the original date when a published post is edited
      published_at: d.published ? (post?.published_at ?? new Date().toISOString()) : null,
    };
    const { error } = post ? await supabase.from("blog_posts").update(row).eq("id", post.id) : await supabase.from("blog_posts").insert(row);
    setBusy(false);
    if (error) return setMsg({ ok: false, text: error.code === "23505" ? t("ab.slugTaken") : errorMessage(error) });
    // an old cover that was replaced is no longer needed
    if (post?.cover_path && post.cover_path !== d.cover_path) await supabase.storage.from(BLOG_BUCKET).remove([post.cover_path]);
    onDone();
  }

  const cover = blogCoverUrl(d.cover_path);
  return (
    <>
      <div className="actions" style={{ justifyContent: "space-between" }}>
        <h2 style={{ margin: 0 }}>{post ? t("ab.editT") : t("ab.newT")}</h2>
        <button className="btn btn-ghost btn-sm" type="button" onClick={onDone}>← {t("ab.backList")}</button>
      </div>
      <p className="muted" style={{ margin: 0 }}>{t("ab.formatHelp")}</p>
      <div className="form blog-form" style={{ marginTop: 0 }}>
        <fieldset className="full blog-lang">
          <legend>Shqip</legend>
          <label className="field full"><span>{t("ab.fTitle")}</span><input maxLength={140} value={d.title_sq} onChange={(e) => setTitleSq(e.target.value)} /></label>
          <label className="field full"><span>{t("ab.fExcerpt")}</span><textarea rows={2} maxLength={300} value={d.excerpt_sq} onChange={(e) => set("excerpt_sq", e.target.value)} /></label>
          <label className="field full"><span>{t("ab.fBody")}</span><textarea rows={14} maxLength={30000} value={d.body_sq} onChange={(e) => set("body_sq", e.target.value)} /></label>
        </fieldset>
        <fieldset className="full blog-lang">
          <legend>English</legend>
          <p className="muted" style={{ margin: 0 }}>{t("ab.enHelp")}</p>
          <label className="field full"><span>{t("ab.fTitle")}</span><input maxLength={140} value={d.title_en} onChange={(e) => set("title_en", e.target.value)} /></label>
          <label className="field full"><span>{t("ab.fExcerpt")}</span><textarea rows={2} maxLength={300} value={d.excerpt_en} onChange={(e) => set("excerpt_en", e.target.value)} /></label>
          <label className="field full"><span>{t("ab.fBody")}</span><textarea rows={14} maxLength={30000} value={d.body_en} onChange={(e) => set("body_en", e.target.value)} /></label>
        </fieldset>
        <label className="field full"><span>{t("ab.fSlug")}</span>
          <input maxLength={80} value={d.slug} onChange={(e) => { setSlugTouched(true); set("slug", e.target.value.toLowerCase()); }} />
          <small className="muted">themeowcare.vercel.app/blog/{slugify(d.slug) || "…"}</small>
        </label>
        <div className="field full">
          <span>{t("ab.fCover")}</span>
          {cover && <img className="blog-cover-preview" src={cover} alt="" />}
          <div className="actions">
            <label className="btn btn-ghost btn-sm">{cover ? t("ab.coverChange") : t("ab.coverAdd")}
              <input type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => { upload(e.target.files?.[0]); e.target.value = ""; }} />
            </label>
            {cover && <button className="btn btn-ghost btn-sm" type="button" onClick={() => set("cover_path", null)}>{t("ab.coverRemove")}</button>}
          </div>
        </div>
        <label className="full check"><input type="checkbox" checked={d.published} onChange={(e) => set("published", e.target.checked)} /> {t("ab.fPublish")}</label>
        <div className="full actions">
          <button className="btn" type="button" disabled={busy} onClick={save}>{busy ? t("saving") : t("ab.save")}</button>
          <button className="btn btn-ghost" type="button" onClick={onDone}>{t("ab.cancel")}</button>
          <Status msg={msg} />
        </div>
      </div>
    </>
  );
}
