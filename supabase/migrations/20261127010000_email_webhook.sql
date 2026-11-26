-- =====================================================================
-- The Meowcare: send an email for every new notification
-- Calls the edge function "notify-email" whenever a row is added to public.notifications.
--
-- Before running this file, store the webhook secret in Supabase Vault (once), using the
-- same value as the WEBHOOK_SECRET edge function secret:
--   select vault.create_secret('YOUR_WEBHOOK_SECRET', 'notify_email_webhook_secret');
-- Then run this whole file in SQL Editor -> New query -> Run.
-- =====================================================================

create extension if not exists pg_net;

create or replace function public.send_notification_email()
returns trigger
language plpgsql security definer
set search_path = public
as $$
declare
  secret text;
begin
  select decrypted_secret into secret
  from vault.decrypted_secrets
  where name = 'notify_email_webhook_secret'
  limit 1;

  if secret is null then
    raise warning 'notify-email: secret "notify_email_webhook_secret" is missing in Vault; no email sent';
    return new;
  end if;

  perform net.http_post(
    url := 'https://hgobrzguollkrwasepri.supabase.co/functions/v1/notify-email',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-webhook-secret', secret),
    body := jsonb_build_object('type', 'INSERT', 'table', 'notifications', 'record', to_jsonb(new)),
    -- the default (5 s) is too short when the function starts cold and then calls ZeptoMail
    timeout_milliseconds := 30000
  );
  return new;
exception when others then
  -- an email problem must never block a booking or an update
  raise warning 'notify-email: could not queue email: %', sqlerrm;
  return new;
end;
$$;

revoke execute on function public.send_notification_email() from public, anon, authenticated;

drop trigger if exists notifications_send_email on public.notifications;
create trigger notifications_send_email
  after insert on public.notifications
  for each row execute function public.send_notification_email();
