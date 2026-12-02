import { useEffect, useRef, useState } from "react";
import { Link, Navigate, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { fmtStamp } from "../lib/format";
import { useAuth } from "../lib/auth";
import { useI18n } from "../lib/i18n";
import { notificationLink, notificationText } from "./ui";

function useClickOutside(onOutside: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const h = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) onOutside(); };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, [onOutside]);
  return ref;
}

function Bell() {
  const { t, lang } = useI18n();
  const { notifications, unread, markAllRead } = useAuth();
  const [open, setOpen] = useState(false);
  const ref = useClickOutside(() => setOpen(false));
  const navigate = useNavigate();
  return (
    <div className="rel" ref={ref}>
      <button type="button" className="icon-btn" aria-label={t("nav.notifications")} aria-expanded={open} onClick={() => setOpen(!open)}>
        🔔{unread > 0 && <span className="badge">{unread > 9 ? "9+" : unread}</span>}
      </button>
      {open && (
        <div className="menu" role="menu">
          <div className="menu-head">
            <strong>{t("n.title")}</strong>
            {unread > 0 && <button type="button" className="linkbtn" onClick={markAllRead}>{t("n.markAll")}</button>}
          </div>
          {notifications.length === 0 && <p className="muted" style={{ padding: "4px 12px" }}>{t("n.empty")}</p>}
          {notifications.map((n) => (
            <button
              key={n.id}
              type="button"
              className={"menu-item" + (n.read_at ? "" : " unread")}
              onClick={() => { setOpen(false); navigate(notificationLink(n)); }}
            >
              {notificationText(n, t, lang)}
              <small>{fmtStamp(n.created_at, lang)}</small>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function AccountMenu({ sitterBadge }: { sitterBadge: number }) {
  const { t } = useI18n();
  const { profile, email, mySitter, signOut } = useAuth();
  const [open, setOpen] = useState(false);
  const ref = useClickOutside(() => setOpen(false));
  const navigate = useNavigate();
  const initial = (profile?.full_name || email || "?").trim()[0]?.toUpperCase();
  return (
    <div className="rel" ref={ref}>
      <button type="button" className="icon-btn" aria-label={t("nav.account")} aria-expanded={open} onClick={() => setOpen(!open)}>
        <strong>{initial}</strong>
        {sitterBadge > 0 && <span className="badge">{sitterBadge > 9 ? "9+" : sitterBadge}</span>}
      </button>
      {open && (
        <div className="menu account-menu" role="menu">
          <div className="menu-head"><small className="muted" style={{ overflowWrap: "anywhere" }}>{email}</small></div>
          {profile?.is_admin ? (
            <Link className="menu-item" to="/admin" onClick={() => setOpen(false)}>{t("nav.adminPanel")}</Link>
          ) : <>
          {mySitter
            ? <Link className="menu-item" to="/my?tab=jobs" onClick={() => setOpen(false)}>{t("nav.myJobs")}</Link>
            : <Link className="menu-item" to="/my?tab=requests" onClick={() => setOpen(false)}>{t("nav.requests")}</Link>}
          <Link className="menu-item" to="/my?tab=bookings" onClick={() => setOpen(false)}>{t("nav.bookings")}</Link>
          {/* clients edit the public profile sitters see; sitters have theirs under My Profile */}
          {!mySitter && <Link className="menu-item" to="/profile" onClick={() => setOpen(false)}>{t("nav.profile")}</Link>}
          {mySitter && (
            <Link className="menu-item" to="/dashboard" onClick={() => setOpen(false)}>
              {t("nav.sitterProfile")}
              {sitterBadge > 0 && <span className="badge">{sitterBadge}</span>}
            </Link>
          )}
          </>}
          <Link className="menu-item" to="/account" onClick={() => setOpen(false)}>{t("nav.account")}</Link>
          <button type="button" className="menu-item" onClick={async () => { setOpen(false); await signOut(); navigate("/"); }}>{t("nav.logout")}</button>
        </div>
      )}
    </div>
  );
}

function Suspended({ reason }: { reason: string | null }) {
  const { t } = useI18n();
  const { signOut } = useAuth();
  return (
    <main>
      <div className="wrap">
        <div className="auth-card">
          <h1>{t("susp.title")}</h1>
          <p style={{ margin: 0 }}>{t("susp.p")}</p>
          {reason && <p className="muted" style={{ margin: 0 }}>{t("susp.reason")} {reason}</p>}
          <button className="btn" type="button" onClick={() => signOut()}>{t("nav.logout")}</button>
        </div>
      </div>
    </main>
  );
}

export default function Layout() {
  const { t, lang, setLang } = useI18n();
  const { userId, profile, mySitter, sitterReady, notifications } = useAuth();
  const location = useLocation();
  const { pathname } = location;
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  const unread = (kinds: string[]) => notifications.filter((n) => !n.read_at && kinds.includes(n.kind)).length;
  // what's new on "My sitter profile" (updates from us, the verified badge) vs on the Dashboard (bookings, requests, jobs)
  const sitterBadge = unread(["announcement", "sitter_verified"]);
  const dashBadge = unread(["booking_accepted", "booking_declined", "booking_completed", "job_application", "booking_done_by_sitter",
    ...(mySitter ? ["booking_new", "booking_cancelled", "job_hired", "job_declined", "booking_done_by_client"] : [])]);
  // one unread "message_new" notification per conversation with unread messages
  const chatBadge = unread(["message_new"]);
  const isAdmin = !!profile?.is_admin;

  // admin accounts only manage the site: the client and sitter pages send them to the admin panel
  // (they can still look at public pages, and read any conversation from the panel)
  const clientOnly = /^\/(my|jobs|dashboard|bookings|requests)(\/|$)/.test(pathname) || pathname === "/messages";
  if (isAdmin && clientOnly) return <Navigate to="/admin" replace />;

  // new accounts choose what they're here for first (onboarding); only the welcome, legal and account pages stay open
  const openWhileOnboarding = /^\/(welcome|login|reset-password|privacy|terms|account)(\/|$)/.test(pathname);
  if (profile && !profile.onboarded_at && !isAdmin && !openWhileOnboarding) return <Navigate to="/welcome" replace />;

  // a suspended account: its session can outlive the suspension by up to an hour, so show why and let them log out
  if (profile?.suspended_at) return <Suspended reason={profile.suspended_reason} />;

  // sitters *land* on the open jobs (filtered to their city): when they first open the site or just logged in.
  // Clicking Home or the logo afterwards shows the main page as usual.
  const landing = location.key === "default" || (location.state as { landing?: boolean } | null)?.landing === true;
  if (mySitter && pathname === "/" && landing) return <Navigate to="/jobs" replace />;
  // until we know whether a signed-in person is a sitter, don't flash the main page at them on arrival
  const holdHome = !!userId && !sitterReady && pathname === "/" && landing;
  const home = isAdmin ? "/admin" : "/";

  return (
    <>
      <header className="top">
        <div className="wrap top-inner">
          <Link to={home} className="logo"><span className="logo-mark" aria-hidden="true">🐾</span>The Meowcare</Link>
          <nav className="tabs">
            {isAdmin ? <>
              <NavLink to="/admin">{t("nav.adminPanel")}</NavLink>
              <NavLink to="/" end>{t("nav.viewSite")}</NavLink>
            </> : mySitter ? <>
              {/* sitters offer the services rather than look for them, so for them it's just the main page */}
              <NavLink to="/" end>{t("nav.home")}</NavLink>
              <NavLink to="/my">{t("nav.dashboard")}{dashBadge > 0 && <span className="badge">{dashBadge}</span>}</NavLink>
              <NavLink to="/jobs">{t("nav.sitters")}</NavLink>
            </> : <>
              <NavLink to="/" end>{t("nav.find")}</NavLink>
              {userId && <NavLink to="/my">{t("nav.dashboard")}{dashBadge > 0 && <span className="badge">{dashBadge}</span>}</NavLink>}
              {/* signed-in people without a sitter profile get the sign-up form instead of the job board */}
              {userId && sitterReady && !mySitter
                ? <NavLink to="/dashboard">{t("nav.becomeSitter")}</NavLink>
                : <NavLink to="/jobs">{t("nav.sitters")}</NavLink>}
            </>}
          </nav>
          <div className="top-actions">
            <button className="lang" type="button" onClick={() => setLang(lang === "sq" ? "en" : "sq")}>{lang === "sq" ? "EN" : "SQ"}</button>
            {userId ? (
              <>
                {!isAdmin && (
                  <Link className="icon-btn" to="/messages" aria-label={t("nav.messages")} title={t("nav.messages")}>
                    💬{chatBadge > 0 && <span className="badge">{chatBadge > 9 ? "9+" : chatBadge}</span>}
                  </Link>
                )}
                <Bell />
                <AccountMenu sitterBadge={mySitter ? sitterBadge : 0} />
              </>
            ) : (
              <>
                <Link className="btn btn-sm btn-ghost" to="/login">{t("nav.login")}</Link>
                <Link className="btn btn-sm" to="/login?mode=signup">{t("nav.signup")}</Link>
              </>
            )}
          </div>
        </div>
      </header>
      <main>
        {holdHome ? null : <Outlet />}
      </main>
      <footer>
        <div className="wrap foot">
          <div>
            <strong>🐾 The Meowcare</strong><br /><span>{t("footer")}</span>
            <br /><Link to="/privacy">{t("legal.privacy")}</Link> · <Link to="/terms">{t("legal.terms")}</Link>
          </div>
          <div>
            <a href="https://themeowtel.al" target="_blank" rel="noopener">themeowtel.al</a> · Instagram @themeowtel.al
            <br />WhatsApp: +355 68 990 0950
          </div>
        </div>
      </footer>
    </>
  );
}
