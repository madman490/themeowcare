// Writes the Supabase Auth email templates (Meowork style, Albanian or English) to supabase/templates/.
// Run: node scripts/build-auth-emails.mjs, then paste each file into
// Supabase → Authentication → Emails → Templates (subject + message body).
// The language comes from the user's sign-up data (language: "sq" | "en"); anything else gets Albanian.
import { mkdirSync, writeFileSync } from "node:fs";

const LOGO = "https://themeowcare.vercel.app/brand/meowork-logo@300.png";

const templates = {
  "confirm-sign-up": {
    subject: "Meowork: Konfirmoni email-in / Confirm your email",
    sq: { title: "Mirë se vini në Meowork!", text: "Klikoni butonin më poshtë për të konfirmuar adresën tuaj të email-it dhe për të përfunduar regjistrimin.", button: "Konfirmo email-in", note: "Nëse nuk jeni regjistruar ju, mund ta injoroni këtë email." },
    en: { title: "Welcome to Meowork!", text: "Tap the button below to confirm your email address and finish signing up.", button: "Confirm email", note: "If you didn't sign up, you can ignore this email." },
  },
  "reset-password": {
    subject: "Meowork: Rivendosni fjalëkalimin / Reset your password",
    sq: { title: "Rivendosni fjalëkalimin", text: "Morëm një kërkesë për të rivendosur fjalëkalimin tuaj. Klikoni butonin më poshtë për të zgjedhur një të ri.", button: "Zgjidh fjalëkalim të ri", note: "Nëse nuk e keni kërkuar ju, mund ta injoroni këtë email. Fjalëkalimi juaj nuk ndryshon." },
    en: { title: "Reset your password", text: "We received a request to reset your password. Tap the button below to choose a new one.", button: "Choose a new password", note: "If you didn't ask for this, you can ignore this email. Your password stays the same." },
  },
  "magic-link": {
    subject: "Meowork: Linku për të hyrë / Your sign-in link",
    sq: { title: "Linku juaj për të hyrë", text: "Klikoni butonin më poshtë për të hyrë në Meowork. Linku skadon shpejt dhe mund të përdoret vetëm një herë.", button: "Hyr në Meowork", note: "Nëse nuk e keni kërkuar ju, mund ta injoroni këtë email." },
    en: { title: "Your sign-in link", text: "Tap the button below to sign in to Meowork. The link expires soon and works only once.", button: "Sign in to Meowork", note: "If you didn't ask for this, you can ignore this email." },
  },
  "change-email-address": {
    subject: "Meowork: Konfirmoni email-in e ri / Confirm your new email",
    sq: { title: "Konfirmoni email-in e ri", text: "Klikoni butonin më poshtë për të konfirmuar {{ .NewEmail }} si adresën e re të email-it për llogarinë tuaj në Meowork.", button: "Konfirmo email-in e ri", note: "Nëse nuk e keni kërkuar ju këtë ndryshim, mund ta injoroni këtë email." },
    en: { title: "Confirm your new email", text: "Tap the button below to confirm {{ .NewEmail }} as the new email address for your Meowork account.", button: "Confirm new email", note: "If you didn't ask for this change, you can ignore this email." },
  },
  "invite-user": {
    subject: "Meowork: Jeni ftuar / You're invited",
    sq: { title: "Jeni ftuar në Meowork", text: "Jeni ftuar të krijoni një llogari në Meowork, platformën e kujdesit për macet. Klikoni butonin më poshtë për ta pranuar.", button: "Prano ftesën", note: "Nëse nuk e prisnit këtë ftesë, mund ta injoroni këtë email." },
    en: { title: "You're invited to Meowork", text: "You've been invited to create an account on Meowork, the cat care marketplace. Tap the button below to accept.", button: "Accept invitation", note: "If you weren't expecting this invitation, you can ignore this email." },
  },
  "reauthentication": {
    code: true,
    subject: "Meowork: Kodi juaj i konfirmimit / Your confirmation code",
    sq: { title: "Konfirmoni që jeni ju", text: "Shkruani këtë kod në Meowork për të vazhduar:", note: "Nëse nuk e keni kërkuar ju, mund ta injoroni këtë email." },
    en: { title: "Confirm it's you", text: "Enter this code in Meowork to continue:", note: "If you didn't ask for this, you can ignore this email." },
  },
};

const FOOTER = {
  sq: "Meowork · Platforma e kujdesit për macet · Krijuar nga The Meowtel",
  en: "Meowork · The cat care marketplace · Created by The Meowtel",
};

function block(t, lang, code) {
  const action = code
    ? `<p style="margin:18px 0 0"><span style="display:inline-block;background:#f5e9dc;color:#3b2a1f;font-size:26px;font-weight:700;letter-spacing:6px;padding:12px 20px;border-radius:14px">{{ .Token }}</span></p>`
    : `<p style="margin:20px 0 0"><a href="{{ .ConfirmationURL }}" style="background:#3b2a1f;color:#fbf7f2;text-decoration:none;font-weight:700;padding:12px 22px;border-radius:999px;display:inline-block">${t.button}</a></p>`;
  return `
    <h1 style="font-size:21px;margin:0 0 14px;color:#3b2a1f">${t.title}</h1>
    <p style="margin:0 0 10px;line-height:1.55">${t.text}</p>${action}
    <p style="margin:22px 0 0;font-size:13px;line-height:1.5;color:#75665b">${t.note}</p>
  </div>
  <p style="font-size:12px;color:#75665b;margin:18px 0 0">${FOOTER[lang]}</p>`;
}

function page(tpl) {
  return `<!doctype html>
<html><body style="margin:0;background:#fbf7f2;font-family:Poppins,Arial,Helvetica,sans-serif;color:#3b2a1f">
<div style="max-width:520px;margin:0 auto;padding:28px 20px">
  <img src="${LOGO}" width="150" height="34" alt="Meowork" style="display:block;border:0;margin-bottom:20px">
  <div style="background:#ffffff;border-radius:18px;padding:26px 24px;border:1px solid #e8ddd1">
{{ if eq (printf "%v" .Data.language) "en" }}${block(tpl.en, "en", tpl.code)}
{{ else }}${block(tpl.sq, "sq", tpl.code)}
{{ end }}
</div></body></html>
`;
}

mkdirSync("supabase/templates", { recursive: true });
const subjects = [];
for (const [name, tpl] of Object.entries(templates)) {
  writeFileSync(`supabase/templates/${name}.html`, page(tpl));
  subjects.push(`${name}: ${tpl.subject}`);
}
writeFileSync("supabase/templates/SUBJECTS.txt", subjects.join("\n") + "\n");
console.log(`wrote ${subjects.length} templates to supabase/templates/`);
