<p align="center">
  <img src="docs/assets/pransetu_logo.png" alt="PRANSETU app icon — a blue shield and wireless signal held by green hands" width="144" height="144">
</p>

<h1 align="center">PRANSETU · ପ୍ରାଣସେତୁ</h1>
<p align="center"><strong>ONE NATION · ONE SAFETY NETWORK</strong></p>
<p align="center">An offline-first Android app and emergency command centre for India</p>

<p align="center">
  <a href="https://github.com/nirmalya-ghosh/PRANSETU/releases/latest/download/PRANSETU-latest.apk"><strong>Download Latest Android (1.3.0-dev)</strong></a>
  &nbsp; · &nbsp; <a href="https://pransetu-command.vercel.app/"><strong>Operator sign-in</strong></a>
  &nbsp; · &nbsp; <a href="#how-an-sos-travels">Follow an SOS</a>
  &nbsp; · &nbsp; <a href="https://github.com/nirmalya-ghosh/PRANSETU/blob/feature/nationwide-jurisdictions/NATIONAL.md">Nationwide test report</a>
</p>

PRANSETU keeps a distress report on the sender’s phone when a connection fails. The app can retry directly or attempt to pass the report through another participating device. Once the server accepts it, an authorized operator can review the report and record the response. The sender can check how far the report has progressed.

> [!WARNING]
> **For supervised evaluation.** Government dispatch and end-to-end rescue delivery have not been verified. For a drill, use **Preparedness → Practice SOS**. Ordinary SOS controls may contact live services. Do not rely on PRANSETU as your only means of getting help.

## Choose your starting point

