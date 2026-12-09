# 05 — Every feature end to end

Order: the way a user meets them. For each feature: **screens → API → service / rules → tables**, then what is partial or missing.
All API paths start with `/api`.

---

## 1. Sign-up with an email code (customers)

**Screens**: `mobile/src/app/index.tsx` (welcome) → `app/auth/signup.tsx` → `app/auth/verify-email.tsx` → the customer home.

**Flow**
1. The form sends `POST /auth/register` with `fullName`, `email`, optional `phone`, `password` (`routes/auth.routes.ts`).
   - Only these four fields are read. The account is **always** `CUSTOMER` with status `PENDING`; a `role` in the body is ignored
     (tested in `backend/tests/customer-signup.test.mjs`).
   - Checks: name 2–80 chars, valid email, phone pattern, password policy (`meetsPasswordPolicy`: 12–256 chars with upper, lower,
     digit and symbol). Rate limits: 5 per email / 20 per IP per hour.
   - The password is hashed with argon2 **every time**, even if the email is taken, so all answers take the same time.
   - The answer is always `202 CHECK_EMAIL` ("Check your email for a code"), whether the email is new, waiting for its code, or
     already registered. The owner of an already registered email gets a "you already have an account" email instead of a code.
     This hides which emails have accounts.
   - Anti-squatting: an unconfirmed signup can be replaced by a new signup only after 24 h (`SIGNUP_REPLACEABLE_AFTER_MS`).
2. `sendSignupCode()` makes a 6-digit code (`services/otp.service.ts`), stores its HMAC in `EmailVerificationOtp` (5 minutes,
   5 tries, max one per 60 s and 5 per hour) and emails it in the background (`sendSignupCodeEmail`). In dev it is printed as
   `[DEV EMAIL]`.
3. The app keeps the typed password **in memory only** (`core/session/pendingSignup.ts`) and opens the code screen.
4. `POST /auth/verify-email` with `email`, `password`, `code`. The password must be right (a wrong one counts as a failed login).
   One try is "taken" atomically before comparing, so parallel guesses cannot exceed 5. In one transaction: the code is consumed,
   the user becomes `ACTIVE` with `emailVerifiedAt`, other codes are deleted, `CUSTOMER_EMAIL_VERIFIED` is audited. The answer is the
   same as a login (access + refresh token), so the user is signed in.
5. Signing in later while still unconfirmed returns `403 EMAIL_NOT_VERIFIED`, sends a new code, and the app opens the code screen.

**Forgot password** (`app/auth/forgot-password.tsx`, `routes/password-reset.routes.ts`): request a code (same neutral 202 answer),
verify it (→ a 10-minute one-time grant), set a new password. Completing it increments `sessionVersion` (all sessions end) and also
confirms an unconfirmed signup, because the code proves the inbox.

**Tables**: `User`, `EmailVerificationOtp`, `RateLimit`, `RefreshToken`, `PasswordResetRequest`, `AuditLog`.

---

## 2. Work with MOTEXA + approvals (becoming a provider)

Since the "auth redesign" (stages A–C, `docs/agents/AUTH-REDESIGN.md`), **nobody signs up as a provider**. A provider is a customer
whose application was approved. The old provider signup endpoints were deleted and `backend/tests/auth-security.test.mjs` checks
they answer 404.

**Screens**: customer Profile → `app/work-with-motexa.tsx` → the application wizard (`/mechanic` for mechanics,
`/provider/onboarding` for tow / parts / garage) → admin review in `app/dept/requests` + `app/dept/review/[kind]/[id]`.

**Start**: `POST /apply/:kind` (`routes/apply.routes.ts`), kind = `mechanic | tow | parts | garage`.
- Only a `CUSTOMER` (else 403). Both switches must be on: "this account becomes a provider account" and "I accept the terms".
- One kind per account. Refused (409) while the customer still has an open tow request, mechanic request or parts order
  (`activeCustomerWork` in `services/applications.ts`), because a provider account can no longer see customer screens.
- It creates a `DRAFT` profile on the same account: `MechanicProfile`, or `TowCompanyProfile` / `PartsShopProfile` / `GarageProfile` with business name,
  phone and a city from the list. The role does **not** change.

**Fill in**
- Mechanic (`routes/mechanics.routes.ts`): `PUT /mechanics/me` (city, phone, skills from `MECHANIC_SKILLS`, years, summary, service
  options: workshop / on site / online), `POST /mechanics/me/documents` (IDENTITY and optional CERTIFICATE; JPEG / PNG / PDF ≤ 5 MB,
  private), `POST /mechanics/me/submit` (needs a complete profile + identity document + accepting the privacy statement) → `PENDING`.
- Tow / parts / garage (`routes/provider-onboarding.routes.ts`, one rule set for all three in `services/provider-onboarding.ts`):
  `PUT /provider/onboarding/info` (garage: services from `MECHANIC_SKILLS`, working hours or open 24/7, description),
  `POST /provider/onboarding/documents` (tow: commercial registration, owner ID, driver licence; parts: commercial registration, trade
  licence, owner ID; garage: commercial registration, owner ID, workshop photo), the business location on a map (`app/provider/onboarding/location.tsx`),
  trucks with their photo and documents (`POST /tow/me/trucks`, tow only), `POST /provider/onboarding/submit` → `PENDING`.
  A message thread with the department's admins (`/provider/messages`) stays after approval.

**Review**
- Mechanics admin (`MANAGE_MECHANICS`): `GET /mechanics/admin`, `GET /mechanics/admin/:userId`, record an interview
  (`POST …/interview`, PASSED / FAILED + notes), then `POST …/decision` with `APPROVE | NEEDS_COMPLETION | REJECT | SUSPEND |
  REACTIVATE`. Approval is refused unless the profile is complete, the identity document exists, the interview PASSED, **and this admin
  opened the current identity document** (an audit row `MECHANIC_DOCUMENT_VIEWED` must exist). The admin must send the
  `submissionVersion` they saw, so a changed application must be reloaded first.
