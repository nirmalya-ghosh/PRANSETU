> Historical engineering notes from 18 December 2026. For current downloads and deployment information, see the [project README](../../../README.md).

# PRANSETU review build · 18 December 2026

This debug APK uses the configured live backend. Do not send practice SOS messages from it. The web changes are local. No emergency request was dispatched in testing.

## Evidence

- Android build and 5 JVM tests passed. The Android 15 emulator ran 5 instrumentation tests including app identity, SOS cancellation, offline Room reopen and duplicate handling, transcript retention, and family identity updates.
- The web production build and 4 Node mapping tests passed. Check the web tests with `node --test scripts/incidentMapping.test.mjs` from github_web_pransetu.
- Supabase returned HTTP 200 for a zero-row query covering the 19 incident payload fields. The emulator logged a Realtime connection. Neither confirms production write access, alert delivery or operator handling.
- Emulator checks covered Odia onboarding, guest entry, SOS confirmation, group entry and the English home and family screens. Screenshots are in this folder.
- Review APK SHA-256 is `CCAB84B3A03CBC132007EF3769052C95837717FA68462CC240FF70E138664118`.

## Outstanding work

1. Validate incident submission, operator authentication, acknowledgement, dispatch, closure and cancellation in a dedicated test environment. Confirm real-device battery behaviour, background restrictions, mesh integrity and deduplication. Exercise database upgrades before release.
2. Finish dashboard and map integration with verified shelter records, current hazard data, offline downloads and location freshness. The current shelter list is sample data. The navigation still uses Alerts in the second slot.
3. Add private voice attachments, consent-based family delivery, authenticated relay receipts and restricted training mode. Current voice input uses the Android speech recognizer and sends the confirmed transcript. Family check-ins are local with explicit sharing.
4. Complete the remaining screens, translations, accessibility and human review of emergency content. Add supervised AI, volunteer and resource coordination, preparedness, recovery, regional and hardware features in subsequent stages.

## Translation inventory

The baseline has 315 named string resources. Presence does not prove accuracy. Hardcoded screen text is outside these counts. The per-language files list missing resource names.

| Locale | Present | Missing |
|---|---:|---:|
| as | 114 | 201 |
| bn | 143 | 172 |
| gu | 114 | 201 |
| hi | 310 | 5 |
| kn | 114 | 201 |
| ml | 114 | 201 |
| mr | 143 | 172 |
| or | 310 | 5 |
| pa | 114 | 201 |
| ta | 143 | 172 |
| te | 143 | 172 |
| ur | 114 | 201 |

## Physical-device acceptance checklist

All cases below still need real-device verification. Emulator and isolated database tests do not count as field validation.

- [ ] Fresh app installation does not trigger the siren
- [ ] Opening the application does not trigger the siren
- [ ] SOS works with internet connectivity
- [ ] SOS is persisted in airplane mode
- [ ] Offline SOS generates a unique incident ID
- [ ] SOS survives an application restart
- [ ] Bluetooth peers discover each other
- [ ] Multi-hop message forwarding works on real devices
- [ ] Duplicate packets do not create duplicate incidents
- [ ] Historical SOS does not trigger a new local siren
- [ ] Internet restoration synchronises pending messages
- [ ] Typed SOS appears on the web command centre
- [ ] Voice recording is delivered correctly
- [ ] Available voice transcription appears on the dashboard
- [ ] Gateway and server acknowledgements remain distinct
- [ ] Family safety status includes its timestamp
- [ ] Silent SOS does not activate an audible alarm
- [ ] Muting the siren does not cancel the emergency
- [ ] Cancellation synchronises with the command centre
- [ ] Permission denial is handled gracefully
- [ ] Low-battery conditions are handled
- [ ] GPS failure displays last-known location or unavailable
- [ ] Rescue status updates reach the mobile application
- [ ] Unauthorized users cannot access sensitive incidents
- [ ] Emergency data survives supported background restrictions
- [ ] Offline maps and downloaded guides remain accessible
- [ ] Application recovers from server failure
- [ ] Large text and screen readers work on emergency screens
- [ ] Demo mode cannot dispatch real emergency requests
- [ ] End-to-end incident resolution is recorded correctly
