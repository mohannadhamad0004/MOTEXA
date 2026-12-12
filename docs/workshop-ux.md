# Workshop visit · design audit and specification

## Audit

The owner workspace uses Expo Router, a scroll host and a pinned action above the four bottom tabs. MOTEXA’s M watermark, wordmark, theme/language controls and animated step road already exist. Reuse Button, Chip, Card, GlassPanel, SummaryChip, MapView, MotionPressable and JourneyState. Icons use Ionicons. Layout direction comes from `LanguageContext` and `useMechanicTheme`; copy has English and Arabic strings.

The palette uses cream #FBF4EA, espresso #2A1B12, copper #C89B6A and gold #E0BE92, with existing dark counterparts. Type roles are 11/14/22/34 with Service Jakarta and Arabic UI faces. Control/card/panel/hero radii are 19/22/26/29 px. The owner shell uses 18 px horizontal padding and its existing soft stacked shadows. The new inner groups use 8, 16 and 24 px increments, while touch targets follow the existing 44 px token. No new brand palette or font.

## Screen specifications

| Screen | Goal and primary action | Order and spacing | Components and states |
| --- | --- | --- | --- |
| Choose a workshop | Compare routes and pick a workshop. “View workshop” / “عرض الورشة”. | Route and destination first, verified specialties second, alternate workshops third. 16 px between panels, 8 px within. | Map, selected pin, workshop card, rating, status badge, filter chips. Mobile map/list panel has peek, half and full modes; desktop keeps the list beside the map. Loading, empty results, map-down fallback and retry. |
| Workshop profile | Check the workshop and know what to expect. “Book a visit” / “احجزي زيارة”. | Workshop name and address, inspection steps, specialties and mechanic, directions and reviews. 16 px between sections. | Photo gallery for supplied photos, map, verified badge, review rows. Missing photos collapse, missing coordinates show an empty map state. |
| Booking and review | Confirm the right car and explain what happened. “Review request” / “مراجعة الطلب”, then “Send service request” / “إرسال طلب الخدمة”. | Car and workshop, problem and visit preferences, contact information, then a final summary. Fields use 8 px gaps and sections use 16 px. | Existing vehicle selection, form fields, booking card and action. Invalid input is explained at the field, submitting disables duplicate taps, and failed sends leave the draft available. |
| Track the journey | Know what to do next and the current status. “Start workshop journey” / “بدء الرحلة إلى الورشة”. | Status, route and remaining drive, then sharing and support actions. | Status timeline, map provider, consent and recovery states. Muted stages are pending. Offline or weak location does not advance the real status. |

Use the existing hover, press and keyboard focus feedback. New touch controls use 44 px targets. Reduced motion removes snap, status and map interpolation motion. Preview coordinates and statuses remain isolated from live account data. The owner drives for a workshop visit; a mechanic moving to the driver is an on-site simulation.

## Walkthrough for the committee

1. Open `/customer-care-review?screen=workshop`, switch to Arabic, and choose another map pin. Show the destination and route changing together.
2. Expand the workshop list, apply a filter, and open the highlighted workshop. Review its specialties and address, then choose “Book a visit”.
3. Review the request and send it in the local preview. Use “Preview workshop acceptance” on the new request, then open its saved-route playback. The preview changes only the local record.
4. Point out the change from accepted to on the way and arrived. The actual workshop journey asks before using GPS and requires a qualifying location fix to confirm arrival.

## Integration notes

The preferred visit time is a request, pending workshop confirmation. The issue photo is available only to the customer or the assigned mechanic. The database migration adds both fields and must be deployed before the updated backend is used with an existing database. Prices, technician contact details and marketplace reviews are shown only when supplied; previews remain in memory.

City-centre routing is an explicit opt-in for public Nablus or Ramallah names. The authenticated server proxy caches results and limits requests to the public Nominatim service. Do not send a home or workshop address to this lookup. For multiple backend replicas, use one shared geocoding gateway or a configured provider with an appropriate quota. Map data © OpenStreetMap contributors.
