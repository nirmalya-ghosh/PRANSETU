# Android 1.2.0 · Stitch screen coverage

The ZIP contains 16 HTML designs. Android uses native controls and real device state. The screenshots, sample people, rescue ETAs, regional warnings and occupancy figures in design examples are not evidence of operational service.

| ZIP page | Android entry | Function and limits |
| --- | --- | --- |
| Home safety overview | Home | Hold SOS, tap to confirm, status, battery, language, network and shortcuts |
| Disaster alerts | Home → Alerts | Search, source, time, filters and map. Weather and seismic observations are separate from issued warnings. |
| Full-screen safety map | Map | Cached tiles, 24-hour alerts, shelter, medical and saved family coordinates. No certified evacuation routing or regional offline pack. |
| Family safety hub | Family | Local members, recent activity, calls and SMS check-in requests. No verified cross-device status delivery. |
| Active SOS | Home → incident or SOS History | Recorded time, location and accuracy when known, receipt timeline and controlled retry. No responder GPS or invented ETA. |
| Text SOS | Home → Text SOS | Categories, templates, editable message, medical flag and confirmation |
| Nearby shelters | Home → Nearby Shelters | Local sample list, proximity, filters, map and external directions. Verify availability independently. |
| Offline mesh centre | Home → Offline mesh | Opt-in relay, network, battery, queue and activity. Multi-device delivery unverified. |
| Safe check-in | Home or Family → I am safe | Record locally and choose an SMS or share target with optional saved coordinates. Sharing does not establish receipt. |
| Notifications | Home bell | Search, EOC and report filters, read state |
| Preparedness | Home → Preparedness | Saved checklist, guides and practice SOS with no dispatch |
| Profile and settings | More and Profile | Identity, QR, language, contrast, tap confirmation and foreground location sharing. Full medical record sharing is not implemented. |
| Voice SOS | Home → Voice SOS | Editable speech recognition where supported, typed fallback, optional private recording and playback. The clip is deleted when the page is disposed and never uploaded. |
| Onboarding | First launch and Home → Welcome | Introduction, language selection, permissions, mobile verification or guest entry. Returning users see the introduction without resetting their account. |
| Group SOS | Home → Group SOS | Counters limited by total, category, landmark, contact, notes, confirmation. Extra counts are part of the message. |
| Essential permissions | Onboarding or Home → Essential permissions | Android permission status, individual requests and system settings. The user can continue without granting permissions. |

## Operational limits

Use Preparedness → Practice SOS to demonstrate. The real SOS action can reach a live endpoint. The linked Supabase project requires separate administrative access to apply [the migrations](../web/supabase/migrations) and configure verified operators. The app is a debug-signed evaluation build. A real rescue deployment requires supervised physical-device, privacy, multilingual and delivery testing.
