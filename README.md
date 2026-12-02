# Meowork

Meowork, the cat care marketplace for Albania: cats-only sitters and groomers, created by [The Meowtel](https://themeowtel.al).
Brand: espresso #3B2A1F, caramel #B9895B, beige #D9BFA7, cream #F5E9DC, ivory #FBF7F2; Poppins. Tokens in `src/styles.css` (:root).
Logo: the Meowork artwork (cat M, tail W) in `public/brand/meowork-logo*.png` (colour, dark, mono, mono-light; full, @600, @300), made transparent from the source PNG with `node scripts/logo-from-png.mjs <file.png>`. Symbol and app icon: `src/brand/logo.ts`, `npm run brand`. Preview: `/brand/preview.html`.
Providers can offer cat sitting, cat grooming or both (grooming: a price per grooming service, at the client's home and/or
their own place; booked as one appointment with a date and time — see `20261130000000_grooming.sql`).
Clients find and book sitters, or post a job request that sitters apply to; sitters manage their profile, prices, availability and bookings and browse open jobs; admins verify sitters and send updates.

**Stack:** React + TypeScript (Vite) on the front end, [Supabase](https://supabase.com) for accounts, database, photo storage and email notifications (delivered through [ZeptoMail](https://www.zoho.com/zeptomail/) from the `themeowtel.al` domain).

## Run it locally

```bash
npm install
npm run dev
```

Open http://localhost:5173. The Supabase project URL and **publishable** key live in `.env` (they are public by design). Never put the secret / service_role key in this repository.

## One-time Supabase setup

1. **Database.** In the Supabase dashboard open **SQL Editor → New query**, paste the whole of each file in
   `supabase/migrations/` (oldest first) and click **Run**. Run each file once.
2. **Make yourself admin.** Sign up on the site first, then run in the SQL Editor (with your email):
   ```sql
   update public.profiles set is_admin = true
   where id = (select id from auth.users where email = 'you@example.com');
   ```
3. **Login links.** **Authentication → URL Configuration**: set **Site URL** to the live address (for example `https://themeowcare.vercel.app`)
   and add `http://localhost:5173/**` and the live address followed by `/**` to **Redirect URLs**.
4. **Sign-up emails.** Supabase's built-in email sender only delivers to team members, a few per hour. Connect ZeptoMail under
   **Authentication → Emails → SMTP Settings**: host `smtp.zeptomail.eu` (EU account) or `smtp.zeptomail.com`, port `587`,
   username `emailapikey`, password = the Mail Agent's Send Mail Token, sender `care@themeowtel.al`, name `Meowork`.

## Email notifications

Every booking event, verification and admin update creates a row in `public.notifications` (shown in the app's bell menu).
The edge function `supabase/functions/notify-email` turns each new row into an email in the recipient's language and sends it through ZeptoMail.

1. In ZeptoMail create a **Mail Agent** called "Meowork" on the verified domain `themeowtel.al` and copy its **Send Mail Token**.
2. Deploy the function: **Edge Functions → Deploy a new function → Via editor**, name it `notify-email`,
   paste `supabase/functions/notify-email/index.ts`, and turn **off** "Verify JWT" (the webhook uses its own secret instead).
3. **Edge Functions → Secrets**: add `ZEPTOMAIL_TOKEN`, `ZEPTOMAIL_HOST` (`api.zeptomail.eu` or `api.zeptomail.com`),
   `EMAIL_FROM_ADDRESS` (`care@themeowtel.al`), `EMAIL_FROM_NAME` (`Meowork`), `SITE_URL` (the live address)
   and `WEBHOOK_SECRET` (any long random string).
4. **Connect the database**: in SQL Editor run `select vault.create_secret('<WEBHOOK_SECRET>', 'notify_email_webhook_secret');`
   with the same value as `WEBHOOK_SECRET`, then run `supabase/migrations/20261127010000_email_webhook.sql`.
   (Do not also create a dashboard Database Webhook for `notifications`, or every email is sent twice.)

## Publish the site

Import this repository in [Vercel](https://vercel.com) (or Netlify). Framework preset: **Vite**. Add the two variables from `.env`
(`VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`) under Environment Variables. `vercel.json` and `public/_redirects`
make page links like `/dashboard` work on reload.

## How the data is protected

Row Level Security is on for every table (see the migration):

- Bookings, including the client's phone number, are visible only to that client, that sitter and admins.
- Prices and availability are checked again in the database when a booking is created, so the browser cannot fake them.
- Booking status changes go through `set_booking_status`, which only allows: sitter accepts/declines, client cancels.
  Completing takes both sides (`mark_booking_done`); if only one side marked it, a daily `pg_cron` job
  (`auto_complete_bookings`) completes it 3 days after the end date, unless the client reported a problem
  (`report_booking_problem`), which goes to the admins.
- Only admins can verify sitters or post updates; nobody can make themselves an admin.
- After verifying their email, people go through onboarding (`/welcome`): clients add their phone and profile,
  providers apply at `/apply` in six steps: profile, identity (date of birth 18+, ID front/back, selfie with ID,
  criminal record certificate, in the private `applicant-docs` bucket), experience answers and optional certificates,
  at least 3 work photos, proposed interview times, and the agreements. `submit_application` checks it all and moves
  `draft` to `pending`; the admin reviews it, confirms a time (`admin_schedule_interview`, status `interview`), then
  approves or rejects (`admin_review_provider`). Until approved a provider is not public, not bookable and can't
  apply to jobs; rejected ones can edit and submit again. Admins get a
  notification and an email for sign-ups, applications, chat reports, booking problems and self-deleted accounts.
- Admin accounts get an admin-only site (`/admin`): Clients and Sitters lists with edit, suspend and delete, plus
  bookings, job requests, conversations, reviews and updates. A suspended account can't sign in (Supabase ban),
  disappears from the site, and nobody can book, apply to or message it (`admin_set_suspended`).
- Phone and WhatsApp numbers can't be read from the tables; `sitter_contacts` and `booking_phones` hand them out only
  to the person, admins, or the other side of an accepted booking.
- Chat: a conversation opens automatically with a booking request or a job application; only the two people and admins
  can read it. Until a booking is accepted, numbers, messenger links and emails in messages are replaced with `[•••]`.
  Photos and videos are in the private `chat-files` bucket. Either side can block or report a conversation.
- Job requests are visible only to their client, signed-in sitters (while open) and sitters who applied; logged-out visitors never see them.
  Sitters see the client's first name only. Choosing an application goes through `accept_job_application`, which creates an
  accepted booking at the sitter's proposed price and declines the other applications; the client's phone is shared only then.
- Reviews are allowed only for a completed booking, one per booking.
- Sitters upload photos only into their own folder.
