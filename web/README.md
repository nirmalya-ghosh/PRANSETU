# PRANSETU command centre

This folder in [nirmalya-ghosh/PRANSETU](https://github.com/nirmalya-ghosh/PRANSETU) is the website deployment root. [Website](https://pransetu-command.vercel.app) · [Android release](https://github.com/nirmalya-ghosh/PRANSETU/releases/download/v1.2.0-stitch.20261218/PRANSETU-latest.apk)

## Deployment and identity

Use Node 24, `npm ci`, `npm run build` and `node --test scripts/*.test.mjs`. For isolated Postgres tests install `npm install --no-save --package-lock=false @electric-sql/pglite@0.6.3` then run `node scripts/test-presence.mjs`. Configure Vercel with the same Supabase project as Android using VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY. Only use public client keys here.

Configure Firebase third-party authentication for the Android project pransetu-f4a23 in Supabase. Test on staging before applying both SQL migrations in chronological order. These migrations add tables to the existing deployment and assume the supabase_realtime publication and existing incident tables. Do not grant direct citizen writes. The sync RPC reads the verified Firebase phone claim and subject. Guests remain local for profile sync. Location sharing is an explicit foreground opt-in during an active SOS. The dashboard accepts a recent fix only for an incident with matching ID and phone. Device-reported coordinates can be inaccurate.

Provision named Supabase Auth accounts with server-managed app_metadata.pransetu_role set to EOC_OPERATOR, RESCUE_COORDINATOR or SUPER_ADMIN. Only SUPER_ADMIN can issue audible weather warnings. System volume and notification permissions apply. No automatic weather alarms or repeated sirens. The calling API requires administrator access and EXOTEL_ACCOUNT_SID, EXOTEL_API_KEY, EXOTEL_API_TOKEN, EXOTEL_EXOPHONE and EXOTEL_APP_ID on the server.

## Release gates

This is a field evaluation. The authenticated dashboard has no default operator. Verify legacy SOS tables and realtime_events policies, access revocation, location retention, operator audit, mobile account switching and live relay on separate devices before operational use. The new rules do not secure legacy tables retroactively. Never use a real dispatch to test. Use Preparedness → Practice SOS.