- Tow / parts admins and, for garages, the mechanics admin (`routes/provider-review.routes.ts`, mounted three times:
  `/admin/providers/tow` behind `requireTowAdmin`, `/admin/providers/parts` behind `requirePartsAdmin`, `/admin/providers/garage` behind
  `requireMechanicsAdmin`): accept / reject each document (`PATCH …/documents/:docId`), request changes
  (flag fields + a required message → `NEEDS_CHANGES`), reject (reason required) or approve. **The approval checklist is enforced on the
  server** (`checklist()`): valid phone, location set, every required document ACCEPTED, and for tow at least one truck whose photo,
  registration and insurance / operating licence are accepted; for parts at least one category; for a garage at least one service. Trucks that qualify are approved
  together with the company.

**Promotion**: inside the approving transaction, `promoteApplicant()` changes the role `CUSTOMER → MECHANIC / TOW_PROVIDER /
PARTS_PROVIDER / GARAGE_OWNER` and increments `sessionVersion`, so the person's sessions end and the next sign-in lands in the provider area. It is
audited as `ROLE_PROMOTED`, and the applicant gets a notification (and a system message in the thread).

**Admins themselves** (invited, not applying) are in §8.

**Tables**: `MechanicProfile`, `MechanicDocument`, `TowCompanyProfile`, `Truck`, `PartsShopProfile`, `GarageProfile`, `ProviderFile`,
`ProviderMessage`, `Notification`, `AuditLog`, `User`.

**Partial / open** (from `docs/agents/STATUS.md`): an approved provider who is later rejected or suspended is **not** turned back into a
customer; open part inquiries do not block an application.

---

## 3. Customer cars (Garage)

**Screens**: the car chip in every customer hero, `app/customer/garage.tsx`, the picker sheets (`features/catalog/VehiclePicker.tsx`,
`GarageSheets.tsx`), the store `features/catalog/myCar.ts` + `garageStore.ts`.

**API** (`routes/garage.routes.ts`, inside the catalog router, customers only): `GET/POST /catalog/garage`,
`PATCH/DELETE /catalog/garage/:id`, `POST /catalog/garage/:id/activate`; older single-car API `GET/PUT/DELETE /catalog/my-car`.

**Rules** (`services/garage.ts`)
- Up to 10 cars (`MAX_GARAGE_CARS`), nickname ≤ 40 chars, colour `#rrggbb` from the list.
- The make and model must be on the **vehicle list** (`Vehicle`, seeded from `src/vehicleCatalog.ts`): no free text. The year must
  fall inside an active **generation** (`VehicleGeneration`, e.g. "Corolla E170/E180"). If two generations overlap that year, the
  customer chooses; if only one matches it is chosen automatically.
- Exactly one car is **active** (partial unique index). The active car drives "fits my car" in the parts shop, pre-fills tow and
  mechanic request forms, and is the car shown in 3D.
**3D of my car** (`app/customer/car3d.tsx`, `features/car3d/*`): if the active car's generation has a published model
(`VehicleGeneration.model3dKey` + `isPublished`), it is shown in the customer's paint colour, with drag / pinch / double-tap and the
model's licence credit. A car without a published model shows **3D view isn't available for this car yet**. The list of models comes from `GET /catalog/3d-models`.

**Tables**: `CustomerGarageCar`, `Vehicle`, `VehicleGeneration`, `VehicleBrand`, `VehicleCatalogRequest`, `Vehicle3DSubmission`.

---

## 4. Parts shop and products

### 4.1 The shop side
**Screens**: `app/provider/parts/(tabs)/products.tsx`, `products/edit/[id].tsx` (form in `features/parts/ProductForm.tsx`),
`inventory.tsx`, `categories.tsx`, `delivery.tsx`, `analytics.tsx`, `preview.tsx`, `media.tsx`.

**API** (`routes/parts.routes.ts`, `PARTS_PROVIDER` of an **approved** shop for writes):
- `POST /parts/me/products`, `PATCH /parts/me/products/:id`, `DELETE /parts/me/products/:id`, `GET /parts/me/products`.
- Fields: name, brand, part number, description, price (strict: ≥ 0, max 2 decimals, Arabic digits allowed), stock (whole number),
  **one leaf category** (`catalogCategories.ts`), condition (NEW / USED / REFURBISHED), type (OEM / AFTERMARKET / not stated), sale
  "was" price with an optional window, warranty months.
- Image: one JPEG / PNG / WEBP ≤ 5 MB, public. Products without a real photo (≥ 2 KB) are never shown to customers (`hasPhoto`).
- Fitment: at least one car **from the vehicle list** (optionally one generation, "Fits W202") or **Universal**. Free-text cars are
  refused (`toListedCars`).
- Stock cannot be set lower than what accepted orders have reserved.
- Owners can pause and resume a listing with `PATCH /parts/me/products/:id/pause`. Pause keeps the stock and fitment. Admin moderation still controls hidden listings.
- Delivery settings: `GET/PUT /parts/me/delivery` (on / off, fee or "agreed with the shop", area note). The owner delivers himself.

### 4.2 The customer side
**Screens**: `app/customer/(tabs)/parts.tsx`, `categories.tsx`, `category/[key].tsx`, `parts/[id].tsx`, `shops/[id].tsx`, map
`parts/map.tsx`; components in `features/catalog/*`.

**API** (`routes/catalog.routes.ts`, any signed-in active account):
- `GET /catalog/parts` with search (`q`, also matches a few Arabic body-kit words), make / model / year (fit filter), category or
  group, condition, type, brand, price range, in stock, on sale, shop city, sort (relevance, price, newest, discount), 20 per page.
