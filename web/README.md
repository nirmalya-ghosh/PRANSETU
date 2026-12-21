# PRANSETU command centre

This folder in [nirmalya-ghosh/PRANSETU](https://github.com/nirmalya-ghosh/PRANSETU) is the website deployment root. [Website](https://pransetu-command.vercel.app) · [Latest Android APK](https://github.com/nirmalya-ghosh/PRANSETU/releases/latest/download/PRANSETU-latest.apk)

## Deployment and identity

Use Node 24, `npm ci`, `npm run build` and `node --test scripts/*.test.mjs`. For isolated Postgres tests install `npm install --no-save --package-lock=false @electric-sql/pglite@0.6.3` then run `node scripts/test-presence.mjs`. Configure Vercel with the same Supabase project as Android using VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY. Only use public client keys here.

Configure Firebase third-party authentication for the Android project pransetu-f4a23 in Supabase. Test on staging before applying both SQL migrations in chronological order. These migrations add tables to the existing deployment and assume the supabase_realtime publication and existing incident tables. Do not grant direct citizen writes. The sync RPC reads the verified Firebase phone claim and subject. Guests remain local for profile sync. Location sharing is an explicit foreground opt-in during an active SOS. The dashboard accepts a recent fix only for an incident with matching ID and phone. Device-reported coordinates can be inaccurate.

Use the owner approval procedure below. Existing metadata alone cannot unlock the command centre. Only SUPER_ADMIN can issue audible weather warnings. System volume and notification permissions apply. No automatic weather alarms or repeated sirens. The calling API requires administrator access and EXOTEL_ACCOUNT_SID, EXOTEL_API_KEY, EXOTEL_API_TOKEN, EXOTEL_EXOPHONE and EXOTEL_APP_ID on the server.

## Release gates

This is a field evaluation. The authenticated dashboard has no default operator. Verify legacy SOS tables and realtime_events policies, access revocation, location retention, operator audit, mobile account switching and live relay on separate devices before operational use. The new rules do not secure legacy tables retroactively. Never use a real dispatch to test. Use Preparedness → Practice SOS.

## Owner approval rollout

The owner is bound to a confirmed Supabase email and then pinned to its account UUID. Keep email confirmation enabled and disable automatic confirmation. Do not use a client-controlled role or a first-user-wins bootstrap. Verify the intended account, its sign-in methods and its recovery controls before activation.

1. Back up the project and inspect existing policies and grants, including tables, views, RPCs and Realtime channels outside this migration. The restrictive policies protect the listed operator tables. An approved operator may see all data permitted by the existing policies. Regional restrictions depend on a separate deployment.
2. Test the 004 migration in staging inside a transaction with the private setting pransetu.owner_email supplied by the administrator using SET LOCAL. Supply the exact owner email through a trusted SQL session. Never commit the address or credentials. Confirm that the project has no previous conflicting owner schema.
3. Verify legacy Android clients before production. Restricting SELECT on sos_events conflicts with older anonymous returning inserts and status queries. Roll out the compatible submission and receipt APIs and migrate clients before enforcing private reads. Keep queued reports intact.
4. Configure the canonical HTTPS Site URL and the exact desktop callback URL in Supabase Auth. Keep email confirmation on, enable email signups for new applicants, configure mail delivery and rate limits. Avoid wildcard redirects. Test an actual owner email in staging before promoting.
5. Open the email link in the same browser profile and origin as the waiting tab. Browser sessions are not transferred to unrelated devices. First-time applicants choose Request access. The owner checks the email and reference in Operator access and approves or declines. Approval grants EOC_OPERATOR only. The client rechecks on focus and every 12 seconds. Revocation blocks subsequent protected reads and writes through the policies, but cannot recall previously viewed data.
6. Before release, test an owner, an applicant, a revoked session, currently deployed mobile clients and an unauthenticated client. Confirm row-level restrictions and preserve an audit of the decisions. The role refresh updates server-managed metadata for legacy policy compatibility.

The isolated SQL test uses @electric-sql/pglite 0.6.3. From web run node scripts/operator-access.mjs supabase/migrations/202612180004_command_access.sql with the dependency available. No mail or external service is used by this test.

## Android downloads

The public landing page and both command centre layouts use the same permanent QR. GitHub Actions runs Android unit tests and builds the APK after pushes affecting android/ on main. Only a successful main build can publish. The publish job reads version information from the built APK, verifies its signature, publishes the binary with its SHA-256 and updates public/assets/apk-manifest.json against the current file revision. Keep the evaluation signing secrets and secure backup consistent across releases.

The website bundles the manifest for offline display and checks for updates every minute in a visible tab and when the tab becomes visible. Use [this QR](public/assets/pransetu-latest-qr.png) for printed material. Previously printed codes pointing at a specific release need to be replaced once. Local edits and unmerged branches do not publish a release.
