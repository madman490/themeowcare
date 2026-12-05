import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { CITIES, lowestGroomPrice, lowestPrice, priceOf, SERVICES } from "../lib/format";
import { useI18n } from "../lib/i18n";
import { useAuth } from "../lib/auth";
import { locateCity } from "../lib/nearestCity";
import { groomingPrices, SITTER_COLUMNS, supabase } from "../lib/supabase";
import type { Rating, Service, Sitter } from "../lib/types";
import { Empty, SitterCard } from "../components/ui";
import { FAQ, FaqList } from "./Faq";

type Sort = "rating" | "price" | "new" | "verified";
const CITY_KEY = "mw.city"; // the city the person last picked ("" = all cities)
const GEO_KEY = "mw.geoAsked"; // we asked this browser for its location once
const NEAR_ME = "__near"; // the "Near me" choice in the City list

/** The price a card is compared on: the chosen service, else sitting (per visit), else grooming (per service). */
function priceFor(s: Sitter, service: Service | ""): number | null {
  if (service === "grooming") return lowestGroomPrice(s);
  if (service) return s.offers_sitting ? priceOf(s, service) : null;
  return (s.offers_sitting ? lowestPrice(s) : null) ?? lowestGroomPrice(s);
}

/** Four real cats resting their paws on the top edge of the search card. */
function PeekingCat() {
  return <img className="peek-cats" src="/brand/peek-cats.webp" width={1000} height={349} alt="" aria-hidden="true" />;
}
/** Line icons for the service tiles, drawn in the current text colour. */
function TileIcon({ kind }: { kind: "sitters" | "groomers" | "request" | "hotel" | "transport" }) {
  const d = {
    sitters: <><path d="M3.5 11 12 4l8.5 7v9.5h-17Z" /><path d="M12 17.5c-2.6-1.7-3.4-3-2.6-4 .7-.8 1.9-.6 2.6.4.7-1 1.9-1.2 2.6-.4.8 1 0 2.3-2.6 4Z" /></>,
    groomers: <><circle cx="6.5" cy="6.5" r="2.8" /><circle cx="6.5" cy="17.5" r="2.8" /><path d="M8.6 8.4 20 19M8.6 15.6 20 5" /></>,
    request: <><rect x="5" y="4.5" width="14" height="16" rx="2.5" /><path d="M9 3.5h6v3H9zM8.5 11h7M8.5 15h4.5" /></>,
    transport: <><path d="M4 16.5V12l2-5h12l2 5v4.5" /><path d="M3.5 12h17v4.5h-17zM7 16.5V19M17 16.5V19" /><circle cx="7.5" cy="14.2" r=".6" /><circle cx="16.5" cy="14.2" r=".6" /></>,
    hotel: <><path d="M3 19V6.5M3 15h18v4M21 15v-2.5a3 3 0 0 0-3-3h-7.5V15" /><circle cx="6.8" cy="11.5" r="1.8" /></>,
  }[kind];
  return <svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{d}</svg>;
}