- `GET /catalog/parts/:id`, `/catalog/shops`, `/catalog/shops/:id`, `/catalog/categories`, `/catalog/brands`, `/catalog/vehicle-list`.
- Customers see products with a real photo from approved, unsuspended shops. The listing must be unpaused and visible under admin moderation.
- "Does it fit my car?" is one rule (`services/fitment.ts`): `FITS` (a fitment row matches make, model, year, trim), `UNIVERSAL`,
  `NOT_LISTED` (has fitment data but not for this car) or `UNKNOWN`.
- Stock is shown as a state (IN / LOW / OUT) and `available` (stock − reserved, capped at 99); badges from
  `services/catalog-badges.ts` (discount %, sold out, low stock ≤ 3, new ≤ 14 days, used / refurbished).

### 4.3 Asking a shop and ordering
- **Inquiry** (`app/customer/inquiry/*`, `routes/part-inquiries.routes.ts`): a question about one product with messages; max 5 open
  per shop; the shop sees the customer's name, never the email.
- **Cart** (`features/orders/cart.ts`): one shop at a time, kept in memory; prices there are only a preview.
- **Checkout** (`app/customer/checkout.tsx`) → `POST /catalog/orders` (`routes/parts-orders.routes.ts`, `services/parts-orders.ts`):
  - 1–20 lines, quantity 1–99. Choose pickup or delivery with a pin inside the map area if the shop delivers. Cash is
    `PAY_AT_SHOP` or `CASH_ON_DELIVERY`. Card is available when Lahza is configured and the amount is known at checkout.
  - The **server reads its own prices**, checks free stock, computes subtotal + fee, and copies name / part number / price into the
    order lines. Max 5 orders waiting at one shop.
- **Shop handles it** (`app/provider/parts/(tabs)/orders.tsx`, `orders/[id].tsx`; `POST /parts/me/orders/:id/status`):
  `PLACED → ACCEPTED → PREPARING → READY_FOR_PICKUP → PICKED_UP` or `… → OUT_FOR_DELIVERY → DELIVERED`; `REJECTED` / `CANCELLED`
  need a reason. **Accept reserves stock** with a conditional SQL update (fails if not enough is free); delivered / picked up removes it
  from stock; cancel / reject releases it. The customer may cancel only while `PLACED`.
- Every step writes a system line in the order chat and a notification. During `OUT_FOR_DELIVERY` the owner's phone sends its position
  (`POST /parts/me/orders/:id/location`) and the customer can follow it (`app/customer/order/track/[id].tsx`).
- The shop and Parts Admin see the customer's first name and delivery area. While Placed the pin is rounded to 0.01° and the note is withheld. The exact pin and note appear during accepted delivery. Terminal history shows the area only. The buyer retains the exact destination.
- Parts Admin can cancel any non-final order with a reason. The action releases reservations, queues paid refunds, writes an audit and notifies both parties. Finished chat remains readable and sends are rejected.

#### Shop suspension

Parts Admin previews Placed and active orders before suspending. A suspended shop is unavailable for new orders, inquiries and catalog listings. Placed orders close automatically, and paid orders enter the refund process. The buyer receives a bilingual “Provider suspended” notification. The shop owner can sign in, sees the reason, and can finish orders that were accepted before suspension. Restore keeps owner pauses and admin hides. Both decisions require a reason, notify the owner and write an audit.

**Tables**: `PartsShopProfile`, `PartsProduct`, `PartsFitment`, `ProviderFile`, `PartInquiry(+Message)`, `PartsOrder`,
`PartsOrderItem`, `PartsOrderMessage`, `PartsOrderPayment`, `Notification`, `AuditLog`.

#### Online payment

Put your Lahza test secret key in `backend/.env` as `LAHZA_SECRET_KEY` and set `LAHZA_CURRENCY=ILS`. ILS is the default and matches the parts catalog. The backend takes the mode from the key prefix (`sk_test_` or `sk_live_`) and checks it against Lahza Verify. The hosted test API can omit the mode. For a server-created test order, the backend accepts that omission on a Verify response authenticated with its test key. An explicit mismatch always fails, and a live order requires an explicit live mode. A missing key hides card checkout. Use a fixed delivery fee for online delivery, including `0` for free delivery.

The app displays the saved total and opens Lahza’s hosted WebView. The callback and Lahza close URL both bring the app back to verify. The backend checks the exact reference, currency and amount in agorot, and then tells the shop about the order. Unpaid orders expire after 30 minutes. A paid rejection, shop cancellation or customer cancellation while Placed triggers a full refund.

If verification returns a different amount, currency, reference or mode, the shop cannot see the card order. MOTEXA records the discrepancy and requests a full refund if the transaction succeeded and the charge can be identified.

Parts admins can open **Parts orders → Refund pending**, review the last refund error, and confirm **Retry refund**. The order leaves this filter when Lahza confirms the full refund. The customer sees **Refund pending** or **Refunded**.

