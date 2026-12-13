# MOTEXA merge inventory: plugging in the Mechanics module

- **Author:** Claude Code. This is a read-only analysis. No project file changed.
- **Date:** 2026-12-11
- **Branch analysed:** `merge/prep-no-mechanics` at `f7b9091` ("Remove mechanics domain to prepare the merge")
- **Task log:** `docs/agents/logs/2026-12-11-merge-inventory-claude.md`

## 0. Read this first: facts that change the plan

1. **The best mechanics reference is `378352f`, not the tag.** `feature/mohannad-mobile` (local and `origin`) points to `378352f` "Security run 2", which is `f7b9091^`. That is the last full build with mechanics. The tag `backup/pre-merge-2026-12-10` points to `deee4ec`, one commit older. `deee4ec` does **not** have the Security run 2 changes to mechanics: idempotency on `POST /requests/mechanic` (`mechanic-requests.routes.ts`, +24 lines), the rate limits, and the `MechanicRequestForm.tsx`/`mechanicsService.ts` create-key wiring. Use `git show 378352f:<path>` as the reference. Use `git diff 378352f f7b9091` to see exactly what was removed.
2. **Diala's old branch exists, and its history is unrelated.** `feature/mechanics` / `origin/feature/mechanics` hold 4 commits by `dialabakeer`, the last on 2026-10-17. `git merge-base HEAD origin/feature/mechanics` returns nothing (exit 1), so the two histories share no commit. A git merge would be impossible anyway, so a transplant is the only option. That branch is 2 months old (mechanic profile, admin OTP). It is **not** her current code. In it, `User.id` is `String @id @default(uuid())`, `UserRole` has `MECHANIC`, it uses Expo `~57.0.26` and Prisma `^7.10.0`, and it already defines `20261014123106_add_mechanic_profile`. Her real code is "not available yet", so every statement about her code below is **UNSURE** until we see it.
3. **The database already holds the mechanics history.** All 67 migration folders stay, including the 10 that created mechanics tables. The tail `20261211120000_remove_mechanics` drops them. Any mechanics schema must come back as **a new migration after `20261211120000`**. Never revive or edit the old folders (AGENTS.md rule 4.3).
4. **`backend/src/prisma.ts` refuses `motexa_dev`.** It throws if `DATABASE_URL` names `motexa_dev`. This branch works on `motexa_prep`, and tests run on `motexa_test`, which is cloned from `motexa_prep`.
5. **The repo uses the word "garage" for two different things.** In this branch, "garage" means the customer's **saved cars** (My Garage: `CustomerGarageCar`, `backend/src/routes/garage.routes.ts`, `backend/src/services/garage.ts`, `/api/catalog/garage*`, receipt op `garage-car`, `mobile/src/app/customer/garage.tsx`, `components/garage/*` = the Garage UI kit, `theme/garage.ts`). The old repair-garage domain used `GarageProfile`, `garages.routes.ts`, `/garage/me/*`, `app/garage/*` and `GARAGE_OWNER`. Diala's code must not reuse the saved-car names. See §9.

---

## 1. Stack and versions

The versions below come from the `package.json` ranges. "Installed" means the actual `node_modules/<pkg>/package.json` version.

