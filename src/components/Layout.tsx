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

function AccountMenu() {
  const { t } = useI18n();
  const { profile, email, signOut } = useAuth();
  const [open, setOpen] = useState(false);
  const ref = useClickOutside(() => setOpen(false));
  const navigate = useNavigate();
  const initial = (profile?.full_name || email || "?").trim()[0]?.toUpperCase();
  return (
    <div className="rel" ref={ref}>
      <button type="button" className="icon-btn" aria-label={t("nav.account")} aria-expanded={open} onClick={() => setOpen(!open)}>
        <strong>{initial}</strong>
      </button>
      {open && (
        <div className="menu account-menu" role="menu">
          <div className="menu-head"><small className="muted" style={{ overflowWrap: "anywhere" }}>{email}</small></div>
          <Link className="menu-item" to="/account" onClick={() => setOpen(false)}>{t("nav.account")}</Link>
          <button type="button" className="menu-item" onClick={async () => { setOpen(false); await signOut(); navigate("/"); }}>{t("nav.logout")}</button>
        </div>
      )}
    </div>
  );
}

export default function Layout() {
  const { t, lang, setLang } = useI18n();
  const { userId, profile, mySitter, notifications } = useAuth();
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  const sitterBadge = notifications.filter((n) => !n.read_at && ["booking_new", "booking_cancelled", "announcement", "sitter_verified"].includes(n.kind)).length;

  return (
    <>
      <header className="top">
        <div className="wrap top-inner">
          <Link to="/" className="logo"><span className="logo-mark" aria-hidden="true">🐾</span>The Meowcare</Link>
          <nav className="tabs">
            <NavLink to="/" end>{t("nav.find")}</NavLink>
            {userId && <NavLink to="/bookings">{t("nav.bookings")}</NavLink>}
            <NavLink to="/dashboard">
              {t("nav.sitters")}
              {mySitter && sitterBadge > 0 && <span className="badge">{sitterBadge}</span>}
            </NavLink>
            {profile?.is_admin && <NavLink to="/admin">{t("nav.admin")}</NavLink>}
          </nav>
          <div className="top-actions">
            <button className="lang" type="button" onClick={() => setLang(lang === "sq" ? "en" : "sq")}>{lang === "sq" ? "EN" : "SQ"}</button>
            {userId ? (
              <>
                <Bell />
                <AccountMenu />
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