The Parts Admin action and the background worker both check Lahza by transaction reference before submitting a full refund with its currency. A listed refund blocks another submission, and MOTEXA continues checking it until settlement. An empty list permits submission when the refund has never been submitted or Lahza definitively rejected the previous request. A timeout or ambiguous response leaves the submission unconfirmed and eligible for status checks only. A durable database claim allows one submission at a time. MOTEXA audits who initiated the submission, its outcome and the sanitized provider message. [Lahza Refunds API](https://api-docs.lahza.io/api-endpoints/refunds)

MOTEXA waits at least five minutes between submissions and makes up to three automatic retries after the original rejection. If all three are rejected, the automatic retries stop and the item displays **Refund failed – needs action**. A Parts Admin can still confirm **Retry refund**, which applies the same provider check.

Expo Go intercepts the default `https://motexa.test/api/payments/lahza/callback` URL on the device. For a hosted backend, you can set `LAHZA_CALLBACK_URL` to your public HTTPS `/api/payments/lahza/callback` URL and register `/api/payments/lahza/webhook` in the Lahza dashboard. Local phone tests use Verify over the LAN and require internet access from the backend and phone.

| Test case | Test card | Expiry | CVV |
|---|---|---|---|
| Visa success | `4111 1111 1111 1111` | `03/30` | `004` |
| Mastercard success | `5424 0000 0000 0015` | `03/30` | `004` |
| Insufficient funds | `4000 0000 0000 9995` | `03/30` | `004` |
| Do not honour | `4000 0000 0000 9979` | `03/30` | `004` |
| Authentication failed | `4000 0000 0000 0002` | `03/30` | `004` |

Cards from [Lahza test payments](https://docs.lahza.io/payments/test-payments.md).

1. From `backend`, run `npx prisma migrate deploy`, `npx prisma generate`, then `npm run dev` with the test key configured.
2. On the same Wi‑Fi network, point `mobile/.env` at `http://<LAN-IP>:5000/api` using `EXPO_PUBLIC_API_URL`. From `mobile`, run `npx expo start -c --offline` and scan the QR code in Expo Go on Android.
3. Sign in as a customer. Add an in-stock part from an approved shop. At checkout choose **Pick up from shop → Pay online (card) → Continue to payment**. Check the amount, then tap **Continue to Lahza** and enter a success test card. Verify the app shows **Paid** and the shop sees **Paid online**.
4. Repeat with a decline card. Close the Lahza page if it stays open. Check **Payment not completed** and try **Try again**, **Pay cash instead** or **Cancel order**. Confirm the shop only sees the order when payment succeeds or you switch to cash. Repeat with **Delivery** at a shop with a fixed fee to check that the charge includes delivery.
5. As the shop owner, reject a paid test order with a reason. Check the customer’s badge and the parts admin’s **Refund pending** filter while Lahza processes the refund. If a test submission was definitively rejected, open the filter as Parts Admin, confirm **Retry refund**, and check for **Refunded** and one matching Lahza refund. An order left unpaid for 30 minutes should show **Cancelled** with **Payment not completed**.

---

## 5. 3D accessories ("View on my car")

The longest pipeline in the project (`services/accessory3d.ts`, ~850 lines). Supported accessory types for shops today, by product
category (`TYPES_FOR_CATEGORY`): **front / rear bumper** (Bumpers & body kits), **rear wing** (Wings & spoilers), **rims** (Wheels).
The schema knows more types (side skirts, lip, diffuser, roof rack, mirror covers…) but shops cannot request them yet.

### 5.1 Shop wizard
**Screen**: `app/provider/parts/accessory-3d/[productId].tsx` → `features/accessory3d/ShopWizard.tsx`, 5 steps:
1 what part, 2 which car (generations it fits; bumpers must be car-specific, never Universal; a rim on a Universal product is
"universal by size"), 3 photos of the loose part (2–4 guided photos) **or** the shop's own 3D file, 4 optional details (real size in
mm / inches, rim width / PCD / offset / finish, installed photos of the part on a car, notes), 5 review and submit.

**API** (`routes/accessory3d.routes.ts`): `GET/PUT/DELETE /parts/me/products/:productId/accessory-3d`, `POST …/photos/:kind`,
`POST …/model-file`, `POST …/submit`, `POST …/revise`. `submit` lists every problem at once (photos, fits, size sanity range, consent:
"I own these photos and allow MOTEXA to generate and show a 3D model") → `PENDING_REVIEW`.

### 5.2 Parts admin review and Meshy generation
**Screens**: `app/dept/accessory3d/index.tsx`, `[id].tsx` (`features/accessory3d/screens.tsx`, `FinalReview.tsx`).
1. **Approve photos** (`POST /admin/parts/accessory-3d/:id/approve`) → `APPROVED_FOR_GENERATION` (also approves installed photos for
   customers) — or reject with notes.
2. **Start** (`POST …/start` with `confirmPaid: true`) → `GENERATING`. This is the **only** action that can spend money. Real mode needs
   `MESHY_API_KEY`, paid generation not switched off, the admin's explicit confirmation, and the shop's **monthly credit cap**
   (`accessory3dMonthlyCredits`, default 5, set by the admin with `PUT /admin/parts/shops/:id/accessory-3d-credits`). Alternatively
   `use-shop-model` uses the shop's uploaded file instead of generating.
3. **The worker** (`startVehicle3DWorker`, every 5 s) moves the job through stages with a lease so two processes never run the same job:
   `GENERATING` (Meshy "multi-image to 3D" task, `services/meshy-client.ts`, model `meshy-7.1`, GLB output) → `DOWNLOADING` (only from
   `https://assets.meshy.ai`, size-capped) → `VALIDATING` (`readSafeGLB`, optimisation) → `CHECKING_FIT` (first preview) →
   `READY_FOR_FINAL_REVIEW`. In tests and dev "mock" mode a stand-in model is produced, and **mock output can never be published**.
4. **Six-view preview** (`POST …/preview`): the part is fitted on a car of a matching generation by the **real viewer code** run headless
   (`scripts/accessory-fit-check.mjs`, Playwright Chromium) and rendered from six angles.
5. **Publish** (`POST …/publish`) requires: a real (non-mock) model, a passed validation whose SHA-256 still matches the file,
   `visuallyVerified: true` **and** the exact `modelRevision` the admin looked at (a changed model must be checked again). The file is
   copied to `public/3d/accessories/acc-<hash>.glb` (content-addressed), the old candidates are deleted, the shop is notified, and
   auto-fitting starts in the background. `regenerate`, `unpublish`, `reactivate` exist too.

### 5.3 Part maps (so a bumper can replace the stock bumper)
**Screen**: `app/dept/accessory-zones/index.tsx`. **Service**: `services/car-part-map.ts`.
- Each car model is split into pieces (meshes → connected components) by the real viewer (`--views=segment`), then auto-labelled
  (`FRONT_BUMPER`, `REAR_BUMPER`, `SPOILER`, `SIDE_SKIRTS`, `MIRRORS`, `WHEELS`, `ROOF_RAILS`) as a **proposal** with a confidence.
- The Parts admin confirms the proposed map or corrects individual mesh pieces (`PUT /admin/parts/part-maps/:key`).
- The app receives a map only when it is confirmed **and** `modelSha256` equals the served file's hash. Otherwise bumpers on that car
  are refused (`PART_MAP_STALE`). Known limit: cars like the Mercedes W203 have the bumper merged into the body mesh
  (`docs/agents/KNOWN-ISSUES.md`).

**Removed features (Dec 2026).** Meshy car generation was removed because its car meshes lack named parts, which makes reliable part recognition difficult. Parts Admin uses licensed Sketchfab imports or reviewed GLB uploads for cars. Meshy still generates accessories from shop photos. The eight-point shape and bumper cut controls were removed because placing eight points was difficult to use. A customer can preview a part after auto-fit, the visibility check and admin approval. A failed or unavailable fit shows **Not available for this car** for that car. Existing car records and fit approvals are retained.

### 5.4 Auto-fit
**Service**: `services/accessory-autofit.ts`. After publishing, every fitting generation gets a fit computed **once** by the real viewer
(`fitAccessory` in `mobile/src/features/car3d/sceneHtml.ts`) and stored in `AccessoryAutoFit` with `carRevision`, `partRevision` and
the viewer's `fitVersion` for that type. It is recomputed only if one of those changes. The fit includes an automatic quality check
(clip / gap in millimetres). The Parts admin reviews fits per car or in bulk (`app/dept/accessory-fits/index.tsx`,
`features/accessory3d/BulkFits.tsx`): bulk approve only takes fits whose state is exactly "passed"; a manual correction (`adj`) must
pass the viewer's clearance check again.

**Bulk fits screen (one accessory on all its cars, built for 5,000 cars).** A virtualized list paged and filtered on the server
(`GET /admin/parts/accessory-3d/:id/fits?q&make&model&generationId&status&offset&limit`; status `correction` = needs correction or a
stored correction), one row per car (checkbox, brand / model / generation / years, state, ⋮ menu), "Select all" (rows on screen) and
"Select all matching the filter". A selection is sent as `{ generationIds ≤ 500 }` or `{ filter, exclude }`, never thousands of ids.
The rows are computed with batched reads (`modelsWithZones`, cached file hashes) and kept 10 s per process (`fitRows`); approve and job
creation always compute fresh.
- **Approve passed fits** (`POST …/fits/approve`, `dryRun` for the confirmation): only "passed" fits, each only if its stored fit is
  unchanged (same `updatedAt`, no correction) in one locked `UPDATE`; returns `{ approved, skipped: { reason: count } }`; one audit row
  per car + a summary row.
- **Run auto-fit** (`POST …/fits/jobs`, `GET …/fits/jobs/current`, `POST …/fits/jobs/:jobId/cancel`): a resumable background job
  (`AccessoryFitJob`, `services/accessory-fit-jobs.ts`, its own 3 s worker loop with a lease renewed per car; one queued / running job
  per accessory). Approved fits are skipped by default; "Also re-run approved fits" must send `confirmApprovedReset` = the exact number
  of approvals that will be reset (customers lose "View on my car" for those cars until re-approved). Each car is fitted like an explicit
  rerun. The screen shows a progress bar and "about N min left" (average time per fitted car × cars left) and keeps it after leaving.
  5 errors before any success stop the job (`FIT_CHECKER_UNAVAILABLE`).
- **3D only on demand**: tapping a row previews that one car (a sheet on phones, a side panel from 900 px), never several viewers.

### 5.5 FIT-QA (the quality report)
`backend/scripts/fit-qa.ts` + `fit-qa-report.ts` put every published accessory (and test-only "stand-in" boxes) on every active car
through the real viewer and write `docs/3d/FIT-QA.md`. Tiers: **GOOD** (visible clip ≤ 6 mm and gap ≤ 6 mm, or 0.5 % of the part size),
**PERFECT** (clip ≤ 2 mm, gap ≤ 3 mm), **REFUSED** (not shown, with the measured reason). The current report: the 3 real published parts
on the cars they fit are shown in 23 / 23 combinations. It is a developer report, read-only for the database; the same check runs inside
each auto-fit.

### 5.6 "View on my car" (customer)
**Screens**: the product page `app/customer/parts/[id].tsx` (`features/accessory3d/customer.tsx`) → `app/customer/car3d.tsx?product=…`.
- `GET /catalog/products/:productId/accessory-3d?generationId=…` (`forProduct`) and `…/accessory-3d/garage` (which of my garage cars
  can show it).
- A part is offered on the customer's car only if **all** hold (`fitEligibility`): the accessory is published, visually verified, not
  deactivated, not mock, its file exists; the product is visible and the shop approved; the car's generation has a published 3D model;
  for bumpers a confirmed, current part map (or cut); a stored, current auto-fit that did not fail; and **the Parts admin approved that
  fit**. Otherwise the app shows the reason (e.g. "This part doesn't fit your car").
- In the viewer: the stored fit + the admin's correction, "paint to match" (or the rim's finish), each kit part on / off.
- "Installed look": the shop's approved photos of the part on a car, with drag-to-spin when there are 12+ photos around the car.
- Customers can no longer save their own adjustment: `PUT …/adjust` answers `403 FIT_ADMIN_ONLY`.

