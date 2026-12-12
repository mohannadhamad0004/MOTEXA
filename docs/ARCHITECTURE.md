# MOTEXA workshop journey

## Dependency direction

```mermaid
flowchart TD
  D[Workshop directory and profile] --> MV[MapView or MapProvider]
  T[Workshop GPS and tracking preview] --> MV
  MV --> MP[MapProvider contract]
  MP --> MI[WorkshopMap Web and native adapters]
  MI --> ML[MapLibre and OpenFreeMap]
  TP[WorkshopJourneyPreview] --> RS[RealtimeService contract]
  TP --> OBS[observeTracking]
  OBS --> RS
  F[createWorkshopPreviewRealtime factory] --> RS
  F --> MOCK[MockRealtimeService]
  MOCK --> GEOM[Saved OSRM route geometry]
  REM[RemoteRealtimeService stub] -. implements .-> RS
  GPS[Authenticated WorkshopJourney] --> API[Existing service request and workshop GPS HTTP endpoints]
```

- `mobile/src/components/map-provider.ts` defines the map contract and selects the current adapter. Screens use the contract or `design-system/MapView.tsx`. MapLibre is initialized inside `workshop-map.ts` by the adapter.
- `mobile/src/components/realtime/RealtimeService.ts` defines position and connection subscriptions. Each subscription returns an unsubscribe function. `observeTracking.ts` connects the same interface to presentation state and detaches both listeners.
- `mobile/src/components/workshop-realtime.ts` is the preview factory. It injects `MockRealtimeService`. The screen imports the factory, observer and event type. `RemoteRealtimeService` is a transport stub with lifecycle TODOs. Swapping the factory return requires wiring a real authenticated transport before the replacement can emit useful data.
- The signed-in WorkshopJourney uses HTTP for request status and sends GPS only under the existing consent and API rules. It does not use the simulator or a remote realtime subscription.

## Status

| Implemented | Planned or unavailable |
| --- | --- |
| Full-screen workshop map. Mobile peek/half/full layout and desktop floating panel. | Marketplace ratings, opening hours and photography availability depend on provider data. Preview fixtures are illustrative. |
| MapLibre street tiles from OpenFreeMap, saved Nablus street fallback, OSRM route geometry. | Managed routing uptime, production tile capacity monitoring and native-device field testing. |
| Preferred visit and private issue photo in the UI and backend code. | Apply and verify the database migration against the target environment. Preferred times require workshop confirmation. |
| Workshop-driver GPS flow with optional sharing, consent, arrival validation and status refresh. | Mechanic live dispatch, in-app call/chat, and cancellation after acceptance. The server currently allows cancellation while the request is new. |
| Simulated positions, duration, distance, heading and connection faults. | Supabase or Firebase realtime, payments, real pricing and device push notifications. Existing in-app request notifications are separate. |
| A test of tracking observation against a fake implementation and browser tests of the preview flow. | Cross-device telemetry and live GPS performance testing. |

## Demo-only controls

Open `/customer-care-review?screen=preview-map&demo=1` to reveal controls for GPS loss, offline, reconnect and arrival. They are available inside the local preview only. Normal preview playback briefly interrupts and recovers at a fixed point on the route. The route timer is compressed for presentation. Production tracking uses the customer's own location with permission; the workshop stays the destination.

## Provider limits

OpenFreeMap map data includes OpenStreetMap contributors. The public OSRM endpoint and the explicit, cached Nominatim city lookup are subject to third-party limits and availability. The Nominatim limiter operates per backend instance. Configure a shared gateway before multi-replica deployment. The cached preview route remains usable if the live basemap fails. Basemap failure and GPS failure are independent conditions.

## Three-minute walkthrough

1. **0:00–0:45** Open the workshop preview. Switch between Arabic and English, select a pin, and drag the panel from peek to half. Point out the selected workshop, estimated drive and specialties.
2. **0:45–1:45** Tap **Book**, verify the workshop profile, and choose **Book a visit**. Show the selected car and issue description. Pick a preferred time and optionally attach a local photo. Review and send. The request stays in the local preview. Show cancellation before acceptance, or leave the request open for the next step.
3. **1:45–3:00** From **My requests**, select **Preview workshop acceptance** for the new booking and open its route. Start playback and show the ETA, distance and status changing. In the separate debug URL, trigger a connection failure and recovery. Say: “Tracking is simulated in this presentation. The realtime layer is abstracted and swappable; a remote transport has not been connected.”
