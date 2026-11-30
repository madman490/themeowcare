import { useSearchParams } from "react-router-dom";
import { useAuth } from "../lib/auth";
import { useI18n } from "../lib/i18n";
import RequireLogin from "../components/RequireLogin";
import Bookings from "./Bookings";
import Requests from "./Requests";
import { MyJobs } from "./Jobs";
import { Inbox } from "./Dashboard";

type Tab = "bookings" | "requests" | "jobs";

/**
 * The dashboard, one list at a time behind two tabs: bookings, then the client's job requests,
 * or for sitters the jobs they've applied to.
 */
function MyDashboardInner() {
  const { t } = useI18n();
  const { notifications, mySitter } = useAuth();
  const [params, setParams] = useSearchParams();
  const second: Tab = mySitter ? "jobs" : "requests";
  const asked = params.get("tab");
  const tab: Tab = asked === "requests" || asked === "jobs" ? second : "bookings";
  const unread = (kinds: string[]) => notifications.filter((n) => !n.read_at && kinds.includes(n.kind)).length;
  const tabs: [Tab, string, number][] = [
    ["bookings", t("trips.title"), unread(["booking_accepted", "booking_declined", "booking_completed", "booking_done_by_sitter",
      ...(mySitter ? ["booking_new", "booking_cancelled", "job_hired", "booking_done_by_client"] : [])])],
    mySitter
      ? ["jobs", t("nav.myJobs"), unread(["job_declined"])]
      : ["requests", t("reqs.title"), unread(["job_application"])],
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
      {tab === "jobs" ? <MyJobs />
        : tab === "requests" ? <Requests />
        : mySitter ? <SitterBookings />
        : <Bookings />}
    </div>
  );
}

/** For sitters: the bookings clients made with them (accept / decline / complete), then any they made as a client. */
function SitterBookings() {
  const { t } = useI18n();
  return (
    <section id="bookings" className="dash-section">
      <p className="muted">{t("my.sitterLead")}</p>
      <div className="panel"><Inbox /></div>
      <Bookings extra />
    </section>
  );
}

export default function MyDashboard() {
  return <RequireLogin><MyDashboardInner /></RequireLogin>;
}