| Area | Package | Range | Installed |
|---|---|---|---|
| Runtime | Node | none (no `.nvmrc`, no `engines`) | v24.21.0 on this machine |
| Backend | express | `^5.0.0` | 5.2.1 |
| | prisma / @prisma/client / @prisma/adapter-pg | `^7.10.0` | 7.10.0 |
| | pg | `^8.23.1` | 8.23.1 |
| | typescript | `^5.0.0` | 5.9.3 |
| | tsx | `^4.23.15` | 4.23.15 |
| | jsonwebtoken | `^9.0.3` | 9.0.3 |
| | argon2 | `^0.45.1` | 0.45.1 |
| | cors | `^2.8.5` | |
| | dotenv | `^16.0.0` | |
| | nodemailer / resend | `^10.1.2` / `^6.33.0` | |
| | sharp | `^0.35.5` | |
| | @gltf-transform/*, meshoptimizer | `^4.5.1`, `^1.3.0` (3D only) | |
| Mobile | expo | `~57.0.26` | 57.0.26 |
| | expo-router | `~57.0.24` | 57.0.24 |
| | react-native | `0.86.3` | 0.86.3 |
| | react / react-dom | `19.2.3` | 19.2.3 |
| | typescript | `~6.0.3` | 6.0.3 |
| | react-native-maps | `1.27.2` | installed, but maps render with Leaflet/OSM in a WebView (`features/shared/maps.tsx`) |
| | react-native-webview | `13.16.1` | |
| | expo-secure-store | `~57.0.4` | tokens |
| | expo-location | `~57.0.21` | on-duty and pins |
| | expo-document-picker / expo-file-system / expo-image-picker | `~57.0.3` / `~57.0.7` / `~57.0.20` | documents and photos |
| | reanimated / worklets / gesture-handler / screens / safe-area | `4.5.1` / `0.10.1` / `~2.32.0` / `~4.26.0` / `~5.7.0` | |
| | eslint / eslint-config-expo | `^9.0.0` / `~57.0.2` | |

Backend specifics:
- ESM (`"type": "module"`). `tsconfig` targets ES2022 with `module: NodeNext`, so relative imports need the **`.js` suffix** (`./routes/x.routes.js`).
- The Prisma client is generated to `backend/src/generated/prisma` (`generator client { provider = "prisma-client" }`). Import it as `../generated/prisma/client.js`.
- `prisma.config.ts` reads `DATABASE_URL` and the migrations from `prisma/migrations`.
- Validation is hand-written. There is no Zod.

Env variable **names only**:
- `backend/.env` contains `DATABASE_URL`, `JWT_SECRET`, `PORT`, `ALLOW_DEV_SEED`, `SKETCHFAB_API_TOKEN`, `MESHY_API_KEY`, `OTP_HASH_SECRET`, `SKETCHFAB_ACCESS_TOKEN`, `LAHZA_SECRET_KEY` and `LAHZA_CURRENCY`.
- The code also reads `CORS_ALLOWED_ORIGINS`, `SMTP_HOST/PORT/USER/PASS`, `RESEND_API_KEY`, `RESEND_FROM_EMAIL`, `SUPER_ADMIN_EMAIL/NAME/PASSWORD`, `GEO_MIN/MAX_LAT/LNG`, `TOW_OFFER_MINUTES`, `ADMIN_ACTIVATION_URL`, `EXPO_GO_ACTIVATION_URL`, `EXPO_GO_BASE_URL`, `LAHZA_CALLBACK_URL`, `VEHICLE3D_*`, `MESHY_ALLOW_PAID_GENERATION`, `NODE_ENV`, `MOTEXA_TEST_RUN`, `TEST_DATABASE_URL` and `MOTEXA_PREP_ASSETS`.
- `mobile/.env` contains `EXPO_PUBLIC_API_URL`.
- The old mechanics code read `MECHANIC_DOCUMENT_DIR`, which `f7b9091` removed from `backend/scripts/test.mjs`.

---

## 2. Database conventions

| Topic | Convention (evidence) |
|---|---|
| ID type | `String @id @default(uuid())` on every model (`User`, `AuditLog`, providers…). Composite ids appear only on join/receipt tables: `CreateReceipt @@id([actorId, operation, key])`, `ProductAccessory3DFit @@id([userId, productId])`. `RateLimit.key` is a string id. |
| Model names | PascalCase singular (`TowCompanyProfile`, `TowRequest`, `TowJobTrail`, `ProviderFile`). The table name equals the model name, quoted in SQL (`"TowRequest"`). There is no `@@map`. |
| Field names | camelCase. FKs are `<thing>Id` (`customerId`, `companyId`, `towCompanyId`). Exact points are `lat/lng` pairs as `Float?` (`baseLat/baseLng`, `pickupLat/pickupLng`, `lastLat/lastLng/lastAt`). |
| Enums | PascalCase name, SCREAMING_SNAKE values (`TowRequestStatus { REQUESTED ACCEPTED EN_ROUTE IN_PROGRESS … }`). Provider review uses `ProviderVerificationStatus` (DRAFT/PENDING/NEEDS_CHANGES/APPROVED/REJECTED…). |
| Timestamps | `createdAt DateTime @default(now())` plus `updatedAt DateTime @updatedAt`. State timestamps are separate nullable columns (`acceptedAt`, `cancelledAt`, `reviewedAt`, `submittedAt`, `suspendedAt`). |
| Free-form lists | `String[] @default([])` (`serviceCities`, `truckTypes`, `flaggedFields`). |
| Soft delete / archive | There is no general soft delete. Archives are specific: `Truck.archivedAt` (truck taken out of service, restorable) and `deletedAt` at schema line ~1120 in the 3D area. Suspension uses `suspendedAt` + `suspensionReason` on provider profiles (`services/provider-suspension.ts`). Products are hidden through visibility, never hard-deleted. 3D has its own rule (AGENTS.md §4a: exists or deleted). |
| Audit rows | `AuditLog { id, actorId?, action, targetId?, details Json?, createdAt }`, indexed `[actorId, createdAt]`. Every state change writes one, inside the same `$transaction` (for example `promoteApplicant` writes `ROLE_PROMOTED`). Provider onboarding actions start with `PROVIDER_` (`services/provider-onboarding.ts: audit()`, `timeline()`). **Append-only**: never delete rows. Test cleanup adds one `TEST_DATA_REMOVED` row (AGENTS.md rule 10). |
| Ownership cascade | Child rows use `onDelete: Cascade` to their owner (`User`, profile). Optional authors use `SetNull` (`ProviderMessage.author`). |
| New additive migration | Create a hand-written folder `backend/prisma/migrations/<YYYYMMDDHHMMSS>_<snake_name>/migration.sql` that sorts **after** `20261211120000_remove_mechanics`, for example `20261212090000_mechanics_core`. Recent ones are hand-written SQL (`20261210160000_create_receipts`, `20261211120000_remove_mechanics` wraps everything in `BEGIN; … COMMIT;`). Then run `npx prisma validate`, then `npx prisma migrate deploy` against **`motexa_prep`** (never `migrate reset`, `db push` or `migrate dev` on shared databases), then `npx prisma generate`. Provider: `postgresql` (`migration_lock.toml`). |
| Enum changes | Adding a value is fine with `ALTER TYPE "UserRole" ADD VALUE 'MECHANIC'`. In PG, a new value cannot be **used** in the same transaction, so keep seeds out of that migration. Removing values needs the rename/recreate dance in `20261211120000_remove_mechanics`. |
| Seed order (9) | From `docs/agents/e2e-remove-mechanics/REPORT.md`, all in `backend/src/seed/`: 1 `vehicles.ts`, 2 `generations.ts`, 3 `super-admin.ts`, 4 `test-accounts.ts`, 5 `provider-onboarding-demo.ts`, 6 `tow-drivers-demo.ts`, 7 `demo-parts-shop.ts`, 8 `demo-rims.ts`, 9 `demo-e36-bumper.ts`. Seeds run with `npx tsx src/seed/<file>.ts`. Dev data is gated by `ALLOW_DEV_SEED`, and dev accounts are `*@motexa.test`. The 3D revision initialization ran between the shop seed and the accessory seeds (21 revisions). The removed mechanics seed was `src/seed/mechanics-demo.ts` (script `seed:mechanics`). |
| How `motexa_test` is built | `backend/scripts/test.mjs` (`npm test`) checks that `motexa_prep` has finished `20261211120000_remove_mechanics`. It refuses to run if anything is connected to `motexa_prep` ("Stop the prep API…"). It then runs `DROP DATABASE IF EXISTS motexa_test WITH (FORCE)` and `CREATE DATABASE motexa_test TEMPLATE motexa_prep`, followed by `TRUNCATE "RateLimit"`. It stages a copy of the repo in `.private/backend-suite-*`, with optional `MOTEXA_PREP_ASSETS` for `public`/`storage`, starts its own API on a free port, and runs `node --test --test-concurrency=1 tests/*.test.ts tests/*.test.mjs`. The test database name must match `^[a-z0-9_]+_test$`. **Merge impact:** the readiness check names the remove-mechanics migration. It still holds after a later mechanics migration, but `motexa_prep` must be migrated and seeded **before** `npm test`, or the new tables are missing from the template. |

---

## 3. Auth and users

**User model** (`backend/prisma/schema.prisma` lines 32–75): `id uuid`, `fullName`, `email @unique`, `sessionVersion Int @default(0)`, `passwordHash` (argon2id), `role UserRole`, `status AccountStatus @default(PENDING)`, `emailVerifiedAt?`, `phone?`, timestamps, plus back-relations per domain and `@@index([role, status])`. **One role per account.**

**Roles** (`enum UserRole`): `SUPER_ADMIN`, `ADMIN`, `CUSTOMER`, `PARTS_PROVIDER`, `TOW_PROVIDER`, `TOW_DRIVER`. The values `MECHANIC` and `GARAGE_OWNER` were removed by `20261211120000`. `AccountStatus` is `ACTIVE | PENDING | SUSPENDED | REJECTED`.

**Flows** (`backend/src/routes/auth.routes.ts`, mounted `/api/auth`, body limit 4 kb):
- Customer signup: `POST /register` reads only fullName, email, phone and password, and always creates `CUSTOMER` + `PENDING`. A 6-digit email OTP is HMAC-hashed with `OTP_HASH_SECRET`; it lasts 5 min, allows 5 tries, needs 60 s between sends and allows at most 5 per hour (`services/otp.service.ts`). `POST /verify-email` activates the account.
- `POST /login` uses argon2 verify with a dummy hash against timing leaks and the `admitLogin` DB-backed limiter. It returns `{ accessToken, refreshToken, user{ id, fullName, email, role, status, adminPermissions[] } }`. Unverified accounts get 403 `EMAIL_NOT_VERIFIED`.
- `POST /refresh` and `POST /logout`: the refresh token is random, only its SHA-256 is stored (`RefreshToken`), it rotates on each use, and reusing one revokes its family (`services/auth-session.service.ts`).
- `GET /me` returns the user + `adminPermissions` + `applications: applicationsOf(user.id)` (Work with MOTEXA status).
- Admin onboarding: invitation (`/api/admin-invitations`, super admin), then `/api/auth/admin/verify-invitation`, `/activate`, `/request-otp`, `/verify-otp` (`admin-otp.routes.ts`).
- Password reset: `/api/auth/password-reset/*`.

**Tokens:** JWT HS256, 15 min, `sub = user.id`, payload `{ role, sessionVersion }` (`signAccessToken`). Refresh tokens last 30 days. Raising `sessionVersion` ends every session (used on role promotion).

**Auth middleware** (`backend/src/middleware/auth.middleware.ts`):
- `requireAuth` checks the Bearer JWT, loads `{id, role, status, sessionVersion}`, requires `ACTIVE` and the current session, and sets `res.locals.authUser`.
- `requireSuperAdmin`.
- `requireTowAdmin` / `requirePartsAdmin` are async: they pass `SUPER_ADMIN`, or `ADMIN` with an `AdminPermission` row `MANAGE_TOWING` / `MANAGE_SPARE_PARTS`.
- `requireTowProvider`, `requirePartsProvider`, `requireCustomer` and `requireTowDriver` are role checks.
- Approval gates live in `services/provider-onboarding.ts`: `requireApprovedProvider` blocks suspended providers, and `requireVerifiedProvider` lets a suspended provider finish accepted work.

**How a route requires a role or permission:** chain them, for example `router.get(path, requireAuth, requireTowAdmin, handler)`. Routers often build arrays like `const admin = [requireAuth, requireTowAdmin]`, then `...admin`.

**MANAGE_MECHANICS and the admin permission system:**
- Permissions are **strings**, not an enum: `AdminPermission { adminId, permission String, @@unique([adminId, permission]) }` and `AdminInvitation.permission String`. Migration `20261010150004_single_admin_permission` points to one permission per invitation.
- `MANAGE_MECHANICS` is **still reserved**:
  - It is in the invitation allowlist at `backend/src/routes/admin-invitations.routes.ts:43`.
  - It has the email label `"Administration"` at `backend/src/services/email.service.ts:83` (it was "Mechanics Management" before `f7b9091`).
- The removed guard `requireMechanicsAdmin` was a copy of `requireTowAdmin` with `"MANAGE_MECHANICS"` and the message "Mechanics administration access required." (see `git show 378352f:backend/src/middleware/auth.middleware.ts`).
- On mobile, an `ADMIN` with only `MANAGE_MECHANICS` gets **no landing**, because `landingFor` returns null (`mobile/src/core/session/landing.ts`). `AdminManagement.tsx` shows "No active department" for that admin.

---

## 4. Backend plug points

| Plug point | How it works now | File |
|---|---|---|
| Route registration | `app.use("/api", router)` in `backend/src/server.ts`. **Order matters.** Routers that parse their own (base64/upload) bodies are mounted **before** the global `express.json({ limit: "8mb" })`. `/api/auth` and `/api/admin-invitations` get `express.json({limit:"4kb"})`. `applyRoutes` and `/api/admin-management` come after the 8 mb parser. Old mechanics mounts: `/api/catalog` ← catalogMechanicRoutes, `/api` ← mechanicRequestRoutes, mechanicsAdminRoutes, garageRoutes (before the parser), `/api/admin/providers/garage` ← `garageReviewRouter`, and `/api/mechanics` ← mechanicsRoutes (**after** the 8 mb parser). The 4xx/5xx error handler and `app.listen` are last. Background workers start at the end (`startOfferSweeper`, `startPaymentSweeper`, `startVehicle3DWorker`). | `server.ts` |
| Removed-feature 410 | `featureRemoved` returns `410 { code: "FEATURE_REMOVED" }`. It is currently unused and could serve old mechanics URLs during the transition. | `backend/src/routes/feature-removed.ts` |
| Error codes | One table `ERROR_CODES: [code, messagePrefix][]`. `errorBody(message)` adds `errorCode` when the message starts with a known prefix. The mobile table `mobile/src/core/session/errorText.ts` must have **the same codes** in EN+AR: `mobile/tests/error-codes-parity.test.mjs` and `backend/tests/error-codes.test.ts` enforce it, and the backend test checks each prefix still exists in the source. Removed: `MECHANIC_NOT_FOUND`, `MECHANIC_PROFILE_NOT_FOUND`, `MECHANIC_NOT_ACTIVE`. | `backend/src/services/error-codes.ts` |
| Idempotency receipts | `createOnce(tx, actorId, operation, key, input, create)` inserts into `CreateReceipt` with `ON CONFLICT DO NOTHING`. A replay with the same fingerprint returns the same id. A different body returns 409 `IDEMPOTENCY_CONFLICT`. `readCreateKey(req.get("Idempotency-Key"))` validates `^[A-Za-z0-9._~-]{1,128}$`. The `Operation` union is now `"parts-order" | "tow-request" | "part-inquiry" | "garage-car"`, and `"mechanic-request"` was removed. **Re-add** it, keeping in mind that `"garage-car"` means saved cars. Mobile: `createSubmissionKey()` in `mobile/src/core/config/createKey.ts`, passed as the 4th argument of `api(method, path, body, createKey)`. | `backend/src/services/create-receipt.ts` |
| Rate limits | `limits.create(40/min/actor)`, `cancel(30)`, `moderation(20)`, `chat(60)`, `dispatch(60)`, `apply(12)`, `upload(30)`, `authToken`, `authOtp`, `payment*`. These are DB-backed (`RateLimit` table, `createLimiter`). The 429 body is `{errorCode:"RATE_LIMITED"}` + `Retry-After`. Use them after `requireAuth` (actor-keyed). | `backend/src/middleware/rate-limit.ts` |
| Notifications | `notify(userIds, [titleEn,titleAr], [bodyEn,bodyAr], tx?)` stores text as `"English||العربية"` in `Notification` (no type, no FK to a job). `adminIds(kind)` returns active admins with `PERMISSION_OF[kind]` + every SUPER_ADMIN. Inbox API: `GET /api/notifications` and `POST /api/notifications/read-all` (`notificationsRouter` in `provider-onboarding.routes.ts`). | `backend/src/services/provider-onboarding.ts:256-272` |
| Uploads / files | Base64 JSON uploads: `parseUpload`, `parsePhotoUpload` (sharp re-encode and EXIF strip), `sniffImage`, `storeFile` and `removeStoredFile` write to `backend/storage/provider-files`. `MAX_FILE_BYTES` is 5 MB. `ProviderFile` (purpose enum, `PUBLIC`/`PRIVATE`, one owner FK column per business) is the only way to reach bytes. Purpose groups are `TOW_PURPOSES` and `PARTS_PURPOSES`; the removed group was `GARAGE_PURPOSES`. Serving: `GET /api/files/public/:id` and `GET /api/files/private/:id` (requireAuth; owner, SUPER_ADMIN or the matching dept admin). | `backend/src/uploads/providerFiles.ts`, `backend/src/routes/files.routes.ts` |
| Provider ↔ admin threads | `ProviderMessage` (one thread per application; owner FK `towCompanyId`/`partsShopId`; removed: `garageId`), plus `postMessage`, `loadThread` and `threadWhere` with `OWNER_KEY[kind]`. Endpoints are `/api/provider/messages` (provider) and `/api/admin/providers/<kind>/applications/:id/messages` (admin, from `createProviderReviewRouter(kind)`). | `provider-onboarding.ts`, `provider-review.routes.ts` |
| Job chats | The tow job chat is `TowRequestMessage`, through `tow-job-extras.routes.ts`. It is writable only while `ACTIVE_CHAT = ["ACCEPTED","EN_ROUTE","IN_PROGRESS"]`; otherwise 409 `CHAT_CLOSED`. Parts order chat is `PartsOrderMessage` (`ORDER_FINISHED`). The mechanics job chat: UNSURE whether `378352f` had one (the deleted routes list has none; garages used `ProviderMessage`). | |
| Presence / on-duty | `services/presence.ts` (`dutyPoint`, `tooSoon` 30 s, `presenceOf` stale after 3 min and hidden after 5 min, `nearestFirst`). It is generic: it works on any row with `offline/lastLat/lastLng/lastAt`. Only the latest point is stored. The path is stored only during an active job (`TowJobTrail`; the old `MechanicJobTrail`) and deleted when the job ends. | `backend/src/services/presence.ts` |
| Maps / locations | `geo.ts`: `GEO_BOX`/`inBox` (env overridable), `CITY_CENTRES`, `cityCentre`, `haversineKm`, `round3`, `readPair`. Cities are in `cities.ts` (`SERVICE_CITIES`, `canonicalCity`). Mobile mirrors are `core/constants/cities.ts` and `geo.ts`. | `backend/src/geo.ts`, `backend/src/cities.ts` |
| Provider onboarding / applications | Work with MOTEXA: `POST /api/apply/:kind` (`apply.routes.ts`) is open to customers only, needs `acknowledgeProviderAccount` + `acceptTerms`, and creates a DRAFT profile on their own account with an `APPLICATION_STARTED` audit. `services/applications.ts` defines `APPLY_KINDS`, `ROLE_FOR`, `applicationsOf` (feeds `/auth/me`), `activeCustomerWork`, `approvalBlocked` and `promoteApplicant` (CUSTOMER → provider role + `sessionVersion++` + `ROLE_PROMOTED`). Wizard: `/api/provider/onboarding*` (`provider-onboarding.routes.ts`), shared rules in `services/provider-onboarding.ts` (`Kind`, `ROLE_OF`, `PERMISSION_OF`, `PURPOSE_OF`, `OWNER_KEY`, `tableOf`, `COMPANY_DOC_KINDS`, `loadApp`, `shapeInfo`, `checklist`, `missingForSubmit`, `checkApprovedProvider`). Review: `createProviderReviewRouter(kind)` in `provider-review.routes.ts`, mounted per kind. | |
| Admin dashboard / providers | `GET /api/admin-management/dashboard` and `/providers` (`admin.routes.ts`) are super admin only. They used to count mechanics, pending mechanics, active mechanic requests and the `MECHANIC`/`GARAGE_OWNER` roles. | `backend/src/routes/admin.routes.ts` |
| Startup checks | `startupSecurity()`: `JWT_SECRET` ≥ 32 chars, `OTP_HASH_SECRET` = 64 hex, Lahza config valid if a key is set, and `CORS_ALLOWED_ORIGINS` strictly parsed. Headers: CSP `default-src 'none'`, no-referrer, nosniff, DENY, HSTS in prod, `x-powered-by` off, `trust proxy` false. `prisma.ts` refuses `motexa_dev`, and in test mode demands `*_test` + `MOTEXA_TEST_RUN=1`. | `backend/src/services/startup-security.ts`, `backend/src/prisma.ts` |
| Provider suspension | `openForBusiness`, `changeSuspension(kind, …)` and `lockProvider` handle only `"TOW_COMPANY" | "PARTS_SHOP"`. Mechanics or garages would need a new kind. | `backend/src/services/provider-suspension.ts` |
| Vehicle references | `vehicle-taxonomy.ts` `snapshotReferences` and `vehicle3d-management.ts` impact counts used to read `mechanicRequest` car make/model (the `serviceHistory` count). They should be re-added if mechanic requests store car make/model. | |

---

## 5. Privacy and security rules a new module must follow

| Rule | Enforced today in | What mechanics must do |
|---|---|---|
| Customers never see provider phone, email, plates, licences or documents | `catalog.routes.ts:24-25` (explicit field lists; "Never returned … truck plates"), `:545`; `tow-cards.ts:2`; `tow-requests.routes.ts:35-36`; `tow-drivers.routes.ts:45` | Public mechanic/garage cards use explicit `select`s with no phone, email, licence or nationalId. The old `mechanic-requests.routes.ts` selected `mechanic: { id, fullName, mechanicProfile{workshopName, city}, garageMechanic{id} } // never phone/email`. |
| Provider base location is rounded for customers | `geo.ts round3` (3 decimals) in `catalog.routes.ts:289,324,489,562` | Garage/mechanic `baseLat/baseLng` go out as `round3`. |
| Approximate location before acceptance | `tow-privacy.ts towPointForStaff` (REQUESTED → rounded to 0.01°, `approximate: true`; active → exact; finished → null). `towLocationForStaff` hides address, phone and notes unless active. Parts: `parts-orders.routes.ts:104` `approximate: true` | The old mechanics did the same: before ACCEPTED and after the job, staff got the first name, car, problem, nearest city and a 0.01° pin; during ACCEPTED..IN_PROGRESS they got the exact address, pin and the phone the customer typed (`378352f:backend/src/routes/mechanic-requests.routes.ts` lines 28-35, 136-153). |
| History masked: first name only outside the active job | `tow-requests.routes.ts:163` (`customerName: isActiveTow ? full : first`); `tow-drivers.routes.ts:61,80,226`; `parts-orders.routes.ts:20,35,111,118,133` | Use a `firstName()` helper in provider and admin views of finished or pending jobs. |
| Read-only finished chats | `tow-job-extras.routes.ts:18,53` (`ACTIVE_CHAT`, 409 `CHAT_CLOSED`); parts `ORDER_FINISHED` (`parts-orders.routes.ts:158`); mobile `ThreadPage` has a `closed` note (`components/manage/Thread.tsx`) | Reject writes outside active statuses and reuse the `CHAT_CLOSED` code. |
| Live point only to the job's own customer, during the job; trail deleted when the job ends | `tow-privacy.ts towJobPoint`; `presence.ts` header comment; `TowJobTrail` | Mirror this with a `MechanicJobTrail` (it existed before) and clear `liveLat/liveLng` when the job ends. |
| Private documents: owner + matching department admin + super admin | `files.routes.ts:42-60` (permission chosen by the owner FK or the purpose group) | Add a mechanics purpose group and owner FK to the permission switch (`MANAGE_MECHANICS`). |
| storageKey never public | schema comment above `ProviderFile`; `filePath()` | Same. |
| Every state change is atomic + audited | Conditional `updateMany` claims + `auditLog.create` in the same tx (for example `provider-suspension.ts`, the tow dispatch) | The old mechanics state machine was "one atomic conditional update + an AuditLog row + notifications". |
| Idempotent creates | `createOnce` (§4) | `POST /requests/mechanic` must use `limits.create` + `readCreateKey` + `createOnce(tx, me.id, "mechanic-request", key, body, …)` (as in `378352f`). |
| Role change only by department approval | `applications.ts promoteApplicant` | A mechanic or garage applicant stays CUSTOMER until a `MANAGE_MECHANICS` admin approves. |
| Rate limits on create/cancel/chat/upload/apply | `rate-limit.ts` | Same limits on the mechanics routes. |
| No fake data on screen | AGENTS.md rule 5 | No fake ratings, ETAs or counts. The demo is only in a seed gated by `ALLOW_DEV_SEED`. |
| Phone format | `apply.routes.ts PHONE`, `auth.routes.ts phoneOk` | Reuse them. Do not invent new regexes. |

---

## 6. Mobile plug points

| Area | Where / how |
|---|---|
| Folder structure | Expo Router routes are in `mobile/src/app` (each file is a screen, `_layout.tsx` is a navigator). Non-route code lives in `src/features/<domain>`, `src/components`, `src/core`, `src/theme` and `src/i18n`. Existing role trees: `app/customer`, `app/provider/{tow,parts,onboarding}`, `app/driver`, `app/dept` (department admins), `app/admin` (super admin), `app/auth`, `app/work-with-motexa.tsx`. **Leftover empty directories:** `src/app/garage`, `src/app/mechanic`, `src/features/mechanics` and `src/features/garage` still exist on disk with no tracked files. Delete them, or let the transplant fill them. |
| Session / landing per role | `core/session/session.tsx`: `SessionUser` (role, `adminPermissions`, `applications?: {kind:"TOW"|"PARTS"}`), UX helpers `isTowProvider`, `isPartsProvider`, `isTowDriver`, `isApplicant`, `canManageParts`, `canManageTow`. The removed helpers were `isGarageOwner` and `canManageMechanics`. `core/session/landing.ts landingFor(role, perms)` used to send `MECHANIC` to `/mechanic` and `GARAGE_OWNER` to `/garage`; an `ADMIN` now lands in `/dept` only with TOW/PARTS permissions. Tested by `mobile/tests/landing.test.mjs`. `features/shared/session` is imported by `app/provider/onboarding/_layout.tsx`. `components/layout/RoleGate.tsx` provides `allow={(u)=>…}`. |
| Department registry | `features/department/departments.ts`: `DeptKey`, `ReviewKind`, `Dept` (en/ar, hero, photo index, endpoints, stats, loadStats, provider kind, `requests: {mode:"applications"|"screen"}`, directory, review kinds, shortcuts), plus `DEPARTMENTS` and `DEPT_ORDER`. Add a department here and it appears in every `/dept` screen. The removed `mechanics: Dept` (photo 1, hero `assets/images/motexa-workspace-garage.png`, `requests.mode:"screen"`, stats from `GET /mechanics/admin` + `/admin/mechanics/stats`) is in `378352f`. Screen dispatch: `features/department/screens.tsx` (Home, Requests and Directory per `active.key`). Switcher: `DepartmentContext.tsx`. Hero: `adminHero.tsx` (`dept: "tow"|"parts"`). Applications/threads: `applications.tsx` (`DeptThread`, review dispatch) and `applicationReview.tsx` (`KIND_LABEL`, flaggable fields per kind). |
| Dynamic dept routes | `app/dept/review/[kind]/[id].tsx` whitelists `company|truck|shop` and redirects anything else to `/dept`. `app/dept/thread/[kind]/[id].tsx` whitelists `TOW|PARTS`. Add `mechanic`/`garage` and `GARAGE` back here. |
| Crumbs | `core/nav/crumbs.ts`: `LABELS` (path → [en, ar]), `OVERRIDES` (regex → logical parent) and `areaRoot(path)` (area root crumbs). The removed entries were `/garage/*` labels, `/mechanic/requests`, the `/dept/mechanic-requests/`, `/dept/garage-mechanics`, `/dept/mechanics-live`, `/garage/motexa|info|live` overrides, and the `areaRoot` entries for `/mechanic` and `/garage`. Rule (`docs/guide/10-ui-system.md`): every new sub-page path needs a label or an override. |
| Tabs | Customer: `app/customer/(tabs)/_layout.tsx` (`GarageTabBar` items Home/Parts/Tow/Profile; the removed item was `{ name: "mechanics", icon: "construct-outline" }` together with the file `(tabs)/mechanics.tsx`). Provider tabs live under `app/provider/<kind>/(tabs)/_layout.tsx`, dept tabs under `app/dept/(tabs)/_layout.tsx`, admin tabs under `app/admin/(tabs)/_layout.tsx`. |
| API client | `core/config/api.ts`: `api<T>(method, path, body?, createKey?)` adds the Bearer token, refreshes once on 401, uses XHR with upload progress for bodies over 120 kB, and throws an `Error` with `status`, `data`, `errorCode` and a localized message (`errorTextFor`). Also `apiUrl()`, `privateImageSource(path)` (bearer image for private docs) and `uploadProgress`. Tokens: `components/SessionStore` (SecureStore / web session storage). |
| i18n | Two systems: (1) `useL()` (`core/hooks/useL.ts`) returns `{ t(en, ar), isArabic, row, align }`. (2) `m.t(en, ar)` from `useFormTheme()` in `features/provider/formTheme.tsx` (the onboarding forms). `i18n/LanguageContext.tsx` holds the language and `i18n/translations.ts` the shared strings. RTL is per component (`row-reverse`, `textAlign`). Error codes are in `core/session/errorText.ts`. |
| UI system / theme | Provider and admin pages must use `components/manage/*` (`Page`, `ManagePage`, `ManageRow`, `Thread`, `Form`) and the Garage kit (`components/garage/*`, `theme/garage.ts`). This is enforced by `mobile/tests/ui-system.test.mjs`, which **forbids** `components/ui/*`, `components/blueprint/*`, `theme/useTheme`, **`MechanicUI`**, **`MechanicPage`**, `DeptPage`, `GaragePage`, `ProviderLayout`… on pages reachable from `app/dept`, `app/admin`, `app/provider` and `app/driver` (`docs/guide/10-ui-system.md`). The customer side keeps the Garage look (`GaragePage`, `GarageHero`). Theme tokens are in `theme/tokens.ts` (dark and light, bronze accent) and `theme/photos.ts` (photo keys; `service.mechanics` was removed). **Note:** root `CLAUDE.md` describes a UI-freedom exploration on `ui/explore`. That is a different branch from this merge branch. |
| Shared components | Maps: `features/shared/maps.tsx` / `maps.web.tsx` (Leaflet in a WebView; pin kinds were `"tow"|"mech"|"hq"|"shop"|"car"`, now without `"mech"`), `ServiceMapScreen.tsx` (modes `tow|parts|all`, previously also `mechanic`; `PLACE_COLOR` / `PLACE_ICON` / `HOME`; layers), `RequestRouteMap.tsx` (the `kind` prop was removed, the pin is hard-coded to `"tow"`), `serviceDestination.ts` (`PublicWorkshopLocation` removed) and `onDuty.tsx`. Document picker: `features/provider/documentPicker.ts` `pickProviderDocument(kind)` (extracted from the old `features/mechanics/documents.tsx`; tested by `mobile/tests/document-picker.test.mjs`). Threads: `components/manage/Thread.tsx` (`ThreadPage`, `ThreadRow`), `features/provider/Chat.tsx` (`ChatScreen`) and `features/requests/garageBits.tsx` (`GarageThread`, tones; `mechTone`, `SkillChips` and `InitialBubble` were removed). |
| Customer Home tiles | `app/customer/(tabs)/index.tsx`: `ServiceCard` tiles with `useLoad` counts and `Promise.allSettled` reload. The removed tile was `photo="service.mechanics"`, "N verified", linking to `/customer/mechanics`. |
| Active request card | `features/requests/activeRequest.tsx` `useActiveRequest()` merges tows and answered questions. The removed mechanic branch had stage labels Requested / Accepted / On the way·Arrived·In progress / Completed. |
| My requests | `app/customer/requests.tsx` merges orders, questions and tows into Active/Past. The removed mechanic entries linked to `/customer/mechanicrequest/:id`, with active statuses `REQUESTED…IN_PROGRESS`. |
| Super Admin dashboard | `features/admin/superAdmin.tsx`: the `Dashboard` type, `ITEMS` (a mechanics item to `/dept/requests?seg=apps`), KPI tiles (mechanics, active mechanic requests), the `ProvidersPage` filter `MECHANIC`, and the `ROLE`, `VERIFY` and `PERMISSION` label maps. `features/admin/AdminManagement.tsx`: the `Dept` union, `DEPTS` (invite choice) and `isDept`. `app/auth/admin-activation.tsx` holds the permission labels. |
| Work with MOTEXA | `app/work-with-motexa.tsx`: the `KINDS` list (the removed `MECHANIC` and `GARAGE` entries), `WIZARD` (it was a per-kind map with `MECHANIC: "/mechanic"`), and business fields (the mechanic kind needed none). `features/work/ProviderAccountNote.tsx` holds `workKindLabel` / `applicationStatus`. |
| Provider onboarding | `features/provider/Onboarding.tsx` (Info, Documents, Review and Status steps; garage branches removed: services chips from `MECHANIC_SKILLS`, open 24/7, working hours, `WORKSHOP_PHOTO`), `features/provider/api.ts` (`Kind`, `base(k)` → `/admin/providers/<kind>`), `features/provider/labels.ts` (DOC/FIELD labels; `WORKSHOP_PHOTO`, `GARAGE_DOCUMENT` and `services` were removed) and `app/provider/onboarding/_layout.tsx` (RoleGate allow list). |

---

## 7. THE MECHANICS SOCKET LIST (from `f7b9091`)

Every row is a place where mechanics was connected. "Was" refers to `378352f`. Re-read it with `git show 378352f:<path>`.

### 7a. Database

| # | File | What was there | Re-add / adapt |
|---|---|---|---|
| D1 | `backend/prisma/schema.prisma` `enum UserRole` | `MECHANIC` and `GARAGE_OWNER` | New migration: `ALTER TYPE "UserRole" ADD VALUE 'MECHANIC'` (and `'GARAGE_OWNER'` if garages come back). Use her role names only if she agrees to them (§10). |
| D2 | `schema.prisma` `User` relations | `mechanicProfile`, `garageProfile`, `garageMechanic`, `mechanicEmailChecks`, `mechanicApplication`, `mechanicRequestsSent @relation("MechanicRequestCustomer")`, `mechanicRequestsReceived @relation("MechanicRequestMechanic")` | Re-add the back-relations for whatever models her module uses. |
| D3 | Models | `MechanicProfile`, `MechanicApplication`, `MechanicSkillApplication`, `MechanicApplicationDocument`, `MechanicEmailCheck`, `MechanicDocument`, `MechanicRequest`, `MechanicJobTrail`, `GarageProfile`, `GarageMechanic` (full field list in the `f7b9091` diff of `schema.prisma`) | Recreate them as a **new** migration, preferably from her schema mapped to our conventions (uuid ids, `createdAt`/`updatedAt`, `ProviderVerificationStatus` for business review). `MechanicApplicationDocument`/`MechanicDocument` stored bytes outside `ProviderFile` (`storageKey`, `MECHANIC_DOCUMENT_DIR`). Consider moving them to `ProviderFile`. |
| D4 | Enums | `MechanicVerificationStatus`, `ReviewItemStatus`, `MechanicReviewStatus`, `PreReviewObservation`, `MechanicDocumentKind`, `MechanicRequestStatus`, `MechanicServiceMode`, `GarageMechanicApproval` | Create only those her code needs. |
| D5 | `ProviderFile` | `garageId` + `garage` relation + `@@index([garageId])`; `garageMechanicId` + relation | Re-add the owner FK columns (one per business kind). |
| D6 | `enum ProviderFilePurpose` | `GARAGE_DOCUMENT`, `GARAGE_MECHANIC_PHOTO`, `GARAGE_MECHANIC_ID` | `ALTER TYPE … ADD VALUE`. |
| D7 | `ProviderMessage` | `garageId` + relation + `@@index([garageId, createdAt])` | Re-add it if garage applications use the shared thread. |
| D8 | `CreateReceipt` rows | Operation `'mechanic-request'` (deleted by the migration) | No schema change. The operation is text. |
| D9 | Migration | `20261211120000_remove_mechanics` (drops the above) | **Do not edit it.** Add `20261212…_mechanics_*` after it. |
| D10 | Seeds | `backend/src/seed/mechanics-demo.ts`, `package.json` script `seed:mechanics`; `test-accounts.ts` personas `mechanic@motexa.test` (ACTIVE), `mechanic.pending@motexa.test` (PENDING), `admin.mechanics@motexa.test` (`MANAGE_MECHANICS`); `admin.multi` used to hold `["MANAGE_MECHANICS","MANAGE_TOWING"]` and now holds `["MANAGE_SPARE_PARTS","MANAGE_TOWING"]` | Re-add the personas. Add a mechanics seed as the **10th** seed after `test-accounts.ts`/`provider-onboarding-demo.ts`, and update the seed order in docs and REPORT. |
| D11 | `services/vehicle-taxonomy.ts` `snapshotReferences` | `tx.mechanicRequest.findMany({select:{carMake,carModel}})` | Re-add it if requests store make/model (the brand/model delete guard). |
| D12 | `services/vehicle3d-management.ts` | `serviceHistory` count over `mechanicRequest` | Re-add it plus the DTO field. |

### 7b. Backend

| # | File | What was there | Re-add / adapt |
|---|---|---|---|
| B1 | `backend/src/server.ts` | 5 imports + mounts: `app.use("/api/catalog", catalogMechanicRoutes)`, `app.use("/api", mechanicRequestRoutes)`, `app.use("/api", mechanicsAdminRoutes)`, `app.use("/api", garageRoutes)`, `app.use("/api/admin/providers/garage", garageReviewRouter)` (all **before** the 8 mb parser), and `app.use("/api/mechanics", mechanicsRoutes)` (**after** it) | Mount her routers at the same places. Routers that take base64 must sit above `express.json({limit:"8mb"})` and parse after auth. |
| B2 | `routes/mechanics.routes.ts` (deleted, 535 lines) | 13 endpoints: `/mechanics/options`, `/me`, `/me/service-access`, `/notifications`, `/documents/:id`, `/admin`, `/admin/:userId`; PUT `/me`; POST `/me/documents`, `/me/submit`, `/notifications/:id/read`, `/admin/:userId/interview`, `/admin/:userId/decision` | Her mechanic profile and verification. Map it onto `requireAuth` + the new mechanics guard. |
| B3 | `routes/catalog-mechanics.routes.ts` (deleted) | GET `/catalog/mechanics`, `/catalog/mechanics/:id`, `/catalog/mechanic-skills`; exports `publicMechanic`, `skillsOf` | Public listing with explicit `select`s (§5). |
| B4 | `routes/mechanic-requests.routes.ts` (deleted, 402 lines) | Customer: POST `/requests/mechanic` (limits.create + createOnce), GET `/requests/mechanic/mine`, `/requests/mechanic/:id`, POST `/requests/mechanic/:id/cancel` (limits.cancel). Mechanic: GET `/mechanic/requests`, POST `/mechanic/requests/:id/{accept,en-route,arrived,start,complete,decline,location}`. State machine and privacy are in the header comment. | Her request flow. Keep idempotency, rate limits, privacy and audits. |
| B5 | `routes/mechanics-admin.routes.ts` (deleted) | GET `/admin/mechanics/stats`, `/admin/mechanics/requests`, `/admin/mechanics/requests/:id`; POST `/admin/mechanics/requests/:id/cancel` | Admin supervision behind `requireMechanicsAdmin`. |
| B6 | `routes/garages.routes.ts` (deleted, 367 lines) | 19 endpoints: `/garage/me*`, `/garage/me/mechanics*`, `/garage/me/requests*`, `/garage/me/live`, `/mechanic/me/duty`, `/mechanic/me/availability`, `/mechanic/me/location`, `/admin/garages/mechanics*`, `/admin/mechanics/live`, `/catalog/garages*` | Only if garages are in her scope. **Path clash risk:** `/garage/me` versus the saved-car `/api/catalog/garage*`. These are different prefixes, so there is no clash today. |
| B7 | `routes/provider-review.routes.ts` | `garageReviewRouter = createProviderReviewRouter("GARAGE")`, guard `kind === "GARAGE" ? requireMechanicsAdmin`, name `r.garageName`, three `garageProfile.update` branches | Re-add the `GARAGE` kind in the 4 places and the export. |
| B8 | `middleware/auth.middleware.ts` | `requireMechanicsAdmin` (MANAGE_MECHANICS) and `requireGarageOwner` (role GARAGE_OWNER + ACTIVE) | Re-add them, copied from `requireTowAdmin`/`requireTowProvider`. Also used by `backend/scripts/four-roles-inventory.mjs` (its matcher was removed). |
| B9 | `services/mechanic-policy.ts` (deleted) | `requireVerifiedMechanic` (approval gate for mechanics) | Adapt it next to `checkApprovedProvider` in `provider-onboarding.ts`, or keep it separate. |
| B10 | `services/garage-staff.ts` (deleted, 252 lines) | Garage staff logic; `JOB_ACTIVE` used by the request routes | Only if garages come back. |
| B11 | `src/mechanicSkills.ts` (deleted) | `MECHANIC_SKILLS = ["Engine","Brakes","Electrical","Diagnostics","Air conditioning","Transmission","Suspension & steering","Bodywork"]` | Use her list. The mobile mirror lived in `features/mechanics/mechanicsService.ts`. |
| B12 | `services/applications.ts` | `APPLY_KINDS {mechanic:"MECHANIC", garage:"GARAGE"}`, `ROLE_FOR` (MECHANIC, GARAGE_OWNER), `applicationsOf` (mechanicProfile.verificationStatus, garageProfile), `activeCustomerWork` (+ open mechanic requests) | Re-add the kinds and counts. `/auth/me.applications` then returns them. |
| B13 | `routes/apply.routes.ts` | `kind` taken from `APPLY_KINDS[req.params.kind]`. A MECHANIC created `mechanicProfile{specializations:[], verificationStatus:"DRAFT", termsAcceptedAt}` without business fields. A GARAGE created `garageProfile{garageName…}`. UNKNOWN_KIND text listed all four. | Restore the branches. The path check is now a hard-coded `tow|parts`. |
| B14 | `services/provider-onboarding.ts` | `Kind` included `"GARAGE"`. `ROLE_OF.GARAGE = GARAGE_OWNER`, `PERMISSION_OF.GARAGE = MANAGE_MECHANICS`, `PURPOSE_OF.GARAGE = GARAGE_DOCUMENT`, `OWNER_KEY.GARAGE = garageId`, `tableOf`, `COMPANY_DOC_KINDS.GARAGE = [COMMERCIAL_REGISTRATION, OWNER_ID, WORKSHOP_PHOTO]`, `garageInclude`/`GarageApp`, `loadApp`/`shapeInfo`/`checklist`/`missingForSubmit` garage branches, and `checkApprovedProvider` for GARAGE_OWNER | Restore every GARAGE branch, or have her module register its own kind. |
| B15 | `routes/provider-onboarding.routes.ts` | A garage `loadApp` for applicants, the role → kind mapping for GARAGE_OWNER, and the PUT `/onboarding/info` garage branch (services from `MECHANIC_SKILLS`, open24h, description, base point) | Restore them. |
| B16 | `routes/files.routes.ts` | Private file permission: `file.garageId → MANAGE_MECHANICS`; purpose ∈ `GARAGE_PURPOSES` → `MANAGE_MECHANICS` | Restore both branches. |
| B17 | `uploads/providerFiles.ts` | `GARAGE_PURPOSES` | Restore it. |
| B18 | `routes/admin.routes.ts` | Dashboard: `mechanics` (count role MECHANIC), `pendingMechanics` (MechanicProfile PENDING), `activeMechanicRequests`. Providers: roles `MECHANIC`, `GARAGE_OWNER`, `mechanicProfile.verificationStatus` | Restore them. The mobile `superAdmin.tsx` `Dashboard` type must match. |
| B19 | `services/error-codes.ts` | `MECHANIC_NOT_FOUND`, `MECHANIC_PROFILE_NOT_FOUND`, `MECHANIC_NOT_ACTIVE` | Re-add them **and** their EN/AR text in the mobile `errorText.ts` (parity test). |
| B20 | `services/create-receipt.ts` | `"mechanic-request"` in `Operation` | Re-add it. |
| B21 | `services/email.service.ts` | `MANAGE_MECHANICS: "Mechanics Management"` (now "Administration"), `sendGarageMechanicInviteEmail` (25 lines) | Restore the label. Restore the invite email only if garages come back. |
| B22 | `services/presence.ts` | Comments only (garage mechanics are a consumer) | None needed. The helpers are generic. |
| B23 | `routes/admin-invitations.routes.ts:43` | `MANAGE_MECHANICS` **still allowed** | Keep it. |
| B24 | `backend/scripts/test.mjs` | `MECHANIC_DOCUMENT_DIR: '.private/mechanic-documents'` env and `backend/storage/mechanic-documents` optional input | Re-add them only if her docs live outside `provider-files`. |
| B25 | `backend/package.json` | `seed:mechanics` | Re-add it. |
| B26 | `routes/parts.routes.ts`, `tow.routes.ts` | Comments only | None needed. |

### 7c. Mobile

| # | File | What was there | Re-add / adapt |
|---|---|---|---|
| M1 | `app/mechanic/_layout.tsx`, `index.tsx`, `requests/index.tsx`, `requests/[id].tsx` | Mechanic workspace (home, inbox, job) | New role tree. Must follow `components/manage/*` (ui-system test). |
| M2 | `app/garage/_layout.tsx`, `(tabs)/{_layout,index,requests,mechanics,messages,profile}.tsx`, `info.tsx`, `live.tsx`, `motexa.tsx`, `requests/[id].tsx` | Garage owner workspace | Only if garages come back. Root name `/garage` is free (My Garage is `/customer/garage`). |
| M3 | `app/customer/(tabs)/mechanics.tsx` + the `(tabs)/_layout.tsx` item `mechanics` | Customer Mechanics tab | Re-add the tab item and screen. |
| M4 | `app/customer/mechanics/map.tsx`, `mechanic/[id].tsx`, `garages/[id].tsx`, `mechanicrequest/new.tsx`, `mechanicrequest/[id].tsx` | Discovery, profile, request form, request status | Re-add them. |
| M5 | `app/dept/garage-mechanics.tsx`, `dept/mechanics-live.tsx`, `dept/mechanic-requests/[id].tsx` | Mechanics admin pages | Re-add them plus crumbs overrides (M14). |
| M6 | `features/mechanics/*` (`MechanicHome`, `GarageMechanicHome`, `MechanicRequestForm`, `MechanicLiveMap`, `mechanicsService` (also exported `REFRESH_MS`, `MECHANIC_SKILLS`, `mechanicCatalog`, `customerMechanicRequests`), `mechanicAdminService`, `mechanicBits` (`useSkillLabel`, `useMechanicStatusLabels`), `inboxActions`, `documents.tsx`) | Feature code | Her code goes here. Use `pickProviderDocument` instead of the removed `pickMechanicDocument`. |
| M7 | `features/garage/{home,mechanics,requests}.tsx` | Garage owner features | Only if garages come back. |
| M8 | `features/department/mechanicsAdmin.tsx` (373 lines), `mechanicActions.tsx` | Dept dashboard, directory, requests segment, application dossier, interview/decision, moderation | Re-add them. `applications.tsx` imported `MechanicApplicationReview`. |
| M9 | `features/department/departments.ts` | `DeptKey` + `MANAGE_MECHANICS`, `ReviewKind` + `mechanic`/`garage`, the `mechanics: Dept` object, `DEPARTMENTS` / `DEPT_ORDER` | Re-add the department object (see `378352f`). |
| M10 | `features/department/screens.tsx` | Home/Requests/Directory fall-through to `MechanicsAdminHome` / `MechanicsRequests` / `MechanicsDirectory` | Restore the branches. |
| M11 | `features/department/applications.tsx`, `applicationReview.tsx`, `adminHero.tsx`, `DepartmentContext.tsx`, `ProfilePage.tsx` | GARAGE kind label, flaggable fields, services row, `WORKSHOP_PHOTO` front image, mechanics hero media, "all three" copy | Restore them. |
| M12 | `app/dept/review/[kind]/[id].tsx`, `app/dept/thread/[kind]/[id].tsx` | Accepted `mechanic`/`garage` and `GARAGE` | Extend the whitelists. |
| M13 | `core/session/landing.ts`, `session.tsx` | `MECHANIC → /mechanic`, `GARAGE_OWNER → /garage`, admin with any permission → `/dept`; `isGarageOwner`, `canManageMechanics`, application kinds `MECHANIC`/`GARAGE` | Restore them. Update `mobile/tests/landing.test.mjs`. |
| M14 | `core/nav/crumbs.ts` | Labels `/garage/*` and `/mechanic/requests`, overrides `/dept/mechanic-requests/`, `/dept/garage-mechanics`, `/dept/mechanics-live`, `/garage/(motexa|info|live)`, plus `areaRoot` `/mechanic` and `/garage` | Restore them for every new path. |
| M15 | `core/session/errorText.ts` | Three MECHANIC_* codes (EN/AR) | Restore them (parity with B19). |
| M16 | `app/customer/(tabs)/index.tsx` | `mechanicCatalog.list()` count + Mechanics `ServiceCard` | Restore it. |
| M17 | `features/requests/activeRequest.tsx` | Mechanic request branch in the active card | Restore it. |
| M18 | `app/customer/requests.tsx` | Mechanic rows in My requests | Restore them. |
| M19 | `app/customer/(tabs)/profile.tsx` | Subtitles mention mechanic requests and "Apply as a mechanic, garage…" | Update the copy. |
| M20 | `features/shared/ServiceMapScreen.tsx`, `maps.tsx`, `maps.web.tsx`, `RequestRouteMap.tsx`, `serviceDestination.ts`, `app/customer/map.tsx` | `mode:"mechanic"`, kind `"mech"` (colour `#3D7A3A`, wrench glyph, icon `construct-outline`), skill filter, mechanics paging, the request panel, `PublicWorkshopLocation`, the `RequestRouteMap kind` prop | Restore the mechanic layer and mode. `mobile/tests/service-map.test.mjs` replaced `mechanic-map.test.mjs`. |
| M21 | `features/requests/garageBits.tsx` | `mechTone`, `SkillChips`, `InitialBubble` | Restore them if her UI uses them. |
| M22 | `app/work-with-motexa.tsx`, `features/work/ProviderAccountNote.tsx` | `MECHANIC` and `GARAGE` kinds, per-kind `WIZARD` (`MECHANIC: "/mechanic"`), the mechanic kind with no business fields | Restore them. |
| M23 | `features/provider/Onboarding.tsx`, `api.ts`, `labels.ts`, `formTheme.tsx`, `app/provider/onboarding/_layout.tsx` | GARAGE kind (services, hours, `WORKSHOP_PHOTO`), `base("GARAGE") → /admin/providers/garage`, `isGarageOwner` gate | Restore them if garages come back. |
| M24 | `features/provider/documentPicker.ts` (**new**) | Was `features/mechanics/documents.tsx pickMechanicDocument` | Her code must import `pickProviderDocument`. |
| M25 | `components/manage/Thread.tsx`, `features/provider/Chat.tsx` | Imported `pickMechanicDocument` | No change. Now shared. |
| M26 | `features/admin/superAdmin.tsx`, `AdminManagement.tsx`, `app/auth/admin-activation.tsx`, `components/ActivationExperience.tsx` | Mechanics KPIs, item, provider filter, ROLE/VERIFY/PERMISSION labels; invite department option `MANAGE_MECHANICS`; activation label | Restore them. |
| M27 | `app/auth/login.tsx`, `signup.tsx` | Copy mentions mechanics | Copy only. |
| M28 | `app/customer/towrequest/[id].tsx` | Used `REFRESH_MS` from mechanicsService | Nothing to restore (it now uses 5_000 locally). |
| M29 | `components/blueprint/{MechanicScene.tsx, Icon.tsx (mech), Thumb.tsx (MechanicAvatar), index.ts, RoadLoader.tsx, mascot/MoHero.tsx}`, `components/garage/{MoClip,MoHero,hero/HeroLayout,hero/heroConfig}.tsx`, `components/mechanic-api.ts` | Mechanic art, hero media, API helper | Restore only what her UI needs. **`blueprint/*` is forbidden on provider and admin pages** (ui-system test). |
| M30 | `theme/photos.ts` | `service.mechanics` photo key (+5 lines) | Restore it. |
| M31 | Assets | `assets/mo/mechanic-hero.jpg`, `assets/mo/mechanic-hero.mp4`, `assets/images/motexa-mechanic-registration-hero.png` (+ prompt) | Restore them from `378352f` if used. `motexa-workspace-garage.png` was kept. |
| M32 | `app/dev/garage-lab.tsx`, `dev/motion-lab.tsx`, `scripts/serve-preview.cjs` | Dev samples | Optional. |
| M33 | `mobile/tests/ui-system.test.mjs` | The guard covered the `mechanic` and `garage` route trees | Add them back to the guard. |

### 7d. Tests removed with mechanics (to restore or adapt)

- **Backend files removed:** `backend/tests/mechanic-onboarding.test.mjs`, `mechanic-request-privacy.test.mjs`, `mechanics-admin-requests.test.mjs` and `garages.test.mjs` (8 cases in all).
- **Backend files adapted:** `apply.test.mjs` (mechanic approval case), `security-run2.test.ts` (5-route idempotency matrix → 4 routes), `auth-security.test.mjs`, `customer-signup.test.mjs`, `four-roles-permissions.test.mjs`, `managed-vehicle-catalog.test.ts` and `fit-jobs.test.ts`.
- **Mobile:** `mechanic-map.test.mjs` was renamed to `service-map.test.mjs`. `landing.test.mjs`, `document-picker.test.mjs` and `ui-system.test.mjs` were adapted.

---

## 8. Tests

| | Backend | Mobile |
|---|---|---|
| Runner | `node:test` through `npm test` → `backend/scripts/test.mjs` (`--test-concurrency=1`, its own API on a free port, on `motexa_test` cloned from `motexa_prep`). Run one file with `npm test -- tests/<name>.test.ts`. The file name must match `tests/[a-z0-9_-]+.test.(ts|mjs)`. | `node --test 'tests/*.test.mjs'` from `mobile/`. **There is no `npm test` script.** |
| How to add a test | Create `backend/tests/<name>.test.mjs` or `.ts`. Import `TEST_API_URL` from `./test-api.mjs` and `prisma` from `../src/prisma.js`. Mint tokens with `jwt.sign({role, sessionVersion}, process.env.JWT_SECRET, {subject, algorithm:"HS256"})`, using fixtures under a random tag on `@example.invalid`. Clean up in `after()` and keep audit rows (pattern: `backend/tests/apply.test.mjs`). | Create `mobile/tests/<name>.test.mjs`. These are mostly pure-logic or static source checks. |
| Current counts | **390/390** pass, 0 skips (latest `docs/agents/e2e-remove-mechanics/REPORT.md`) | **114/114** pass |
| Type checks | `cd backend; npx tsc --noEmit` = 0 errors | `cd mobile; npx tsc --noEmit` = 0 errors |
| Lint baseline | No backend lint configured (UNSURE: none found in `backend/package.json`) | `npx expo lint` gives **78 errors / 102 warnings**. The earlier baseline was 91/103. The merge must not raise these numbers. |
| Guards that will catch the merge | `tests/error-codes.test.ts` (prefix still in source), `security-run2.test.ts` (idempotency matrix), `four-roles-permissions.test.mjs`, `auth-security.test.mjs` (allowlisted writers) | `ui-system.test.mjs` (forbidden imports), `error-codes-parity.test.mjs`, `landing.test.mjs`, `role-gaps.test.mjs` |

My own checks: I did **not** run any test (read-only task). The counts above come from the report.

---

## 9. Merge risks

| Risk | Signal in her code | How to handle it |
|---|---|---|
| **Separate users table** (for example `Mechanic` with its own email and password) | Her schema has login fields outside `User` | Do not import them. Map each mechanic to a `User` with role `MECHANIC` and a 1:1 `MechanicProfile.userId @unique`. Drop her auth routes and use `/api/auth/*`. |
| **Role names differ** (`MECHANIC` vs `mechanic` vs `WORKSHOP`), or a role table | `enum`/strings | Pick one value per role. Add it with `ALTER TYPE "UserRole" ADD VALUE`. Rename in her code, not in ours. |
| **Multiple roles per user** | `roles[]` or a join table | Not supported here: one role per account, promotion by approval (`promoteApplicant`). Adapt her flow to "customer applies → admin approves → role changes". |
| **Int / autoincrement / cuid ids** | `@id @default(autoincrement())` or `cuid()` | Convert to `String @id @default(uuid())`. Her FKs to users become `String`. Her mobile code must treat ids as strings. |
| **Her own auth** (sessions, cookies, a different JWT secret or payload, no refresh) | Her middleware | Replace it with `requireAuth` plus `requireMechanicsAdmin` / `requireMechanic` / `requireGarageOwner` (B8). Mobile must use `api()` from `core/config/api.ts`, never raw `fetch` with its own token store. |
| **Old migration names reused** (`20261014123106_add_mechanic_profile` exists in both repos) | Same folder names | Never copy her migrations. Write **one new combined migration** after `20261211120000`. Prisma checks migration checksums, so a changed old file breaks `migrate deploy`. |
| **Edited or shared migrations or `migrate dev` / `db push`** | Her workflow | Not allowed (AGENTS.md 4.3). Hand-write the SQL, `prisma validate`, `migrate deploy` on `motexa_prep`. |
| **Package versions** | Different Expo SDK, RN, Router, Prisma, Express, or extra deps (zod, multer, bcrypt, axios, a native map lib) | Keep ours (§1). Every new mobile package needs `npx expo install` + Expo Go support + owner approval (AGENTS.md 4.7). Rewrite multer uploads as base64 `parseUpload`, bcrypt as argon2, zod as hand validation. Do not add a second Prisma or Express. |
| **Prisma client import path** | `@prisma/client` | Here it is `../generated/prisma/client.js` with the `PrismaPg` adapter singleton from `src/prisma.ts`. |
| **CommonJS / no `.js` suffix** | `require` or extensionless imports | Convert to ESM `.js` imports (NodeNext). |
| **"garage" name clash** | `garage.routes.ts`, `/garage`, `GarageProfile`, `features/garage`, the `garage-car` receipt | The saved-car names stay. Hers should use `repairGarage`/`workshop`, or the old names (`garages.routes.ts`, `GarageProfile`, `/garage/me`, `app/garage/*`), which are free again. Check every import of `services/garage.ts` and `components/garage/*` (the UI kit, not the domain). |
| **UI kit** (her own components, `MechanicUI`, `MechanicPage`, NativeWind/Tailwind) | Imports | The ui-system test fails on `MechanicUI`/`MechanicPage`/`blueprint`/`ui/*` in provider and admin trees. Port the screens onto `components/manage/*` + the Garage kit, and use the Garage look for customer screens. No NativeWind on mobile. |
| **i18n** (English only, i18next, or other keys) | Hard-coded strings | Every string goes through `t(en, ar)` / `m.t(en, ar)`, with RTL (`row`, `align`). Error codes come in pairs (B19/M15). |
| **Uploads to disk/S3 with public URLs** | `multer`, `/uploads` static | Use `ProviderFile` + `files.routes.ts` permissions. Private documents are never public URLs. Mobile uses `privateImageSource()`. |
| **Privacy gaps** (her customer view returns phone or exact location) | Response shapes | Apply §5 and port the privacy tests (`mechanic-request-privacy.test.mjs` from `378352f`). |
| **Rate limits / idempotency missing** | Create routes without keys | Add `limits.*` and `createOnce` (operation `mechanic-request`). The `security-run2.test.ts` matrix should go back to 5 routes. |
| **Notifications in a different table or format** | Her own notification model | Use `notify()` with the `"EN||AR"` format. Do not add a second inbox. |
| **Seeds / fake data** | Random ratings or counts | Only the gated dev seed (`ALLOW_DEV_SEED`). No fake numbers on screen. |
| **Express body parser order** | Global `app.use(express.json())` in her server | Do not copy her `server.ts`. Mount only her routers (B1). |
| **Test DB assumptions** | Her tests hit `motexa_dev` or need a seed | `prisma.ts` refuses `motexa_dev` and test mode demands `*_test`. Rewrite her tests on the `test-api.mjs` pattern. |
| **Branch/doc rule drift** | AGENTS.md says "work on `feature/mohannad-mobile`" while this work is on `merge/prep-no-mechanics`; `CLAUDE.md` mentions `ui/explore` | Confirm with the owner which branch receives the transplant (§10/§11). |

---

## 10. Questions for Diala

1. Where is your current code (repo, branch, commit)? Is `origin/feature/mechanics` (last commit 2026-10-17) still current, or obsolete?
2. **Scope:** independent mechanics only, or also garages/workshops with staff mechanics (`GarageProfile`, `GarageMechanic`, owner assignment, live map)?
3. **Users:** do mechanics log in as rows of our `User` table? What are the exact role names (`MECHANIC`, `GARAGE_OWNER`, others)? Do you need several roles per account?
4. **IDs:** uuid strings, or ints or cuids?
5. **Auth:** do you use your own login/JWT/refresh/OTP, or ours? Which middleware names do your routes use?
6. **Admin:** is mechanic review done by an `ADMIN` with `MANAGE_MECHANICS`, by the super admin only, or by both? What are the review states (we had `PENDING_REVIEW / NEEDS_CORRECTION / MANUAL_REVIEW / READY_FOR_AUTHORITY / REJECTED`, interview, ministry status)?
7. **Onboarding:** does a mechanic apply from a customer account (Work with MOTEXA → approval promotes the role), or sign up directly? Which documents (licence, certificate, national ID, workshop photo), and where are the bytes stored?
8. **Schema:** please send your `schema.prisma` and the list of your migrations. Which of the old tables (`MechanicProfile`, `MechanicApplication`, `MechanicRequest`, `MechanicJobTrail`, …) do you keep, rename or drop?
9. **Request flow:** the statuses and transitions, who can cancel, on-site vs workshop mode, decline reasons, and any time limits or offers.
10. **Privacy:** what does the customer see about the mechanic, and what does the mechanic see before and after accepting (phone, exact address, live location)?
11. **Location:** do you need on-duty presence and a job trail like the tow drivers?
12. **Chat:** is there a customer ↔ mechanic chat? Is it closed after the job?
13. **Notifications:** which events notify whom?
14. **Skills list:** keep the 8 `MECHANIC_SKILLS`, or use yours? Do you need Arabic labels?
15. **Mobile:** your Expo SDK, Router and React Native versions; any extra packages (and are they Expo Go compatible?); your screens list; whether you use NativeWind or a custom UI kit; whether every string exists in Arabic.
16. **Endpoints:** your full route list (method + path + guard), so we can check for clashes with `/api/catalog/garage*`, `/api/garage/*`, `/api/mechanic*`.
17. **Tests:** do you have tests? Which runner?
18. **Ratings/payments:** do mechanics have prices, payments or ratings? If yes, where is the data from (no fake data)?

---

## 11. Step-by-step merge plan

Ground rules for every step:
- Work on a new branch off `merge/prep-no-mechanics` (the owner creates it and commits).
- Do one step per commit, so a revert is a single `git revert <sha>` by the owner.
- After each step: backend and mobile `npx tsc --noEmit` = 0, run the tests listed for that step, and write the task log.

| Step | Do | Test | Undo |
|---|---|---|---|
| 0. Intake | Receive her code into `.private/diala-mechanics/` (outside the source tree) or as a separate worktree. Answer §10. Write `docs/merge/MAPPING.md`: her model, route and screen → our model, route and screen (use §7 as the checklist). | None | Delete the folder |
| 1. DB: enums + roles | New migration `2026121X…_mechanics_roles`: `ALTER TYPE "UserRole" ADD VALUE 'MECHANIC'` (+ `GARAGE_OWNER` if in scope), `ProviderFilePurpose` values. Schema enum edits. `npx prisma validate`, then `migrate deploy` on `motexa_prep` only, then `prisma generate`. | `prisma validate`; full backend suite (390 must stay 390) | A new **down** migration that recreates the enums (the pattern in `20261211120000`). On the local prep DB only, you can also rebuild `motexa_prep` from scratch (66 migrations + 9 seeds, per REPORT). |
| 2. DB: tables | Second migration `…_mechanics_core`: her tables mapped to uuid/camelCase/timestamps, `User` back-relations, `ProviderFile.garageId/mechanic owner FK`, `ProviderMessage.garageId` if needed. | Same + a catalog check that the tables exist | Down migration dropping the new tables and columns |
| 3. Backend guards + shared services | B8 (guards), B12–B17 (applications, apply, onboarding, files, providerFiles), B19–B21 (error codes, receipt op, email label), mobile `errorText.ts` (M15) at the same time for the parity test. | `error-codes.test.ts`, `apply.test.mjs`, `four-roles-permissions.test.mjs`, mobile `error-codes-parity` | `git revert` |
| 4. Backend routes | Port her routers into `backend/src/routes/` (ESM, `requireAuth` + guards, `limits`, `createOnce`, `notify`, `audit`, privacy §5). Mount them in `server.ts` at the B1 positions. Add B18 (dashboard counts), B7 (garage review router) if in scope, and B11/D11/D12. | New tests (one per area: onboarding, request privacy, admin requests, garages), restored from `378352f` and adapted. `security-run2` back to the 5-route matrix. Full suite. | `git revert` (step 3 stays valid) |
| 5. Seeds | `src/seed/mechanics-demo.ts` + `seed:mechanics`. Personas in `test-accounts.ts` (D10). Update the seed order (10 seeds) in docs. | Rebuild `motexa_prep` from scratch, all seeds exit 0, then `npm test` | Revert. Rebuild prep. |
| 6. Mobile core | M13 (landing/session + `landing.test.mjs`), M14 (crumbs), M9–M12 (department registry, screens, review/thread whitelists), M26 (super admin, invitations, activation), M22–M24 (Work with MOTEXA, onboarding). | Mobile `tsc`, `node --test 'tests/*.test.mjs'` (114 + new), `expo lint` ≤ 78/102 | `git revert` |
| 7. Mobile screens | M1–M8 and M16–M21 + M29–M31: her screens ported onto `components/manage/*` (provider/admin) and the Garage kit (customer); `t(en, ar)` everywhere; `api()` + `createSubmissionKey()`; `pickProviderDocument`. Add the trees to `ui-system.test.mjs` (M33). | `ui-system.test.mjs`, `service-map.test.mjs`, tsc, lint | `git revert` |
| 8. E2E (Expo Go, Android) | Prep API on 5001, Metro, emulator: customer (Mechanics tab, map, request → accept → complete, My requests, active card, privacy before and after accept), mechanic (onboarding via Work with MOTEXA, approval, inbox, job), mechanics admin (`admin.mechanics@motexa.test`: review, requests, cancel), super admin (KPIs, invite `MANAGE_MECHANICS`), EN+AR, light and dark, 390 px. Re-check Tow, Parts and My Garage/3D (regression). Clean up test data with `TEST_DATA_REMOVED` audits. | Write the report like `docs/agents/e2e-remove-mechanics/REPORT.md` | Revert the failing step |
| 9. Docs | `docs/guide/*` (the 9 files `f7b9091` touched), `TEST_ACCOUNTS.md`, AGENTS.md §7, the `STATUS.md` entry. | — | `git revert` |

Fallback at any point: `motexa_dev` with `378352f` (`feature/mohannad-mobile`) is the untouched pre-removal pair. The switch commands are in `docs/agents/e2e-remove-mechanics/REPORT.md` ("Return to the backup on `motexa_dev`").
