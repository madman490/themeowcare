import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { CITIES, lowestGroomPrice, lowestPrice, priceOf, SERVICES } from "../lib/format";
import { useI18n } from "../lib/i18n";
import { groomingPrices, SITTER_COLUMNS, supabase } from "../lib/supabase";
import type { Rating, Service, Sitter } from "../lib/types";
import { Empty, SitterCard } from "../components/ui";

type Sort = "rating" | "price" | "new";

/** The price a card is compared on: the chosen service, else sitting (per visit), else grooming (per service). */
function priceFor(s: Sitter, service: Service | ""): number | null {
  if (service === "grooming") return lowestGroomPrice(s);
  if (service) return s.offers_sitting ? priceOf(s, service) : null;
  return (s.offers_sitting ? lowestPrice(s) : null) ?? lowestGroomPrice(s);
}

function PeekingCat() {
  return (
    <svg className="peek" viewBox="0 0 120 70" aria-hidden="true">
      <path d="M14 70 V30 L26 6 L44 24 Q60 18 76 24 L94 6 L106 30 V70 Z" fill="var(--honey)" />
      <path d="M24 16 L30 28 L36 22 Z M96 16 L90 28 L84 22 Z" fill="var(--accent)" />
      <path d="M42 44 q6 -6 12 0 M66 44 q6 -6 12 0" stroke="var(--honey-ink)" strokeWidth="3.5" fill="none" strokeLinecap="round" />
      <path d="M56 52 h8 l-4 5 z" fill="var(--accent)" />
      <ellipse cx="30" cy="68" rx="12" ry="7" fill="var(--honey)" stroke="var(--honey-ink)" strokeWidth="2" />
      <ellipse cx="90" cy="68" rx="12" ry="7" fill="var(--honey)" stroke="var(--honey-ink)" strokeWidth="2" />
    </svg>
  );
}

