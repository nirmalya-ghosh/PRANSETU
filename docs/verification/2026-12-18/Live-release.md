> Historical engineering notes from 18 December 2026. For current downloads and deployment information, see the [project README](../../../README.md).

# PRANSETU · deployment verification

[Production site](https://pransetu-command.vercel.app) · [GitHub](https://github.com/nirmalya-ghosh/PRANSETU) · [APK](https://github.com/nirmalya-ghosh/PRANSETU/releases/download/v1.1.0-sync.20261218/PRANSETU-latest.apk)

The Vercel project pransetu-command uses nirmalya-ghosh/PRANSETU, main, web. The local checkout is PRANSETU-live. The superseded deployment on the other project was reverted with commit 1374d73. Its original and reverted Git tree hashes match and the old production bundle was restored.

## Checks completed

- Chrome loaded operator sign-in and the public QR without an operator session. The production PNG matches the locally decoded QR. The linked 28,696,332-byte download matches the published APK with SHA-256 `FFC025FCC1F0961CBC362201370AF2D8C56729C396C4B660B93986BE4D47A33A`. Android signature verified as a debug build, version 1.1.0, minimum API 24.
- Five Android JVM tests, eleven emulator tests and eight web tests passed. Clean Android checkout rebuilt. Isolated Postgres tested account ownership, denied anonymous reads, two users, time and coordinate rejection, stop sharing and administrator-only weather inserts. Test claims were simulated. These checks do not establish deployment of database policies.
- No outbound calls or live SOS tests. The unresolved earlier SOS was not retried manually.

## Blocked before operational use

The configured project jdgypmmixkzamzcqdewk was absent from the connected Supabase account. Zero-row API checks returned HTTP 200 for sos_events and HTTP 404 / PGRST205 for citizen_presence and weather_warnings. The frontend is deployed. New sync and weather functionality is not operational. See the [server setup guide](https://github.com/nirmalya-ghosh/PRANSETU/blob/main/web/README.md).

Complete Firebase third-party token configuration, apply the two migrations after staging validation and provision a named operator. Audit permissions on legacy incident and broadcast tables, secret rotation, device account switching and retention. Validate two phones, loss of connectivity, GPS age and actual alert audibility under different device settings. Location sharing is opt-in, foreground only and limited to six hours per SOS. Legacy phone identity, background delivery and emergency dispatch are not verified. Do not rely on this build as an emergency response service.
