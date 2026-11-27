import { useSearchParams } from "react-router-dom";
import { useAuth } from "../lib/auth";
import { useI18n } from "../lib/i18n";
import RequireLogin from "../components/RequireLogin";
import Bookings from "./Bookings";
import Requests from "./Requests";

type Tab = "bookings" | "requests";

/** The client's dashboard: their bookings and their job requests, one at a time behind two tabs. */
function MyDashboardInner() {
  const { t } = useI18n();
  const { notifications } = useAuth();
  const [params, setParams] = useSearchParams();
  const tab: Tab = params.get("tab") === "requests" ? "requests" : "bookings";
  const unread = (kinds: string[]) => notifications.filter((n) => !n.read_at && kinds.includes(n.kind)).length;
  const tabs: [Tab, string, number][] = [
    ["bookings", t("trips.title"), unread(["booking_accepted", "booking_declined", "booking_completed"])],
    ["requests", t("reqs.title"), unread(["job_application"])],
  ];

  return (
    <div className="wrap join">
      <h1 className="page-title">{t("my.title")}</h1>
      <nav className="subtabs" role="tablist">
        {tabs.map(([k, label, n]) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setParams({ tab: k })}>
            {label}{n > 0 && <span className="badge">{n}</span>}
          </button>
        ))}
      </nav>
      {tab === "bookings" ? <Bookings /> : <Requests />}
    </div>
  );
}

export default function MyDashboard() {
  return <RequireLogin><MyDashboardInner /></RequireLogin>;
}
