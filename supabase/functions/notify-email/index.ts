// Sends an email for every new row in public.notifications.
// Triggered by a Supabase Database Webhook (table: notifications, event: INSERT).
//
// Emails are delivered through ZeptoMail (Zoho's transactional email service).
//
// Secrets (Supabase dashboard -> Edge Functions -> Secrets):
//   ZEPTOMAIL_TOKEN      the Mail Agent's "Send Mail Token" (only the token, without "Zoho-enczapikey")
//   ZEPTOMAIL_HOST       api.zeptomail.eu for EU accounts (zoho.eu), api.zeptomail.com otherwise
//   EMAIL_FROM_ADDRESS   e.g. care@themeowtel.al (must be on a domain verified in ZeptoMail)
//   EMAIL_FROM_NAME      e.g. The Meowcare
//   SITE_URL             the live website, e.g. https://themeowcare.vercel.app
//   WEBHOOK_SECRET       any long random string; the webhook sends it in the "x-webhook-secret" header
// SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided automatically.

import { createClient } from "jsr:@supabase/supabase-js@2";

type Lang = "sq" | "en";
interface NotificationRow {
  id: string;
  user_id: string;
  kind: string;
  data: Record<string, unknown>;
  booking_id: string | null;
}

const env = (k: string) => Deno.env.get(k) ?? "";
const SITE_URL = env("SITE_URL").replace(/\/$/, "") || "http://localhost:5173";
// how people reach the team (optional secrets CONTACT_EMAIL / CONTACT_WHATSAPP override these)
const CONTACT_EMAIL = env("CONTACT_EMAIL") || "info@themeowtel.al";
const CONTACT_WHATSAPP = env("CONTACT_WHATSAPP") || "+355 68 990 0950";
const contactLine = (sq: boolean, lead: string) =>
  `${lead}, ${sq ? "na kontaktoni" : "contact us"}: ${CONTACT_EMAIL} · WhatsApp ${CONTACT_WHATSAPP}.`;

const esc = (v: unknown) =>
  String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

const SERVICE: Record<Lang, Record<string, string>> = {
  sq: { short: "Vizitë e shkurtër (30 min)", long: "Vizitë e gjatë (60 min)", night: "Qëndrim nate", grooming: "Grooming për macen" },
  en: { short: "Short visit (30 min)", long: "Long visit (60 min)", night: "Overnight stay", grooming: "Cat grooming" },
};

function fmtDate(iso: unknown, lang: Lang) {
  const d = new Date(`${iso}T00:00:00Z`);
  return isNaN(d.getTime()) ? String(iso ?? "") : d.toLocaleDateString(lang === "sq" ? "sq-AL" : "en-GB", { day: "numeric", month: "long", timeZone: "UTC" });
}

