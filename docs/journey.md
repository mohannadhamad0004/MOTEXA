# MOTEXA booking journey

## Layla’s goal

Layla is 27 and lives in Nablus. She hears a strange engine noise on the way home. She feels anxious, cannot tell if driving will make things worse, and worries that she will be overcharged. She wants a clear next step and control over the cost and timing.

The journey starts when Layla reports a symptom. Her description, chosen service and confirmed vehicle travel with the request. The summary displays each answer as it becomes available. After sending, it reads from the saved request so edits elsewhere cannot silently change what the mechanic sees.

## What Layla needs at each step

| Step | Layla’s question | What MOTEXA should show |
| --- | --- | --- |
| Problem | “How do I explain the noise?” | Plain-language symptoms and a way to add details. Preserve her words for the mechanic. |
| Service | “Should I drive, ask someone to come, or get advice first?” | One recommendation with a short reason, then all available choices. |
| Car | “Which car am I booking for?” | Saved cars and a way to add one. Require a deliberate confirmation. Keep the photo optional. |
| Mechanic | “Can I trust this person, and what might it cost?” | Verified profiles, the information relevant to her service, and price ranges in ILS when the provider supplies them. |
| Details | “What do they need from me?” | Workshop time, mobile visit address and pin, or a short consultation description and optional voice note, according to the chosen service. |
| Review and send | “What exactly am I committing to?” | A final editable summary, confirmed fields, the estimate source and what the mechanic must still confirm. |
| Tracking | “Did they accept, and what do I do next?” | The latest confirmed status, a next action and an ETA only when available. Show the workshop route after acceptance. |
| Completion | “What was done, and how do I share feedback?” | A completion summary and a rating entry point. Define the final rating interaction at Phase 6 approval. |

## Decision logic

- Recommend **At my car** when the car will not start or the driver cannot bring it in. Confirm a serviceable location before dispatch.
- Recommend **Remote consultation** when the driver is unsure what the symptom means, including unexplained engine noise. Offer a workshop or mobile service as alternatives.
- Recommend **Workshop** when an in-person inspection is appropriate and Layla can bring her car. If she reports an immediate danger or an unsafe vehicle, avoid suggesting that she drive it.
- Re-evaluate the recommendation when the symptom changes. Preserve the car and description where applicable. Revalidate the mechanic, address, times and estimate when the service or mechanic changes.
- Show ratings, completed jobs, availability, response times, prices and travel times only when they come from a known source. Use ILS formatting for prices from Palestinian providers. Show “Estimate pending” when a provider has not supplied a range. Keep illustrative records confined to the local preview.
- A successful submission requires server acknowledgement. Use the existing idempotency key to retry a timed-out send without creating another request. Transition tracking according to confirmed server or GPS events. Keep status text visible with reduced motion.

## Recovery paths

| Case | Recovery |
| --- | --- |
| No mechanic available | Keep the summary visible and offer to widen the area, change the time or choose another service. Keep her draft. |
| Mechanic late | Show the last confirmed update and revised ETA if supplied. Offer contact or an eligible cancellation from the request, following the actual request state. |
| Wrong address | Show the pin and written address together before sending. For an active request, explain whether it can be corrected and whether the mechanic needs to confirm again. |
| Offline | Keep the current draft on screen and preserve edits during retry. Show the last confirmed status with its timestamp. Explain that sending and live GPS updates require a connection. |
| Location unavailable | Let the user retry or open the workshop’s saved directions. Keep arrival confirmation gated by the existing location checks. |
| Stale availability or quote | Recheck before submitting and ask the user to review the changed field. |

## Phase 0 foundation

- The owner journey uses shared Button, Card, Chip, GlassPanel, SummaryChip and StepRoad primitives. The road retains its original car, motion and reading direction. Existing brand and navigation controls retain their roles.
- Booking and tracking fit narrow mobile viewports through 390 px. On wider displays the workspace uses its existing 520 px limit. A pinned action stays below the scroll viewport, with scroll padding measured from the action plus 24 px. Keep Arabic and English copy, keyboard focus and reduced-motion behavior.
- Use shared loading, empty and error states when a step has an applicable asynchronous or missing-data condition. Avoid fabricating values to fill unavailable fields.
- Today’s summary is backed by existing booking fields. Phase 1 adds symptom capture ahead of service selection, Phase 2 replaces the vehicle chooser, and later phases connect provider and tracking data. Approve each phase before work proceeds.

## Workshop visit · Phase 1

Layla reviews nearby workshops on a map and compares the list without losing her confirmed car or symptom. Selecting a pin focuses the related card and draws its route when available. She can compare distance, ratings and opening status when known. The existing request and tracking screens remain reachable from the selected workshop. The local review opens at workshop selection with a prefilled symptom. Prices are deferred.

### Workshop recovery after selection

| Situation | Next action in the journey |
| --- | --- |
| Workshop fully booked | Offer the next available date or return to the map with the car and problem intact. |
| User cancels | Confirm the cancellation and show the outcome in My requests. Eligibility follows the current request status. |
| User is running late | Keep the appointment visible and give the driver a way to contact the workshop. |
| GPS denied | Keep the address and workshop list usable. Ask again only after the driver requests location. |
| Offline | Keep the draft and allow a retry. Show the last confirmed request status when available. |
| Workshop changes the price | Show a clear comparison and require approval before continuing once estimates are introduced. |

## Workshop profile · Phase 2

Layla opens the selected workshop and sees its address, verification and the mechanic responsible for the visit. She can review specialties and the route before choosing **Book a visit**. The verified details and route reflect the available profile and map data. The preview adds opening hours and recent reviews. The price and appointment steps follow in their own phases.