export default function Home() {
  const { t, lang } = useI18n();
  const [sitters, setSitters] = useState<Sitter[] | null>(null);
  const [ratings, setRatings] = useState<Map<string, Rating>>(new Map());
  const [photoCounts, setPhotoCounts] = useState<Map<string, number>>(new Map());
  const [error, setError] = useState(false);
  const [city, setCity] = useState("");
  const [service, setService] = useState<Service | "">("");
  const [maxPrice, setMaxPrice] = useState("");
  const [sort, setSort] = useState<Sort>("rating");
  const [onlySitting, setOnlySitting] = useState(false);
  const [locating, setLocating] = useState(false);
  const resultsRef = useRef<HTMLDivElement>(null);
  const { userId, mySitter } = useAuth();

  // The city starts as the one the person last picked; otherwise the city on their profile;
  // otherwise, for visitors, the nearest city to where they are (the browser asks them once).
  const picked = useRef(false);
  const chooseCity = (c: string) => {
    picked.current = true;
    setCity(c);
    try { localStorage.setItem(CITY_KEY, c); } catch { /* private mode: just don't remember */ }
  };
  const autoCity = useCallback((c: string | null | undefined) => {
    if (c && !picked.current && (CITIES as readonly string[]).includes(c)) setCity(c);
  }, []);
  const nearMe = async () => {
    setLocating(true);
    const c = await locateCity();
    setLocating(false);
    if (c) chooseCity(c);
  };
  useEffect(() => {
    let saved: string | null = null, asked = false;
    try { saved = localStorage.getItem(CITY_KEY); asked = localStorage.getItem(GEO_KEY) === "1"; } catch { /* ignore */ }
    if (saved !== null) { picked.current = true; setCity((CITIES as readonly string[]).includes(saved) ? saved : ""); return; }
    if (mySitter) return autoCity(mySitter.city);
    if (userId) {
      supabase.from("client_profiles").select("city").eq("id", userId).maybeSingle()
        .then(({ data }) => autoCity((data as { city: string | null } | null)?.city));
      return;
    }
    // visitors: ask for the location once; after that only use it when they already allowed it
    (async () => {
      let granted = false;
      try { granted = (await navigator.permissions?.query({ name: "geolocation" }))?.state === "granted"; } catch { /* ignore */ }
      if (!granted && asked) return;
      try { localStorage.setItem(GEO_KEY, "1"); } catch { /* ignore */ }
      autoCity(await locateCity());
    })();
  }, [userId, mySitter, autoCity]);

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
      if (sort === "verified" && !s.verified) return false;
      if (onlySitting && !s.offers_sitting) return false;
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
  }, [sitters, ratings, city, service, maxPrice, sort, onlySitting]);

  const reset = () => { chooseCity(""); setService(""); setMaxPrice(""); setSort("rating"); setOnlySitting(false); };
  const showResults = () => resultsRef.current?.scrollIntoView({ behavior: "smooth" });
  // the tiles toggle: a second click on the active one shows everyone again
  const pickSitters = () => { const on = !onlySitting; setOnlySitting(on); if (on && service === "grooming") setService(""); if (on) showResults(); };
  const pickGroomers = () => { const on = service !== "grooming"; setService(on ? "grooming" : ""); if (on) { setOnlySitting(false); showResults(); } };

  return (
    <>
      <div className="hero-band">
        <div className="wrap hero-grid">
          <div className="hero">
            <span className="eyebrow">{t("hero.eyebrow")}</span>
            {/* one short sentence per line: "Every cat. / Every care. / One place." */}
            <h1>{t("hero.t1").trim().split(/(?<=\.)\s+/).map((line) => <span className="hero-line" key={line}>{line}</span>)}<em className="hero-line">{t("hero.t2")}</em></h1>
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
                {/* "Near me" is the first choice in the list: picking it asks the browser for the location */}
                <select id="flt-city" value={locating ? NEAR_ME : city} disabled={locating}
                  onChange={(e) => (e.target.value === NEAR_ME ? nearMe() : chooseCity(e.target.value))}>
                  <option value={NEAR_ME}>📍 {locating ? t("f.locating") : t("f.nearMe")}</option>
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
            </div>
            <button className="btn" type="button" onClick={() => resultsRef.current?.scrollIntoView({ behavior: "smooth" })}>{t("search.cta")}</button>
            <Link className="post-link" to="/requests/new">{t("post.cta")}</Link>
          </div>
        </div>
      </div>

      <nav id="services" className="wrap svc-tiles" aria-label={t("tile.label")}>
        <button type="button" className="svc-tile" aria-pressed={onlySitting} onClick={pickSitters}>
          <TileIcon kind="sitters" /><strong>{t("tile.sitters")}</strong><span>{t("tile.sittersP")}</span>
        </button>
        <button type="button" className="svc-tile" aria-pressed={service === "grooming"} onClick={pickGroomers}>
          <TileIcon kind="groomers" /><strong>{t("tile.groomers")}</strong><span>{t("tile.groomersP")}</span>
        </button>
        {/* transport is part of the plan but not bookable yet */}
        <div className="svc-tile soon" aria-disabled="true">
          <TileIcon kind="transport" /><strong>{t("tile.transport")}</strong><span className="soon-chip">{t("tile.soon")}</span>
        </div>
        <a className="svc-tile" href="https://themeowtel.al" target="_blank" rel="noopener">
          <TileIcon kind="hotel" /><strong>{t("tile.hotel")}</strong><span>{t("tile.hotelP")}</span>
        </a>
        <Link className="svc-tile svc-request" to="/requests/new">
          <TileIcon kind="request" /><strong>{t("tile.request")}</strong><span>{t("tile.requestP")}</span>
        </Link>
      </nav>

      <div className="wrap" id="resultsTop" ref={resultsRef}>
        <div className="results-head"><h2>{t("results.title")}</h2></div>
        {error && <div className="notice">{t("error")}</div>}
        <div className="count-row">
          <p className="count" aria-live="polite">
            {sitters == null ? t("loading") : list.length === 1 ? t("count.one") : t("count.many", { n: list.length })}
          </p>
          <label className="sort-pick">
            <span className="sort-ico" aria-hidden="true">⇅</span>
            <select id="flt-sort" aria-label={t("f.sort")} value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
              <option value="rating">{t("sort.rating")}</option>
              <option value="price">{t("sort.price")}</option>
              <option value="new">{t("sort.new")}</option>
              <option value="verified">{t("f.verified")}</option>
            </select>
          </label>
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

      <section className="faq-home">
        <div className="wrap faq-home-inner">
          <div>
            <h2>{t("faq.homeT")}</h2>
            <p className="muted">{t("faq.lead")}</p>
            <Link className="faq-all" to="/faq">{t("faq.all")}</Link>
          </div>
          <FaqList items={FAQ[lang][0].items.slice(1, 6)} />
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