export default function Home() {
  const { t } = useI18n();
  const [sitters, setSitters] = useState<Sitter[] | null>(null);
  const [ratings, setRatings] = useState<Map<string, Rating>>(new Map());
  const [photoCounts, setPhotoCounts] = useState<Map<string, number>>(new Map());
  const [error, setError] = useState(false);
  const [city, setCity] = useState("");
  const [service, setService] = useState<Service | "">("");
  const [maxPrice, setMaxPrice] = useState("");
  const [sort, setSort] = useState<Sort>("rating");
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const resultsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    (async () => {
      const [s, r] = await Promise.all([
        supabase.from("sitters").select(SITTER_COLUMNS).eq("is_listed", true),
        supabase.from("sitter_ratings").select("*"),
      ]);
      if (s.error) { setError(true); setSitters([]); return; }
      const list = s.data as unknown as Sitter[];
      const groom = await groomingPrices(list.filter((x) => x.offers_grooming).map((x) => x.id));
      setSitters(list.map((x) => ({ ...x, grooming: groom.get(x.id) ?? {} })));
      // how many photos of past work each provider shows, for the card
      const { data: ph } = await supabase.from("provider_photos").select("sitter_id");
      const counts = new Map<string, number>();
      for (const r of (ph as { sitter_id: string }[]) ?? []) counts.set(r.sitter_id, (counts.get(r.sitter_id) ?? 0) + 1);
      setPhotoCounts(counts);
      setRatings(new Map(((r.data as Rating[]) ?? []).map((x) => [x.sitter_id, x])));
    })();
  }, []);

  const list = useMemo(() => {
    if (!sitters) return [];
    const max = Number(maxPrice) || 0;
    const out = sitters.filter((s) => {
      if (city && s.city !== city) return false;
      if (service && priceFor(s, service) == null) return false;
      if (verifiedOnly && !s.verified) return false;
      if (max) {
        const p = priceFor(s, service);
        if (p == null || p > max) return false;
      }
      return true;
    });
    return out.sort((a, b) => {
      if (sort === "price") return (priceFor(a, service) ?? 1e9) - (priceFor(b, service) ?? 1e9);
      if (sort === "new") return b.created_at.localeCompare(a.created_at);
      const ra = ratings.get(a.id), rb = ratings.get(b.id);
      return Number(b.verified) - Number(a.verified)
        || (rb?.average ?? 0) - (ra?.average ?? 0)
        || (rb?.count ?? 0) - (ra?.count ?? 0)
        || b.created_at.localeCompare(a.created_at);
    });
  }, [sitters, ratings, city, service, maxPrice, sort, verifiedOnly]);

  const reset = () => { setCity(""); setService(""); setMaxPrice(""); setVerifiedOnly(false); };

  return (
    <>
      <div className="hero-band">
        <div className="wrap hero-grid">
          <div className="hero">
            <span className="eyebrow">{t("hero.eyebrow")}</span>
            <h1>{t("hero.t1")}<em>{t("hero.t2")}</em></h1>
            <p>{t("hero.lead")}</p>
            <ul className="trust">
              {(["trust.1", "trust.2", "trust.3", "trust.4"] as const).map((k) => <li key={k}>{t(k)}</li>)}
            </ul>
          </div>
          <div className="search-card">
            <PeekingCat />
            <h2>{t("search.title")}</h2>
            <div className="filters" role="search">
              <label className="field"><span>{t("f.city")}</span>
                <select id="flt-city" value={city} onChange={(e) => setCity(e.target.value)}>
                  <option value="">{t("all.cities")}</option>
                  {CITIES.map((c) => <option key={c}>{c}</option>)}
                </select>
              </label>
              <label className="field"><span>{t("f.service")}</span>
                <select id="flt-service" value={service} onChange={(e) => setService(e.target.value as Service | "")}>
                  <option value="">{t("all.services")}</option>
                  {SERVICES.map((k) => <option key={k} value={k}>{t(`svc.${k}`)}</option>)}
                  <option value="grooming">{t("f.anyGrooming")}</option>
                </select>
              </label>
              <label className="field"><span>{t("f.maxPrice")}</span>
                <input id="flt-max" type="number" min="0" step="100" inputMode="numeric" value={maxPrice} onChange={(e) => setMaxPrice(e.target.value)} />
              </label>
              <label className="field"><span>{t("f.sort")}</span>
                <select id="flt-sort" value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
                  <option value="rating">{t("sort.rating")}</option>
                  <option value="price">{t("sort.price")}</option>
                  <option value="new">{t("sort.new")}</option>
                </select>
              </label>
            </div>
            <button className="btn" type="button" onClick={() => resultsRef.current?.scrollIntoView({ behavior: "smooth" })}>{t("search.cta")}</button>
            <Link className="post-link" to="/requests/new">{t("post.cta")}</Link>
          </div>
        </div>
      </div>

      <div className="wrap" id="resultsTop" ref={resultsRef}>
        <div className="results-head"><h2>{t("results.title")}</h2></div>
        {error && <div className="notice">{t("error")}</div>}
        <div className="count-row">
          <p className="count" aria-live="polite">
            {sitters == null ? t("loading") : list.length === 1 ? t("count.one") : t("count.many", { n: list.length })}
          </p>
          <label className="check"><input type="checkbox" checked={verifiedOnly} onChange={(e) => setVerifiedOnly(e.target.checked)} /> <span>{t("f.verified")}</span></label>
        </div>
        <div className="grid">
          {sitters != null && !error && list.length === 0 && (
            sitters.length === 0
              ? <Empty title={t("empty.none.t")} text={t("empty.none.p")} action={<Link className="btn" to="/dashboard">{t("empty.cta")}</Link>} />
              : <Empty title={t("empty.filter.t")} text={t("empty.filter.p")} action={<button className="btn btn-ghost" type="button" onClick={reset}>{t("empty.reset")}</button>} />
          )}
          {list.map((s) => <SitterCard key={s.id} sitter={s} rating={ratings.get(s.id)} service={service} photos={photoCounts.get(s.id)} />)}
        </div>
        <div className="post-band">
          <div>
            <h3>{t("post.bandT")}</h3>
            <p className="muted">{t("post.bandP")}</p>
          </div>
          <Link className="btn" to="/requests/new">{t("post.btn")}</Link>
        </div>
      </div>

      <section className="how">
        <div className="wrap">
          <h2>{t("how.title")}</h2>
          <ol>
            {([1, 2, 3, 4] as const).map((n) => (
              <li key={n}><span className="num">{n}</span><h3>{t(`how.${n}t`)}</h3><p>{t(`how.${n}p`)}</p></li>
            ))}
          </ol>
        </div>
      </section>

      <section className="values">
        <div className="wrap">
          <h2>{t("values.title")}</h2>
          <p className="lead2">{t("values.lead")}</p>
          <div className="values-grid">
            {([1, 2, 3] as const).map((n) => (
              <div className="value" key={n}><h3>{t(`values.${n}t`)}</h3><p>{t(`values.${n}p`)}</p></div>
            ))}
          </div>
        </div>
      </section>

      <section className="hotel">
        <div className="wrap hotel-inner">
          <div>
            <h2>{t("hotel.title")}</h2>
            <p>{t("hotel.p")}</p>
          </div>
          <a className="btn" href="https://themeowtel.al" target="_blank" rel="noopener">{t("hotel.cta")}</a>
        </div>
      </section>
    </>
  );
}
