# Hair by Sarah

A static website with no build step. It loads Supabase JS from a CDN for shared data and owner authentication. Serve it over HTTPS or localhost for Supabase Auth; `file://` mode is only a local preview and browser storage may be isolated by page.

## Included

- Eight starting styles with the agreed AUD prices
- Booking form with date selection and daily time slots from 10:00 am to 7:00 pm
- Owner dashboard for upcoming bookings, customer details, booking status management, style and price edits, grouped photo uploads, and working hours
- Separate owner routes at `/admin/login/` and `/admin/dashboard/`
- Owner-only account details at `/admin/profile/` and password changes at `/admin/profile/change-password/`; `/admin/recover/` verifies the reset email code or link before allowing a reset
- Public navigation contains only client actions; owner access is available directly at `/admin/login/`
- Shared Supabase data store used by public bookings and the private owner dashboard
- Live Supabase Realtime updates for hairstyles, photos, working hours, and owner-visible appointments; connected pages refresh without reloading
- Supabase Free selected for the shared database; initial schema and setup guidance are in `supabase/`
- Client photo gallery for each hairstyle, with horizontal swipe/scroll, previous/next arrows, and a position indicator
- Per-photo crop position, zoom, and rotation controls with preview, save, and reset
- Booking requests are submitted through a Supabase database function when the database is configured; unavailable slots are rejected by the database
- Owner cancellation notices are sent to the client's booking email through an owner-verified Supabase Edge Function; provider setup is documented in `supabase/README.md`
- Owner email alerts for new booking requests use a Supabase Database Webhook and Edge Function; setup is documented in `supabase/README.md`
- CSV booking export and full JSON backup from the owner dashboard (including customer details, original photos, and crop settings)
- Favicon, Privacy Policy, and Terms & Conditions
- Search metadata for “Hair by Sarah” and the alternate “Hair by Sara” name, salon structured data, sitemap, and no-index directives on owner pages
- Charcoal and pink styling with text-only salon branding

## Current limits

Add the salon's real photos in **Owner dashboard → Styles & photos**. Each image must be 1.2 MB or smaller. Clients can click a style photo to open its gallery. In the owner dashboard, drag a photo within its preview to reframe it, or pinch to zoom on a touchscreen; the sliders remain available for fine adjustments. Choose **Save framing** to keep changes or **Reset** to restore the default crop. Framing settings are stored separately from the original photo.

Supabase is configured in `supabase-config.js` with the project URL and publishable key. Apply the SQL migrations in `supabase/migrations/` in order and authorize an owner Auth account before shared data is available. Realtime catalogue updates require the `202611170002_realtime_salon_updates.sql` migration. Until migrations are applied, the public catalogue can fall back to existing browser data for viewing, but online booking is disabled. Existing `hairBySara.v1` data remains in the browser until an owner deliberately imports a backup into an empty Supabase database. Owner sign-in uses Supabase Auth and owner-only policies. Free Supabase projects can pause and do not include automatic database backups. No online payments are implemented. See `supabase/README.md` for setup and migration steps.

Sign in at `/admin/login/` with the owner account configured in Supabase Authentication. Unauthenticated or non-owner visits to `/admin/dashboard/` return to login. Use an HTTPS or localhost URL for the owner routes; opening nested pages as `file://` documents may isolate browser storage between files.

The public salon page is described as “Hair by Sarah” with “Hair by Sara” as an alternate name. Owner pages include no-index directives. To request indexing, verify the public URL in Google Search Console and submit `https://daniel-mwangangi148.github.io/Salon-Project/sitemap.xml`, then request indexing for the homepage. Search engines choose when and whether to show a page; browser updates do not guarantee a search result.