| Audience | Start here | What to expect |
| --- | --- | --- |
| Citizen or field tester | [Android screen guide](docs/ANDROID_SCREENS.md) | Explore the 16 app screens, practice a report and review location permissions. |
| Command centre operator | [Open the dashboard](https://pransetu-command.vercel.app/) | Sign in with an assigned operator account to review incidents. |
| Deployment lead | [Server and identity setup](web/README.md) | Check migrations, role assignments, provider credentials and release gates. |
| Developer | [Run the project](#run-the-project) | Build Android and the web client, then test with an isolated backend. |

## How an SOS travels

Imagine a family reporting a flooded road. Their phone has a recent GPS fix but no mobile data. **What happens if connectivity returns on a different phone first?**

```mermaid
flowchart TD
    A["Citizen confirms an SOS"] --> B["Room database on the sender's phone"]
    B --> C{"Internet available?"}
    C -->|Yes| D["Direct upload"]
    C -->|No| E["Local retry queue"]
    E -->|Connection returns| D
    E -.->|Participating peer available| F["Nearby device carries the report"]
    F -.->|A relay gets online| G["Gateway upload"]
    D --> H["Supabase incident record"]
    G --> H
    H --> I["Authorized command centre"]
    I -->|Operator records a decision| J["Updated incident status"]
    J -->|Status check when connected| K["Sender's SOS history"]
```

1. **Capture the report.** The sender reviews the message, number of people and medical needs. When available, the phone includes coordinates, accuracy and the time of the fix. The incident has a unique ID.
2. **Save before sending.** The [Android repository](android/PRANSETU/app/src/main/java/com/pransetu/app/core/data/repository/RoomSosRepository.kt) writes to Room before starting network I/O. A failed upload leaves the report queued.
3. **Find a connection.** A nearby phone running PRANSETU may carry the packet. The original incident ID allows duplicate detection. Hop counts and a forwarding limit constrain propagation. This path depends on permissions, compatible devices, proximity and eventual internet access.
4. **Confirm server receipt.** The [upload client](android/PRANSETU/app/src/main/java/com/pransetu/app/core/data/repository/SupabaseSosRepository.kt) checks the returned incident ID. A relay handoff alone does not establish receipt.
5. **Review and respond.** The [command centre](web/src/context/EOCContext.tsx) loads incidents and listens for changes. Operators can inspect the original message, available location evidence and current status before recording an action.

If the family and a relay both regain connectivity, both copies should refer to the same incident. If neither finds a connection, the server cannot see the queued report. Multi-device relay reliability still needs physical field testing.

### Reading the status timeline

| Status | Evidence available | Still unconfirmed |
| --- | --- | --- |
| Saved or queued | The phone holds a local copy. | A server or person has received it. |
| Relayed | Another participating device has handled a packet. | The packet reached an internet gateway. |
| `SERVER_RECEIVED` | The server returned a matching receipt. | A human has reviewed the incident. |
| `ACKNOWLEDGED` | An operator recorded acknowledgement. | A responder is on the way. |
| `DISPATCHED` | Dispatch was recorded in the system. | Arrival, location or an accurate ETA. |
| `CLOSED` | The command centre closed the record. | Independent confirmation of the outcome. |

## Inside the ecosystem

| Component | Responsibility | Implementation |
| --- | --- | --- |
| Android citizen app | Registration, language selection, distress reports, history and preparedness | [Kotlin, Jetpack Compose and Room](android/PRANSETU/app/src/main/) |
| Nearby transport | Discover peers and exchange eligible packets | [Nearby Connections](android/PRANSETU/app/src/main/java/com/pransetu/app/core/network/nearby/) |
| Incident and identity services | Store reports, verify identity claims and distribute changes | [Supabase migrations](web/supabase/migrations/) |
| Operator dashboard | Present reports, location freshness, map layers and recorded actions | [React, TypeScript and Vite](web/src/) |
| Supporting services | Additional API and gateway code for separately configured deployments | [Python backend](backend/) |

The Android incident client can communicate directly with Supabase. Running the web UI alone does not provision the database, start a relay gateway or connect an emergency agency.

### What the citizen controls

- **Text SOS** supports editable templates, medical needs and confirmation.
- **Voice SOS** lets the sender review and correct dictated text. The evaluation build transmits text. The temporary recording stays local.
- **Group SOS** captures the total number of people, injuries and priority needs in one report.
- **Family check-ins** offer local contacts, calls and SMS actions. An opened message composer does not confirm a family member received the message.
- **Location sharing** is opt-in. In Android 1.2.0, foreground sharing during an active SOS is limited to six hours. The dashboard checks incident identity, phone and freshness before displaying a newer fix. GPS accuracy varies.

See [location validation tests](web/scripts/verifiedFix.test.mjs), [incident mapping tests](web/scripts/incidentMapping.test.mjs) and the [localization guide](docs/localization.md).

### Command centre access

Open the [operator portal](https://pransetu-command.vercel.app/) and verify your email in the same desktop browser profile. In this branch the verified owner opens the dashboard automatically. Everyone else requests access and waits for approval. Compare the request reference with the owner without sharing the email link. Only the owner can approve, decline or revoke an operator.

See [owner approval rollout](web/README.md#owner-approval-rollout) for the required server migration and client compatibility checks. The owner approval RPCs (`command_role`, `command_access`, `command_queue`, `command_decide`) and `weather_warnings` are activated on Supabase while keeping `sos_events` / `realtime_events` SELECT/INSERT compatible with existing Android clients.

## Weather warnings and nationwide routing

Weather observations help operators assess conditions. **A forecast alone cannot authorize an audible warning.** The public evaluation build and the nationwide branch use different warning rules.

| Capability | Android 1.2.0 · public evaluation | 1.3.0-dev · nationwide branch |
| --- | --- | --- |
| Geography | Earlier regional experience with sample shelter data | Offline index with 783 district codes across 28 states and 8 Union Territories |
| Routing | Shared incident service | PostGIS classifies the original incident fix. Uncertain positions require review. |
| Weather | A fresh, high-severity command centre weather warning can request a brief tone. | A verified bulletin, administrator approval and a matching current district are required. |
| Location | Foreground sharing for an active SOS | Optional background district checks target a one-minute interval, subject to Android restrictions. |
| Release status | Debug-signed evaluation APK | Staging and physical-device validation pending |

In the development branch, a resident of Durgapur who travels to Mumbai keeps their home district. A new SOS uses the **incident location**. Home and watched districts can appear silently in the app. Only the current district qualifies for a weather tone.

The proposed rule requires severity 4 or 5 and five to seven consecutive severe days within a seven-day window. Cyclones may qualify from one day. This can exclude dangerous short-duration events and requires safety review before rollout. Android notification settings and Do Not Disturb still apply.

[Read the regional architecture and test results](https://github.com/nirmalya-ghosh/PRANSETU/blob/feature/nationwide-jurisdictions/NATIONAL.md) · [Inspect the staging migration](https://github.com/nirmalya-ghosh/PRANSETU/blob/feature/nationwide-jurisdictions/web/supabase/migrations/202612180003_nationwide.sql)

## Android evaluation build

<p align="center">
  <a href="https://github.com/nirmalya-ghosh/PRANSETU/releases/latest/download/PRANSETU-latest.apk"><img src="web/public/assets/pransetu-latest-qr.png" width="172" height="172" alt="Scan to download the latest PRANSETU Android APK"></a>
</p>

**[Download Latest Android (1.3.0-dev · 44.3 MB)](https://github.com/nirmalya-ghosh/PRANSETU/releases/latest/download/PRANSETU-latest.apk)** · Minimum Android API 24 · Debug signed

SHA-256 `5DE47D43666022FD1E5A8E5666CCC9A9CBCCB81286566697B2E83059F6DD1B4E`

This permanent QR code and download URL always redirect to the newest published GitHub Release (`PRANSETU-latest.apk`). GitHub Actions automatically rebuilds and updates the latest release and `web/public/assets/apk-manifest.json` whenever `android/` changes on `main`.

## Run the project

Clone the repository and use a separate test environment. Check the configured service URLs before running either client. Never use real citizen data for development or send test alerts through production services.

```bash
git clone https://github.com/nirmalya-ghosh/PRANSETU.git
cd PRANSETU
```

### Android

Open `android/PRANSETU` in Android Studio with Android SDK 35 installed. From that directory, run the Gradle wrapper for your platform.

```powershell
.\gradlew.bat :app:testDebugUnitTest :app:assembleDebug
```

On macOS or Linux use `./gradlew`. The APK is written to `app/build/outputs/apk/debug/app-debug.apk`. Use `:app:connectedDebugAndroidTest` with a dedicated emulator or test device.

### Web

From the repository root, use a recent Node.js version with TypeScript stripping support.

```bash
cd web
npm ci
node --test scripts/incidentMapping.test.mjs scripts/verifiedFix.test.mjs
npm run build
npm run dev
```

### Before connecting real users

- Follow the [operations guide](web/README.md) for Firebase phone identity, Supabase Auth, database migrations and provider configuration. Review row-level security before exposing incident records. The legacy schema alone is insufficient.
- Test loss of connectivity, duplicate uploads, stale GPS, denied permissions, account switching, cross-region access and withdrawn warnings. Use isolated fixtures for these checks.
- Validate relays on multiple physical devices and reconcile the incident ID on the sender, gateway and dashboard. Confirm responder agreements independently before claiming dispatch coverage.

[Earlier technical overview](https://github.com/nirmalya-ghosh/PRANSETU/blob/d643bfb462f1a38b1feafe116799880455791b79/README.md) · [Testing guide](docs/testing.md) · [Security policy](SECURITY.md) · [Contributing](CONTRIBUTING.md) · [MIT license](LICENSE)
