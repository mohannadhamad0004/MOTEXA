# MOTEXA feature book

## 1. Overview

MOTEXA is a graduation project at An-Najah National University by Mohannad Hamad and Diala Bakir, supervised by Dr. Sufyan Samara. It brings car parts, mechanics, garages and towing together for drivers in Palestine. Prices are in Israeli new shekels (₪). The app supports English and Arabic and uses a shared list of Palestinian cities.

| Role | What they do |
| --- | --- |
| [Customer](#customer) | Saves cars, shops for parts, and requests towing or mechanical work. |
| [Parts shop owner](#parts-shop-owner) | Publishes stock, answers questions and fulfills orders. |
| [Parts admin](#parts-admin) | Reviews shops, moderates listings, oversees orders and manages the vehicle and accessory 3D library. |
| [Tow company owner](#tow-company-owner) | Runs the fleet, manages drivers and dispatches jobs. |
| [Tow driver](#tow-driver) | Accepts a tow, shares progress and completes the handoff. |
| [Tow admin](#tow-admin) | Reviews tow businesses, trucks and drivers and supervises jobs and reports. |
| [Garage owner](#garage-owner) | Runs a workshop, adds mechanics and assigns incoming work. |
| [Garage mechanic](#garage-mechanic) | Takes jobs as approved staff of a garage. |
| [Independent mechanic](#independent-mechanic) | Applies as an individual and handles their own service requests. |
| [Mechanics admin](#mechanics-admin) | Reviews mechanics, garages and garage staff and supervises service requests. |
| [Super admin](#super-admin) | Manages departmental administrators and can enter each department. |

The Android app uses React Native and Expo SDK 57, with Expo Router for navigation. The mobile app sends requests to a TypeScript API built with Express 5. Prisma 7 reads and writes PostgreSQL. The API decides permissions and changes to shared records. One action can appear in several workspaces, such as a customer order appearing in the owning shop's New queue and the Parts Admin order list. Businesses start as customer applicants and gain the matching workspace after approval. Tow drivers and garage mechanics join through their company or garage.

**Reading the book.** Each feature lists what a person can do, where the data goes and who can see it. API paths are relative to `/api`. **Done** means the current implementation contains the feature. **In progress** identifies partial behavior or future work. **Removed** identifies a former workflow absent from the current app. The test summary distinguishes live captures from code and earlier regression evidence. See [Cross-role flows](#cross-role-flows), [System features](#system-features) and [Appendix](#appendix).

<a id="customer"></a>
## 2. Customer

The customer tabs are Home, Parts, Mechanics, Tow and Profile. Profile is the entry to My Garage, activity, settings and provider applications.

### Home and service discovery

Start from your car and reach the three service areas.

**Status** · Done

**How the user uses it**

1. Open Home after signing in. The car selector and service tiles reflect your account and the available catalog.

   ![Customer home with service entry points](screenshots/customer/01-home-en.png)

2. Choose a service tile, open My requests, or return to an in-flight request from the status card.

**What happens behind the scenes**

Home reads the active-car and catalog endpoints, including `GET /catalog/my-car`, `GET /catalog/parts`, and the public tow and mechanics listings. It reads the signed-in customer's requests for active status. The dashboard reads data without changing workflow records.

**Rules and limits**

Availability and counts come from the catalog. A location-based distance or availability signal depends on the provider data and device permission. Browse works with the car unset.

**Connections**

Parts owners, tow companies and mechanics appear when they pass their catalog publication rules.

**Edge cases handled**

When an active request changes stage, the customer can open and refresh its detail. A customer without a saved car gets a setup action.

### Profile, language and appearance

Find account actions and choose how the interface reads and looks.

**Status** · Done

**How the user uses it**

1. Open Profile to see My Garage, My requests, Notifications and Become a provider.

   ![Customer profile and linked actions](screenshots/customer/02-profile-en.png)

2. Scroll to Settings and choose Light, Dark or System.

   ![Customer settings in dark mode](screenshots/customer/03-settings-dark-en.png)

3. Choose العربية to switch to Arabic and right-to-left layout, or English to switch back.

   ![Customer settings in Arabic](screenshots/customer/04-settings-ar.png)


**What happens behind the scenes**

`GET /auth/me` supplies account identity. The device remembers `motexa_language` and `motexa_appearance_mode`. Sign out uses `POST /auth/logout` with local token cleanup.

**Rules and limits**

Settings apply on this device. The signed-in role and personal requests are checked again by the API.

**Connections**

The same language and appearance controls are available in provider and admin workspaces.

**Edge cases handled**

System follows phone appearance. Language changes on the current screen and persists across launches.

### My Garage and the active car

Save vehicles and pick one for fitment and service forms.

**Status** · Done

**How the user uses it**

1. Open Profile → My Garage → Add car.

   ![My Garage and the Add car entry](screenshots/customer/05-garage-en.png)

2. Select the make, model and year, add a nickname if you want and choose Add to Garage.

   ![BMW make, model and year selected in the Add car sheet](screenshots/customer/06-add-car-en.png)

3. Choose a saved car as active. Use Edit for saved details or Delete to remove the entry.

   ![Saved active BMW with edit, delete and 3D entry points](screenshots/customer/07-saved-car-en.png)

**What happens behind the scenes**

`GET` and `POST /garage`, `PATCH` and `DELETE /garage/:id`, and `POST /garage/:id/activate` manage `CustomerGarageCar`. Its `isActive` flag and generation link identify the selected car. `GET /catalog/vehicle-list` resolves the picker taxonomy and `GET /catalog/my-car` reads the active selection.

**Rules and limits**

The signed-in customer owns the entries. Up to 10 cars are allowed. One is active at a time. A matching saved entry can be selected when the picker detects a duplicate.

**Connections**

The active car pre-fills tow and mechanic requests and drives Parts fitment. Adding a car sends no provider notification.

**Edge cases handled**

A saved car can exist with no 3D asset. An unavailable viewer does not block saving or browsing. The picker shows active catalog makes, models and generations with usable names.

### My car in 3D and accessory preview

View a published model of your car and preview compatible accessories.

**Status** · Done

**How the user uses it**

1. Open a saved car's My car in 3D action and rotate or zoom the model.

   ![Published BMW model in My car in 3D](screenshots/customer/08-my-car-3d-en.png)

2. Open a compatible product, choose View on my car and toggle the accessory where offered.

   ![Rims applied to the active BMW in the viewer](screenshots/customer/36-view-on-my-car-en.png)

**What happens behind the scenes**

`GET /catalog/3d-models`, `GET /catalog/my-car` and accessory catalog routes resolve the vehicle, its published GLB and approved `ProductAccessory3D` with a passing `AccessoryAutoFit`. `Vehicle3DRevision`, `CarPartMap` and fit configuration supply viewer data. The preview does not modify stock or the vehicle.

**Rules and limits**

An applicable published model, an accessible product and a valid approved fit are required. Public files use an allowlisted asset path. Private imports and original shop photos remain restricted.

**Connections**

Parts Admin manages publication. Shop owners submit accessory candidates. See System features.

**Edge cases handled**

Hidden or deleted models, fit failures and unavailable models suppress the preview or show an availability message. The stock car can still be viewed when its model is published and an optional accessory is unavailable.

### Parts catalog, filters and shop storefront

Find a compatible part and see the approved seller and current availability.

**Status** · Done

**How the user uses it**

1. Open Parts. Search or choose a category and filter by brand, condition, type, price, availability or city.

   ![Parts catalog with part categories and storefronts](screenshots/customer/09-parts-catalog-en.png)

   ![Parts filters for condition, type, brand, price and availability](screenshots/customer/10-parts-filters-en.png)

2. Turn on Fits my car with the correct active car. Open a result for photos, part number and price. Open the shop to see its storefront and other products.

   ![Customer product details with price, stock and purchase actions](screenshots/customer/18-product-en.png)

**What happens behind the scenes**

`GET /catalog/parts`, `/catalog/parts/:id`, `/catalog/categories`, `/catalog/brands`, `/catalog/shops` and `/catalog/shops/:id` read `PartsProduct`, `PartsShopProfile`, `PartsFitment` and eligible product media. Free stock is `stock - reservedStock`.

**Rules and limits**

Products require an approved, unsuspended shop, a qualifying photo and both owner and admin visibility. Public shop responses exclude private phone, email and verification files.

**Connections**

The shop's product edits, pause and stock changes determine what buyers see. Parts Admin can moderate and restore visibility.

**Edge cases handled**

A visible sold-out item can remain in the catalog. In stock only omits fully reserved stock. Universal parts can match more than one car. Fitment labels are guidance from stored fitment.

### Part inquiry and follow-ups

Ask the seller a question before ordering.

**Status** · Done

**How the user uses it**

1. Open a product and choose Ask the shop. Type the question and send.

   ![Customer starts an inquiry for a specific part](screenshots/customer/39-inquiry-part-en.png)

2. Open the thread through My requests, read the reply, follow up or close it.

   ![Customer's open inquiry and original message](screenshots/customer/40-inquiry-sent-en.png)

**What happens behind the scenes**

`POST /requests/part-inquiries`, `GET /requests/part-inquiries/:id`, `POST .../:id/messages` and `PATCH .../:id/close` write `PartInquiry` and `PartInquiryMessage`. A shop reply changes Open to Answered, and a customer follow-up reopens it. Messages notify the counterparty.

**Rules and limits**

The buyer and owning shop share the thread. A hidden or paused product or suspended shop blocks new inquiries. A closed thread is read-only.

**Connections**

The owning shop receives the question in Messages and its inquiry queue.

**Edge cases handled**

If a listing is later deleted, the inquiry keeps its product snapshot. Repeated submissions and overlong or blank messages are restricted.

### Cart and cash checkout

Reserve a shop's fulfillment decision by placing a pickup or delivery order.

**Status** · Done

**How the user uses it**

1. Choose Buy or add a quantity from product detail. Open Cart and review each shop.
2. Choose pickup or offered delivery. Provide a delivery area, pin and note as requested, choose cash and place the order.
3. Open the order detail to check the total and see the seller's progress.

**What happens behind the scenes**

Cart is device-side. `POST /catalog/orders` creates a `PartsOrder` and `PartsOrderItem` snapshots for a single shop, with an idempotency key, fulfillment method, totals and any delivery details. `GET /catalog/orders` and `GET /catalog/orders/:id` show the customer's orders. The shop is notified for a visible placed order. Acceptance reserves units.

**Rules and limits**

The server rechecks orderable products, quantities, stock, shop approval and delivery availability. A delivery fee, when enabled, is computed from the recorded shop setting. Cash is paid at pickup or delivery.

**Connections**

The owning shop sees it in New. Parts Admin sees order and payment state. Delivery data is masked according to lifecycle.

**Edge cases handled**

A rapid repeat with the same key returns the same outcome. Competing orders can be placed against one free unit. Only one can reserve it. The customer can cancel only before acceptance.

### Online card payment and refund

Pay an eligible order in Lahza and follow the refund if an eligible paid order ends early.

**Status** · Done

**How the user uses it**

1. Choose Pay online when checkout offers it. Complete the hosted card page and return to MOTEXA.
2. Check the order detail for Paid, retry the attempt or switch to cash when offered.
3. If the order is rejected or cancelled with a paid charge, check the refund label on that order.

**What happens behind the scenes**

`GET /parts-orders/payment-options`, `POST /parts-orders/:id/pay`, `POST .../pay/confirm` and `POST /payments/lahza/webhook` coordinate `PartsOrderPayment` and the order's payment status. `POST .../pay/cash` handles an eligible unpaid order. Verification checks the transaction reference, amount and currency before the shop receives a paid order notification.

**Rules and limits**

The hosted provider collects the card input. The payment path is available only when the API enables it. This development setup uses Lahza test mode for prior payment walkthroughs.

**Connections**

Once verified, the shop sees New. Parts Admin can see payment and refund state and retry an eligible refund.

**Edge cases handled**

A failed or abandoned attempt can stay out of the shop queue. Repeated confirmations are idempotent. A paid rejection or eligible cancellation can show Refund pending before Refunded.

### Order progress, messages and delivery map

Track collection or delivery and coordinate the handoff with the seller.

**Status** · Done

**How the user uses it**

1. Open My requests or the order detail to follow Accepted, Preparing, Ready for pickup or Out for delivery.
2. Open the order chat to send a handoff message. For a dispatched delivery with fresh location, open the map.
3. Check the completed or cancelled order in history.

**What happens behind the scenes**

`GET /catalog/orders/:id`, `GET` and `POST .../:id/messages`, and `POST .../:id/read` expose order timeline and `PartsOrderMessage` for the participants. `PartsOrder` stores delivery coordinates, status stamps and current courier location when the shop shares it.

**Rules and limits**

Delivery tracking is foreground and depends on fresh pings. The shop's access to the buyer's precise delivery details is time- and state-limited. Buyers retain their own order details. Finished chat is read-only.

**Connections**

Shop owners update fulfillment and share their current delivery point. Parts Admin can supervise state and cancel with a reason.

**Edge cases handled**

The map suppresses expired pings. A terminal order stops live sharing. A Placed order can be cancelled in the customer app, and the shop handles later cancellation where its policy allows.

### Tow companies, drivers and map

Find a tow by company, driver or nearest eligible option.

**Status** · Done

**How the user uses it**

1. Open Tow. Filter by city, truck type or availability, or open the map.
2. Open a company to see its approved fleet summary, or pick an eligible driver. Use Request nearest available when location permission and eligible supply are available.

**What happens behind the scenes**

`GET /catalog/tow/companies` and `/catalog/tow/companies/:id` read `TowCompanyProfile`, `TowDriver`, `Truck` and ratings from `TowReview`. Dispatch eligibility comes from approval, shift state, truck and document status.

**Rules and limits**

Customer browse shows provider base and service information, shortened driver names and available truck summaries. Provider phones, plates and licences are excluded. Public points are approximate.

**Connections**

Approved and unsuspended companies and eligible drivers can receive the request created from the listing.

**Edge cases handled**

Location denial allows city browsing and manual pickup selection. Nearest can return no available driver. A company with free trucks may still have no eligible driver, as noted in the historical Tow walkthrough.

### Request a tow and follow the job

Send your trip details and follow the tow from offer to completion.

**Status** · Done

**How the user uses it**

1. Choose a company, driver or nearest and set pickup and destination. Add the car, problem and contact details, then confirm.
2. Open the active request to track the stage and view the map when GPS is available. Chat once the assigned driver accepts.
3. If eligible, cancel with the required reason or choose a retry option after an expired offer.

**What happens behind the scenes**

`POST /requests/tow`, `GET /requests/tow/:id`, `PATCH /requests/tow/:id/cancel`, and `GET` and `POST .../:id/messages` write and read `TowRequest` and `TowRequestMessage`. The offer has `offerExpiresAt`. After acceptance, assigned truck and stage timestamps drive the display. Updates notify the customer, owner and driver as relevant.

**Rules and limits**

Before acceptance, staff receive approximate points with no exact address, phone or notes. Assigned staff receive exact trip data during an active job. Only your request receives its live job position. Loading is the customer cancellation cutoff.

**Connections**

Company dispatch can assign and transfer. The driver updates each stage. Tow Admin can monitor and cancel an open job.

**Edge cases handled**

Nearest offers can re-route on expiry. A direct offer can time out. The same customer can have one open request per company. A late cancellation before Loading needs a reason.

### Tow rating and problem report

Review a completed tow or send an issue to the towing department.

**Status** · Done

**How the user uses it**

1. Open completed tow history and choose Rate. Enter 1–5 stars and an optional comment.
2. Use Report a problem where an eligible driver-linked request offers it. Enter the issue and submit.

**What happens behind the scenes**

`POST /requests/tow/:id/review` writes one `TowReview` for the completed driver assignment. `POST .../:id/report` writes `TowReport`. The review updates real ratings. A report notifies Tow admins.

**Rules and limits**

The customer owns the referenced request. The rating requires completion and an assigned driver. Staff histories mask the exact trip details.

**Connections**

Driver and company summary ratings incorporate reviews. Tow Admin can open and close reports from the department.

**Edge cases handled**

A second rating for the same tow is refused. A cancelled request can still be reportable when the driver remains linked.

### Mechanic and garage discovery and service request

Choose a verified mechanic or garage and arrange an on-site or workshop job.

**Status** · Done

**How the user uses it**

1. Open Mechanics. Switch between Mechanics and Garages, or search by city, service or nearest.
2. Open the provider and choose Request service. Pick on-site or workshop, add the car and explain the issue. Use a pin for an on-site request.
3. Open My requests to track the response and cancel while it is still Requested or Accepted.

**What happens behind the scenes**

`GET /catalog/mechanics`, `GET /catalog/garages` and their detail endpoints expose verified providers. `POST /requests/mechanic`, `GET /requests/mechanic/mine` and `POST /requests/mechanic/:id/cancel` manage `MechanicRequest` with `serviceMode`, assignment and timestamps. A direct mechanic or garage owner gets the request notification.

**Rules and limits**

Requests to one provider are limited to three open jobs. Independent distance uses a city-centre estimate. Active assigned staff see exact customer location and optional phone. Before acceptance and after the job, staff see approximate location. The customer receives the live point only during relevant travel stages.

**Connections**

The request appears in the mechanic inbox or garage assignment list. Mechanics Admin can supervise it.

**Edge cases handled**

On-site work includes On the way and Arrived. Workshop work goes from Accepted to In progress. A garage mechanic decline can return a garage request for reassignment.

### My requests and notifications

Find current and previous service activity in one place.

**Status** · Done

**How the user uses it**

1. Open My requests from Home or Profile and choose the relevant order, parts question, tow or mechanic section.

   ![Customer activity shows current work and past items](screenshots/customer/32-my-requests-en.png)

2. Open Notifications for updates and tap through to the linked request where available.

**What happens behind the scenes**

My requests combines the buyer order and inquiry lists with `GET /requests/tow` and `GET /requests/mechanic/mine`. The notifications API reads `Notification` records tied to the signed-in user and records read state where supported.

**Rules and limits**

Every list is scoped to the signed-in customer. A removed or inaccessible result can no longer open.

**Connections**

Provider replies, job changes, payment outcomes and application decisions feed the customer's activity.

**Edge cases handled**

Lists refresh on focus. A failed fetch can show a retry state. A terminal record remains in history with role-specific privacy.

### Work with MOTEXA

Apply to move from a customer account to a provider workspace.

**Status** · Done

**How the user uses it**

1. Open Profile → Become a provider and choose mechanic, garage, tow company or parts shop.
2. Complete the application, add the requested documents, submit it and check the review thread.
3. Respond to requested changes and sign in again after approval.

**What happens behind the scenes**

`POST /apply/:kind` starts a role-specific profile or mechanic application. `GET` and `PUT /provider/onboarding/...` and `POST /provider/onboarding/submit` manage eligible business drafts. Independent mechanics use `/mechanics/...`. `ProviderFile`, review items, messages, `AuditLog` and `Notification` record submissions and decisions.

**Rules and limits**

An existing application or overlapping active work can block a new application. Verification documents are private. Provider controls wait for the department approval conditions.

**Connections**

Parts, Tow or Mechanics Admin reviews the application. After promotion the account opens the approved workspace with a fresh session.

**Edge cases handled**

Needs changes returns the flagged fields and documents. Replacing rejected documents creates new review items. Rejection is recorded with a reason.

<a id="parts-shop-owner"></a>
## 3. Parts shop owner

An approved shop owner has Home, Products, Orders, Messages and Profile tabs. The work starts with the approved business application.

### Shop dashboard and attention queue

See inventory and orders that need work.

**Status** · Done

**How the user uses it**

1. Open Home and check the cards for missing photos, low stock, inquiries and pending orders.

   ![Shop home and attention queue](screenshots/parts-shop-owner/01-home-en.png)

2. Open a card to go to its matching queue.

**What happens behind the scenes**

`GET /parts/me/portal/summary`, `/parts/me/products`, and `/parts/me/orders` aggregate `PartsProduct`, reserved stock, visible orders and inquiries.

**Rules and limits**

Counts come from the owning shop. Unpaid card attempts are excluded from the shop order queue.

**Connections**

Buyer orders and inquiries surface here after the relevant visibility conditions hold.

**Edge cases handled**

Empty or stale lists expose refresh and retry states.

### Create, edit and organize products

Maintain the listings, fitment and product photos buyers need.

**Status** · Done

**How the user uses it**

1. Open Products and choose Add product, or open an existing row and choose Edit.

   ![Shop Products tab](screenshots/parts-shop-owner/02-products-en.png)

2. Enter a name, category, part number, condition, price and quantity. Choose compatible makes, models and years or Universal and add a qualifying photo.
3. Review Inventory, Categories or Fitment from Profile. Save changes and preview the listing.

**What happens behind the scenes**

`POST /parts/me/products`, `PATCH /parts/me/products/:id`, `GET /parts/fitment-search` and the product reads use `PartsProduct`, `PartsFitment` and product `ProviderFile` rows. The product stores condition, scope, price, quantity and relevant attributes.

**Rules and limits**

Only this approved owner may change their listing. Fitment or Universal is required. A listing may be saved privately with no photo. Customer publication requires an eligible photo and approved shop.

**Connections**

Customer Parts, search and storefront show eligible listings. Parts Admin can create or edit on behalf of a shop with an audit.

**Edge cases handled**

Changing a listing leaves accepted price and quantity snapshots intact. Deletion refuses outstanding reservations and protected 3D history.

### Inventory, availability and owner pause

Control sellable stock and temporarily withdraw a listing.

**Status** · Done

**How the user uses it**

1. Open Profile → Inventory or a product's actions. Update stock, mark sold out or mark available.
2. Pause a listing when you want it off sale. Resume when it is ready.

**What happens behind the scenes**

`PATCH /parts/me/products/:id` updates stock and `PATCH .../:id/pause` sets or clears `ownerPausedAt`. `reservedStock` protects accepted units. `DELETE /parts/me/products/:id` is a separate permanent action.

**Rules and limits**

Total stock cannot fall below held units. Admin moderation uses its own `isHidden` flag. Resume honors that flag.

**Connections**

The public catalog, new inquiries and checkout apply both visibility rules. Existing orders keep their item snapshots.

**Edge cases handled**

Sold-out listings remain visible without a Buy action. A competing acceptance for the last unit fails cleanly.

### Shop profile, public media and settings

Manage your storefront and see how buyers will see it.

**Status** · Done

**How the user uses it**

1. Open Profile and choose Shop info, Photos and videos, or Preview as a customer.

   ![Parts shop profile and storefront tools](screenshots/parts-shop-owner/13-profile-en.png)

2. Open Settings and choose the appearance mode.

   ![Parts shop settings in dark mode](screenshots/parts-shop-owner/14-settings-dark-en.png)

3. Choose العربية to mirror the screen and translate its controls.

   ![Parts shop settings in Arabic](screenshots/parts-shop-owner/15-settings-ar.png)


**What happens behind the scenes**

`GET` and `PATCH /parts/me/portal/profile`, `GET`, `POST`, and `DELETE /parts/me/portal/media` use `PartsShopProfile` and `ProviderMedia`. Public views use `/catalog/shops/:id/storefront` and authorized media endpoints.

**Rules and limits**

Approved shop ownership is required for edits. Public images and clips use a separate path from private onboarding documents. Uploads have file type and size limits.

**Connections**

An approved shop with published products can appear in Parts and on the parts map.

**Edge cases handled**

Suspension hides the public shop and blocks new work. The owner can sign in, view the reason and resolve accepted orders.

### Answer product questions and contact MOTEXA

Reply to pre-sale inquiries and use the department thread when needed.

**Status** · Done

**How the user uses it**

1. Open Messages or Profile → Customer questions. Open a buyer thread and reply.

   ![Shop Messages and MOTEXA team entry](screenshots/parts-shop-owner/12-messages-en.png)

   ![Parts shop replies in the Feature Book inquiry](screenshots/parts-shop-owner/18-inquiry-answer-en.png)

2. Use MOTEXA team for a private department conversation.

**What happens behind the scenes**

`GET /parts/me/inquiries`, `POST .../:id/messages` and `PATCH .../:id/close` use `PartInquiry` and `PartInquiryMessage`. `/provider/messages` stores `ProviderMessage` and marks the participant's read state. The other side is notified on new messages.

**Rules and limits**

Only the owning shop can read or answer a buyer inquiry. Application and provider threads are private to the owner and matching department.

**Connections**

A shop reply moves the buyer inquiry to Answered. The department sees provider messages in its own inbox.

**Edge cases handled**

Closed threads remain readable. A customer follow-up in an open or answered thread returns it to the shop queue.

### Fulfill pickup and delivery orders

Accept, prepare and hand over each eligible order.

**Status** · Done

**How the user uses it**

1. Open Orders → New and select a Placed order.

   ![Shop orders grouped by New, Active and Done](screenshots/parts-shop-owner/03-orders-en.png)

2. Choose Accept to reserve the listed items.

   ![Paid at shop order accepted](screenshots/parts-shop-owner/05-cash-accepted-en.png)

3. Start preparing. Set Ready for pickup or Out for delivery, then confirm handoff when done.

   ![Cash order ready for pickup](screenshots/parts-shop-owner/07-cash-ready-en.png)

4. Open Done to see completed and closed orders.

   ![Cash pickup completed in the shop app](screenshots/parts-shop-owner/08-cash-picked-up-en.png)


**What happens behind the scenes**

`GET /parts/me/orders`, `GET .../:id` and `POST .../:id/status` update `PartsOrder` and item reservation state. Accept increases reservations, final handoff consumes stock and closes live chat, and cancellation releases holds. Customers receive status updates.

**Rules and limits**

Orders belong to this shop. Only eligible transitions appear, and the API rechecks them. Exact delivery fields are limited to live fulfillment. Finished history uses a coarse area.

**Connections**

The buyer sees the same fulfillment timeline. Parts Admin can monitor and cancel a non-final order.

**Edge cases handled**

Duplicate actions do not consume stock twice. Reject or cancel from the permitted stage with a reason. A suspension may close placed orders while preserving accepted work.

### Order chat, delivery settings and live courier map

Arrange delivery and share a current point when taking an order out.

**Status** · Done

**How the user uses it**

1. Open Profile → Delivery, choose whether you deliver, and set the fee.
2. From an open order choose Chat with the customer. For a dispatched delivery use its route and sharing screen.
3. Turn off sharing by leaving the active tracking screen or completing the delivery.

**What happens behind the scenes**

`GET` and `PUT /parts/me/delivery` update `PartsShopProfile` delivery settings. `GET` and `POST /parts/me/orders/:id/messages` update `PartsOrderMessage`. `POST .../:id/location` updates the dispatched order's delivery position.

**Rules and limits**

Pickup orders have no delivery track. Exact destinations and a current point are time- and state-scoped. The shop and buyer are the only chat participants.

**Connections**

Delivery choice and fee appear in buyer checkout. A fresh location can appear in the buyer's tracking view.

**Edge cases handled**

A stale position is suppressed. Closed orders keep their readable conversation but reject further posting.

### Card order rejection and refund

Reject a paid order with a reason and monitor the return of the charge.

**Status** · Done

**How the user uses it**

1. Open the paid order from New and confirm Paid online.

   ![Paid Lahza order in the shop workspace](screenshots/parts-shop-owner/09-card-order-en.png)

2. Open More actions, choose Reject and enter the customer-facing reason.

   ![Shop rejects the paid test order](screenshots/parts-shop-owner/10-card-reject-en.png)

3. Reopen the order and check the refund status.

   ![Rejected test order refunded](screenshots/parts-shop-owner/11-card-refund-en.png)


**What happens behind the scenes**

`POST /parts/me/orders/:id/status` records the rejection and reason. Paid orders create or advance a refund in `PartsOrderPayment`, with submission state separate from fulfillment. The buyer is notified.

**Rules and limits**

Shop owners can reject eligible Placed orders. The API controls the refund amount and submit state. The seller does not enter card details.

**Connections**

The buyer sees the reason and refund state. Parts Admin sees the attempt and eligible retry controls.

**Edge cases handled**

A refund may require provider confirmation. Duplicate submission is guarded and pending stays visible while reconciliation runs.

### Performance and 3D accessory submissions

Inspect shop totals and submit suitable products for vehicle previews.

**Status** · Done

**How the user uses it**

1. Open Profile → Performance for recorded totals and order activity.
2. Open 3D parts or 3D submissions, choose a product, define the accessory and its fitment, add reference media or the supported model input, then submit.

   ![Shop 3D parts and submission statuses](screenshots/parts-shop-owner/16-accessory-library-en.png)


**What happens behind the scenes**

`GET /parts/me/portal/summary` and associated shop queries feed performance. `/parts/me/portal/3d` and `/parts/me/products/:productId/accessory-3d` read and update `ProductAccessory3D`, `ProductAccessory3DPhoto` and eligible generation links. Submit notifies the Parts department.

**Rules and limits**

The owning shop must be approved and provide required data and consent. Publication needs admin review, a model and a passing fit for each offered car.

**Connections**

Parts Admin controls generation, validation, comparison and publication. Customers see View on my car only on eligible products and cars.

**Edge cases handled**

Rejected, failed or changes-requested work remains visible to the shop. Revision and publication behavior depends on whether an approved candidate is already live.

<a id="parts-admin"></a>
## 4. Parts admin

The Spare parts department has Home, Requests, Shops, Messages and Profile. The shared dashboard also links to orders and the 3D library.

### Marketplace dashboard and shop directory

See marketplace counts and navigate to a shop or review queue.

**Status** · Done

**How the user uses it**

1. Open Home for live totals and shortcuts.

   ![Parts Admin dashboard](screenshots/parts-admin/01-home-en.png)

2. Open Shops and search or filter the directory.

   ![Parts Admin shop directory](screenshots/parts-admin/03-shops-en.png)

3. Use Profile for account details and appearance or language settings.

   ![Parts Admin profile in Arabic](screenshots/parts-admin/07-profile-ar.png)


**What happens behind the scenes**

`GET /admin/parts/stats`, `/admin/parts/shops` and `/admin/parts/shops/:id` read shop and product data. `GET /auth/me` returns the department permission.

**Rules and limits**

`MANAGE_SPARE_PARTS` or Super admin access is required. Department records include private data for authorized review.

**Connections**

Changed shop status affects owner actions and customer catalog publication.

**Edge cases handled**

Empty queues show empty state and unrelated admins are refused.

### Shop application review and private messages

Verify a shop's information and establish a path to approval.

**Status** · Done

**How the user uses it**

1. Open Requests, choose a shop application and review the current documents and missing items.

   ![Spare parts application queue](screenshots/parts-admin/02-requests-en.png)

2. Accept documents, flag specific changes, reject with a reason or approve once the checklist is complete.
3. Use Messages to continue the department thread.

   ![Parts Admin provider inbox](screenshots/parts-admin/04-messages-en.png)


**What happens behind the scenes**

`GET /admin/providers/parts/applications/:id`, `PATCH .../documents/:docId`, and `POST .../request-changes`, `/reject` or `/approve` change `PartsShopProfile`, `ProviderFile` and `ProviderMessage`. The applicant is notified. Approval changes `User.role` to `PARTS_PROVIDER` and rotates the session version.

**Rules and limits**

Review requires the department permission. The applicant's registration, trade licence and ID stay private. Review decisions target current documents. The shop must satisfy the checklist.

**Connections**

The applicant sees the decision or fields to fix and gains the shop workspace after promotion.

**Edge cases handled**

Rejected uploads must be replaced before resubmission. Conditional approval avoids repeating promotion.

### Product moderation and shop edits

Correct catalog data and hide unsuitable listings with a reason.

**Status** · Done

**How the user uses it**

1. Open Shops → a shop → Products and choose an item.
2. Edit the product or use Hide with a reason. Use Show again once the issue is resolved.
3. Use the shop edit action for permitted profile or storefront changes.

**What happens behind the scenes**

`GET` and `PATCH /admin/parts/products/:id`, `PATCH .../:id/visibility`, `POST /admin/parts/shops/:id/products` and shop edit endpoints update `PartsProduct`, `PartsFitment`, `PartsShopProfile` and media. Admin visibility uses `isHidden` and reason fields.

**Rules and limits**

Authorized admin changes are audited. Admin hide and owner pause are independent. Customer responses exclude hidden products.

**Connections**

The owner sees the product and moderation reason. A restored listing returns only if other display rules pass.

**Edge cases handled**

Price and stock edits preserve order snapshots. A hidden listing remains available in the admin inventory.

### Suspend or restore a parts shop

Stop new marketplace activity while allowing fulfillment that is already accepted.

**Status** · Done

**How the user uses it**

1. Open the approved shop, choose Suspend and read the impact counts.
2. Enter the reason and confirm. Use Restore and a reason when the shop can operate again.

**What happens behind the scenes**

`GET /admin/parts/shops/:id/suspension-impact` and `PATCH .../:id/suspension` update the shop suspension fields. The service closes Placed orders and queues refunds as appropriate, and notifies owner and affected buyers.

**Rules and limits**

The owner keeps sign-in and accepted fulfillment actions. New orders, inquiries and public listings are blocked until restored.

**Connections**

Customers see a cancellation for affected work. The owner sees the suspension reason and can see existing orders.

**Edge cases handled**

Restore honors prior product hide and pause state. Repeated transitions are guarded.

### Order supervision, cancellation and refund retry

Review payments and resolve eligible marketplace orders.

**Status** · Done

**How the user uses it**

1. Open Parts orders, search or select a payment status, and open the order.
2. Review the payment and fulfillment states and the refund outcome.

   ![Parts Admin sees the settled test refund](screenshots/parts-admin/08-refunded-order-en.png)

3. Use Cancel order or Retry refund when offered and confirm the reason or action.

**What happens behind the scenes**

`GET /parts/admin/orders`, `/active-deliveries`, `/:id`, and `POST /:id/cancel` or `/refund/retry` read and change `PartsOrder` and `PartsOrderPayment`. Cancelling releases reserved stock and can start a refund. Both sides get cancellation updates.

**Rules and limits**

Admin cancellation applies to non-final orders. The retry checks state and the provider before another submission. Delivery fields and order chat are access-controlled.

**Connections**

Buyers and shops see the resulting state. Refund pending and refunded have their own admin filters.

**Edge cases handled**

Worker and admin share a claim for refund submission. Retry and polling avoid duplicate refunds while an earlier attempt is unresolved.

### Vehicle catalog taxonomy

Maintain the vehicle names and generations used by Garage and part fitment.

**Status** · Done

**How the user uses it**

1. Open 3D models → Vehicle catalog and choose Brands, Models or Generations.

   ![Vehicle catalog and model availability filters](screenshots/parts-admin/09-vehicles-en.png)

2. Search for a name, add or edit the record, or view the generation usage before changing its availability.

**What happens behind the scenes**

`GET /admin/parts/vehicles`, `/suggestions`, `/generations/:id/usage`, and write paths under `/brands`, `/models` and `/generations` use `VehicleBrand`, `Vehicle` and `VehicleGeneration`.

**Rules and limits**

Aliases and active ancestry affect picker resolution. Referenced taxonomy has deletion restrictions. Deactivation preserves historical references.

**Connections**

Customer Garage and shop product fitment use published taxonomy from the API.

**Edge cases handled**

Conflict guards protect duplicate names and referenced rows. Existing vehicles retain saved references when a shared model goes away.

### Add, hide, replace or delete a 3D car

Manage the published model for a vehicle generation.

**Status** · Done

**How the user uses it**

1. Open 3D models and choose Add 3D model.

   ![Parts Admin 3D management menu](screenshots/parts-admin/10-3d-library-en.png)

2. Inspect a Sketchfab link and choose a generation, or upload a GLB for review.

   ![Sketchfab or manual GLB import](screenshots/parts-admin/11-add-3d-model-en.png)

3. Review the prepared candidate and publish. Open an existing model to configure, hide, show, replace or preview delete impact.

**What happens behind the scenes**

`/admin/parts/vehicle-3d-imports` handles inspection, queue, upload, preparation and publication for `Vehicle3DImport` and `Vehicle3DRevision`. `/admin/parts/vehicle-3d-models/:key` handles configuration, publication and permanent removal. Generation metadata holds the current model reference.

**Rules and limits**

Parts Admin publishes only verified compatible assets. Sketchfab imports require a permitted source licence and downloadability. Phone limits and simplification apply. Deletion requires confirmation and records `VEHICLE3D_MODEL_DELETED`.

**Connections**

Customer Garage gets the published generation model. Hidden models lose customer visibility. Replacement preserves the old view until approval and then removes the old asset and dependent fit data.

**Edge cases handled**

Preparation failures carry a reason and can be retried when eligible. Duplicate checking uses existing imports and models. Deleted model data has no restore state.

### Accessory review, generation, publication and credits

Turn eligible shop submissions into approved vehicle previews.

**Status** · Done

**How the user uses it**

1. Open 3D requests and review the shop's candidate and fitment.
2. Start the permitted generation, validate a manual file or choose the eligible shop model. Preview and publish a passing candidate.
3. Set the shop generation credit limit from the applicable admin shop tools.

**What happens behind the scenes**

`/admin/parts/accessory-3d/:id` exposes review, generation, validation, preview and publication. `PUT /admin/parts/shops/:id/accessory-3d-credits` changes the credit limit. `ProductAccessory3D` tracks status, model sources and processing, and photos link through `ProductAccessory3DPhoto`.

**Rules and limits**

Generated assets require explicit processing approval and applicable credit checks. Shop input and draft preview assets remain private. A public result must pass applicable model and fit checks.

**Connections**

The owner sees review and processing status. Buyers see eligible published fits.

**Edge cases handled**

A failed or rejected candidate can be revised. Live assets can remain available while another candidate is reviewed. Unpublish removes the preview from customer view.

### Part maps, zones and fit review

Tell the viewer what stock geometry a fitted accessory replaces and check each car fit.

**Status** · Done

**How the user uses it**

1. Open Part maps to review detected stock geometry. Use Accessory fits to inspect matches, previews and fit checks.
2. Review individual fits or run the applicable bulk fit job. Approve a fit only when its health and visibility checks pass.

**What happens behind the scenes**

`/admin/parts/part-maps`, `/accessory-zones`, `/auto-fits` and `/accessory-3d/:id/fits` manage `CarPartMap`, `AccessoryFitZone`, `AccessoryAutoFit`, `AccessoryFitJob` and fit adjustments.

**Rules and limits**

Only Parts Admin adjusts fit. Replacement checks inspect the stock part and accessory together. A failed fit is not offered to the customer.

**Connections**

Published fit rows feed View on my car. The stock model remains usable independently.

**Edge cases handled**

A queued batch can be cancelled or resumed when supported. Missing anchors, incompatible geometry or changed model revisions can make a fit unavailable.

<a id="tow-company-owner"></a>
## 5. Tow company owner

The owner uses Home, Jobs, Fleet, Messages and Profile to run an approved towing business.

### Company dashboard, history and statistics

See open work, fleet availability and recorded performance.

**Status** · Done

**How the user uses it**

1. Open Home for the active jobs and fleet counts.

   ![Tow company dashboard](screenshots/tow-company-owner/01-home-en.png)

2. Open Jobs for new and active work. Use History or Statistics for completed jobs, distance totals and driver ratings.

**What happens behind the scenes**

`GET /tow/me/portal/summary`, `/tow/me/requests` and statistics and history reads use `TowRequest`, `Truck`, `TowDriver` and `TowReview`.

**Rules and limits**

Counts reflect only the signed-in company. History redacts exact customer locations, phone, notes and shared trails.

**Connections**

An eligible customer request appears in Jobs. Tow Admin sees departmental totals.

**Edge cases handled**

Unassigned, declined and timed-out work use their own states. Ratings show real completed feedback.

### Fleet registration, documents and operation

Manage trucks and their readiness for dispatch.

**Status** · Done

**How the user uses it**

1. Open Fleet to review your trucks and drivers.

   ![Company fleet](screenshots/tow-company-owner/03-fleet-en.png)

2. Add or edit a truck with plate, make, model, type, capacity, base and verification files. Set an approved truck Available or Out of service where permitted.
3. Archive a truck after removing it from active work.

**What happens behind the scenes**

`/tow/me/trucks` write paths use `Truck` and private `ProviderFile`. `PATCH /tow/me/trucks/:id/status` changes `operationalStatus`; files and material edits can trigger review.

**Rules and limits**

Only the owning company can see and operate its fleet. Trucks on a job cannot be archived or manually made free. An expired required document blocks Available.

**Connections**

Tow Admin reviews truck data and files. Customers see public make/type/photo summaries without plates or documents.

**Edge cases handled**

Completing or cancelling a job releases the truck to Available only when its eligibility still holds.

### Driver accounts and invitations

Link drivers and trucks to the company's fleet.

**Status** · Done

**How the user uses it**

1. Open Fleet → Drivers and choose Add driver. Provide the required identity, licence and truck details.
2. Set a password or use the invitation route when offered. Review the driver's approval and operational status.

**What happens behind the scenes**

`GET` and `POST /tow/me/drivers`, owner driver edit/invite endpoints and the password reset mechanism use `User`, `TowDriver`, truck link and private documents.

**Rules and limits**

Company ownership and approval are enforced. Drivers need approval and an eligible linked truck to take work. Existing account and duplicate fleet links are validated.

**Connections**

Tow Admin reviews driver approval. The driver signs in to a separate driver workspace.

**Edge cases handled**

A pending, rejected, suspended, offline or busy driver is unavailable to new dispatch. Resend helps if an invitation expires.

### Dispatch, transfer and fleet live map

Send a job to an eligible driver and supervise its progress.

**Status** · Done

**How the user uses it**

1. Open Jobs and select the new request. Before acceptance the map shows an approximate area.

   ![Company Jobs workspace](screenshots/tow-company-owner/02-jobs-en.png)

2. Choose Assign driver and select the available driver.

   ![Company job assigned to the test driver in Arabic](screenshots/tow-company-owner/09-feature-book-dispatched-ar.png)

3. Use the live map and dispatch detail to follow the trip. Decline, transfer or cancel when offered.

**What happens behind the scenes**

`GET /tow/me/requests/:id`, `POST .../:id/assign`, `PATCH .../:id/decline|cancel` and `/tow/me/live` read and write `TowRequest.driverId`, offer and trip timestamps. The selected driver and customer receive relevant notifications.

**Rules and limits**

Eligibility includes online duty, approved linked truck and valid documents. Staff receive exact trip data during accepted work. Transfer resets acceptance and releases the previous truck. Customers see no company truck plate or provider phone.

**Connections**

The assigned driver sees an offer. Tow Admin sees the job. The customer sees the public driver summary and progress.

**Edge cases handled**

A failed or expired assignment can return to dispatch or end on timeout. Company cancellation is restricted after towing starts. Older/classic company-truck controls are present for eligible unassigned jobs.

### Company profile, service area, availability and media

Maintain customer-facing business information.

**Status** · Done

**How the user uses it**

1. Open Profile and choose Company info, Service area, Availability or Media.

   ![Company profile and business controls](screenshots/tow-company-owner/05-profile-en.png)

2. Edit base, hours, coverage and public information. Preview the customer view.
3. Open Settings to change appearance or language.

   ![Tow company settings in dark mode](screenshots/tow-company-owner/06-settings-dark-en.png)


**What happens behind the scenes**

`/tow/me/company`, provider portal summary/media routes and the profile write routes use `TowCompanyProfile` and `ProviderMedia`.

**Rules and limits**

Business approval and ownership gate changes. The customer map uses a public approximation of the company base.

**Connections**

Customers see published company information and real availability. Tow Admin can review or edit authorized fields.

**Edge cases handled**

A suspended company stays sign-in capable with active work accessible. New dispatch and public discovery stop until restoration.

### Messages and MOTEXA review thread

Read trip conversations and communicate privately with the department.

**Status** · Done

**How the user uses it**

1. Open Messages to read company trip threads or contact the MOTEXA team.

   ![Tow company Messages tab](screenshots/tow-company-owner/04-messages-en.png)

2. Open dispatch chat to read the matching customer and driver conversation.

**What happens behind the scenes**

`GET /tow/me/requests/:id/messages` reads `TowRequestMessage`; `/provider/messages` reads and writes `ProviderMessage` for departmental communication.

**Rules and limits**

The company reads job chat without posting as the customer or driver. Review messages are private to the matching company and department.

**Connections**

The customer and driver use job chat. Tow Admin uses the provider application thread.

**Edge cases handled**

Terminal job chat remains readable. A transfer changes which driver can access the active thread.

<a id="tow-driver"></a>
## 6. Tow driver

The driver workspace combines duty status, the linked truck, new offers, active work, recent jobs and settings.

### Driver workspace and Online status

Control whether dispatch can offer you work.

**Status** · Done

**How the user uses it**

1. Sign in to the Driver home and check the linked truck and current status.

   ![Driver home and new job](screenshots/tow-driver/01-home-en.png)

2. Use Online or Offline, and use Appearance & language for preferences.

   ![Driver settings in dark mode](screenshots/tow-driver/10-settings-dark-en.png)

3. Switch to Arabic for mirrored driver controls.

   ![Driver settings and recent work in Arabic](screenshots/tow-driver/11-settings-ar.png)


**What happens behind the scenes**

`GET /driver/me`, `PUT /driver/me/availability` and `POST /driver/me/location` read and update `TowDriver.offline` and last point while approved and online.

**Rules and limits**

An approved driver with an eligible truck can receive offers. Company suspension disables Online. Duty location is foreground and limited to the owner and Tow Admin.

**Connections**

The company uses Free and Busy indicators in its dispatcher. Customers may see an eligible driver's public card.

**Edge cases handled**

Offline removes new eligibility and duty-map visibility. Stale duty points expire. Being offline does not remove finished jobs.

### Review and accept or decline a tow offer

Choose whether to take the assigned tow.

**Status** · Done

**How the user uses it**

1. Open the new job and review the approximate pickup area.

   ![Tow offer with approximate location](screenshots/tow-driver/02-job-offer-en.png)

2. Accept to claim the job and see the exact trip details, or decline from the menu.

   ![Accepted tow with active-trip information](screenshots/tow-driver/03-accepted-en.png)


**What happens behind the scenes**

`GET /driver/jobs/:id` and `POST .../:id/accept` or `/decline` update `TowRequest`, assign the eligible `Truck` and notify the customer and company. Acceptance moves the truck to Busy.

**Rules and limits**

The request must be assigned to this driver and unexpired. Exact address, phone and notes show only after acceptance while working. Customer sees the public driver card.

**Connections**

Decline returns a company job to dispatch. Nearest routing may reoffer.

**Edge cases handled**

Late acceptance and a competing claim are refused. Reassignment replaces the driver's authorization.

### Tow stages, live tracking and completion

Report the trip from departure through unloading and completion.

**Status** · Done

**How the user uses it**

1. Tap On the way and confirm. Use Arrived at the pickup point.

   ![Driver on the way](screenshots/tow-driver/04-on-the-way-en.png)

2. Confirm Loading the car and then Start towing.

   ![Loading stage with confirmed job](screenshots/tow-driver/06-loading-en.png)

3. Follow the destination route and confirm Delivered.

   ![Driver marks the car delivered](screenshots/tow-driver/08-delivered-en.png)

4. Choose Complete the job after handoff.

   ![Finished tow and redacted history](screenshots/tow-driver/09-completed-en.png)


**What happens behind the scenes**

`POST /driver/jobs/:id/status` stores transitions and stage timestamps in `TowRequest`. `POST .../:id/location` adds foreground positions to `TowJobTrail`. Completion clears the live point and trail, releases the truck and notifies the other parties.

**Rules and limits**

Stages must be in order. App confirmation helps prevent mis-taps. Location only shares during eligible foreground tracking. Cancellation requires a reason at eligible stages.

**Connections**

The customer and company see each new stage. Tow Admin can monitor active work and inspect history.

**Edge cases handled**

Arrival, loading and delivered have dedicated timestamps. A stale location is labeled or removed. Terminal transitions reject new GPS pings.

### Driver and customer chat

Coordinate the tow in the assigned job thread.

**Status** · Done

**How the user uses it**

1. Open Chat with the customer from an accepted job. Read and send messages.
2. Reopen the thread from a completed job to review the conversation.

**What happens behind the scenes**

`GET` and `POST /driver/jobs/:id/messages` use `TowRequestMessage` and notify the customer on send.

**Rules and limits**

Chat belongs to the assigned driver and customer. The owning company can read it. A finished job permits reading only.

**Connections**

Messages appear in the customer's tow chat. Company can review the dispatch thread.

**Edge cases handled**

Posting is refused before acceptance, after transfer removes access, or after the job ends.

<a id="tow-admin"></a>
## 7. Tow admin

The Towing department links its review queue and company directory to dispatch oversight, job history and problem reports.

### Department dashboard and company directory

See the fleet and business review workload.

**Status** · Done

**How the user uses it**

1. Open Home for pending applications and truck counts.

   ![Tow Admin dashboard](screenshots/tow-admin/01-home-en.png)

2. Open Companies for the business directory. Open Profile for account preferences.

   ![Tow companies directory](screenshots/tow-admin/03-companies-en.png)

3. Switch profile language or appearance as needed.

   ![Tow Admin profile in Arabic](screenshots/tow-admin/07-profile-ar.png)


**What happens behind the scenes**

`GET /admin/tow/stats`, `/admin/tow/companies` and company detail reads use `TowCompanyProfile`, `Truck` and status aggregates.

**Rules and limits**

`MANAGE_TOWING` or Super admin permission is required. Truck and driver records can include internal details appropriate to review.

**Connections**

The directory links owners, fleets, jobs and driver review items.

**Edge cases handled**

A provider profile can have pending vehicles independently of business verification.

### Company, truck and driver approval

Review the business and the people and vehicles that take jobs.

**Status** · Done

**How the user uses it**

1. Open Requests and choose a company, truck or driver item.

   ![Tow Admin review queue](screenshots/tow-admin/02-requests-en.png)

2. Inspect permitted files and approve, request changes or reject. Edit or archive an eligible truck where the department tools permit.
3. Use Messages to discuss changes with the company.

   ![Tow Admin messages](screenshots/tow-admin/04-messages-en.png)


**What happens behind the scenes**

`/admin/providers/tow/applications`, `/admin/tow/trucks` and `/admin/tow/drivers` families update `TowCompanyProfile`, `Truck`, `TowDriver` and `ProviderFile`. Decisions are audited and notified.

**Rules and limits**

Company approval needs required details and accepted documents. Truck registration/insurance condition and active work constrain operations. Private verification files use authorized paths.

**Connections**

Company approval promotes the applicant. Truck and driver approvals affect dispatch eligibility.

**Edge cases handled**

Rejected or expired documents require resolution. Changes requested reopen the relevant application step.

### Active tows, history and administrative cancellation

Supervise trips and close an open job when required.

**Status** · Done

**How the user uses it**

1. Open Active tows for ongoing jobs and the map, or Tow history for finished work.
2. Open a job for its stages and trip summary.

   ![Tow Admin sees the completed Feature Book tow](screenshots/tow-admin/08-feature-book-tow-en.png)

3. Open the menu on an open job, choose Cancel and enter a reason.

**What happens behind the scenes**

`GET /admin/tow/active-jobs`, `/jobs`, `/jobs/:id`, and `POST /jobs/:id/cancel` read or change `TowRequest` and terminate live trail. Cancellation releases the truck and notifies customer, company and driver.

**Rules and limits**

Pending jobs show approximate pickup data. Active detail can include exact trip data for supervision. Finished staff history redacts precise location and notes. The admin does not move driver stages.

**Connections**

The customer and company see admin cancellation, and the driver loses current trip tracking.

**Edge cases handled**

A terminal job cannot be cancelled again. Audit history identifies who acted.

### Problem reports and ratings

Review a driver's completed work and close customer issues.

**Status** · Done

**How the user uses it**

1. Open Problem reports, filter by status and open a report.
2. Review the linked job and submitted rating. Close the report when dealt with.

**What happens behind the scenes**

`GET /admin/tow/reports` and `POST /admin/tow/reports/:id/close` read and update `TowReport.closedAt`. Job detail can include `TowReview`. The closure is audited.

**Rules and limits**

Department permission is required. The finished-job visibility rules still apply to a reported trip.

**Connections**

The customer originates the report. Company and driver ratings derive from completed reviews.

**Edge cases handled**

Closing keeps the report for history, including its time and linked job.

### Suspend or restore a tow company

Pause new dispatch while ongoing accepted jobs can finish.

**Status** · Done

**How the user uses it**

1. Open a company and use suspension impact. Check pending and active counts.
2. Enter a reason and confirm. Use Restore with a reason when reopening the company.

**What happens behind the scenes**

`GET /admin/tow/companies/:id/suspension-impact` and `PATCH .../:id/suspension` update suspension fields and refresh routing eligibility. The service ends or reroutes pending offers and notifies the affected roles.

**Rules and limits**

Suspension hides customer discovery, blocks new offers and removes duty-map pings. The owner can still sign in. Active jobs can continue within normal privacy rules.

**Connections**

Company sees the reason. Drivers cannot go online for the suspended business. Customers see the relevant update.

**Edge cases handled**

Nearest requests can be reoffered elsewhere. Restore recomputes eligibility without making a rejected truck or driver approved.

<a id="garage-owner"></a>
## 8. Garage owner

A garage is an approved workshop with staff and a shared service-request queue. The owner can work in Home, Requests, Mechanics, Messages and Profile.

### Garage application and promotion

Register the workshop and get Mechanics department approval.

**Status** · Done

**How the user uses it**

1. From the customer Profile choose Work with MOTEXA → Garage. Add business information, services, hours, a map point and the required files.
2. Submit and follow the department thread. Once approved, sign in again.
3. Open the promoted Garage home.

   ![Feature Book Garage after approval](screenshots/garage-owner/01-home-en.png)


**What happens behind the scenes**

`POST /apply/garage`, `/provider/onboarding/info`, `/documents` and `/submit`, and `/admin/providers/garage/applications/:id/approve` create and review `GarageProfile` and `ProviderFile`. Approval promotes `User.role` to `GARAGE_OWNER`.

**Rules and limits**

Required verification includes commercial registration, owner ID and workshop photo. The matching admin and owner can see the private materials.

**Connections**

Mechanics Admin reviews the workshop. The approved garage enters customer discovery and receives requests.

**Edge cases handled**

A pending or rejected profile has restricted tools. Requested changes identify fields or replacement documents.

### Add, review and manage garage mechanics

Build the workshop team with separate staff logins.

**Status** · Done

**How the user uses it**

1. Open Mechanics, choose Add a mechanic and enter identity, email, phone, skills and private ID photo.

   ![Garage mechanics roster](screenshots/garage-owner/03-mechanics-en.png)

2. Set an initial password or send an invitation. Check the approval badge and edit the mechanic or resend access when applicable.

**What happens behind the scenes**

`GET` and `POST /garage/me/mechanics`, `PATCH .../:id` and `POST .../:id/invite` use `GarageMechanic`, `User` and private ID media in `ProviderFile`. Adding staff notifies Mechanics Admin.

**Rules and limits**

Garage ownership and approval are required. Staff use a new email. A mechanic cannot simultaneously hold an independent account and a garage link. Pending staff cannot go online.

**Connections**

Mechanics Admin reviews the staff ID. Approved, eligible staff can take jobs and appear publicly by first name.

**Edge cases handled**

Replacing relevant evidence can return staff to review. Existing account conflicts receive a neutral error.

### Assign, reassign or decline garage requests

Match incoming work to the right free mechanic.

**Status** · Done

**How the user uses it**

1. Open Requests and select the new request.

   ![Requested workshop service and masked location](screenshots/garage-owner/08-workshop-request-en.png)

2. Choose Assign a mechanic and compare the suggested eligible staff.

   ![Garage owner chooses a mechanic](screenshots/garage-owner/09-assign-mechanic-en.png)

3. Select the mechanic. Follow the job in Requests, or use another assignment or decline where permitted.

   ![Request assigned to Feature Book staff](screenshots/garage-owner/10-assigned-en.png)


**What happens behind the scenes**

`GET /garage/me/requests/:id`, `POST .../:id/assign` and `/decline` change `MechanicRequest.mechanicUserId`, assignment time and stage, then notify staff or customer as applicable. Suggestions use skills, availability and fresh point or garage base.

**Rules and limits**

The owner sees an area before acceptance and exact data only during accepted work. An unavailable or unapproved mechanic cannot be assigned. Reassignment stops once the mechanic is on the way.

**Connections**

The assigned mechanic gets an inbox item. The customer sees request progress. Mechanics Admin can supervise.

**Edge cases handled**

A staff decline can return the request for reassignment. The owner can decline before anyone accepts.

### Garage profile, history, live map and department messages

Manage the business and monitor the team from one workspace.

**Status** · Done

**How the user uses it**

1. Open Profile for Garage info, Live map, History and Application and documents.

   ![Garage profile and place on the map](screenshots/garage-owner/05-profile-en.png)

2. Use Messages to contact MOTEXA and Settings to change language or theme.

   ![Garage owner department messages](screenshots/garage-owner/04-messages-en.png)

3. Switch to a preferred interface language.

   ![Garage owner settings in Arabic](screenshots/garage-owner/07-profile-ar.png)


**What happens behind the scenes**

`GET` and `PATCH /garage/me`, `GET /garage/me/live`, and `/provider/messages` use `GarageProfile`, `GarageMechanic` duty presence, `MechanicRequest` and `ProviderMessage`.

**Rules and limits**

Approved business details can be edited where exposed. Moving the verified map point follows department review. Live and document access is private.

**Connections**

The customer sees approved public details and a rounded garage point. Mechanics Admin can monitor duty and active jobs.

**Edge cases handled**

Offline or stale duty locations disappear. Request history returns to approximate customer location.

<a id="garage-mechanic"></a>
## 9. Garage mechanic

A garage mechanic is a distinct workspace for a mechanic account linked to a garage. The mechanic can see review status and takes work as a member of that business.

### Staff sign-in and approval state

Open the staff workspace once the owner creates your login.

**Status** · Done

**How the user uses it**

1. Use your invited or initial credentials and check the Garage displayed on Home.

   ![Garage mechanic home with assigned garage and duty status](screenshots/garage-mechanic/01-home-en.png)

2. If review is pending, wait for or respond to the department decision via the owner.

**What happens behind the scenes**

`GET /mechanic/me/duty` reads `GarageMechanic.approval`, skills and linked `GarageProfile`. Login uses the shared session API. Mechanics Admin review sends a notification to staff and owner.

**Rules and limits**

An existing customer or independent account cannot be reused for added staff. Approval is checked by the server. Private ID stays with authorized owner and admin.

**Connections**

The owner's roster and Mechanics Admin review queue show staff state. Public discovery requires the appropriate approval.

**Edge cases handled**

Pending, rejected or suspended staff have limited access. Changed ID evidence may require another approval.

### Online availability and duty location

Let the garage find you when there is work to assign.

**Status** · Done

**How the user uses it**

1. Tap Online on Home when ready. Use Offline when you stop accepting new jobs.
2. Adjust appearance and language near the bottom of Home.

   ![Garage mechanic settings in dark mode](screenshots/garage-mechanic/07-settings-dark-en.png)


**What happens behind the scenes**

`PUT /mechanic/me/availability` changes `GarageMechanic.offline`. `POST /mechanic/me/location` stores a recent foreground point.

**Rules and limits**

Only eligible approved staff can go Online. Duty points reach only the garage and Mechanics Admin. Staff state reflects approved, offline, free or busy conditions.

**Connections**

The owner sees free capacity and nearby staff for matching requests.

**Edge cases handled**

Location expires after its freshness window. An accepted job can still have separate job-specific location sharing.

### Assigned service requests

Accept or return garage work and move it through its service stages.

**Status** · Done

**How the user uses it**

1. Open Service requests and select the item in New.

   ![Garage mechanic new-work inbox](screenshots/garage-mechanic/02-inbox-en.png)

2. Review the approximate area. Confirm Accept or decline to return the request to the garage.

   ![Garage mechanic sees an offer before exact location is shown](screenshots/garage-mechanic/03-workshop-offer-en.png)

3. Start work at the workshop. For on-site work, mark On the way and Arrived first.

   ![Workshop work in progress](screenshots/garage-mechanic/05-in-progress-en.png)

4. Mark Completed and find it under Past.

   ![Completed workshop job](screenshots/garage-mechanic/06-completed-en.png)


**What happens behind the scenes**

`GET /mechanic/requests`, `GET /requests/mechanic/:id`, and `POST /mechanic/requests/:id/accept|decline|en-route|arrived|start|complete` update `MechanicRequest` and its timestamps. Job GPS uses `/location` and `MechanicJobTrail` during eligible on-site steps.

**Rules and limits**

Only the assigned mechanic can act. Exact location and optional phone are visible during work. Staff history masks them once completed. On-site requires the arrival stages.

**Connections**

The customer gets job progress. The garage owner can follow accepted jobs and handle returned ones. The department supervises.

**Edge cases handled**

Double confirmation reduces accidental stage changes. A declined unaccepted garage assignment can return to the owner. Completion ends trail sharing.

<a id="independent-mechanic"></a>
## 10. Independent mechanic

An independent mechanic has a professional profile reviewed by the mechanics department and a personal service-request inbox.

### Independent professional application

Submit credentials and receive an individual mechanic workspace.

**Status** · Done

**How the user uses it**

1. Choose Mechanic under Work with MOTEXA. Provide required identity details, city, skills, service and workshop details.
2. Upload the required identity and experience documents, submit, and follow review and interview updates.
3. After approval, sign in to see the approved application and service modes.

   ![Independent mechanic home and approval](screenshots/independent-mechanic/01-home-en.png)


**What happens behind the scenes**

`POST /apply/mechanic`, `GET` and `PUT /mechanics/me`, `POST .../documents` and `POST .../submit` manage `MechanicProfile` and private `MechanicDocument` with review and interview fields. Department decisions promote the role and write audit and notification records.

**Rules and limits**

Applications are tied to the account. Required evidence and service fields are validated. Documents remain private to the owner and authorized mechanics administration.

**Connections**

Mechanics Admin reviews the application. The verified active profile appears in customer search with approved skills.

**Edge cases handled**

Changes requested reopen relevant fields or documents. Pending and rejected profiles cannot handle customer work.

### Personal inbox and application notifications

See new requests, active work and finished jobs in one workspace.

**Status** · Done

**How the user uses it**

1. Open Service requests from Home and select New, Active or Past.

   ![Independent mechanic inbox](screenshots/independent-mechanic/02-inbox-en.png)

2. Read application status or request alerts from Home. Use Appearance & language for the preferred view.

**What happens behind the scenes**

`GET /mechanic/requests` queries the mechanic's `MechanicRequest` records. `/mechanics/notifications` reads `Notification`, with `/notifications/:id/read` for the read state.

**Rules and limits**

The independent mechanic sees their own requests. General customer discovery uses an approximate city-centre distance.

**Connections**

New direct requests appear in the mechanic inbox and trigger a notification.

**Edge cases handled**

Finished work is kept in Past with approximate location. The mechanic's system notices use the selected app language.

### Accept and conduct workshop or on-site work

Move a direct customer request from an offer to completed service.

**Status** · Done

**How the user uses it**

1. Review the offer and the approximate customer area, then accept or decline.

   ![Direct workshop request before acceptance](screenshots/independent-mechanic/03-workshop-offer-en.png)

2. Accept and begin work. For on-site service, confirm On the way and Arrived before starting.

   ![Direct workshop request accepted](screenshots/independent-mechanic/04-accepted-en.png)

3. Complete the job after the work ends.

   ![Completed direct mechanic request](screenshots/independent-mechanic/06-completed-en.png)


**What happens behind the scenes**

`GET /requests/mechanic/:id` and mutations under `/mechanic/requests/:id` update `MechanicRequest` and its lifecycle. On-site foreground GPS posts to `/location` and uses `MechanicJobTrail`. The customer gets the progress.

**Rules and limits**

Only an eligible verified mechanic can answer their own request. Exact location and optional phone appear only while active. The customer sees job GPS during travel stages and never receives the provider's private phone.

**Connections**

The customer follows the status. Mechanics Admin can read allowed details and intervene with a documented cancellation.

**Edge cases handled**

A customer can cancel before work begins under the step guard. A finished job drops live tracking and precise location. Workshop visits skip travel stages.

<a id="mechanics-admin"></a>
## 11. Mechanics admin

The Mechanics department reviews professional applications, garages and staff. It also supervises independent and garage service requests.

### Department dashboard, directory and messages

Find the mechanics, garages and applications that need attention.

**Status** · Done

**How the user uses it**

1. Open Home to check pending review and live request totals.

   ![Mechanics Admin dashboard](screenshots/mechanics-admin/01-home-en.png)

2. Open Directory to find providers and Messages to open private provider threads.

   ![Mechanics department directory](screenshots/mechanics-admin/03-directory-en.png)

3. Use Profile for account, department, language and theme preferences.

   ![Mechanics Admin profile in Arabic](screenshots/mechanics-admin/07-profile-ar.png)


**What happens behind the scenes**

`GET /admin/mechanics/stats`, `/mechanics/admin` and garage administrative reads pull counts and review state. `/admin/providers/garage/threads` provides the department thread list.

**Rules and limits**

`MANAGE_MECHANICS` or Super admin is required. Search and summary views use limited fields.

**Connections**

The directory connects independent mechanics and staff to their statuses and customer work.

**Edge cases handled**

An empty department queue remains empty with a real count. Errors can be retried.

### Independent mechanic interview and decision

Validate qualifications and record the professional review.

**Status** · Done

**How the user uses it**

1. Open Requests and select an independent application.

   ![Mechanics Admin requests](screenshots/mechanics-admin/02-requests-en.png)

2. Review identity and experience evidence and enter the interview result and notes. Approve, request changes or reject with the required explanation.

**What happens behind the scenes**

`GET /mechanics/admin/:userId`, `POST .../interview` and `POST .../decision` update `MechanicProfile` review, `MechanicDocument` visibility and user role through the application workflow. The applicant receives the decision.

**Rules and limits**

Matching department access is required for files and decisions. Approval requires the checks defined for the current application path. Notes are private.

**Connections**

The approved mechanic gains service access and public search eligibility. The applicant sees completion items for changes requested.

**Edge cases handled**

Pending or rejected applications remain gated. Server-side validation blocks incomplete required decisions.

### Garage application review and approval

Approve an eligible workshop and grant the owner their Garage workspace.

**Status** · Done

**How the user uses it**

1. Open the garage application. Review the business, workshop photo and required files.

   ![Feature Book Garage awaiting review](screenshots/mechanics-admin/08-garage-review-en.png)

2. Approve when required items are accepted, or request changes or reject.

   ![Mechanics Admin approves Feature Book Garage](screenshots/mechanics-admin/09-garage-approved-en.png)


**What happens behind the scenes**

`GET /admin/providers/garage/applications/:id`, `PATCH .../documents/:docId` and application actions update `GarageProfile` and `ProviderFile`, add `ProviderMessage`, and notify the owner. Approval promotes `User.role`.

**Rules and limits**

The reviewer must belong to the department. Current documents and checked information gate approval. Exact applicant and verification information stays in the authorized review surface.

**Connections**

Approved owners see Garage tabs on fresh login. Customers see the eligible garage.

**Edge cases handled**

Changes requested identifies replacements. A repeated approval of an already reviewed application is refused.

### Garage mechanic ID review

Approve garage staff, request a correction, reject or suspend.

**Status** · Done

**How the user uses it**

1. Open Directory → Garage mechanics. Choose a status and open a staff item.

   ![Mechanics Admin garage staff approvals](screenshots/mechanics-admin/11-garage-staff-en.png)

2. Check the ID and make the applicable decision. Include a reason where required.

**What happens behind the scenes**

`GET /admin/garages/mechanics` and `POST /admin/garages/mechanics/:id/review` set `GarageMechanic.approval` and reason. Owner and staff receive the decision.

**Rules and limits**

Approval requires an ID file. Suspension or rejection clears duty location and takes the employee offline. Private documents remain restricted.

**Connections**

The owner sees staff eligibility. Approved staff can go online for assignment.

**Edge cases handled**

A pending item can be sent back for changes. Suspended staff cannot receive new eligible work.

### Mechanic request monitoring, live map and cancellation

Supervise active work and handle service interventions.

**Status** · Done

**How the user uses it**

1. Open Mechanic requests for the active and history views. Use the live map to see allowed staff and job points.
2. Open an individual request to see its timeline and privacy state.

   ![Completed Feature Book Garage job in Mechanics Admin](screenshots/mechanics-admin/10-garage-job-history-en.png)

3. Cancel eligible work with a reason and confirm.

**What happens behind the scenes**

`GET /admin/mechanics/requests`, `/:id`, `/live` and `POST /requests/:id/cancel` use `MechanicRequest`, `GarageMechanic` duty points and `MechanicJobTrail`. Detail access and cancellation are audited. Both sides receive cancellation updates.

**Rules and limits**

The list omits exact addresses and phones. Detail shows them during active work only. Finished trails are cleared and device foreground sharing expires.

**Connections**

Customers, mechanics and garage owners see the resulting request status.

**Edge cases handled**

Terminal or unauthorized cancellation is refused. A stale live point is removed or identified according to the view.

<a id="super-admin"></a>
## 12. Super admin

Super admin is the platform-wide role. The main tabs are Home, Providers, Requests and More.

### Platform dashboard and providers directory

Monitor the service areas and search provider accounts.

**Status** · Done

**How the user uses it**

1. Open Home and read administrator, pending-review and provider counts.

   ![Super Admin dashboard](screenshots/super-admin/01-home-en.png)

2. Open Providers and search by name or email, or filter by provider type.

   ![Super Admin directory filtered to Feature Book accounts](screenshots/super-admin/02-providers-en.png)


**What happens behind the scenes**

`GET /admin-management/dashboard` and `/admin-management/providers` read `User`, `AdminInvitation`, provider profiles and request counts.

**Rules and limits**

Both API routes require Super admin. Provider email belongs to this restricted directory, while customer public listings have separate response fields.

**Connections**

The directory connects to platform oversight without editing the account from this list.

**Edge cases handled**

Source tasks can return an empty count or a retry state. Search and role chips work together.

### Requests overview and department access

Open a departmental queue from one cross-platform list.

**Status** · Done

**How the user uses it**

1. Open Requests to see outstanding reviews across Towing, Spare parts and Mechanics.

   ![Super Admin cross-department requests](screenshots/super-admin/03-requests-en.png)

2. Select a queue to enter the department. Use the department selector where shown.

   ![Super Admin opens the Towing department](screenshots/super-admin/09-departments-en.png)


**What happens behind the scenes**

The mobile summary combines admin dashboard, department counts and 3D queue reads. The target `/dept` screens call the department APIs with Super admin authorization.

**Rules and limits**

The department data retains the same privacy and action guards. Permission-free customer accounts cannot open the admin workspace.

**Connections**

The Super admin can perform the matching department's review and oversight actions.

**Edge cases handled**

An unavailable source can show a dash. Direct department access from Requests uses the selected department context.

### Invite and activate departmental administrators

Give a new administrator access to one department.

**Status** · Done

**How the user uses it**

1. Open More → Admin management and choose Invite administrator.

   ![Admin management filtered to test administrators](screenshots/super-admin/05-admin-management-en.png)

2. Enter their name, email and department. Send the invitation.

   ![Administrator invitation form](screenshots/super-admin/06-admin-invitation-en.png)

3. The recipient opens the email link, confirms the emailed code and sets a strong password.

**What happens behind the scenes**

`POST /admin-invitations`, `/auth/admin/verify-invitation`, `/auth/admin/request-otp`, `/verify-otp` and `/activate` use `AdminInvitation`, `AdminInvitationOtp`, `User`, `AdminPermission` and `AuditLog`. The invitation email carries the activation link.

**Rules and limits**

Invitation lasts 24 hours and is single-use. The code is one-time and rate-limited. The invite grants one selected department.

**Connections**

The activated account signs in to its departmental workspace. Super admin sees pending and active invitations.

**Edge cases handled**

Expired or revoked links cannot activate. A concurrent activation locks the invitation and prevents duplicate account creation.

### Revoke, suspend and reactivate administrator access

Manage a pending invite or active departmental account.

**Status** · Done

**How the user uses it**

1. Open Admin management and choose the relevant pending invitation or active/suspended administrator.
2. Use Revoke, Suspend or Reactivate where offered and confirm.

**What happens behind the scenes**

`PATCH /admin-invitations/:id/revoke` changes a pending `AdminInvitation`. `PATCH /admin-invitations/:id/status` updates the linked `User.status` and session version. Changes are audited.

**Rules and limits**

Only Super admin can perform these operations on departmental accounts. Session validation checks the updated account state.

**Connections**

A suspended admin loses permission to review work. A reactivated admin signs in to the assigned department again.

**Edge cases handled**

A used or expired invitation cannot be reused, and the current state is checked before applying a change.

### Account, workspace help and appearance

Review your platform access and choose interface preferences.

**Status** · Done

**How the user uses it**

1. Open More for My profile, Admin management, Help & support and settings.

   ![Super Admin More screen](screenshots/super-admin/04-more-en.png)

2. Use My profile to check identity and access. Set language and appearance under More.

   ![Super Admin More screen in Arabic](screenshots/super-admin/08-more-ar.png)


**What happens behind the scenes**

`GET /auth/me` returns the role and identity. Help is an in-app panel. Display preferences are device-side.

**Rules and limits**

The seeded Super admin is privileged. The app's invitation flow creates department admins.

**Connections**

The account can sign out or enter the same department views used in everyday review.

**Edge cases handled**

Expired or revoked sessions return to sign-in. Appearance can follow device settings.


<a id="cross-role-flows"></a>
## 13. Cross-role flows

Each walkthrough below used the running development API and Expo Go on the Android emulator. Short references identify the same record on different roles' screens. Customer sign-up, major status changes and payment ran through the app. The normal authenticated API staged the tow request and garage fixtures, as noted in the steps.

### Tow dispatch and completion

```mermaid
flowchart LR
    C["Customer sends pickup and destination"] --> O["Company assigns an eligible driver"]
    O --> D["Driver accepts and claims a truck"]
    D --> S["On the way → Arrived → Loading → Towing → Delivered"]
    S --> F["Driver completes the job"]
    F --> C2["Customer sees Completed and may rate or report"]
    C2 --> A["Tow Admin reviews and may close the report"]
```

1. **Customer.** Choose a company, driver or nearest available. Add pickup and destination, car, problem and contact phone. The live fixture `24A3DFF1` was created as the Feature Book customer through `POST /requests/tow` with two synthetic Nablus points.

   ![Customer Tow discovery and ways to choose a tow](screenshots/customer/17-tow-catalog-en.png)

2. **Company.** Open the request and assign an eligible driver. Before acceptance the staff map shows an approximate area. The app offered the task to the linked test truck's driver.

   ![Tow company assigns the Feature Book request](screenshots/tow-company-owner/09-feature-book-dispatched-ar.png)

3. **Driver.** Open the offer and accept. Exact trip information becomes available. Confirm On the way, Arrived, Loading, Towing and Delivered, then Complete. The truck is released and live trail data is cleared. Both parties can use chat while the assigned job is active.

   ![Driver sees an approximate pickup before acceptance](screenshots/tow-driver/02-job-offer-en.png)

   ![Driver follows the destination route during towing](screenshots/tow-driver/07-towing-en.png)

   ![Driver completes the Feature Book tow](screenshots/tow-driver/09-completed-en.png)

4. **Customer.** Open the completed timeline and review or report the tow. The customer keeps their own trip information.

   ![Customer confirms Completed](screenshots/customer/31-tow-completed-en.png)

   ![Customer submits a four-star test rating and a problem report](screenshots/customer/38-tow-report-en.png)

5. **Tow Admin.** Open the completed job and check that the exact trail is cleared. Open Problem reports and close the reported issue.

   ![Tow Admin sees the completed tow with historical privacy](screenshots/tow-admin/08-feature-book-tow-en.png)

   ![Tow Admin closes the Feature Book report](screenshots/tow-admin/10-report-closed-en.png)

### Parts order, cash and online payment with refund

```mermaid
flowchart LR
    P["Customer chooses a product and fulfillment option"] --> K{"Payment choice"}
    K -->|Cash| Q["Placed in the shop's New queue"]
    K -->|Online card| L["Lahza hosted checkout"]
    L --> V["API verifies amount, currency and reference"]
    V --> Q
    Q --> A{"Shop decision"}
    A -->|Accept| S["Reserve → Prepare → Handoff"]
    A -->|Reject paid order| R["Refund pending → Refunded"]
    S --> B["Buyer sees Picked up or Delivered"]
    R --> B2["Buyer, shop and Parts Admin see refund status"]
```

1. **Customer, cash.** Choose the Dash Camera A400, review the cart, pick up from the shop and choose cash. Place the order. The live order was `FACB91BD`.

   ![Customer chooses cash pickup and reviews the total](screenshots/customer/20-cash-checkout-en.png)

   ![Customer sees the cash order Placed](screenshots/customer/21-cash-order-placed-en.png)

2. **Shop, cash.** Accept the order from New, start preparing, mark Ready for pickup and confirm Picked up after handoff. The app reserves stock at acceptance and consumes the reserved unit at pickup.

   ![Shop accepts the cash order](screenshots/parts-shop-owner/05-cash-accepted-en.png)

   ![Shop confirms that the cash order was picked up](screenshots/parts-shop-owner/08-cash-picked-up-en.png)

   ![Customer sees the matching Picked up timeline](screenshots/customer/27-cash-picked-up-en.png)

3. **Customer, online.** Place a separate order with Pay online. Continue to Lahza and complete the hosted test checkout. MOTEXA verified the ₪189.00 charge and displayed Paid on order `3F5D19AB`.

   ![Customer opens the Lahza-hosted test form before entering test details](screenshots/customer/23-lahza-hosted-checkout-en.png)

   ![MOTEXA confirms the Lahza test payment](screenshots/customer/24-lahza-paid-en.png)

4. **Shop, refund.** Confirm that the paid order is visible. Reject it with the Feature Book test reason. The order shows Rejected, and the linked payment shows Refunded.

   ![Shop receives the verified online order](screenshots/parts-shop-owner/09-card-order-en.png)

   ![Shop sees the settled refund after rejection](screenshots/parts-shop-owner/11-card-refund-en.png)

5. **Customer and Parts Admin.** Both see the same settled refund. The admin can find pending refunds and open the eligible retry action when provider reconciliation is incomplete.

   ![Customer sees Refunded](screenshots/customer/28-card-refunded-en.png)

   ![Parts Admin sees the matching order and refund outcome](screenshots/parts-admin/08-refunded-order-en.png)

### Independent mechanic and garage workshop requests

```mermaid
flowchart LR
    C["Customer sends car, problem and service mode"] --> T{"Selected provider"}
    T -->|Independent mechanic| I["Mechanic receives it directly"]
    T -->|Garage| G["Garage owner assigns an approved member of staff"]
    G --> M["Garage mechanic receives it"]
    I --> A["Accept → In progress → Completed"]
    M --> A
    A --> C2["Customer reads the service timeline"]
    A --> A2["Mechanics Admin supervises active work and history"]
```

1. **Customer.** Open a verified provider and choose the mode. The customer submitted workshop request `1EE8CA47` through the form. A second workshop request, `AE1B6B9A`, was staged for the Feature Book Garage via the signed-in customer's request API.

   ![Customer confirms a workshop visit](screenshots/customer/14-workshop-request-en.png)

   ![Customer sees the sent request](screenshots/customer/15-mechanic-request-sent-en.png)

2. **Independent mechanic.** Open the New item, accept, start work and complete it. An on-site request adds On the way and Arrived between acceptance and work.

   ![Independent mechanic sees a direct request](screenshots/independent-mechanic/03-workshop-offer-en.png)

   ![Independent mechanic completes the workshop request](screenshots/independent-mechanic/06-completed-en.png)

3. **Garage owner and staff.** The owner selects the approved mechanic from the available staff list. The staff mechanic accepts, starts and completes the request.

   ![Owner assigns the workshop request](screenshots/garage-owner/09-assign-mechanic-en.png)

   ![Garage mechanic completes the same request](screenshots/garage-mechanic/06-completed-en.png)

4. **Customer and Mechanics Admin.** The customer sees the completed service for both branches. The administrator can see the garage job history, with precise customer location withdrawn after completion.

   ![Customer sees the completed independent mechanic request](screenshots/customer/29-mechanic-completed-en.png)

   ![Customer sees the completed garage request](screenshots/customer/30-garage-completed-en.png)

   ![Mechanics Admin sees the completed garage request](screenshots/mechanics-admin/10-garage-job-history-en.png)

### Provider onboarding

```mermaid
flowchart LR
    C["Customer chooses a provider role"] --> D["Draft: details and private files"]
    D --> S["Submitted to the matching department"]
    S --> R{"Department review"}
    R -->|Needs changes| D
    R -->|Reject with reason| C2["Applicant receives the decision"]
    R -->|Approve| P["Account promoted and old session invalidated"]
    P --> W["Fresh sign-in opens the provider workspace"]
```

1. **Customer applicant.** Choose Work with MOTEXA and pick a provider type. The run used a distinct Feature Book Garage applicant. Registration, verification, draft fields, three synthetic documents and submit used the normal API. The app showed Under review.

   ![Customer selects a provider type](screenshots/customer/33-work-with-motexa-en.png)

   ![Garage applicant sees Under review](screenshots/customer/26-garage-application-pending-en.png)

2. **Matching department.** Review the application and the current files. Mechanics Admin accepted the synthetic documents through the API and pressed Approve in Android. Parts shop and towing business reviews use their corresponding department. Independent mechanics have a professional review and interview path.

   ![Mechanics Admin opens the garage application](screenshots/mechanics-admin/08-garage-review-en.png)

   ![Mechanics Admin sees the approval](screenshots/mechanics-admin/09-garage-approved-en.png)

3. **Approved provider.** Sign in again. The Garage workspace opens. The new owner can add a staff mechanic. Staff have their own verification and appear in the owner roster and matching department.

   ![Promoted owner opens the Feature Book Garage dashboard](screenshots/garage-owner/01-home-en.png)

   ![Mechanics Admin sees separately approved garage staff](screenshots/mechanics-admin/11-garage-staff-en.png)

<a id="system-features"></a>
## 14. System features

These features support several roles. The relevant role chapters explain their screen-level use.

### Welcome, sign-up and email confirmation

Create a verified customer account and enter the app.

**Status** · Done

**How the user uses it**

1. Open MOTEXA and continue past the welcome slides.

   ![MOTEXA welcome](screenshots/system/01-welcome-en.png)

2. Choose Create a new account and enter name, email, optional phone and password.

   ![Customer sign-up form and password rules](screenshots/system/03-sign-up-en.png)

3. Enter the emailed six-digit code and confirm.

   ![Email confirmation before a test code was entered](screenshots/system/04-confirm-email-en.png)


**What happens behind the scenes**

`POST /auth/register` creates a pending `User` and `EmailVerificationOtp`. `POST /auth/verify-email` checks the password and latest code, consumes it once, sets `emailVerifiedAt`, activates the account and issues a session. The email is an out-of-band verification message.

**Rules and limits**

Public signup creates a customer. Codes are hash-stored, time-limited, rate-limited and attempt-limited. The signup password checks length and character classes. The development mail log supplied the test code.

**Connections**

Providers begin through the customer application or an approved business's employee setup. Department admins activate an invitation.

**Edge cases handled**

Resend uses a cooldown. Existing addresses receive a neutral response. Expired and consumed codes require the next valid attempt.

### Sign-in, sessions and sign-out

Open the correct workspace with a role-checked session.

**Status** · Done

**How the user uses it**

1. Enter your email and password on Sign in. Open the workspace for your approved role.

   ![Shared sign-in screen](screenshots/system/02-sign-in-en.png)

2. Choose Log out from the account area when you finish.

**What happens behind the scenes**

`POST /auth/login`, `GET /auth/me`, `POST /auth/refresh` and `POST /auth/logout` use `User.status`, `User.role`, `sessionVersion`, `AdminPermission` and `RefreshToken`. Access uses a 15-minute JWT. The rotating refresh token lasts up to 30 days from issue and is stored hashed server-side. The mobile client stores tokens in SecureStore.

**Rules and limits**

Authorization is repeated at the server. Promotion, suspension or reset can invalidate sessions. Save sign-in details delegates password handling to the device's password manager where supported.

**Connections**

All workspaces share this session and login route.

**Edge cases handled**

The mobile app attempts one refresh when needed and returns to sign-in if the session ends. Refresh requests share one in-flight operation to avoid token reuse.

### Password recovery and admin activation

Restore access by email and activate an invited department account.

**Status** · Done

**How the user uses it**

1. From Sign in choose Forgot password, request a code, verify it and set a replacement password.

   ![Password recovery email screen](screenshots/system/05-password-recovery-en.png)

2. An invited department administrator follows their activation link, verifies the emailed code and chooses their password.

**What happens behind the scenes**

`/auth/password-reset/request-otp`, `/verify-otp` and `/reset` use `PasswordResetRequest`. `/auth/admin/open-invitation`, `/request-otp`, `/verify-otp` and `/activate` use `AdminInvitation` and `AdminInvitationOtp`. Recovery advances session version and revokes existing access as applicable.

**Rules and limits**

Codes bind to purpose and recipient and have attempt and lifetime limits. Recovery responses avoid revealing whether the email is registered. Invitation activation consumes its token once.

**Connections**

The invitation belongs to Super admin's selected department. Customers and providers use the same recovery entry point.

**Edge cases handled**

Expired, already consumed or revoked codes and links cannot complete a new reset or activation.

### English, Arabic and right-to-left layout

Display the app in either supported language.

**Status** · Done

**How the user uses it**

1. Choose English or العربية on the welcome or sign-in screen, or in a role's own settings.
2. Check that Arabic mirrors everyday navigation from right to left.

   ![Customer settings and tab bar in Arabic](screenshots/customer/04-settings-ar.png)


**What happens behind the scenes**

`LanguageContext` persists the preference on the device. The app mirrors component ordering, labels, text alignment and transitions. It handles Arabic-Indic digits in supported inputs and isolates mixed Latin text.

**Rules and limits**

Some business names and user-entered content stay in their original language. The same account can use either interface language.

**Connections**

All roles use the shared preference. Notification content can be stored in bilingual form.

**Edge cases handled**

Language changes without a global device restart. System notices and messages use the selected language. Messages people write keep their original text.

### Light, dark and shared interface components

Use the same navigation and interaction patterns across themes.

**Status** · Done

**How the user uses it**

1. Choose Light, Dark or System from Appearance. Use the shared buttons, statuses, cards and action sheets across workspaces.
2. Open a department profile in dark mode.

   ![Department profile in dark mode](screenshots/parts-admin/06-profile-dark-en.png)


**What happens behind the scenes**

The device stores `motexa_appearance_mode`. The customer Garage theme, shared provider and admin kit, and remaining legacy components read appearance. The common UI handles loading, empty and retry states, status chips, forms, lists and bottom sheets.

**Rules and limits**

System follows the phone. Reduced-motion settings affect eligible transitions and mascot clips. Layout and contrast have targeted automated checks.

**Connections**

All roles have common language/appearance settings and status patterns.

**Edge cases handled**

Loading and error views use real state. Some historical design components use older styling.

### In-app notifications and refresh

Surface messages and workflow changes to the relevant signed-in account.

**Status** · Done

**How the user uses it**

1. Open the notification or activity area available to your role.
2. Read the context and open the associated request or provider thread where the screen supports it. Mark notices read.

**What happens behind the scenes**

`GET /notifications` and `POST /notifications/read-all`, plus the mechanic-specific routes, use `Notification.userId`, `title`, `body` and `readAt`. Workflows create notices for the relevant role. Active screens refresh on focus or a polling interval.

**Rules and limits**

The recipient is checked by the API. The current notification experience is in-app. Some workflow messages are separate chat or email records.

**Connections**

Order, tow, mechanic and approval actions can drive notices in another role's workspace.

**Edge cases handled**

Unread counts and lists refresh. A missing or expired linked record falls back to an unavailable or empty state.

### Maps, foreground location and route estimates

Show bases, trip points and current positions at appropriate precision.

**Status** · Done

**How the user uses it**

1. Open a catalog map or use a pin in a request form.
2. During a trip open the live job map and grant location permission when appropriate. Follow the text status if map data is unavailable.

**What happens behind the scenes**

Mobile maps use Leaflet and OpenStreetMap in a WebView. Routing asks OSRM for road geometry with a straight-line fallback. Foreground job and duty endpoints update `TowJobTrail`, `MechanicJobTrail`, `TowDriver` and `GarageMechanic` or current order delivery fields.

**Rules and limits**

Public bases and pre-acceptance job points are approximate. Exact customer trip locations are restricted by role and stage. Expo Go supports the foreground path exercised here.

**Connections**

Consumers see public discovery, assigned staff see eligible active jobs, and administrative maps serve the matching department.

**Edge cases handled**

Denied GPS can fall back to manual pin or city browsing. Stale samples expire. Job live points and trails end with the job.

### Publish a 3D car and preview approved accessories

Match a published model and a qualified accessory to the customer's car.

**Status** · Done

**How the user uses it**

1. Parts Admin opens Add 3D model and inspects a Sketchfab link or supplies a documented GLB.

   ![Parts Admin Sketchfab and GLB import choices](screenshots/parts-admin/11-add-3d-model-en.png)

2. Validate the prepared model, review its orientation and publish. For an accessory, review the shop candidate, run generation or validate the supplied model, check auto-fit and visibility, then publish the passing fit.
3. Customer opens My car in 3D or View on my car to preview the result.

   ![Approved rims rendered in the BMW viewer](screenshots/customer/36-view-on-my-car-en.png)


**What happens behind the scenes**

Model routes under `/admin/parts/vehicle-3d-imports` inspect, download, auto-simplify, validate and prepare `Vehicle3DImport`. Publication links `VehicleGeneration` and `Vehicle3DRevision` to a shared asset. `/admin/parts/accessory-3d`, `/part-maps`, `/accessory-zones` and `/auto-fits` manage shop media, generated candidates and `AccessoryAutoFit`. The viewer picks approved fits for the active generation.

**Rules and limits**

Sketchfab admits downloadable CC0, CC BY and CC BY-SA models. NonCommercial, NoDerivatives and unsupported licences are refused. Attribution and required licence information are preserved. Manual GLBs require provenance. FIT-QA checks anchors, dimensions, geometry and visible replacement. Customer previews offer eligible published fits.

**Connections**

Shop submits the candidate, Parts Admin approves the fit, and the customer's car generation resolves the eligible preview. Hiding immediately affects customers. Replacement removes the old model after the new approval. Delete removes the affected file and dependent records after impact preview and confirmation.

**Edge cases handled**

Imports and fit jobs can fail with reviewable reasons. The viewer can show the stock vehicle with an unavailable-accessory message. In this run the rims rendered and the bumper returned an unavailable fit.

### Lahza test payment, confirmation and refund worker

Use hosted card checkout and reconcile test refunds.

**Status** · Done

**How the user uses it**

1. Select card when enabled and continue to Lahza's hosted page.

   ![Hosted checkout before payment details](screenshots/customer/23-lahza-hosted-checkout-en.png)

2. Return to the app and check Paid. If a paid order is rejected or cancelled, follow the refund in the order.

   ![Settled test refund as seen by the buyer](screenshots/customer/28-card-refunded-en.png)


**What happens behind the scenes**

Server creates the payment from the stored order total in ILS minor units. Signed webhook and confirm paths verify amount, currency and reference. `PartsOrderPayment` tracks checkout, successful verification, refund submission and reconciliation. The worker and Parts Admin retry share a durable claim. [Lahza test payments](https://docs.lahza.io/payments/test-payments)

**Rules and limits**

The runtime has server-side payment configuration. The run used test mode and provider-published test data. MOTEXA does not collect card details in its own form. Paid order status is set only after verification.

**Connections**

The shop sees the paid order after verification, and the buyer and Parts Admin see the payment and refund outcomes.

**Edge cases handled**

Pending or failed card attempts can retry or switch to cash when eligible. Rejected paid orders may temporarily show Refund pending. Reconciliation and claim guards prevent duplicate refund submissions.

### Provider suspension and restoration

Protect new customer work while preserving a path to resolve accepted jobs.

**Status** · Done

**How the user uses it**

1. Parts or Tow Admin opens the approved business and checks the suspension impact.
2. Enter the reason, suspend, and later restore through the same account when appropriate.
3. Owner signs in to read the reason and resolve allowed work.

**What happens behind the scenes**

`PATCH /admin/parts/shops/:id/suspension` and `/admin/tow/companies/:id/suspension` update profile fields and apply the service's cancellation, refund or dispatch policy. The matching impact routes count the pending/active work. Garage-staff suspension uses the staff-review endpoint.

**Rules and limits**

Suspended Parts and Tow businesses are hidden from discovery and cannot take new work. Owners keep an account session to finish or resolve existing accepted work. Staff Online is blocked when an eligible suspension applies.

**Connections**

Customers receive affected-request or order updates. Owners receive the reason. Departments retain oversight.

**Edge cases handled**

The policy closes, refunds or reoffers qualifying pending work. Restoration keeps independent eligibility gates for products, trucks and staff.

### Authorization, file privacy and audit history

Keep work, private evidence and precise locations within the roles that need them.

**Status** · Done

**How the user uses it**

1. Use your own account to open a job, order or document. Admins open private evidence within their assigned review.
2. Check the active and finished views to see how location visibility changes.

**What happens behind the scenes**

Bearer authentication, role checks, department permissions and record ownership filter each API action. `ProviderFile.visibility` separates review evidence from catalog media. `AuditLog` records consequential actions and authorized cleanup. Argon2id stores password hashes.

**Rules and limits**

Customer public responses exclude provider phone, email, private IDs, truck plates and licences. Precise trip data is participant- and stage-scoped. Received files have size and type checks. The security audit records remaining production-hardening work.

**Connections**

Department views supersede workspace visibility only within scope. Private documents are served to the owner and matching review authority.

**Edge cases handled**

Unauthorized access is refused. Finished jobs mask sensitive history served to staff. Refund, stock and dispatch transitions use state and ownership checks.

### Customer-generated car models and customer vehicle requests

Previously let customers request new taxonomy or submit a car for generation.

**Status** · Removed

**How the user uses it**

1. Open My Garage to choose an existing vehicle, or use the published model if available. The previous request and upload flows have been removed.

**What happens behind the scenes**

The old `/catalog/vehicle-requests` and `/catalog/vehicle-3d-submissions` families and their admin counterparts return HTTP 410 for their authorized legacy callers. Current shared models come from Parts Admin imports. Historical schema fields can remain for compatibility.

**Rules and limits**

Meshy-generated car meshes lacked the named stock parts needed for reliable recognition. Parts Admin imports or reviews current car models. Repository sources identify the vehicle-request removal without a separate product rationale.

**Connections**

The shop accessory generation workflow remains available through its own review.

**Edge cases handled**

Saving a car without a published model still works. The user sees model availability rather than an old submission action.

### Manual eight-point sizing and bumper cut controls

Previously offered manual correction controls for accessory shape and stock-part cutting.

**Status** · Removed

**How the user uses it**

1. Parts Admin uses part maps, zones, auto-fit and per-fit visibility checks in the current workflow.

**What happens behind the scenes**

Legacy PUT routes at `/admin/parts/part-maps/:key/cuts/:label` and `/sizes/:label` return HTTP 410. Confirmed maps and current fit data are managed through their supported paths.

**Rules and limits**

The earlier eight-point placement was difficult to use. Auto-fit, part recognition and review now determine publication.

**Connections**

A customer gets the approved fit or an availability message for that car.

**Edge cases handled**

Existing approved fit data can still render where compatible and published.

### Remote diagnosis, emergency shortcut and production readiness

Track where the implemented workflows have remaining limits.

**Status** · In progress

**How the user uses it**

1. Use the current mechanic request and nearest-tow flows for assistance. A standalone AI diagnosis flow is a design item.
2. Use foreground tracking on the supported device. Review the test summary when demonstrating payments, maps or 3D.

**What happens behind the scenes**

Work with MOTEXA offers workshop and on-site mechanic service, matching the request flow. AI diagnosis is covered by the design under `docs/agents/AI-DIAGNOSIS-DESIGN.md`. Background location needs a build that supports that feature.

**Rules and limits**

Tow pricing is agreed outside the app. Mechanic jobs have no chat, in-app pricing or rating surface. Paid orders are confined to parts. Production security work includes transport, admission controls, upload scanning and data retention policy.

**Connections**

Customers can use verified provider discovery and the current service requests. Parts, Tow and Mechanics Admin already have their corresponding supervision tools.

**Edge cases handled**

Some maps and 3D assets depend on external services. The app falls back where implemented to text, unavailable fits or a straight-line route.

### Known limitations and future work

Prisma's internal relation loading can emit a pg deprecation warning about a query already running. The warning is harmless on pg 8, where the driver queues the queries. MOTEXA stays on pg 8 and will revisit the warning when Prisma updates.

<a id="appendix"></a>
## 15. Appendix

### Role and screenshot coverage

All 11 roles were signed in on `emulator-5554`. The 159 PNGs include main English interfaces, an Arabic screen and a dark-mode screen for each role, the four cross-role walkthroughs and the December 10 bug-fix checks. Each section's instructions and behind-the-scenes detail are grounded in the mounted API and mobile routes. The system chapter adds 14 entries to the 68 role-specific feature entries.

| Role | Features | English | Arabic | Dark mode |
| --- | ---: | --- | --- | --- |
| [Customer](#customer) | 15 | [Home](screenshots/customer/01-home-en.png) | [Arabic](screenshots/customer/04-settings-ar.png) | [Dark](screenshots/customer/03-settings-dark-en.png) |
| [Parts shop owner](#parts-shop-owner) | 9 | [Home](screenshots/parts-shop-owner/01-home-en.png) | [Arabic](screenshots/parts-shop-owner/15-settings-ar.png) | [Dark](screenshots/parts-shop-owner/14-settings-dark-en.png) |
| [Parts admin](#parts-admin) | 9 | [Home](screenshots/parts-admin/01-home-en.png) | [Arabic](screenshots/parts-admin/07-profile-ar.png) | [Dark](screenshots/parts-admin/06-profile-dark-en.png) |
| [Tow company owner](#tow-company-owner) | 6 | [Home](screenshots/tow-company-owner/01-home-en.png) | [Arabic](screenshots/tow-company-owner/09-feature-book-dispatched-ar.png) | [Dark](screenshots/tow-company-owner/06-settings-dark-en.png) |
| [Tow driver](#tow-driver) | 4 | [Home](screenshots/tow-driver/01-home-en.png) | [Arabic](screenshots/tow-driver/11-settings-ar.png) | [Dark](screenshots/tow-driver/10-settings-dark-en.png) |
| [Tow admin](#tow-admin) | 5 | [Home](screenshots/tow-admin/01-home-en.png) | [Arabic](screenshots/tow-admin/07-profile-ar.png) | [Dark](screenshots/tow-admin/06-profile-dark-en.png) |
| [Garage owner](#garage-owner) | 4 | [Home](screenshots/garage-owner/01-home-en.png) | [Arabic](screenshots/garage-owner/07-profile-ar.png) | [Dark](screenshots/garage-owner/06-profile-dark-en.png) |
| [Garage mechanic](#garage-mechanic) | 3 | [Home](screenshots/garage-mechanic/01-home-en.png) | [Arabic](screenshots/garage-mechanic/08-settings-ar.png) | [Dark](screenshots/garage-mechanic/07-settings-dark-en.png) |
| [Independent mechanic](#independent-mechanic) | 3 | [Home](screenshots/independent-mechanic/01-home-en.png) | [Arabic](screenshots/independent-mechanic/08-settings-ar.png) | [Dark](screenshots/independent-mechanic/07-settings-dark-en.png) |
| [Mechanics admin](#mechanics-admin) | 5 | [Home](screenshots/mechanics-admin/01-home-en.png) | [Arabic](screenshots/mechanics-admin/07-profile-ar.png) | [Dark](screenshots/mechanics-admin/06-profile-dark-en.png) |
| [Super admin](#super-admin) | 5 | [Home](screenshots/super-admin/01-home-en.png) | [Arabic](screenshots/super-admin/08-more-ar.png) | [Dark](screenshots/super-admin/07-more-dark-en.png) |

### Feature index

| Feature | Role | Status | Chapter link |
| --- | --- | --- | --- |
| Home and service discovery | Customer | Done | [Chapter](#customer) |
| Profile, language and appearance | Customer | Done | [Chapter](#customer) |
| My Garage and the active car | Customer | Done | [Chapter](#customer) |
| My car in 3D and accessory preview | Customer | Done | [Chapter](#customer) |
| Parts catalog, filters and shop storefront | Customer | Done | [Chapter](#customer) |
| Part inquiry and follow-ups | Customer | Done | [Chapter](#customer) |
| Cart and cash checkout | Customer | Done | [Chapter](#customer) |
| Online card payment and refund | Customer | Done | [Chapter](#customer) |
| Order progress, messages and delivery map | Customer | Done | [Chapter](#customer) |
| Tow companies, drivers and map | Customer | Done | [Chapter](#customer) |
| Request a tow and follow the job | Customer | Done | [Chapter](#customer) |
| Tow rating and problem report | Customer | Done | [Chapter](#customer) |
| Mechanic and garage discovery and service request | Customer | Done | [Chapter](#customer) |
| My requests and notifications | Customer | Done | [Chapter](#customer) |
| Work with MOTEXA | Customer | Done | [Chapter](#customer) |
| Shop dashboard and attention queue | Parts shop owner | Done | [Chapter](#parts-shop-owner) |
| Create, edit and organize products | Parts shop owner | Done | [Chapter](#parts-shop-owner) |
| Inventory, availability and owner pause | Parts shop owner | Done | [Chapter](#parts-shop-owner) |
| Shop profile, public media and settings | Parts shop owner | Done | [Chapter](#parts-shop-owner) |
| Answer product questions and contact MOTEXA | Parts shop owner | Done | [Chapter](#parts-shop-owner) |
| Fulfill pickup and delivery orders | Parts shop owner | Done | [Chapter](#parts-shop-owner) |
| Order chat, delivery settings and live courier map | Parts shop owner | Done | [Chapter](#parts-shop-owner) |
| Card order rejection and refund | Parts shop owner | Done | [Chapter](#parts-shop-owner) |
| Performance and 3D accessory submissions | Parts shop owner | Done | [Chapter](#parts-shop-owner) |
| Marketplace dashboard and shop directory | Parts admin | Done | [Chapter](#parts-admin) |
| Shop application review and private messages | Parts admin | Done | [Chapter](#parts-admin) |
| Product moderation and shop edits | Parts admin | Done | [Chapter](#parts-admin) |
| Suspend or restore a parts shop | Parts admin | Done | [Chapter](#parts-admin) |
| Order supervision, cancellation and refund retry | Parts admin | Done | [Chapter](#parts-admin) |
| Vehicle catalog taxonomy | Parts admin | Done | [Chapter](#parts-admin) |
| Add, hide, replace or delete a 3D car | Parts admin | Done | [Chapter](#parts-admin) |
| Accessory review, generation, publication and credits | Parts admin | Done | [Chapter](#parts-admin) |
| Part maps, zones and fit review | Parts admin | Done | [Chapter](#parts-admin) |
| Company dashboard, history and statistics | Tow company owner | Done | [Chapter](#tow-company-owner) |
| Fleet registration, documents and operation | Tow company owner | Done | [Chapter](#tow-company-owner) |
| Driver accounts and invitations | Tow company owner | Done | [Chapter](#tow-company-owner) |
| Dispatch, transfer and fleet live map | Tow company owner | Done | [Chapter](#tow-company-owner) |
| Company profile, service area, availability and media | Tow company owner | Done | [Chapter](#tow-company-owner) |
| Messages and MOTEXA review thread | Tow company owner | Done | [Chapter](#tow-company-owner) |
| Driver workspace and Online status | Tow driver | Done | [Chapter](#tow-driver) |
| Review and accept or decline a tow offer | Tow driver | Done | [Chapter](#tow-driver) |
| Tow stages, live tracking and completion | Tow driver | Done | [Chapter](#tow-driver) |
| Driver and customer chat | Tow driver | Done | [Chapter](#tow-driver) |
| Department dashboard and company directory | Tow admin | Done | [Chapter](#tow-admin) |
| Company, truck and driver approval | Tow admin | Done | [Chapter](#tow-admin) |
| Active tows, history and administrative cancellation | Tow admin | Done | [Chapter](#tow-admin) |
| Problem reports and ratings | Tow admin | Done | [Chapter](#tow-admin) |
| Suspend or restore a tow company | Tow admin | Done | [Chapter](#tow-admin) |
| Garage application and promotion | Garage owner | Done | [Chapter](#garage-owner) |
| Add, review and manage garage mechanics | Garage owner | Done | [Chapter](#garage-owner) |
| Assign, reassign or decline garage requests | Garage owner | Done | [Chapter](#garage-owner) |
| Garage profile, history, live map and department messages | Garage owner | Done | [Chapter](#garage-owner) |
| Staff sign-in and approval state | Garage mechanic | Done | [Chapter](#garage-mechanic) |
| Online availability and duty location | Garage mechanic | Done | [Chapter](#garage-mechanic) |
| Assigned service requests | Garage mechanic | Done | [Chapter](#garage-mechanic) |
| Independent professional application | Independent mechanic | Done | [Chapter](#independent-mechanic) |
| Personal inbox and application notifications | Independent mechanic | Done | [Chapter](#independent-mechanic) |
| Accept and conduct workshop or on-site work | Independent mechanic | Done | [Chapter](#independent-mechanic) |
| Department dashboard, directory and messages | Mechanics admin | Done | [Chapter](#mechanics-admin) |
| Independent mechanic interview and decision | Mechanics admin | Done | [Chapter](#mechanics-admin) |
| Garage application review and approval | Mechanics admin | Done | [Chapter](#mechanics-admin) |
| Garage mechanic ID review | Mechanics admin | Done | [Chapter](#mechanics-admin) |
| Mechanic request monitoring, live map and cancellation | Mechanics admin | Done | [Chapter](#mechanics-admin) |
| Platform dashboard and providers directory | Super admin | Done | [Chapter](#super-admin) |
| Requests overview and department access | Super admin | Done | [Chapter](#super-admin) |
| Invite and activate departmental administrators | Super admin | Done | [Chapter](#super-admin) |
| Revoke, suspend and reactivate administrator access | Super admin | Done | [Chapter](#super-admin) |
| Account, workspace help and appearance | Super admin | Done | [Chapter](#super-admin) |
| Welcome, sign-up and email confirmation | System features | Done | [Chapter](#system-features) |
| Sign-in, sessions and sign-out | System features | Done | [Chapter](#system-features) |
| Password recovery and admin activation | System features | Done | [Chapter](#system-features) |
| English, Arabic and right-to-left layout | System features | Done | [Chapter](#system-features) |
| Light, dark and shared interface components | System features | Done | [Chapter](#system-features) |
| In-app notifications and refresh | System features | Done | [Chapter](#system-features) |
| Maps, foreground location and route estimates | System features | Done | [Chapter](#system-features) |
| Publish a 3D car and preview approved accessories | System features | Done | [Chapter](#system-features) |
| Lahza test payment, confirmation and refund worker | System features | Done | [Chapter](#system-features) |
| Provider suspension and restoration | System features | Done | [Chapter](#system-features) |
| Authorization, file privacy and audit history | System features | Done | [Chapter](#system-features) |
| Customer-generated car models and customer vehicle requests | System features | Removed | [Chapter](#system-features) |
| Manual eight-point sizing and bumper cut controls | System features | Removed | [Chapter](#system-features) |
| Remote diagnosis, emergency shortcut and production readiness | System features | In progress | [Chapter](#system-features) |

### Test results summary

| Check | Result | Evidence |
| --- | --- | --- |
| Customer signup and email verification | Passed | The test customer entered the six-digit code from the backend development email log and reached Home. The screenshots show the entry form with the code blank. |
| Eleven roles and display preferences | Captured | Main tabs or role home, requests and detail screens where applicable. Every role has English, Arabic and dark-mode captures on the same emulator. |
| Cash parts pickup | Passed | `FACB91BD` progressed from Placed to Picked up. The shop accepted it and the customer saw the completed timeline. |
| Lahza online payment and refund | Passed | `3F5D19AB` verified a ₪189.00 test payment. The shop rejected the order, and customer, shop and Parts Admin saw Refunded. The local payment record confirmed the full test refund. |
| Product inquiry | Passed | `0D57CE76` was sent from the customer app and answered from the owning shop app. |
| Tow job, rating and report | Passed | `24A3DFF1` was created through the customer API. The company assigned in Android, the driver confirmed all stages, the customer rated and reported, and Tow Admin closed the report. |
| Direct mechanic and garage work | Passed | `1EE8CA47` was submitted in Android and `AE1B6B9A` through the customer API. Both completed through their mechanic screens. Garage job history masked exact location. |
| Garage onboarding and staff approval | Passed | Normal APIs staged the applicant and synthetic files. Mechanics Admin approved the garage in Android. A fresh login opened the owner workspace. Staff was created and approved through the respective normal APIs. |
| Customer 3D | Passed on December 10 | The approved E36 bumper fit rendered. An incompatible active car showed the unavailable message on the product page and in the viewer. |
| TypeScript | Passed | Backend and mobile `npx tsc --noEmit` each exited 0. |
| Mobile automated tests | Passed | `node --test 'tests/*.test.mjs'` passed 113/113, with zero skips or failures. |
| Mobile lint | Failed | `npm run lint -- --no-cache` reported 201 errors and 104 warnings. Existing findings include hook and ref rules. |
| Backend regression evidence | Historical | The December 9 role-gaps report records 391/391 on `motexa_test` and two focused checks. The feature-book run used live workflow checks and TypeScript. |
| Audited fixture cleanup | Passed | Removed 100 tracked rows and four owned uploads. Verified 100 distinct `TEST_DATA_REMOVED` rows and preservation of all 53 original audit rows for the tracked accounts and targets. Restored the consumed inventory unit and the test tow driver's and truck's previous availability. |

Earlier E2E reports cover additional scenarios, including delivery location expiry, last-unit stock races, refund retry, tow-offer timeout, driver and order privacy, and suspension. Those results were read as prior evidence. The live captures above identify the steps exercised for this book. Source locations in the repository include `docs/guide/`, `docs/agents/E2E-TOW-MAP.md`, `docs/agents/E2E-PARTS-MAP.md`, the Tow, Parts, payment, onboarding and role-gaps `REPORT.md` files under `docs/agents/`, and `docs/agents/SECURITY-AUDIT.md`. Current mobile routes, backend routes and services, and `backend/prisma/schema.prisma` resolve differences in older descriptions.

### Bugs found

| # | Area | Status | Verification |
| --- | --- | --- | --- |
| 1 | My Garage make picker | Fixed (2026-12-10) | The picker shows named, active makes. The seeded customer signed in and retained all six saved cars after fixture cleanup. [Make picker](screenshots/customer/38-clean-make-picker-en.png) |
| 2 | My Garage save | Fixed (2026-12-10) | The sheet closed and the saved car appeared. The same Garage screen survived a warm Android resume. The separate intermittent Expo Go launch symptom has no confirmed root cause. [Saved car](screenshots/customer/39-car-saved-en.png) |
| 3 | Home 3D thumbnail | Fixed (2026-12-10) | Home uses a compact placeholder and retries the thumbnail once on a load failure. [BMW thumbnail](screenshots/customer/40-home-thumbnail-en.png) |
| 4 | Bumper preview | Fixed (2026-12-10) | The approved BMW E36 fit rendered. With the Toyota Corolla active, the product and direct viewer showed “Not available for this car.” [Product](screenshots/customer/41-bumper-unavailable-en.png) · [Viewer](screenshots/customer/35-accessory-fit-unavailable-en.png) · [Approved fit](screenshots/customer/44-approved-accessory-fit-en.png) |
| 5 | Mechanic notifications | Fixed (2026-12-10) | The same request notice displayed in English and Arabic after switching languages. System messages select one language and authored chat text stays intact. [Arabic notice](screenshots/independent-mechanic/08-settings-ar.png) |
| 6 | Sketchfab licence copy | Fixed (2026-12-10) | Add 3D model lists CC0, CC BY and CC BY-SA in its English and Arabic helper copy. [Import screen](screenshots/parts-admin/11-add-3d-model-en.png) |
| 7 | Mechanic application copy | Fixed (2026-12-10) | Work with MOTEXA describes workshop and on-site repairs in both languages. [Role selection](screenshots/customer/33-work-with-motexa-en.png) |
| 8 | Tow company sign-out layout | Fixed (2026-12-10) | The confirmation opens above the floating tabs. Stay and Yes, log out are visible. [Tow company](screenshots/tow-company-owner/10-sign-out-confirmation-en.png) · [Customer](screenshots/customer/42-sign-out-confirmation-en.png) |

The December 10 checks also verified the [customer workshop route](screenshots/customer/43-workshop-route-en.png), a completed tow and a completed cash pickup order. Test workflow rows were cleaned up and their audit history was preserved.


### Additional screenshots

| Workspace | Live screenshots |
| --- | --- |
| Customer | [Mechanics](screenshots/customer/11-mechanics-en.png) · [Mechanic profile](screenshots/customer/12-mechanic-profile-en.png) · [Mechanic request](screenshots/customer/13-mechanic-request-en.png) · [Mechanic status](screenshots/customer/16-mechanic-status-en.png) · [Cart](screenshots/customer/19-cart-en.png) · [Card checkout](screenshots/customer/22-card-checkout-en.png) · [Paid order](screenshots/customer/25-paid-order-en.png) · [Fitted accessory product](screenshots/customer/34-fitted-accessory-product-en.png) · [Tow rating](screenshots/customer/37-tow-rating-en.png) |
| Garage mechanic | [Accepted](screenshots/garage-mechanic/04-accepted-en.png) |
| Garage owner | [Requests](screenshots/garage-owner/02-requests-en.png) |
| Independent mechanic | [In progress](screenshots/independent-mechanic/05-in-progress-en.png) |
| Mechanics admin | [Messages](screenshots/mechanics-admin/04-messages-en.png) · [Profile](screenshots/mechanics-admin/05-profile-en.png) |
| Parts admin | [Profile](screenshots/parts-admin/05-profile-en.png) · [Orders](screenshots/parts-admin/12-orders-en.png) |
| Parts shop owner | [Cash order](screenshots/parts-shop-owner/04-cash-order-en.png) · [Cash preparing](screenshots/parts-shop-owner/06-cash-preparing-en.png) · [Inquiry](screenshots/parts-shop-owner/17-inquiry-en.png) |
| Super admin | [Profile](screenshots/super-admin/10-profile-en.png) |
| Tow admin | [Profile](screenshots/tow-admin/05-profile-en.png) · [Problem reports](screenshots/tow-admin/09-problem-reports-en.png) |
| Tow company owner | [Feature book new](screenshots/tow-company-owner/08-feature-book-new-ar.png) |
| Tow driver | [Arrived](screenshots/tow-driver/05-arrived-en.png) |

