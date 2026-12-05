import { useEffect, useState, type ReactNode } from "react";
import { Link, useParams } from "react-router-dom";
import { fmtStamp } from "../lib/format";
import { useI18n } from "../lib/i18n";
import { blogCoverUrl, supabase } from "../lib/supabase";
import type { BlogPost, Lang } from "../lib/types";
import { Empty } from "../components/ui";

/** A post's text in the reader's language, falling back to Albanian when the English is empty. */
export function postText(p: BlogPost, lang: Lang) {
  const en = lang === "en";
  return {
    title: (en && p.title_en.trim()) || p.title_sq,
    excerpt: (en && p.excerpt_en.trim()) || p.excerpt_sq,
    body: (en && p.body_en.trim()) || p.body_sq,
  };
}

/**
 * The post body is plain text: a blank line starts a new paragraph, "## " starts a heading,
 * and lines starting with "- " make a list. No HTML, so nothing written can break the page.
 */
export function PostBody({ text }: { text: string }) {
  const blocks = text.replace(/\r\n/g, "\n").split(/\n\s*\n/).map((b) => b.trim()).filter(Boolean);
  const out: ReactNode[] = blocks.map((b, i) => {
    if (b.startsWith("## ")) return <h2 key={i}>{b.slice(3)}</h2>;
    const lines = b.split("\n");
    if (lines.every((l) => l.trim().startsWith("- "))) return <ul key={i}>{lines.map((l, j) => <li key={j}>{l.trim().slice(2)}</li>)}</ul>;
    return <p key={i}>{b}</p>;
  });
  return <div className="post-body">{out}</div>;
}

const LIST_COLUMNS = "id, slug, title_sq, title_en, excerpt_sq, excerpt_en, cover_path, published_at, created_at, updated_at";

export function BlogList() {
  const { t, lang } = useI18n();
  const [posts, setPosts] = useState<BlogPost[] | null>(null);
  useEffect(() => {
    supabase.from("blog_posts").select(LIST_COLUMNS).not("published_at", "is", null).lte("published_at", new Date().toISOString())
      .order("published_at", { ascending: false })
      .then(({ data }) => setPosts(((data as BlogPost[]) ?? []).map((p) => ({ ...p, body_sq: "", body_en: "" }))));
  }, []);
  return (
    <div className="wrap blog-page">
      <span className="eyebrow-plain">{t("blog.eyebrow")}</span>
      <h1 className="page-title">{t("blog.title")}</h1>
      <p className="muted blog-lead">{t("blog.lead")}</p>
      {posts === null && <p className="muted">{t("loading")}</p>}
      {posts?.length === 0 && <Empty title={t("blog.emptyT")} text={t("blog.empty")} action={<Link className="btn" to="/faq">{t("faq.title")}</Link>} />}
      {!!posts?.length && (
        <div className="post-grid">
          {posts.map((p) => {
            const txt = postText(p, lang), cover = blogCoverUrl(p.cover_path);
            return (
              <Link className="post-card" to={`/blog/${p.slug}`} key={p.id}>
                <div className="post-cover">{cover ? <img src={cover} alt="" loading="lazy" /> : <span aria-hidden="true">🐾</span>}</div>
                <div className="post-card-body">
                  <small>{fmtStamp(p.published_at!, lang)}</small>
                  <h2>{txt.title}</h2>
                  {txt.excerpt && <p>{txt.excerpt}</p>}
                  <span className="post-more">{t("blog.read")}</span>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function BlogPostPage() {
  const { slug } = useParams();
  const { t, lang } = useI18n();
  const [post, setPost] = useState<BlogPost | null | undefined>(undefined);
  useEffect(() => {
    supabase.from("blog_posts").select("*").eq("slug", slug ?? "").maybeSingle().then(({ data }) => setPost((data as BlogPost) ?? null));
  }, [slug]);
  const txt = post ? postText(post, lang) : null;
  useEffect(() => {
    if (txt) document.title = `${txt.title} · Meowork`;
    return () => { document.title = "Meowork · The cat care marketplace"; };
  }, [txt?.title]); // eslint-disable-line react-hooks/exhaustive-deps

  if (post === undefined) return <div className="wrap join"><p className="muted">{t("loading")}</p></div>;
  if (!post || !txt) return <div className="wrap join"><Empty title="404" text={t("blog.missing")} action={<Link className="btn" to="/blog">{t("blog.back")}</Link>} /></div>;
  const cover = blogCoverUrl(post.cover_path);
  const draft = !post.published_at || new Date(post.published_at) > new Date();
  return (
    <article className="wrap post-page">
      <Link className="back" to="/blog">← {t("blog.back")}</Link>
      {draft && <p className="chip">{t("blog.draft")}</p>}
      <h1 className="page-title">{txt.title}</h1>
      <p className="muted">{fmtStamp(post.published_at ?? post.created_at, lang)}</p>
      {cover && <img className="post-hero" src={cover} alt="" />}
      <PostBody text={txt.body} />
      <div className="post-foot">
        <Link className="btn" to="/">{t("blog.cta")}</Link>
        <Link className="btn btn-ghost" to="/blog">{t("blog.back")}</Link>
      </div>
    </article>
  );
}
