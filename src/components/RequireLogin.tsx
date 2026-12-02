import type { ReactNode } from "react";
import { Link, useLocation } from "react-router-dom";
import { useAuth } from "../lib/auth";
import { useI18n } from "../lib/i18n";
import { authLinkError } from "../lib/supabase";

export default function RequireLogin({ children, message }: { children: ReactNode; message?: string }) {
  const { ready, userId } = useAuth();
  const { t } = useI18n();
  const { pathname, search } = useLocation();
  if (!ready) return <div className="wrap join"><p className="muted">{t("loading")}</p></div>;
  if (!userId) {
    const next = encodeURIComponent(pathname + search);
    return (
      <div className="wrap">
        <div className="auth-card">
          {/* an email link that was already used or expired: say so, instead of a bare "log in" */}
          {authLinkError && <div className="notice" style={{ margin: 0 }}>{t("auth.linkUsed")}</div>}
          <p style={{ margin: 0 }}>{message ?? t("needLogin")}</p>
          <Link className="btn" to={`/login?next=${next}`}>{t("nav.login")}</Link>
          <Link className="btn btn-ghost" to={`/login?mode=signup&next=${next}`}>{t("nav.signup")}</Link>
        </div>
      </div>
    );
  }
  return <>{children}</>;
}
