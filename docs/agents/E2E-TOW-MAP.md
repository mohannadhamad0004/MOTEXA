# Tow data path · 2026-12-09

Routes below are relative to `/api`. A driver is a linked `TowDriver` account, including an owner who also drives. `ARRIVED`, `LOADING`, and `DELIVERED` are timestamp-derived stages, and do not add database statuses.

The company suspension, restoration, driver availability and finished chat walkthrough is recorded in the [Tow and Parts role-gaps report](e2e-role-gaps/REPORT.md).

## Company suspension

Tow Admin opens the company review and requests `GET /admin/tow/companies/:id/suspension-impact` for pending and active counts. `PATCH /admin/tow/companies/:id/suspension` requires a reason on suspend and restore. The conditional transition writes an audit and a bilingual owner notification. The owner can sign in and sees the suspension reason.

A suspended company is absent from customer discovery and dispatch, and its drivers cannot go Online. Duty locations disappear immediately. Direct and company-choice offers close. Nearest offers can move to another eligible company. A request ended by suspension sends the customer a bilingual “Provider suspended” notification. Accepted work keeps its current driver, location sharing, chat and completion actions. Tow Admin can cancel an open job. Restore returns the company and eligible drivers to normal discovery and dispatch.

## Transitions and writes

| From → to | Role, screen, and API | Database changes and next reader |
| --- | --- | --- |
| None → `REQUESTED` | Customer, Request a tow → `POST /requests/tow` | Inserts `TowRequest` with customer/company, exact pickup and drop-off point/address, typed phone, car, problem, notes and `choiceMode`; sets `offerExpiresAt`. `COMPANY` goes to dispatch; `DRIVER` sets `requestedDriverId` and `driverId`; `NEAREST` selects the nearest eligible driver by base. Company and selected driver receive notifications. One active request per customer and company. |
| `REQUESTED` → `REQUESTED` (offer) | Company, Dispatch → `POST /tow/me/requests/:id/assign` | Sets `driverId` and a new `offerExpiresAt`; linked truck is still available. Driver sees Accept/Decline; customer sees the public driver card. |
| `REQUESTED` → `ACCEPTED` | Driver, Job → `POST /driver/jobs/:id/accept` | Sets `acceptedAt`, `assignedTruckId`, type/make/model/year snapshot and truck `BUSY`; customer/company are notified; customer and driver can chat. The owner picks the driver; the driver's linked truck is claimed on acceptance. |
| `REQUESTED` → `ACCEPTED` (company-only path) | Company, Answer and choose a truck → `PATCH /tow/me/requests/:id/accept` (unassigned request) | Same truck claim, snapshot and acceptance stamp; customer sees acceptance. No driver chat/trail. Dispatch only links this screen for a company with no drivers. |
| `REQUESTED` → `DECLINED` | Company, Dispatch menu → `PATCH /tow/me/requests/:id/decline` | `declinedAt`, `declineReason`; customer and any offered driver notified. |
| `REQUESTED` → `REQUESTED` (back to dispatch) | Driver, Job menu → `POST /driver/jobs/:id/decline` | Clears `driverId`; offer deadline stays. Owner receives the reason and can assign. The driver loses access to the offer. |
| `REQUESTED` → `REQUESTED` or `CANCELLED` (expiry) | Server `sweepOffers`, every 20 s, default deadline 3 min | Nearest mode selects the next eligible driver, potentially another company, updates `driverId`, `companyId`, `triedDriverIds`, deadline, and notifies parties. If no alternative exists, or for company/direct mode, sets `cancelledAt`, `cancelledBy=SYSTEM`, `cancelReason=TIMEOUT`; customer gets retry choices. |
| `ACCEPTED` → `EN_ROUTE` (on the way) | Driver, Job → `POST /driver/jobs/:id/status` with `to=EN_ROUTE` | Sets `enRouteAt`; customer/company notified. Customer late-cancel reason becomes mandatory. |
| `EN_ROUTE` → arrived → loading | Driver, Job → same endpoint with `to=ARRIVED`, then `LOADING` | Sets `arrivedAt`, then `loadingAt`. Customer sees both stages; customer cancellation stops when loading begins. |
| Loading → `IN_PROGRESS` (towing) → delivered → `COMPLETED` | Driver, Job → same endpoint with `to=IN_PROGRESS`, `DELIVERED`, `COMPLETED` | Sets `inProgressAt`, `deliveredAt`, `completedAt` in order. Destination is the live map target while towing. Completion releases truck, deletes job trail, clears shared driver point, keeps distance summary, and disables chat posting. Customer can rate. |
| `ACCEPTED` → `EN_ROUTE` → `IN_PROGRESS` → `COMPLETED` (company-only path) | Company, classic detail → `PATCH /tow/me/requests/:id/status` with `status` | Sets each corresponding database timestamp and releases truck on completion. This path skips the driver-only stages. Customer notified. |
| `ACCEPTED` / `EN_ROUTE` → `REQUESTED` | Company, Dispatch Transfer → `POST /tow/me/requests/:id/assign` | Changes driver and deadline, clears prior acceptance/en-route/arrived/loading stamps and assigned truck snapshot, releases truck and ends old trail. Parties notified; precise staff view is withdrawn until acceptance. |
| `REQUESTED` / `ACCEPTED` / `EN_ROUTE` before loading → `CANCELLED` | Customer, Request detail → `PATCH /requests/tow/:id/cancel` | Sets `cancelledAt`, `cancelledBy=CUSTOMER`, reason; releases any assigned truck and ends trail. Company and driver notified. Reason required in `EN_ROUTE`, including arrived. |
| `ACCEPTED` / `EN_ROUTE` → `CANCELLED` | Company or assigned driver, Job menu → `PATCH /tow/me/requests/:id/cancel` or `POST /driver/jobs/:id/cancel` | Required reason, `cancelledAt`, `cancelledBy=COMPANY`; releases truck and ends trail. Driver action is distinguishable in the audit. |
| Any open state → `CANCELLED` | Tow admin, Job detail menu → `POST /admin/tow/jobs/:id/cancel` | Required reason, `cancelledAt`, `cancelledBy=ADMIN`; releases truck, ends trail, notifies customer/company/driver. |