function render(n: NotificationRow, lang: Lang): { subject: string; lines: string[]; cta: string; link: string } {
  const d = n.data;
  // grooming is one appointment, so a single date; sitting is a range
  const dates = d.start_date && d.start_date === d.end_date ? fmtDate(d.start_date, lang) : `${fmtDate(d.start_date, lang)} → ${fmtDate(d.end_date, lang)}`;
  const svc = SERVICE[lang][String(d.service)] ?? "";
  const total = d.estimated_total != null ? `${Number(d.estimated_total).toLocaleString("en-US")} L` : "";
  const sq = lang === "sq";
  switch (n.kind) {
    case "booking_new":
      return {
        subject: sq ? `Kërkesë e re nga ${d.client_name}` : `New booking request from ${d.client_name}`,
        lines: [
          sq ? `${d.client_name} ju dërgoi një kërkesë për rezervim.` : `${d.client_name} sent you a booking request.`,
          `${svc} · ${dates} · ${d.cats} ${sq ? "mace" : "cat(s)"} · ${total}`,
          sq ? "Pranojeni ose refuzojeni nga paneli juaj." : "Accept or decline it from your dashboard.",
        ],
        cta: sq ? "Hap rezervimet" : "Open bookings",
        link: `${SITE_URL}/dashboard?tab=bookings`,
      };
    case "booking_accepted":
      return {
        subject: sq ? `${d.sitter_name} pranoi rezervimin tuaj` : `${d.sitter_name} accepted your booking`,
        lines: [
          sq ? `Lajm i mirë! ${d.sitter_name} pranoi kërkesën tuaj.` : `Good news! ${d.sitter_name} accepted your request.`,
          `${svc} · ${dates} · ${total}`,
          sq ? "Shkruajini në WhatsApp për të lënë takimin e njohjes." : "Message them on WhatsApp to arrange the meet & greet.",
        ],
        cta: sq ? "Shiko rezervimin" : "View booking",
        link: `${SITE_URL}/bookings`,
      };
    case "booking_declined":
      return {
        subject: sq ? `${d.sitter_name} nuk mund ta pranojë rezervimin` : `${d.sitter_name} can't take your booking`,
        lines: [
          sq ? `${d.sitter_name} nuk është i lirë për ${dates}.` : `${d.sitter_name} isn't available for ${dates}.`,
          sq ? "Provoni një kujdestar tjetër në The Meowcare." : "Try another sitter on The Meowcare.",
        ],
        cta: sq ? "Gjej kujdestar tjetër" : "Find another sitter",
        link: `${SITE_URL}/`,
      };
    case "booking_completed":
      return {
        subject: sq ? `Si shkoi me ${d.sitter_name}?` : `How did it go with ${d.sitter_name}?`,
        lines: [
          sq ? `Rezervimi me ${d.sitter_name} përfundoi.` : `Your booking with ${d.sitter_name} is complete.`,
          sq ? "Një vlerësim i shkurtër ndihmon pronarët e tjerë të maceve." : "A short review helps other cat owners.",
        ],
        cta: sq ? "Lini një vlerësim" : "Leave a review",
        link: `${SITE_URL}/bookings`,
      };
    case "booking_cancelled":
      return {
        subject: sq ? `${d.client_name} anuloi rezervimin` : `${d.client_name} cancelled the booking`,
        lines: [
          sq ? `${d.client_name} anuloi rezervimin për ${dates}.` : `${d.client_name} cancelled the booking for ${dates}.`,
        ],
        cta: sq ? "Hap rezervimet" : "Open bookings",
        link: `${SITE_URL}/dashboard?tab=bookings`,
      };
    case "job_application":
      return {
        subject: sq ? `${d.sitter_name} aplikoi për kërkesën tuaj` : `${d.sitter_name} applied to your request`,
        lines: [
          sq ? `${d.sitter_name} dëshiron të kujdeset për macen tuaj.` : `${d.sitter_name} would like to look after your cat.`,
          `${svc} · ${dates} · ${Number(d.price).toLocaleString("en-US")} L`,
          sq ? "Shikoni profilin dhe zgjidhni kujdestarin që ju pëlqen." : "Look at their profile and choose the sitter you like.",
        ],
        cta: sq ? "Shiko aplikimet" : "See applications",
        link: `${SITE_URL}/requests`,
      };
    case "job_hired":
      return {
        subject: sq ? `${d.client_name} ju zgjodhi!` : `${d.client_name} chose you!`,
        lines: [
          sq ? `Lajm i mirë! ${d.client_name} zgjodhi aplikimin tuaj.` : `Good news! ${d.client_name} chose your application.`,
          `${svc} · ${dates} · ${d.cats} ${sq ? "mace" : "cat(s)"} · ${total}`,
          sq ? "Telefoni i klientit është te rezervimet tuaja. Lini takimin e njohjes." : "The client's phone number is in your bookings. Arrange the meet & greet.",
        ],
        cta: sq ? "Hap rezervimet" : "Open bookings",
        link: `${SITE_URL}/dashboard?tab=bookings`,
      };
    case "job_declined":
      return {
        subject: sq ? "Kërkesa nuk është më e hapur" : "The request is no longer open",
        lines: [
          sq ? `Kërkesa e ${d.client_name} për ${dates} u mbyll pa ju zgjedhur këtë herë.` : `${d.client_name}'s request for ${dates} has closed without choosing you this time.`,
          sq ? "Ka kërkesa të tjera të hapura që ju presin." : "There are other open requests waiting for you.",
        ],
        cta: sq ? "Gjej punë" : "Find jobs",
        link: `${SITE_URL}/jobs`,
      };
    case "account_suspended":
      return {
        subject: sq ? "Llogaria juaj në The Meowcare u pezullua" : "Your The Meowcare account has been suspended",
        lines: [
          sq ? "Ekipi i The Meowcare pezulloi llogarinë tuaj. Për momentin nuk mund të hyni dhe profili e kërkesat tuaja nuk shfaqen në faqe."
             : "The Meowcare team has suspended your account. For now you can't log in, and your profile and requests are not shown on the site.",
          d.reason ? `${sq ? "Arsyeja" : "Reason"}: ${d.reason}` : (sq ? "Nuk u dha një arsye." : "No reason was given."),
          contactLine(sq, sq ? "Për më shumë informacion ose për të kërkuar heqjen e pezullimit" : "For more information or to ask for the suspension to be lifted"),
        ],
        cta: sq ? "Na shkruani" : "Write to us",
        link: `mailto:${CONTACT_EMAIL}`,
      };
    case "account_reactivated":
      return {
        subject: sq ? "Llogaria juaj në The Meowcare është sërish aktive" : "Your The Meowcare account is active again",
        lines: [
          sq ? "Pezullimi i llogarisë suaj u hoq. Mund të hyni dhe ta përdorni The Meowcare si më parë."
             : "The suspension on your account has been lifted. You can log in and use The Meowcare as before.",
          contactLine(sq, sq ? "Për çdo pyetje" : "If you have any questions"),
        ],
        cta: sq ? "Hyni në llogari" : "Log in",
        link: `${SITE_URL}/login`,
      };
    case "account_deleted":
      return d.by_admin
        ? {
          subject: sq ? "Llogaria juaj në The Meowcare u fshi" : "Your The Meowcare account has been deleted",
          lines: [
            sq ? "Ekipi i The Meowcare fshiu llogarinë tuaj dhe të dhënat që lidheshin me të (profilin, rezervimet, kërkesat dhe mesazhet)."
               : "The Meowcare team has deleted your account and the data linked to it (profile, bookings, requests and messages).",
            d.reason ? `${sq ? "Arsyeja" : "Reason"}: ${d.reason}` : (sq ? "Nuk u dha një arsye." : "No reason was given."),
            contactLine(sq, sq ? "Për më shumë informacion" : "For more information"),
          ],
          cta: sq ? "Na shkruani" : "Write to us",
          link: `mailto:${CONTACT_EMAIL}`,
        }
        : {
          subject: sq ? "Llogaria juaj në The Meowcare u fshi" : "Your The Meowcare account has been deleted",
          lines: [
            sq ? "Siç kërkuat, llogaria juaj dhe të dhënat që lidheshin me të u fshinë. Faleminderit që përdorët The Meowcare."
               : "As you asked, your account and the data linked to it have been deleted. Thank you for using The Meowcare.",
            contactLine(sq, sq ? "Nëse nuk e bëtë ju këtë" : "If this wasn't you"),
          ],
          cta: sq ? "Na shkruani" : "Write to us",
          link: `mailto:${CONTACT_EMAIL}`,
        };
    case "message_new":
      // one email per conversation until the person reads it (the database only notifies once)
      return {
        subject: sq ? `Mesazh i ri nga ${d.sender_name}` : `New message from ${d.sender_name}`,
        lines: [
          sq ? `${d.sender_name} ju shkroi në The Meowcare.` : `${d.sender_name} wrote to you on The Meowcare.`,
          sq ? "Hapni bisedën për ta lexuar dhe për t'u përgjigjur." : "Open the conversation to read it and reply.",
        ],
        cta: sq ? "Hap mesazhet" : "Open messages",
        link: `${SITE_URL}/messages/${d.conversation_id}`,
      };
    case "chat_report":
      return {
        subject: sq ? "Një bisedë u raportua" : "A conversation was reported",
        lines: [
          sq ? "Një përdorues raportoi një bisedë:" : "A user reported a conversation:",
          String(d.reason ?? ""),
        ],
        cta: sq ? "Hap bisedën" : "Open conversation",
        link: `${SITE_URL}/messages/${d.conversation_id}`,
      };
    case "welcome_client":
      return {
        subject: sq ? `Mirë se vini në The Meowcare, ${d.name}!` : `Welcome to The Meowcare, ${d.name}!`,
        lines: [
          sq ? "Llogaria juaj është gati. Tani mund të gjeni kujdestarë dhe groomer-a vetëm për mace, të krahasoni profilet dhe çmimet, dhe t'i rezervoni." : "Your account is ready. You can now find cats-only sitters and groomers, compare their profiles and prices, and book them.",
          sq ? "Nuk keni kohë të zgjidhni? Postoni një kërkesë dhe lërini ata të aplikojnë." : "No time to choose? Post a request and let them apply.",
          contactLine(sq, sq ? "Për çdo pyetje" : "If you have any questions"),
        ],
        cta: sq ? "Gjej kujdestar" : "Find a sitter",
        link: `${SITE_URL}/`,
      };
    case "application_received":
      return {
        subject: sq ? "E morëm aplikimin tuaj" : "We received your application",
        lines: [
          sq ? `Faleminderit, ${d.sitter_name}! Aplikimi juaj për të ofruar shërbime në The Meowcare u mor.` : `Thank you, ${d.sitter_name}! We received your application to offer services on The Meowcare.`,
          sq ? "Ekipi ynë do ta shqyrtojë së shpejti. Profili juaj bëhet publik pasi të miratohet; do t'ju njoftojmë me email." : "Our team will review it soon. Your profile goes public once it's approved; we'll let you know by email.",
          sq ? "Ndërkohë mund të shtoni foto pune dhe ditët kur jeni të lirë." : "Meanwhile you can add work photos and the days you're free.",
        ],
        cta: sq ? "Hap profilin tim" : "Open My Profile",
        link: `${SITE_URL}/dashboard`,
      };
    case "application_interview": {
      const when = d.at ? new Date(String(d.at)).toLocaleString(lang === "sq" ? "sq-AL" : "en-GB", { dateStyle: "full", timeStyle: "short", timeZone: "Europe/Tirane" }) : "";
      const how = d.mode === "video" ? (sq ? "me video-thirrje (ju dërgojmë lidhjen)" : "by video call (we'll send you the link)") : (sq ? "personalisht" : "in person");
      return {
        subject: sq ? "Intervista juaj në The Meowcare u caktua" : "Your The Meowcare interview is set",
        lines: [
          sq ? `${d.sitter_name}, faleminderit për aplikimin! Takohemi ${how}:` : `${d.sitter_name}, thank you for applying! We'll meet ${how}:`,
          `📅 ${when}`,
          contactLine(sq, sq ? "Nëse nuk mundeni në këtë orë" : "If this time doesn't work for you"),
        ],
        cta: sq ? "Hap aplikimin" : "Open my application",
        link: `${SITE_URL}/apply`,
      };
    }
    case "application_approved":
      return {
        subject: sq ? "Aplikimi juaj u miratua!" : "Your application was approved!",
        lines: [
          sq ? `Urime, ${d.sitter_name}! Profili juaj tani është publik në The Meowcare.` : `Congratulations, ${d.sitter_name}! Your profile is now public on The Meowcare.`,
          sq ? "Klientët mund t'ju rezervojnë dhe ju mund të aplikoni për kërkesat e hapura." : "Clients can book you, and you can apply to open requests.",
        ],
        cta: sq ? "Gjej punë" : "Find jobs",
        link: `${SITE_URL}/jobs`,
      };
    case "application_rejected":
      return {
        subject: sq ? "Aplikimi juaj nuk u miratua" : "Your application wasn't approved",
        lines: [
          sq ? `${d.sitter_name}, aplikimi juaj në The Meowcare nuk u miratua këtë herë.` : `${d.sitter_name}, your application on The Meowcare wasn't approved this time.`,
          d.reason ? `${sq ? "Arsyeja" : "Reason"}: ${d.reason}` : (sq ? "Nuk u dha një arsye." : "No reason was given."),
          sq ? "Mund ta përditësoni profilin dhe ta dërgoni sërish nga faqja juaj." : "You can update your profile and send it again from your page.",
          contactLine(sq, sq ? "Për më shumë informacion" : "For more information"),
        ],
        cta: sq ? "Hap profilin tim" : "Open My Profile",
        link: `${SITE_URL}/dashboard`,
      };
    case "admin_new_user":
      return {
        subject: `${sq ? "Llogari e re" : "New account"}: ${d.name || d.email}`,
        lines: [`${d.name || "—"} · ${d.email ?? ""}`, sq ? "Sapo u regjistrua në The Meowcare." : "Just signed up on The Meowcare."],
        cta: sq ? "Hap llogaritë" : "Open accounts",
        link: `${SITE_URL}/admin?tab=accounts`,
      };
    case "admin_new_application":
    case "admin_application_resubmitted":
      return {
        subject: n.kind === "admin_new_application"
          ? `${sq ? "Aplikim i ri" : "New application"}: ${d.sitter_name}`
          : `${d.sitter_name} ${sq ? "e dërgoi sërish aplikimin" : "resubmitted their application"}`,
        lines: [
          `${d.sitter_name} · ${d.city ?? ""}`,
          sq ? "Shqyrtojeni dhe miratojeni ose refuzojeni te paneli i adminit." : "Review it and approve or reject it in the admin panel.",
        ],
        cta: sq ? "Shqyrto aplikimin" : "Review application",
        link: `${SITE_URL}/admin?tab=accounts`,
      };
    case "admin_account_deleted":
      return {
        subject: `${d.name || d.email} ${sq ? "fshiu llogarinë" : "deleted their account"}`,
        lines: [`${d.name || "—"} · ${d.email ?? ""}`, d.was_provider ? (sq ? "Ishte kujdestar/groomer." : "They were a sitter/groomer.") : (sq ? "Ishte klient." : "They were a client.")],
        cta: sq ? "Hap paneli" : "Open admin panel",
        link: `${SITE_URL}/admin?tab=accounts`,
      };
    case "booking_done_by_sitter":
      return {
        subject: sq ? `${d.sitter_name} e shënoi rezervimin si të përfunduar` : `${d.sitter_name} marked your booking as completed`,
        lines: [
          sq ? `${d.sitter_name} e shënoi rezervimin për ${dates} si të përfunduar.` : `${d.sitter_name} marked the booking for ${dates} as completed.`,
          sq ? "Konfirmojeni, ose raportoni një problem nëse nuk ndodhi siç u ra dakord." : "Please confirm it, or report a problem if it didn't happen as agreed.",
          sq ? `Nëse nuk përgjigjeni, përfundon automatikisht më ${fmtDate(d.auto_complete_on, lang)}.` : `If you don't respond, it completes automatically on ${fmtDate(d.auto_complete_on, lang)}.`,
        ],
        cta: sq ? "Hap rezervimet" : "Open bookings",
        link: `${SITE_URL}/my?tab=bookings`,
      };
    case "booking_done_by_client":
      return {
        subject: sq ? `${d.client_name} e konfirmoi rezervimin` : `${d.client_name} confirmed the booking`,
        lines: [
          sq ? `${d.client_name} e konfirmoi rezervimin për ${dates} si të përfunduar.` : `${d.client_name} confirmed the booking for ${dates} as completed.`,
          sq ? "Ju lutemi konfirmojeni edhe ju, që rezervimi të mbyllet." : "Please confirm it too, so the booking is closed.",
        ],
        cta: sq ? "Hap rezervimet" : "Open bookings",
        link: `${SITE_URL}/my?tab=bookings`,
      };
    case "booking_problem":
      return {
        subject: sq ? "U raportua një problem me një rezervim" : "A problem was reported with a booking",
        lines: [
          `${d.client_name} → ${d.sitter_name} · ${svc} · ${dates}`,
          `${sq ? "Arsyeja" : "Reason"}: ${d.reason}`,
          sq ? "Rezervimi nuk do të përfundojë automatikisht. Vendosni te paneli i adminit." : "The booking won't complete automatically. Decide in the admin panel.",
        ],
        cta: sq ? "Hap rezervimet" : "Open bookings",
        link: `${SITE_URL}/admin?tab=bookings`,
      };
    case "sitter_verified":
      return {
        subject: sq ? "Profili juaj u verifikua!" : "Your profile is verified!",
        lines: [
          sq ? `Urime, ${d.sitter_name}! Ekipi i The Meowtel verifikoi profilin tuaj.` : `Congratulations, ${d.sitter_name}! The Meowtel team has verified your profile.`,
          sq ? "Klientët tani shohin shenjën \"I verifikuar\" dhe ju shfaqeni më lart në kërkim." : "Clients now see the \"Verified\" badge and you show up higher in search.",
        ],
        cta: sq ? "Hap panelin" : "Open dashboard",
        link: `${SITE_URL}/dashboard`,
      };
    default:
      return {
        subject: `The Meowcare: ${d.title}`,
        lines: [String(d.title ?? ""), String(d.body ?? "")].filter(Boolean),
        cta: sq ? "Hap panelin" : "Open dashboard",
        link: `${SITE_URL}/dashboard?tab=news`,
      };
  }
}

