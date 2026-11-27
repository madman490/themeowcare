import { useEffect, useRef, useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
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
          {mySitter
            ? <Link className="menu-item" to="/my?tab=jobs" onClick={() => setOpen(false)}>{t("nav.myJobs")}</Link>
            : <Link className="menu-item" to="/my?tab=requests" onClick={() => setOpen(false)}>{t("nav.requests")}</Link>}
          <Link className="menu-item" to="/my?tab=bookings" onClick={() => setOpen(false)}>{t("nav.bookings")}</Link>
          {mySitter && (
            <Link className="menu-item" to="/dashboard" onClick={() => setOpen(false)}>
              {t("nav.sitterProfile")}
              {sitterBadge > 0 && <span className="badge">{sitterBadge}</span>}
            </Link>
          )}
          <Link className="menu-item" to="/account" onClick={() => setOpen(false)}>{t("nav.account")}</Link>
          <button type="button" className="menu-item" onClick={async () => { setOpen(false); await signOut(); navigate("/"); }}>{t("nav.logout")}</button>
        </div>
      )}
    </div>
  );
}

export default function Layout() {
  const { t, lang, setLang } = useI18n();
  const { userId, profile, mySitter, sitterReady, notifications } = useAuth();
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  const unread = (kinds: string[]) => notifications.filter((n) => !n.read_at && kinds.includes(n.kind)).length;
  // what's new on "My sitter profile" (updates from us, the verified badge) vs on the Dashboard (bookings, requests, jobs)
  const sitterBadge = unread(["announcement", "sitter_verified"]);
  const dashBadge = unread(["booking_accepted", "booking_declined", "booking_completed", "job_application",
    ...(mySitter ? ["booking_new", "booking_cancelled", "job_hired", "job_declined"] : [])]);
  // one unread "message_new" notification per conversation with unread messages
  const chatBadge = unread(["message_new"]);

  return (
    <>
      <header className="top">
        <div className="wrap top-inner">
          <Link to="/" className="logo"><span className="logo-mark" aria-hidden="true">🐾</span>The Meowcare</Link>
          <nav className="tabs">
            <NavLink to="/" end>{t("nav.find")}</NavLink>
            {userId && <NavLink to="/my">{t("nav.dashboard")}{dashBadge > 0 && <span className="badge">{dashBadge}</span>}</NavLink>}
            {/* signed-in people without a sitter profile get the sign-up form instead of the job board */}
            {userId && sitterReady && !mySitter
              ? <NavLink to="/dashboard">{t("nav.becomeSitter")}</NavLink>
              : <NavLink to="/jobs">{t("nav.sitters")}</NavLink>}
            {profile?.is_admin && <NavLink to="/admin">{t("nav.admin")}</NavLink>}
          </nav>
          <div className="top-actions">
            <button className="lang" type="button" onClick={() => setLang(lang === "sq" ? "en" : "sq")}>{lang === "sq" ? "EN" : "SQ"}</button>
            {userId ? (
              <>
                <Link className="icon-btn" to="/messages" aria-label={t("nav.messages")} title={t("nav.messages")}>
                  💬{chatBadge > 0 && <span className="badge">{chatBadge > 9 ? "9+" : chatBadge}</span>}
                </Link>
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
        <Outlet />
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