**Tables**: `ProductAccessory3D`, `ProductAccessory3DFit`, `ProductAccessory3DPhoto`, `AccessoryAutoFit`, `CarPartMap`,
`AccessoryFitZone`, `Vehicle3DRevision`, `VehicleGeneration`.

**Open** (`docs/agents/KNOWN-ISSUES.md`, 2026-11-13): some demo parts were waiting for an admin to re-verify / approve fits; several fixes
were marked unverified because they need a paid Meshy run.

---

## 6. Tow

### 6.1 Request
**Screens**: `app/customer/(tabs)/tow.tsx` (companies, nearby free drivers, map), `tow/[id].tsx` (company), `tow/drivers.tsx`,
`towrequest/new.tsx` (`features/requests/TowRequestForm.tsx`), `towrequest/[id].tsx` (live status), `towrequest/chat.tsx`.

**Choose how** (`choiceMode`): **NEAREST** (the nearest free driver of any approved company), **COMPANY** (a company; it assigns), or
**DRIVER** (one free driver the customer picked).

**API**: `GET /catalog/tow/companies` (approved companies with at least one approved truck; distance from the customer, free drivers,
real ratings, available trucks), `GET /catalog/tow/drivers?lat&lng` (free drivers with their card and a rounded pin),
`POST /requests/tow` (`routes/tow-requests.routes.ts`).
- Required: pickup and destination addresses, a contact phone, car make + model, a problem type (won't start, accident, flat tyre,
  overheating, out of fuel, other); optional map points (inside the map box), notes, year.
