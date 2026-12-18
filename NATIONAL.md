# PRANSETU nationwide development report

18 December 2026 · Integration branch only

This is an engineering build with no verified live rescue or warning coverage. Production, the public APK and QR remain unchanged. The new RPCs must be provisioned before using this APK. The migration changes older clients' access.

## Registration, location and travel

The phone registration path requires a confirmed district. Guest emergency access remains available. Choose a district manually or use precise GPS and review the result. Android Geocoder can suggest a locality and PIN. Local body and ward entries are self-reported. Detailed address fields stay on the device. Residence and watch codes accompany verified Firebase profile sync. Separate server rows were tested using two isolated identity fixtures. Real Firebase exchange, account switching and second-device restore need further testing.

An offline index checks current district membership and rejects uncertain fixes. The app targets a 60-second check. Background checks require precise location, opt-in and a visible location service with a silent status notification. Reopen after restart. Permissions, Android power management, process death and connectivity affect timing. Requests include district codes. The existing precise presence feed requires a verified account and active shared SOS.

## Weather controls

While mounted, the desk polls national active warnings every minute and requests seven-day [Open-Meteo](https://open-meteo.com/) forecasts every 30 minutes. It covers one reference point per state or territory plus an individually selectable point for each mapped district. Point forecasts cannot represent all local conditions. They never trigger notifications.

A trusted verifier must independently check the source and store a verified_bulletins record through a privileged backend. Include the bulletin ID and URL, district, dates, hazard, severity, expiry, evidence digest and reviewer. No ingestion service is connected. A SUPER_ADMIN then reviews and publishes the matching record. The database checks metadata, the allowed source domain and expiry. It cannot establish whether the verifier's evidence or free text is accurate.

Only severity 4 or 5 with five to seven consecutive severe days in the seven-day Indian calendar window qualifies. Cyclones may qualify from one day. **This rule excludes short high-impact events and needs emergency-management review before release.** The database deduplicates by bulletin and district. The phone selects the highest-ranked local warning for sound when several arrive together. Other matches and watched districts stay in the app. Missing current district means no tone. Withdrawal depends on a successful refresh. Acknowledgement of warnings stays local.

## Routing and access

PostGIS classifies the original incident UUID, coordinates, capture time and accuracy, including relayed incidents. Travel does not rewrite residence. Missing or uncertain locations enter manual review. Receipt, acknowledgement, dispatch and resolution are separate. Only enabled unexpired authorized endpoints can be selected. No external service is called. The device queries verified district facilities. Legacy web inventory uses another API and needs reconciliation.

Assign app_metadata.pransetu_role through trusted administration. SUPER_ADMIN sees the national queue. EOC_OPERATOR and RESCUE_COORDINATOR require explicit operator_regions grants. Workspace filters narrow the allowed incident list. Legacy incidents and realtime_events are restricted to national administrators pending scoped replacements. Routing audit records writes. Read auditing, authorized transfers, historical backfill, stronger proof of incident ownership, abuse protection for anonymous submission and municipal workspaces remain open.

## Data and staging

The [BharatMaps export via ramSeraph](https://github.com/ramSeraph/indian_admin_boundaries/releases/tag/districts) has 783 usable district codes across 28 states and 8 Union Territories. Two zero-code records were excluded. The snapshot needs administrative validation and refresh. It provides no verified ward or municipal polygons. The SHA-256 of LGD_Districts.geojsonl is 26953e847281ac8e27ea29bd9c49b521726ddc8ab8ba8e3081009517e86397be.

1. Use Python 3 and Shapely 2 to run `python backend/build_regions.py LGD_Districts.geojsonl regions.sql`. Keep the large generated SQL outside Git.
2. Review a backup of the SOS schema in isolated staging with PostGIS and Firebase auth. Review the three dated web/supabase/migrations files in order. Migration 003 normalizes legacy column names, adds registries, profile and receipt RPCs, access policies and triggers. Import regions.sql with a trusted role. Never deploy the legacy bootstrap alone because it grants broad access.
3. Add reviewed facilities, authority boundaries and bulletin evidence. Keep government endpoints disabled. Verify role claims, replication, revocation, existing client compatibility, queued incidents and rollback before promotion.

## Results and release limits

- Android 1.3.0-dev, code 5, minimum API 24, target 35. Five JVM tests and 17 instrumentation tests passed on emulator-5554. APK v2 signature verified. Local file `C:/Users/nirma/PRANSETU/verification/PRANSETU-India-debug.apk`. SHA-256 `5DE47D43666022FD1E5A8E5666CCC9A9CBCCB81286566697B2E83059F6DD1B4E`. Same application ID as the existing app. Use an isolated test device.
- TypeScript/Vite build and eight incident and location tests passed. Live HTTP checks returned seven days for Durgapur and a batch of 36 reference locations.
- Disposable PGlite 0.6.3 with @electric-sql/pglite-postgis 0.3.3 loaded backend/schema.sql, migrations and sampled full-resolution districts. Run `node web/scripts/nationwide.mjs web regions.sql` with these packages installed. Tested Durgapur registration, Paschim Bardhaman routing, Mumbai travel coordinates, all 36 state and territory samples, missing and inaccurate positions, relay metadata, scoped reads, acknowledgement, audit, cyclone exception, four-day rejection, five to seven day acceptance, duplicate suppression and withdrawal. The local authority polygon, claims and endpoint were test fixtures. No live emergency transmission occurred.
- Production Supabase access was unavailable. No production migration, main branch update, Vercel production promotion, public APK replacement or government integration occurred.
- Pending checks include physical devices, GPS and power behavior, real multi-device sign-in, offline mesh and text, group and voice delivery, operational climate monitoring, authenticated browser tests, regional contacts, review of remaining legacy demo paths and translation review beyond the new English, Hindi and Odia region resources.

## Modified files

Run `git diff --name-only 0e4dfe5 HEAD` on the development branch for the exact list.

- NATIONAL.md
- README.md
- android/PRANSETU/app/build.gradle.kts
- android/PRANSETU/app/src/androidTest/java/com/pransetu/app/BroadcastTest.kt
- android/PRANSETU/app/src/androidTest/java/com/pransetu/app/IndiaTest.kt
- android/PRANSETU/app/src/main/AndroidManifest.xml
- android/PRANSETU/app/src/main/assets/india.dat
- android/PRANSETU/app/src/main/assets/india.json
- android/PRANSETU/app/src/main/java/com/pransetu/app/CitizenSync.kt
- android/PRANSETU/app/src/main/java/com/pransetu/app/India.kt
- android/PRANSETU/app/src/main/java/com/pransetu/app/MainActivity.kt
- android/PRANSETU/app/src/main/java/com/pransetu/app/PransetuApplication.kt
- android/PRANSETU/app/src/main/java/com/pransetu/app/SafetyMap.kt
- android/PRANSETU/app/src/main/java/com/pransetu/app/core/data/local/AlertCache.kt
- android/PRANSETU/app/src/main/java/com/pransetu/app/core/data/repository/SupabaseSosRepository.kt
- android/PRANSETU/app/src/main/java/com/pransetu/app/core/location/LocationProvider.kt
- android/PRANSETU/app/src/main/java/com/pransetu/app/core/network/EmergencyAlertEngine.kt
- android/PRANSETU/app/src/main/java/com/pransetu/app/core/network/EmergencyBroadcastDaemonService.kt
- android/PRANSETU/app/src/main/java/com/pransetu/app/core/network/SystemAlertService.kt
- android/PRANSETU/app/src/main/java/com/pransetu/app/core/network/api/LiveDisasterFeedService.kt
- android/PRANSETU/app/src/main/java/com/pransetu/app/core/sensor/TacticalCompassManager.kt
- android/PRANSETU/app/src/main/java/com/pransetu/app/feature/alert/EmergencyAlertNotificationHelper.kt
- android/PRANSETU/app/src/main/java/com/pransetu/app/feature/contacts/EmergencyContactsScreen.kt
- android/PRANSETU/app/src/main/java/com/pransetu/app/feature/onboarding/OnboardingScreen.kt
- android/PRANSETU/app/src/main/java/com/pransetu/app/feature/profile/ProfileScreen.kt
- android/PRANSETU/app/src/main/java/com/pransetu/app/feature/shelter/ShelterFinderScreen.kt
- android/PRANSETU/app/src/main/java/com/pransetu/app/feature/tactical/MeshTransmissionFlowchart.kt
- android/PRANSETU/app/src/main/java/com/pransetu/app/feature/tactical/TacticalTerminalScreen.kt
- android/PRANSETU/app/src/main/res/values-hi/regions.xml
- android/PRANSETU/app/src/main/res/values-or/regions.xml
- android/PRANSETU/app/src/main/res/values/regions.xml
- android/PRANSETU/app/src/main/res/values/strings.xml
- backend/build_regions.py
- web/index.html
- web/scripts/nationwide.mjs
- web/src/App.tsx
- web/src/WeatherDesk.tsx
- web/src/components/CommandCenter.tsx
- web/src/components/MissionMap.tsx
- web/src/components/Resources.tsx
- web/src/components/common/CommandPalette.tsx
- web/src/components/dispatch/RescueDispatchModal.tsx
- web/src/components/layout/UnifiedLayout.tsx
- web/src/components/map/InteractiveEOCMap.tsx
- web/src/context/EOCContext.tsx
- web/src/india.json
- web/src/services/incidentMapping.ts
- web/supabase/migrations/202612180003_nationwide.sql