function html(r: ReturnType<typeof render>, lang: Lang) {
  const footer = lang === "sq"
    ? "Merrni këtë email sepse keni llogari në The Meowcare. Mund t'i çaktivizoni email-et te Llogaria ime."
    : "You get this email because you have a The Meowcare account. You can turn emails off under My account.";
  return `<!doctype html><html><body style="margin:0;background:#fffcf6;font-family:Arial,Helvetica,sans-serif;color:#1f1a17">
<div style="max-width:520px;margin:0 auto;padding:28px 20px">
  <div style="font-size:20px;font-weight:800;margin-bottom:20px">🐾 The Meowcare</div>
  <div style="background:#ffffff;border-radius:18px;padding:24px;border:1px solid #ece2d3">
    <h1 style="font-size:20px;margin:0 0 14px">${esc(r.subject)}</h1>
    ${r.lines.map((l) => `<p style="margin:0 0 10px;line-height:1.5;white-space:pre-line">${esc(l)}</p>`).join("")}
    <p style="margin:20px 0 0"><a href="${esc(r.link)}" style="background:#f5a623;color:#3a2803;text-decoration:none;font-weight:700;padding:12px 20px;border-radius:999px;display:inline-block">${esc(r.cta)}</a></p>
  </div>
  <p style="font-size:12px;color:#6b625b;margin-top:18px">${esc(footer)}</p>
</div></body></html>`;
}