- The company must be APPROVED and have an AVAILABLE, approved, not archived truck with **no expired document**
  (`services/truck-eligibility.ts`).
- **One active request per customer and company** (code check + the partial unique index).

### 6.2 Offers and routing (`services/tow-dispatch.ts`, `services/tow-offers.ts`)
- `routeNewRequest()` sets `offerExpiresAt = now + TOW_OFFER_MINUTES` (default 3). A request to a driver goes to that driver; a request
  to a company is auto-assigned when exactly one driver is free (unless the customer chose COMPANY), otherwise the owner assigns
  (`POST /tow/me/requests/:id/assign`).
- The **sweeper** (every 20 s): an unanswered NEAREST offer moves to the next nearest free driver not tried yet (`triedDriverIds`,
  possibly another company); when nobody is left — or for COMPANY / DRIVER requests — it ends as `CANCELLED` by `SYSTEM` with reason
  `TIMEOUT`. Everyone is notified and it is audited (actor null = MOTEXA).

### 6.3 Driver statuses and the job steps
- A driver (`TowDriver`) is added by the approved company owner: a new `TOW_DRIVER` login (invited by email to set a password through the
  recovery flow) or the owner himself ("I drive too"). Every driver starts `PENDING` until a **tow admin approves the licence photo**
  (`POST /admin/tow/drivers/:id/review`).
- Status is computed (`driverStatus`): `UNAPPROVED`, `OFFLINE` (the driver's own switch), `BUSY` (has an ACCEPTED / EN_ROUTE /
  IN_PROGRESS job), `NO_TRUCK` (no linked truck that may work), else `FREE`.
- The driver app (`app/driver/job/[id].tsx`, `routes/tow-drivers.routes.ts`): accept (atomically claims his truck: APPROVED + AVAILABLE
  → BUSY) or decline; then strictly in order: **On the way → Arrived → Loading → Towing → Delivered → Completed** (`STEP` table; nothing
  can be skipped or undone). Cancel needs a reason. Completing releases the truck (AVAILABLE again only if it may still work).
- Jobs without a driver are moved by the company (`PATCH /tow/me/requests/:id/accept` with a truck, `…/status`, `…/decline`,
  `…/cancel`); a job with a driver is moved only by that driver.
- The customer may cancel freely until the driver is on the way; while EN_ROUTE a reason is required; not once loading started.

### 6.4 Live location
- While a job is active **and the driver's job screen is open**, the phone sends its position (`POST /driver/jobs/:id/location`,
  foreground only, about every 10 s / 5 m; the server ignores pings closer than 5 s). Points are rounded to 5 decimals, stored in
  `TowDriver.lastLat/Lng` and a short trail (`TowJobTrail`, newest 300), and `distanceMeters` grows.
- The customer, the company owner (`app/provider/tow/live.tsx`) and tow admins follow the latest point recorded for the active job. It is marked stale after two minutes. Duty pings do not feed the customer's map.
- When the job ends (completed / cancelled / reassigned) the trail is **deleted** and the driver's last point cleared (`endTrail`);
  only the distance summary stays.
- Customers see a free driver at his truck's base (or the company base, or the city centre), rounded to ~110 m: never his on-duty point.
- **Approved duty-location exception**. Online, approved drivers and garage mechanics can share a duty point with their own company or garage and the responsible department admins. Duty points are marked stale after three minutes and hidden after five minutes or on going Offline. Customers only receive the job-specific points from their own active job.
- Tow on-duty pings use `POST /driver/me/location`. The company map reads `GET /tow/me/live` and Tow Admin reads `GET /admin/tow/online`. The dispatcher ranks available drivers using a fresh duty point or their base. On a pending request the ranking uses the same rounded pickup shown on the map.
- A pending tow displays pickup and destination rounded to 0.01° to the company and the assigned driver. Exact addresses, pins and the customer's phone and notes are shared during the active job. Staff history hides them. Customers' driver and truck cards omit plate numbers at every stage.
- **Expo Go tracks only in the foreground; background needs a development build.** Every location share above (job pings and on-duty
  pings) runs only while the app is open on the phone; in the background or with the screen off, the last point simply goes stale.

