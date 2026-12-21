> Historical engineering notes from 18 December 2026. For current downloads and deployment information, see the [project README](../../../README.md).

# PRANSETU platform review · 18 December 2026

This local review build connects to the configured backend. Use Preparedness → Practice SOS for a demonstration. Ordinary SOS actions can send real requests. The existing incident from 19:39 on the emulator showed stopped retries. No manual retry was sent and delivery remains unconfirmed.

[Design gallery](../../stitch/Stitch.html)

APK SHA-256 `5533A06398AC96755CB6B2EDB593D6A833FDDA0048925C4CCAFBE122996A3BF4`

## Design coverage

All 16 Stitch HTML documents were retrieved from project 5283183638060280677 and checked for HTML structure. These references are separate from the native Compose implementation. Visual parity is incomplete.

| Screen | Local implementation and limits |
| --- | --- |
| Home | Redesigned native dashboard, pending incident state, language, shortcuts, confirmation and hold gesture |
| Alerts | Persistent feed, source and freshness handling. No certified alert integration |
| Safety map | OpenStreetMap, recent geolocated alerts, device centering and cached tiles. No offline regional packs |
| Family | Existing family circle and status summary. Multi-device sharing needs testing |
| Active SOS | Stored incident, progress and manual retry. No verified live rescue vehicle tracking |
| Text SOS | Message and medical assistance option, live delivery untested |
| Nearby shelters | Existing finder. Occupancy and shelter availability unverified |
| Mesh | Opt-in, peers, queue and diagnostics. Physical relay tests outstanding |
| Safe check-in | Existing family flow. End-to-end receipt unverified |
| Notifications | Search and read state, local broadcast storage |
| Preparedness | Local kit checklist, guide and completed isolated drill |
| Profile | Existing profile, settings and language controls. Account isolation and edits need multi-account QA |
| Voice SOS | Speech recognition and editable transcript. Availability varies by device and installed language models |
| Onboarding | Existing flow retained. Full Stitch redesign pending |
| Group SOS | Count, text and medical assistance fields. No live submission during testing |
| Permissions | Mesh access on demand and optional hardware declarations. Full onboarding permission screen pending |

## Operations website

The command centre handles locationless incidents, search, group and medical filtering, CSV escaping and practice-only cleanup. Website and Android changes share a broadcast identifier. Acknowledgements require campaign and phone matching and do not prove safety. Server acceptance does not prove device receipt. Deploy both sides together after staging tests. Older app versions can process cancellations globally. The dashboard loads the most recent 100 incidents. Practice mode shows an open live incident count. Campaign state needs persistence across browser reloads.

## Verification and release gates

- Android debug and test APK builds passed. Five JVM and ten instrumented tests passed, including package sanity. Android 15 emulator confirmed Map → More → Home, the stopped retry banner and isolated practice completion.
- Website build and five incident mapping tests passed. Large bundle warning remains. Browser and live multi-user testing outstanding.
- Android lint failed on 235 resources missing one or more translations. There are 13 selectable languages including English. Some content falls back to English. Emergency wording needs native review.
- Minimum Android API 24. Test supported OS versions, small screens, accessibility, denied permissions, network loss, background limits, power loss, duplicate delivery and physical mesh devices before release.
- No deployment, authorized public warning or government dispatch integration was verified. Use an isolated staging backend for end-to-end SOS, acknowledgement, cancellation, voice calls and responder assignment. Validate authorization, identity verification, audit history and data retention before handling public incidents.
