# Supabase setup

Supabase Free is the selected backend. The project URL and publishable key are configured in `../supabase-config.js`. Shared data is not active until the SQL migration is applied and the owner account is authorized. Existing browser data remains untouched until it is explicitly imported.

## Migration

For a new Supabase project, apply `migrations/202611160001_initial_schema.sql` first through the Supabase SQL Editor. It creates:

- Styles and grouped hairstyle image records, including saved framing settings
- Customer and booking tables with AUD price snapshots
- Seven-day working hours and the `Australia/Sydney` timezone used in Canberra
- Owner-only table policies, public style/availability reads, and a public booking request function
- A unique database index to reject two active requests for the same date and time
- A public hairstyle photo bucket with owner-only upload/update/delete access

The public booking function exposes only its booking reference and status. Public availability returns only time values; customers and bookings remain owner-only.

## Follow-up migrations

For an existing project that already has the initial schema, apply these files in timestamp order in the Supabase SQL Editor:

1. `migrations/202611170001_one_active_booking_per_customer_per_day.sql` blocks a phone number from holding more than one requested or confirmed booking on a date. Cancelled and completed bookings do not block a new request. This migration leaves existing bookings untouched.
2. `migrations/202611170002_realtime_salon_updates.sql` adds the salon tables to Supabase Realtime so connected client pages and owner dashboards receive live changes without reloading.
3. `migrations/202612050001_service_duration_overlap_protection.sql` adds editable service durations, initially 60 minutes for existing styles, and prevents requested or confirmed appointments from overlapping. While a booking is marked Started, same-day availability is hidden; marking it Finished reopens remaining future slots. The owner can adjust each estimate under **Styles & photos**. Apply this migration before deploying the matching website changes.

The website code for these features is ready, but they are not active on the hosted database until the corresponding SQL files have been run.

## Cancellation email notices

When the owner changes a booking to **Cancelled**, the dashboard calls the `notify-booking-cancelled` Edge Function. The function verifies the signed-in owner, reads the cancelled booking through owner-only RLS, and emails the customer if an email address was included with the booking. Bookings without an email remain cancelled and the dashboard asks the owner to contact the client by phone.

Email delivery needs a Resend account, a verified sender domain/address, and the `RESEND_API_KEY` and `RESEND_FROM_EMAIL` Edge Function secrets. Never put these secrets in browser files or Git. From the salon project root (the folder containing `supabase/`), run `supabase functions deploy notify-booking-cancelled --project-ref vpfjmukogvymokdbrplp`, then set the secrets in the Supabase Dashboard under **Edge Functions → Secrets**. Keep JWT verification enabled for this function. If the function or email provider is unavailable, cancellation still saves and the owner dashboard displays a phone-contact warning.

## Owner email for new bookings

The `notify-new-booking` Edge Function sends the owner an email for each fresh booking request, including the client contact details, style, AUD price, date, time, and requested status. It is called by a Supabase Database Webhook after a booking row is inserted, so customer browsers cannot directly invoke the owner-email function. Old booking imports are ignored.

Deploy the function with `supabase functions deploy notify-new-booking --project-ref vpfjmukogvymokdbrplp`. Set `OWNER_NOTIFICATION_EMAIL` to the salon owner's inbox and `BOOKING_WEBHOOK_SECRET` to a long random value in **Edge Functions → Secrets**. Reuse `RESEND_API_KEY` and `RESEND_FROM_EMAIL` from the cancellation email setup. Then create a Database Webhook for `public.bookings` → **INSERT** that sends a POST to `https://vpfjmukogvymokdbrplp.supabase.co/functions/v1/notify-new-booking`, with the header `x-booking-webhook-secret` set to the same random value. The function has JWT verification disabled because the database webhook is not a user session; its secret header is checked before it reads any booking. Never add the secret values to Git or website files.

## Owner account

1. Create/invite the owner user in Supabase Authentication. Turn off public sign-up once the owner account has been created.
2. Copy the owner user's UUID from the Auth users list.
3. In the SQL Editor, add that UUID to the owner allowlist:

   ```sql
   insert into public.owner_profiles (user_id)
   values ('OWNER_AUTH_USER_UUID');
   ```

4. The app must use Supabase Auth for sign-in before the protected dashboard can access owner data.

## Owner password recovery

The private owner dashboard menu links to `/admin/profile/` for the owner email and phone details, `/admin/profile/change-password/` to change the password after confirming the current password, and logout. Passwords cannot be retrieved or shown in plaintext. The owner login links to `/admin/recover/`, where the owner can complete recovery from either the email code or its reset link. A verified account without an `owner_profiles` entry is signed out and cannot finish the owner flow.

Supabase's default reset email uses a link, which the app redirects to `/admin/recover/` and verifies before allowing a password change. Add the production `/admin/recover/` URL to **Authentication → URL Configuration → Redirect URLs**. To deliver a code instead, configure custom SMTP in **Authentication → Emails → SMTP Settings**. Supabase requires custom SMTP before template editing is enabled. Then update **Authentication → Emails → Templates → Reset Password** to use `{{ .Token }}` instead of `{{ .ConfirmationURL }}`. Suggested content:

```html
<h2>Hair by Sarah password reset</h2>
<p>Use this one-time code to reset the owner password:</p>
<p style="font-size:24px;font-weight:bold;letter-spacing:4px">{{ .Token }}</p>
<p>If you did not request this, ignore this email. Do not share the code.</p>
```

The code is single-use. Set the production Site URL and use a trusted custom SMTP provider before public launch so recovery emails are delivered reliably. Keep public sign-ups disabled.

## Browser settings

The static browser app uses Supabase JS from the official CDN, the project URL, and the publishable key. The remote adapter supports catalogue/working-hour reads, public availability and booking requests, owner-authenticated dashboard reads/updates, and Storage uploads. The publishable key is intended for browser use only with RLS active. Never put a Supabase secret/service-role key in website files or Git.

## Protect existing salon data

Do not clear `hairBySara.v1` from browser storage while checking for older local data. For routine backups of the shared salon data, use **Owner Dashboard → Appointments → Export full backup**. Keep the download private because it includes customer details and uploaded photos. Retain any browser copy until remote records have been checked. The owner dashboard can import a backup only when the shared database is empty; this avoids accidental overwrites or duplicate records.

Free projects can pause after a week of low activity, and Free does not include automatic database backups. Export database backups regularly during development and early use.