### 6.5 Chat, rating, report
`routes/tow-job-extras.routes.ts` supports customer and assigned-driver chat during active work. Finished conversations stay readable, and the company owner can read them from Dispatch. After completion the customer can rate once using `TowReview` or report a problem to Tow Admin.

### 6.6 Tow admin
`app/dept/tows/*`: active jobs, history with filters, job detail (trail while active, reports, review), cancel any open job with a reason,
driver licences, reports; companies and trucks: review, edit, add a truck, **archive / restore** a truck (never a hard delete).

Tow Admin can suspend or restore a company after previewing its pending and active work. A suspended company disappears from discovery and cannot receive requests or offers. Drivers cannot go Online and disappear immediately from the duty layer. Accepted jobs retain their normal completion path or can be cancelled by Tow Admin. Waiting requests either move to another eligible company or close with a bilingual notification. The owner sees the reason and receives a notification for each audited decision.

**Tables**: `TowCompanyProfile`, `Truck`, `TowDriver`, `TowRequest`, `TowJobTrail`, `TowRequestMessage`, `TowReview`, `TowReport`,
`ProviderFile`, `Notification`, `AuditLog`.

---

## 7. Mechanics

**Customer screens**: `app/customer/(tabs)/mechanics.tsx` (segmented Mechanics | Garages, `?seg=garages`), `mechanics/map.tsx`,
`mechanic/[id].tsx`, `garages/[id].tsx`, `mechanicrequest/new.tsx` (`features/mechanics/MechanicRequestForm.tsx`), `mechanicrequest/[id].tsx`.
**Mechanic screens**: `app/mechanic/index.tsx` (a garage mechanic gets `features/mechanics/GarageMechanicHome.tsx`), `requests/index.tsx`,
`requests/[id].tsx`.
**Garage owner screens**: `app/garage/*` (§7.1).

**Public mechanics** (`routes/catalog-mechanics.routes.ts`): `publicMechanic` = role MECHANIC, account ACTIVE, profile VERIFIED. List with
search, city, skill, sort by name or nearest. Shown: name, workshop name, city, skills, years; the detail adds the workshop address.
Approved mechanics of approved garages are listed too: **first name only**, with the garage as the workshop.
**Never**: phone, email, national id, documents, review / interview notes. Distance: from the garage's pin for a garage mechanic
(`distanceSource: "base"`), from the **city centre** for an independent mechanic (no workshop coordinates are stored: `"city"`).

**Requests** (`routes/mechanic-requests.routes.ts`):
- `POST /requests/mechanic`: `mechanicId` (an independent mechanic or an approved garage mechanic) **or** `garageId` (the owner assigns
  one of his mechanics, §7.1), `serviceMode` **ON_SITE** (the mechanic comes) or **WORKSHOP** (the customer goes), optional skill (one of
  the mechanic's / garage's), car make / model / year, problem (10–1000 chars), location text + pin, preferred time (free text), optional
  phone. **On site the pin is required** ("share your current location or set it on the map"; the form reads the position once by
  itself); for a workshop visit it is optional. Max 3 open requests with one mechanic or garage.
- State machine: on site `REQUESTED → ACCEPTED → EN_ROUTE (On the way) → ARRIVED → IN_PROGRESS → COMPLETED`; workshop visit (and older
  requests) `REQUESTED → ACCEPTED → IN_PROGRESS → COMPLETED`. The mechanic may decline (optional reason; a garage mechanic who declines
  gives the request back to his garage); the customer may cancel while REQUESTED / ACCEPTED. Each step is one conditional update + an audit row. A mechanic who is no longer public cannot answer.
- **Privacy** (`mechanicView`): before accepting, the mechanic sees the customer's **first name only**, the car, the problem, the nearest
  city to the pin and the pin **rounded to 0.01° (~1 km)**, marked approximate — no address, no phone. The exact address, pin and phone
  (if typed) are shown **only during the active job** (ACCEPTED … IN_PROGRESS), to the assigned mechanic and his garage owner; afterwards
  it goes back to approximate. The customer sees the mechanic's **live point only on his own request while he is on the way / arrived**
  (§7.2). The customer never sees the
  mechanic's phone or email. Tested in `backend/tests/mechanic-request-privacy.test.mjs`.
- There is **no chat, no price and no rating** for mechanic requests.

**Admin supervision** (`routes/mechanics-admin.routes.ts`, `app/dept/requests` → "Mechanic requests", `app/dept/mechanic-requests/[id].tsx`):
stats, active / history lists (search by customer, mechanic, workshop or city — never by address; the list never carries address or
phone), detail with **the same location rule as the mechanic** (every open is audited, `MECHANIC_REQUEST_ADMIN_VIEWED`), and cancel with
a required reason (audited, both sides notified and shown the reason).

### 7.1 Garages
A garage is the tow-company pattern for mechanics (`services/garage-staff.ts`, `routes/garages.routes.ts`).
- **Becoming one**: Work with MOTEXA kind `garage` (§2): services, hours or 24/7, description, pin, documents (commercial registration,
  owner ID, workshop photo); the **mechanics admin** reviews it (`/dept/review/garage/<id>`); approval makes the account `GARAGE_OWNER`.
- **Mechanics**: the approved owner adds each mechanic (`POST /garage/me/mechanics`: name, email, phone, skills, private ID photo,
  optional photo). Each one is a **new** `MECHANIC` login (an existing account is refused with a neutral message, so nobody is an
  independent and a garage mechanic at once) with a password the owner sets or, without one, an email invitation to set it; it is **PENDING until a mechanics admin approves his ID**
  (`/dept/garage-mechanics`, `POST /admin/garages/mechanics/:id/review`: approve / request changes / reject / suspend). A pending
  mechanic has no Online switch and is not shown to customers. Only an APPROVED owner adds, and only to his own garage (tested).
  The private ID photo opens for the owner, mechanics admins and the super admin only (`GET /files/private/:id`).