A released truck becomes `AVAILABLE` if approved, unarchived and documents are current, otherwise `OUT_OF_SERVICE`. Terminal statuses have no outgoing job transitions. Mutations above write audit history. The normal detail/list reads are `GET /requests/tow[/:id]`, `GET /tow/me/requests[/:id]`, `GET /driver/me` and `/driver/jobs/:id`, and `GET /admin/tow/{active-jobs,jobs,jobs/:id}`.

## Role visibility and controls

Customer always sees their own trip addresses and exact supplied pins; the returned request omits their typed phone. Public provider cards show a shortened driver name, verified company, real ratings and truck summary/photo with no provider phone or plate. Company job detail can show its own truck plate, including history, and its API returns its own driver's phone. Driver can see their own phone/truck plate on their account screen, outside customer trip facts. Admin job data has no truck plate or provider phone; separate admin fleet and driver records have those fields. Staff terminal views redact the customer's addresses, coordinates, contact phone, notes and shared job trail; customer retains their own itinerary.

| Stage | Customer | Company owner | Assigned driver | Tow admin |
| --- | --- | --- | --- | --- |
| `REQUESTED` (with/without offer) | Waiting, deadline, cancel; static trip/company map if available, never a live driver; no chat. | Pickup and destination API pins rounded to 2 decimals, approximate map, no address/phone/notes or job tracking; assign/transfer, decline, or classic accept where applicable. | If offered, approximate pin, no address/phone/notes or chat; Accept and Decline. | Approximate pin, no address/phone/notes/trail; live jobs list, cancel action; no chat. |
| `ACCEPTED` | Driver card, shared job point when driver sends one, chat, cancel. | Exact trip, customer phone, own truck, live pickup map when pings arrive; transfer or cancel. Classic branch has Start. | Exact pickup/destination, customer phone/notes, own map, chat, On the way, Cancel. | Exact trip and live map when available; data includes contact phone and trail, detail screen shows addresses/map, no phone or chat control; can cancel. |
| `EN_ROUTE` (on the way) / arrived | Live map to pickup, chat, cancel with required reason; Arrived stage when stamped. | Same exact view; transfer/cancel. Classic branch can start work. | Same exact view; Arrived then Loading; can cancel. | Same exact view and cancel. |
| Loading (`EN_ROUTE`) | Live map and chat; cancel is disabled. | Same exact view; transfer/cancel still available. | Same exact view and chat; Start towing or Cancel. | Same exact view and cancel. |
| Towing / delivered (`IN_PROGRESS`) | Live map to destination and chat; cannot cancel. | Same exact data and job point; dispatch detail still shows pickup, no transfer/cancel. Classic branch can complete. | Destination map, exact details, chat; Delivered then Complete; cannot cancel. | Exact data, map aimed at destination if set; can cancel. |
| `COMPLETED` | Own history, optional static map, rating and report. Reads the finished thread. | Redacted history and a read-only thread in Dispatch. | Redacted recent history and a read-only finished thread. | Redacted history, times, distance, rating and reports. |
| `DECLINED` | Decline reason and own trip, no live/chat/rate/cancel. | Redacted history and decline reason, no job action. | Redacted recent history only if still linked, no job action. | Redacted history, no cancel or chat. |
| `CANCELLED` | Own trip and reason, no live tracking. Timeout has retry choices. Report button if a driver remains linked. | Redacted history and cancellation; no job action. | Redacted recent job if linked; no job action. | Redacted history, actor/reason, reports; no cancel or chat. |

