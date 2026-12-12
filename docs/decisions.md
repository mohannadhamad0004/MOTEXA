# MOTEXA design decisions

- Phase 1 opens the workshop map after confirming the car and keeps the existing booking steps and navigation.
- The request summary carries the issue, car and service when known. A workshop selection continues into its existing profile.
- Use live verified profiles and their saved coordinates. The local review uses a saved Nablus road trace and curated profiles.
- Request location only when the driver asks for directions. The review uses a known starting point and requires no device location.
- Show live drive estimates from the routing service. The nearest sort uses geographic distance. Availability and rating filters require source data.
- Read workshop photos from `mobile/public/photos/`. The preview looks for al-tareeq.webp, rafidia.webp and east-gate.webp. Missing photos leave the workshop details fully usable.
- Prices and price filters are deferred until prices are supplied.
- Keep the workshop list available when location or the basemap fails.
- Keep the driving route and settings visible with reduced motion.

## Phase 2

- Keep the workshop identity and verified status up front. Place specialties and the person responsible before the route and reviews.
- Show profile galleries only when an actual workshop photo loads. The optional interior photo uses the corresponding filename with `-inside.webp` in `mobile/public/photos/`.
- Carry the chosen route from the directory into the profile. Use the saved road trace in the local review.
- Show hours, ratings and reviews from the supplied data. The review fixtures remain local.
- Keep **Book a visit** pinned and let it open the existing request form. Scheduling and prices stay outside this phase.

- Workshop selection gives the selected route a dedicated navigation readout and places its workshop action before comparison tools.
- The local map includes streets and building outlines extracted from OpenStreetMap around Nablus (ODbL). The live map uses OpenFreeMap vector tiles with MapLibre. The navigation preview retains its saved route when the live map is unavailable.
