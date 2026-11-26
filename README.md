# The Meowcare

Cats-only sitter marketplace for Albania, part of the [The Meowtel](https://themeowtel.al) family.
Clients find and book sitters; sitters manage their profile, prices, availability and bookings; admins verify sitters and send updates.

**Stack:** React + TypeScript (Vite) on the front end, [Supabase](https://supabase.com) for accounts, database, photo storage and email notifications (through [Resend](https://resend.com)).

## Run it locally

```bash
npm install
npm run dev
```

Open http://localhost:5173. The Supabase project URL and **publishable** key live in `.env` (they are public by design). Never put the secret / service_role key in this repository.

## One-time Supabase setup

1. **Database.** In the Supabase dashboard open **SQL Editor → New query**, paste the whole of
   `supabase/migrations/20261126000000_init.sql` and click **Run**.
2. **Make yourself admin.** Sign up on the site first, then run in the SQL Editor (with your email):
   ```sql
   update public.profiles set is_admin = true
   where id = (select id from auth.users where email = 'you@example.com');
   ```
3. **Login links.** **Authentication → URL Configuration**: set **Site URL** to the live address (for example `https://themeowcare.vercel.app`)
   and add `http://localhost:5173/**` and the live address followed by `/**` to **Redirect URLs**.
4. **Sign-up emails.** Supabase's built-in email sender only allows a few emails per hour. For real use, connect Resend under
   **Authentication → Emails → SMTP Settings** (host `smtp.resend.com`, port `465`, user `resend`, password = your Resend API key).

## Email notifications

Every booking event and every admin update creates a row in `public.notifications` (shown in the app's bell menu).
The edge function `supabase/functions/notify-email` turns each new row into an email in the recipient's language.

1. Create a free account at resend.com and an API key. To send from your own address, verify your domain in Resend.
2. Deploy the function: **Edge Functions → Deploy a new function → Via editor**, name it `notify-email`,
   paste `supabase/functions/notify-email/index.ts`, and turn **off** "Verify JWT" (the webhook uses its own secret instead).
3. **Edge Functions → Secrets**: add `RESEND_API_KEY`, `EMAIL_FROM` (e.g. `The Meowcare <njoftime@themeowcare.al>`),
   `SITE_URL` (the live address) and `WEBHOOK_SECRET` (any long random string).
4. **Database → Webhooks → Create a new hook**: table `notifications`, event **Insert**, type **Supabase Edge Functions**,
   function `notify-email`, and add an HTTP header `x-webhook-secret` with the same value as `WEBHOOK_SECRET`.

## Publish the site

Import this repository in [Vercel](https://vercel.com) (or Netlify). Framework preset: **Vite**. Add the two variables from `.env`
(`VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`) under Environment Variables. `vercel.json` and `public/_redirects`
make page links like `/dashboard` work on reload.

## How the data is protected

Row Level Security is on for every table (see the migration):

- Bookings, including the client's phone number, are visible only to that client, that sitter and admins.
- Prices and availability are checked again in the database when a booking is created, so the browser cannot fake them.
- Booking status changes go through `set_booking_status`, which only allows: sitter accepts/declines/completes, client cancels.
- Only admins can verify sitters or post updates; nobody can make themselves an admin.
- Reviews are allowed only for a completed booking, one per booking.
- Sitters upload photos only into their own folder.