## Tracking, messages, review and reports

| Screen → API | Writes → other roles |
| --- | --- |
| Foreground driver Job → `POST /driver/jobs/:id/location` | Saves rounded coordinates and current time on `TowDriver` and in `TowJobTrail`; accumulates valid segments in `distanceMeters`; newest 300 points retained. Customer detail polls about every 10 s. Company Live/dispatch and Admin Live/job detail use job-specific points. Job point marks stale past 2 min. |
| Driver dashboard switch → `PUT /driver/me/availability`; foreground duty sharing → `POST /driver/me/location` | `TowDriver.offline`, `lastLat`, `lastLng`, `lastAt`. Offline is excluded from new eligible offers and duty maps. The separate company/admin duty layer shows the point up to 5 min (stale past 3 min). Customer browse pins are provider bases rounded to 3 decimals. |
| Customer/driver Chat → `GET` and `POST /requests/tow/:id/messages` or `/driver/jobs/:id/messages` | `TowRequestMessage` plus recipient notification; active with assigned driver; read-only after job ends. Company API `GET /tow/me/requests/:id/messages` permits only the job's company owner and never allows posting. Admin has no chat API. |
| Customer Rate → `POST /requests/tow/:id/review` | Inserts one `TowReview` (1–5 stars/comment) per completed assigned job; audit and notification; counts on driver and company cards, shown in admin detail. |
| Customer Report → `POST /requests/tow/:id/report` | Inserts `TowReport` and audit, notifies tow admins. Admin Problem reports and job detail read via `GET /admin/tow/reports` and `/jobs/:id`. Admin Close → `POST /admin/tow/reports/:id/close` sets `closedAt` and audits it. |

Sources: `backend/prisma/schema.prisma`, `backend/src/routes/{tow-requests,tow-drivers,tow-job-extras}.routes.ts`, `backend/src/services/{tow-dispatch,tow-offers,tow-privacy,tow-cards,presence}.ts`, and the mobile screens under `customer/towrequest`, `provider/tow`, `driver`, and `dept/tows`.