Deno.serve(async (req) => {
  const secret = env("WEBHOOK_SECRET");
  if (!secret || req.headers.get("x-webhook-secret") !== secret) {
    return new Response("unauthorized", { status: 401 });
  }
  const payload = await req.json().catch(() => null);
  const n: NotificationRow | undefined = payload?.record;
  if (!n?.id || payload?.table !== "notifications" || payload?.type !== "INSERT") {
    return new Response("ignored", { status: 200 });
  }

  const admin = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"));
  // account notices (suspended, reactivated, deleted) always go out, whatever the email setting
  const accountNotice = /^(account_|admin_|application_|welcome_)/.test(n.kind);
  const { data: profile } = await admin.from("profiles").select("language, email_notifications").eq("id", n.user_id).maybeSingle();
  if (!accountNotice && !profile?.email_notifications) return new Response("emails off", { status: 200 });
  // A suspended (banned) or deleted account can't be looked up, so those notices carry the recipient's own
  // address. Only them: in admin alerts, "email" is the address of the person the alert is ABOUT, and the
  // email must go to the admin the notice belongs to.
  const ownAddress = ["account_suspended", "account_reactivated", "account_deleted"].includes(n.kind);
  let to = ownAddress && typeof n.data.email === "string" ? n.data.email : undefined;
  if (!to) {
    const { data: userData } = await admin.auth.admin.getUserById(n.user_id);
    to = userData?.user?.email;
  }
  if (!to) return new Response("no email", { status: 200 });

  const lang: Lang = (profile?.language ?? n.data.language) === "en" ? "en" : "sq";
  const r = render(n, lang);
  // accept "https://api.zeptomail.eu/" as well as "api.zeptomail.eu"
  const host = (env("ZEPTOMAIL_HOST") || "api.zeptomail.com").trim().replace(/^https?:\/\//, "").replace(/\/.*$/, "");
  const token = env("ZEPTOMAIL_TOKEN").replace(/^Zoho-enczapikey\s+/i, "");
  let res: Response;
  try {
    res = await fetch(`https://${host}/v1.1/email`, {
    method: "POST",
    // never hang: answer the database with a reason well before its 30 s timeout
    signal: AbortSignal.timeout(10000),
    headers: { Authorization: `Zoho-enczapikey ${token}`, "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({
      from: { address: env("EMAIL_FROM_ADDRESS"), name: env("EMAIL_FROM_NAME") || "The Meowcare" },
      to: [{ email_address: { address: to } }],
      subject: r.subject,
      htmlbody: html(r, lang),
      textbody: [...r.lines, "", `${r.cta}: ${r.link}`].join("\n"),
    }),
    });
  } catch (e) {
    const why = e instanceof DOMException && e.name === "TimeoutError"
      ? `no answer within 10 seconds. ZEPTOMAIL_HOST must be api.zeptomail.eu or api.zeptomail.com, not the smtp address`
      : String(e).slice(0, 150);
    console.error("ZeptoMail unreachable", host, why);
    return new Response(`email failed: could not reach ${host}: ${why}`, { status: 502 });
  }
  if (!res.ok) {
    // ZeptoMail's error explains the cause (bad token, unverified sender, ...); it never contains the token
    const detail = (await res.text()).slice(0, 400);
    console.error("ZeptoMail error", res.status, detail);
    return new Response(`email failed: ZeptoMail ${res.status} via ${host} from ${env("EMAIL_FROM_ADDRESS")}: ${detail}`, { status: 502 });
  }
  await admin.from("notifications").update({ emailed_at: new Date().toISOString() }).eq("id", n.id);
  return new Response("sent", { status: 200 });
});