- **Status** per mechanic: UNAPPROVED, OFFLINE (his own switch), BUSY (an accepted … in-progress job), FREE.
- **Requests to the garage**: the owner sees the request with the mechanic's location rule (area only before assigning);
  `GET /garage/me/requests/:id` suggests **nearest available** (free mechanics with the request's skill, by distance from their fresh live
  point, else the garage pin). He assigns (`…/assign`, may reassign until the mechanic is on the way) or declines with a reason (`…/decline`).
- **Customers** (`GET /catalog/garages[/:id]`): approved garages with services, hours, the pin **rounded to 3 decimals (~100 m)** and their
  approved mechanics by first name; never a live point.
- **Owner app** `app/garage/*`: Home (free · busy · offline, requests to assign, active jobs), Requests, Mechanics (add / edit / resend
  invitation), Messages (the MOTEXA thread), Profile (garage info, live map, history, documents). Live map: `GET /garage/me/live`.

### 7.2 Mechanic location
- **During an on-site job** (EN_ROUTE / ARRIVED / IN_PROGRESS) the assigned mechanic's job screen sends his position about every 10 s
  (`POST /mechanic/requests/:id/location`; ignored closer than 5 s; refused for a workshop visit or outside the job). It is stored as the
  request's live point + a short path (`MechanicJobTrail`, newest 300). The app draws the road route from him to the customer.
- The **customer** sees that live point and the route on his status page **only while the mechanic is on the way / arrived** (marked
  stale after 3 minutes); otherwise the approximate area map.
- When the job ends (completed / declined / cancelled) the path and the live point are **deleted** (`endMechanicTrail`).
- **Garage mechanics on duty**. While Online and approved, `OnDutySharing` sends the latest point about every 60 seconds to `POST /mechanic/me/location`. Only the mechanic's garage owner and the mechanics department admins can see it, for up to five minutes. Independent mechanics share only during their active job.
- **Mechanics admin live map** (`/dept/mechanics-live`, `GET /admin/mechanics/live`): every online garage mechanic + every active mechanic
  job (with the mechanic's location rule).
- Expo Go tracks only in the foreground; background needs a development build (§6.4).
- Tested in `backend/tests/garages.test.mjs` (privacy, garage flow, pings, nearest, one-or-the-other, trail cleanup, private ID file).

**Tables**: `User`, `MechanicProfile`, `MechanicDocument`, `MechanicRequest`, `MechanicJobTrail`, `GarageProfile`, `GarageMechanic`,
`ProviderFile`, `Notification`, `AuditLog`.

---

## 8. Admins and the super admin

### 8.1 Creating an admin (invitation)
1. The super admin (`app/admin/admin-management.tsx`) sends `POST /admin-invitations` with full name, email and **one** permission
   (`routes/admin-invitations.routes.ts`). A 64-hex token is generated; only its SHA-256 is stored; it expires in 24 h. The email
   contains a link to `/api/auth/admin/open-invitation?token=…`.
2. That link opens a small HTML page (`services/activation-link.service.ts`, strict security headers) with a button to the app deep
   link `motexa://auth/admin-activation?token=…` (or an `exp://` link to Expo Go in development).
3. `app/auth/admin-activation.tsx`: `POST /auth/admin/verify-invitation` → `POST /auth/admin/request-otp` (emailed code, 60 s / 5 per
   hour) → `POST /auth/admin/verify-otp` (5 tries) → `POST /auth/admin/activate` with a strong password. Activation locks the invitation
   row (`SELECT … FOR UPDATE`), consumes the verified code once, creates the `ADMIN` with its permission and audits it.
4. The super admin can revoke a pending invitation and suspend / reactivate an admin (`PATCH /admin-invitations/:id/status`).

### 8.2 Department admins (`/dept`)
Every department admin works in the same area with the same five tabs (Home, Requests, Directory, Messages, Profile). What each tab
shows comes from one config per department (`mobile/src/features/department/departments.ts`). An admin with several permissions can
switch department (`DepartmentContext.tsx`).
- **Towing**: company / truck / driver review, tow jobs, reports, live map, edits and truck archive.
- **Spare parts**: shop review, product hiding (`PATCH /admin/parts/products/:id/visibility` with a reason), admin edits, orders
  (read only), and everything 3D: the vehicle catalog (brands, models, generations), Sketchfab / file imports, car models (configure,
  hide / show, delete with an impact preview), customer car requests, accessory review, zones, part maps, auto-fits, shop credits.
- **Mechanics**: applications (interview + decision), garage applications, garage mechanic ID review, request supervision and the live
  map of online garage mechanics and active jobs.
Admins **decide**; they do not silently edit provider data. Where an admin does edit (trucks, products, shop fields), the audit action
gets an `ADMIN_` prefix and `byAdmin: true`.

### 8.3 Super admin (`/admin`)
- Dashboard (`GET /admin-management/dashboard`): real counts of admins, mechanics, pending mechanics, active mechanic requests, pending
  invitations, tow companies and parts shops by status.
- Providers directory (`GET /admin-management/providers`, read only).
- Requests overview (`app/admin/(tabs)/requests.tsx`): what is waiting in every department, from the departments' own endpoints; a
  source that fails shows "—" (nothing estimated).
- Admin management (invite, revoke, suspend, reactivate) and "Departments": because every department guard also accepts
  `SUPER_ADMIN`, the super admin can open any department.
- There is one super admin, created by `src/seed/super-admin.ts`; there is no screen to create another.

**Tables**: `User`, `AdminPermission`, `AdminInvitation`, `AdminInvitationOtp`, `AuditLog`.
