# Intelligence service integration

`POST /api/intelligence/diagnose` exposes an optional `serviceDecision` alongside the existing `recommendations`. The primary action expresses suitability. The availability field expresses provider or integration status. Conditional next steps are guidance. Only existing mechanic modes with an `OPEN_SERVICE` recommendation have a booking action.

An optional `serviceLocation` contains finite latitude and longitude for the proposed visit. Intelligence uses it only to check mobile coverage for the current request. The existing mobile booking journey validates the final address, specialty and availability again. Intelligence does not persist these coordinates or include them in the handoff snapshot.

## Contracts to agree with the towing and parts owners

| Operation | Request | Result |
|---|---|---|
| Towing eligibility | Authenticated customer, owned vehicle ID, pickup coordinates and address, proposed delivery destination, mobility and reported hazards, vehicle powertrain and model. Obtain explicit consent before sending any report. | Coverage and operator capability, including transport method approval for the vehicle. Expose unavailable, out of coverage, and needs review separately. An eligibility result is not a dispatch. |
| Towing request | User confirmation, previously verified eligibility reference, pickup and destination, client idempotency key. Emergency instructions take priority before any dispatch request. | Request ID and actual lifecycle including pending, confirmed, declined, cancelled and completed. Provide an authenticated status lookup and cancellation rules. |
| Parts fitment | Authenticated customer, owned vehicle ID or supplier-approved fitment reference, part reference confirmed by inspection, and the vehicle identifiers the supplier actually needs. Report sharing is optional and consented separately. | Explicit fitment result with the matched reference, supplier availability and quote expiry. Unknown fitment requires review. Potential causes must not prefill a confirmed component. |
| Parts order | User confirmation, verified fitment and quote reference, quantity, client idempotency key. | Order ID, authoritative status and price, failure or expiry, with a way to retrieve status without repeating purchase. |

These are requirements for the future integrations. No endpoint names, coverage, providers, dispatches, or orders are assumed. The current `TOWING` and `PARTS` decisions use `NOT_INTEGRATED`. Emergency instructions remain available independently.
