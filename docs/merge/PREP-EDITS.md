# Prep edits: what to change in MY project before transplanting Diala's code

- **Author:** Claude Code. Read-only analysis. The only files changed are this report and the task log.
- **Date:** 2026-12-13
- **My code:** `merge/prep-no-mechanics` at `d4c8748`. **Her code:** `fb548a7` (read with `git show fb548a7:<path>`, see `PARTNER-claude.md` header).
- **Task log:** `docs/agents/logs/2026-12-13-prep-edits-claude.md`
- **Inputs:** `INVENTORY-claude.md`, `INVENTORY-codex.md`, `PARTNER-claude.md`. `PARTNER-codex.md` does not exist.
- Nothing was installed or run, and no database was opened. **UNSURE** marks anything I could not prove by reading.

**Decisions this report applies.** My project is the base. Mechanics apply through Work with MOTEXA and an admin approves them. Customers never see provider phones, so there is no WhatsApp. Customers get an approximate location before acceptance. My Garage replaces her `CustomerVehicle`. No fake data. Her MechanicUI kit is allowed **only** inside the mechanic screen tree. Her AI assistant stays and the licence checker goes. Phase 1 covers mechanics (apply, approval, workshop and on-site requests, live tracking, admin) plus the AI. Phase 2 covers consultations, community, tests and interviews.

## 0. What the check found (read this first)

I did more than reread the reports. I walked the real import graphs. From her `app/mechanic/index.tsx` and `review.tsx` the graph reaches **115 files**. Her Phase 1 backend routers reach **44 files**. I then compared every name those files import from shared modules with what my files export.

1. **Her backend needs only 3 names from mine: `prisma`, `requireAuth` and `requireSuperAdmin`.** All 3 exist with the same names and the same `res.locals.authUser` shape. Her Phase 1 files write no `User.role`.
2. **Her mechanic UI shares 9 file paths with mine**: `components/{Appearance, BrandSurfaces, BrandWordmark, DesignTokens, MotexaDialog, MotexaVisual, SessionStore}` and `i18n/{LanguageContext, translations}`. Mine lack only 5 names she imports: `DesignTokens.ownerShowcase / automotive / workspace / workshopJourney` and `MotexaVisual.TypefaceProvider`. Every other name and prop matches. That covers `useAppearance().dark/setMode`, `useLanguage().isArabic/toggleLanguage`, `Text`, `useReducedMotion`, `HeroReveal` and the `MotexaDialog` props.
3. **Both apps compile and lint under the same settings.** Backend and mobile `tsconfig.json`, `eslint.config.js` and the provider order in the root `_layout.tsx` are identical to mine.
4. **Her mobile client already reads my token key.** `mechanic-api.ts` reads SecureStore `motexa_access_token`, the key my `api.ts` uses. My `api.ts` already exports `getAccessToken()`, `clearSession()` and `apiUrl()`.
5. **Some things cannot land before her code:**
   - Error codes: `backend/tests/error-codes.test.ts` fails when a coded prefix is missing from `src`.
   - The apply kind: `mechanicProfile` does not exist yet.
   - Landing on `/mechanic`: typed routes need the route file.

   §2 lists these so nobody tries them early.

Effort: **S** = under 2 h, **M** = about half a day, **L** = more than a day.

---

## 1. Change these in my project BEFORE the transplant (in this order)

### 1. AGENTS.md: branch, out-of-date facts, Phase 1/2 scope
- **Files:** `AGENTS.md` line 25 (rule 1), line 11 (§2), lines 66–70 (§7), line 7 (§1).
- **What:**
  - Rule 1 says "Work on `feature/mohannad-mobile`". Change it to "the branch the owner names. Merge work: a new branch off `merge/prep-no-mechanics`" (name: UNSURE, for example `merge/mechanics-phase1`).
  - §2 says `motexa_dev` and "JWT (15 min, no refresh yet)". Change to: merge branches use `motexa_prep`, and auth is a 15-min JWT plus a rotating refresh token.
  - §7: add the Phase 1 and Phase 2 scope and the decisions above.
  - §1: "(planned) AI diagnosis" → "AI car assistant (local Ollama, knowledge-base fallback)".
- **Why:** Agents follow AGENTS.md literally. Rule 1 points at `378352f`, the pre-removal code that still has the old mechanics. An agent there would rebuild the wrong thing.
- **Effort:** S. **Risk:** none (docs only).
- **Test:** `git diff --stat` shows only `AGENTS.md`. Reread §4 and §7.

### 2. Write down the rule exceptions her code needs
- **Files:** `AGENTS.md` rule 7 (line 31) and the §2 backend line; `docs/guide/10-ui-system.md` (scope paragraph, lines 7–12); `docs/guide/03-database.md` §3 "Status enums at a glance"; `CLAUDE.md` lines 3–5.
- **What:**
  - **(a) UI:** "Her MechanicUI kit (files under `mobile/src/mechanic/`, see item 3) may be imported only by routes under `app/mechanic/**`. Customer, dept, admin, provider, driver and auth screens never import it."
  - **(b) DB:** the mechanics module keeps free `String` statuses plus SQL `CHECK` constraints. Its only enum is `MechanicVerificationStatus`.
  - **(c) Storage:** Phase 1 keeps request and issue photos as Postgres `Bytes`. Mechanic documents stay on disk in `MECHANIC_DOCUMENT_DIR` (private: owner, `MANAGE_MECHANICS` admin and super admin, every view audited).
  - **(d) Env names, no values:** `MOTEXA_OLLAMA_URL`, `MOTEXA_OLLAMA_MODEL` (backend) and `EXPO_PUBLIC_OSRM_URL` (her mechanic map routing, read in 2 files; UNSURE whether Phase 1 needs it).
  - **(e) CLAUDE.md:** "UI FREEDOM … branch ui/explore" contradicts the mandatory UI system on the merge branch. Add "applies only on `ui/explore`" (UNSURE: owner's call).
- **Why:** Without this, every review flags her code as a rule break, and each agent re-decides the same questions.
- **Effort:** S. **Risk:** none.
- **Test:** read-through. Make sure no doc still says MechanicUI is forbidden everywhere.

### 3. UI test: keep her kit inside `app/mechanic/**`
- **Files:** new `mobile/tests/mechanic-kit.test.mjs` (copy the walker from `mobile/tests/ui-system.test.mjs`). Do **not** edit `AREAS` (line 11).
- **What:**
  - Fix the kit folder now: `mobile/src/mechanic/`. It sits at the same depth as `components/`, so her relative paths keep working unchanged. 17 of her files `require('../../assets/…')` and 4 import `../i18n/LanguageContext`, which then resolves to **my** `src/i18n`.
  - The test walks the import graph from every file under `src/app/` except `app/mechanic/**`. It fails when a reachable file resolves into `src/mechanic/`, or imports `MechanicUI`, `MechanicPage` or `useMechanicTheme`.
  - When the folder does not exist yet, the test passes.
- **Why:** Today nothing stops her kit from leaking into customer screens. `AREAS` covers only `app/dept`, `app/admin`, `app/provider` and `app/driver`. Also, the existing regex `/components\/MechanicUI/` would not match `../mechanic/MechanicUI`. **Do not** add `app/mechanic` to `AREAS`: that would forbid the kit where the decision allows it. This supersedes PARTNER-claude M33.
- **Effort:** S (~30 lines). **Risk:** low. The rule forces rebuilt customer and admin screens to call the API through their own `features/mechanics/api.ts` instead of her `mechanic-api.ts`. That is intended.
- **Test:** `cd mobile; node --test tests/mechanic-kit.test.mjs tests/ui-system.test.mjs` passes. Then add a scratch import of `../../mechanic/MechanicUI` in any `app/customer` file: the test must fail. Remove the import again.

### 4. `MotexaVisual.Text` follows a typeface context (`TypefaceProvider`)
- **Files:** `mobile/src/components/MotexaVisual.tsx` (`Text` at line 27, family choice at line 32).
- **What:** add `TypefaceContext` and export `TypefaceProvider`, exactly as hers (`git show fb548a7:mobile/src/components/MotexaVisual.tsx`, lines 7–9 and the family choice in `Text`). When the context is `null`, which is everywhere today, `Text` behaves exactly as now.
- **Why:**
  - Her kit must reuse **my** Appearance, Language and font contexts through shims (§3, item 4). Copies of hers would be separate React contexts: mechanic screens would ignore the user's theme and language, and her `Text` would wait for a `FontsReady` that my root never provides.
  - Her `MechanicType.tsx` switches the mechanic workspace to Manrope and Cairo through `TypefaceProvider`. That is the only one of the 5 missing names that needs to live in my file.
- **Effort:** S (~6 lines). **Risk:** low, but `Text` is used app-wide. Keep the `null` path untouched.
- **Test:** mobile `npx tsc --noEmit` = 0. `node --test "tests/*.test.mjs"` stays at its current count. At the transplant, spot-check one customer screen in EN and AR (unchanged).

### 5. Decide on her extra mobile packages, then install (owner approval, AGENTS rule 7)
- **Files:** `mobile/package.json` and its lockfile.
- **What:**
  - `@gorhom/bottom-sheet` and `expo-blur` are needed by Phase 1 mechanic screens. They come through her `design-system/index.ts` barrel (`BottomSheet.tsx`, `WorkshopGlass.tsx`), which `MechanicServiceRequests.tsx` and `WorkshopJourney.tsx` import.
  - `expo-sensors` is used only by `useIndoorJourneySteps.ts` (the indoor demo), which `useMobileMechanicTracking.ts` and `WorkshopJourney.tsx` import.
  - **Recommended:** install the first two with `npx expo install`. Refuse `expo-sensors`: her side removes the indoor hook, which matches "drop indoor / test-arrive".
- **Why:** The bundle fails on a missing module even when the sheet is never opened, because the barrel imports it.
- **Effort:** S. **Risk:** medium. **UNSURE** that they work in Expo Go until tried on the phone. Her app used identical SDK 57, reanimated 4.5.1 and gesture-handler 2.32 versions.
- **Test:** `npx tsc --noEmit`; `npx expo start -c --offline` boots. Open one sheet in Expo Go at the transplant.

### 6. One small "sockets" migration: `MECHANIC` role and 3 `Notification` columns
- **Files:**
  - `backend/prisma/schema.prisma`: `enum UserRole` (lines 10–17) and `model Notification` (lines 1044–1054).
  - New folder `backend/prisma/migrations/20261214090000_mechanics_sockets/migration.sql`.
- **What:**
  - `ALTER TYPE "UserRole" ADD VALUE 'MECHANIC';`
  - `ALTER TABLE "Notification" ADD COLUMN "kind" TEXT, ADD COLUMN "serviceRequestId" TEXT, ADD COLUMN "relatedUserId" TEXT;`
  - `CREATE INDEX ON "Notification"("serviceRequestId","userId","createdAt");`
  - `kind` is nullable with **no default**. Her `@default("APPLICATION")` would stamp every existing tow and parts row.
  - The FK `serviceRequestId → ServiceRequest ON DELETE CASCADE` goes into her core migration, because that table does not exist yet.
  - Nothing in this migration may *use* `'MECHANIC'` (PostgreSQL rule for a newly added enum value).
- **Why:**
  - Her Phase 1 files write `Notification.kind/serviceRequestId/relatedUserId` at 14 places.
  - `mobile-service.routes.ts:291` filters on `kind startsWith 'MOBILE_SERVICE_'`.
  - Items 9 and 10 need these columns and the role value.
  - Everything else in her schema (`MechanicVerificationStatus`, `Mechanic*`, `ServiceRequest*`, `MobileService*`, `Workshop*`, `Intelligence*`, `User` back-relations) is used only by her code, so it lands with it (§2).
- **Effort:** S. **Risk:** medium-low. An enum value can only be removed with the rename/recreate dance from `20261211120000`, so take a prep backup first.
- **Test:** `npx prisma validate` → `npx prisma migrate deploy` (on `motexa_prep` only) → `npx prisma generate` → backend `npx tsc --noEmit` = 0 → `npm test` stays 390/390. No test lists every `UserRole`; I checked.

### 7. DECISION: add `fuel` to My Garage cars?
- **Files (if yes):**
  - Same migration as item 6: `ALTER TABLE "CustomerGarageCar" ADD COLUMN "fuel" TEXT CHECK ("fuel" IN ('PETROL','DIESEL','HYBRID','ELECTRIC'))`.
  - `schema.prisma` model `CustomerGarageCar` (lines 829–848).
  - `backend/src/services/garage.ts` (parse and serialize).
  - The My Garage add/edit form under `mobile/src/app/customer/garage*` (optional picker, EN/AR).
- **Why:** her AI contract has `VehicleSnapshot.fuel: string` (required, `intelligence/contracts.ts:6`), and 12 AI files use fuel to filter causes. My schema has no fuel anywhere.
  - **Yes (recommended):** the AI gets real input.
  - **No:** her side sends `'UNKNOWN'`. The effect on answer quality is UNSURE.
- **Effort:** M. **Risk:** low. The field is optional, so the `garage-car` receipt fingerprint does not change when it is absent.
- **Test:** `npm test -- tests/garage.test.ts`; mobile `node --test tests/garage.test.mjs`; the `/catalog/garage` row of `security-run2.test.ts`.

### 8. Test runner: refuse a prep database that is missing any migration
- **Files:** `backend/scripts/test.mjs` lines 38–42.
- **What:**
  - Today it checks only that `20261211120000_remove_mechanics` finished.
  - Change it to compare every folder in `prisma/migrations` with the finished rows of `motexa_prep._prisma_migrations`.
  - On a gap, stop with "Run `npx prisma migrate deploy` on motexa_prep first: <missing>".
- **Why:** after item 6, and again after her core migration, an un-migrated prep is copied as the template. The tests then fail with confusing missing-column errors.
- **Effort:** S. **Risk:** low.
- **Test:**
  - `npm test` passes on a migrated prep.
  - Add an empty dummy migration folder: the runner refuses. Delete the dummy folder again.
- **Not needed:** `MECHANIC_DOCUMENT_DIR` in `childEnv`. Her default `.private/mechanic-documents` resolves inside the staged copy (cwd = `.private/backend-suite-*/backend`), and `**/.private/` is already git-ignored (`git check-ignore` confirmed).

### 9. `notify()` and the inbox carry the new columns
- **Files:**
  - `backend/src/services/provider-onboarding.ts:256–260` (`notify`).
  - `backend/src/routes/provider-onboarding.routes.ts:320–345` (`notificationsRouter`).
  - `mobile/src/features/provider/api.ts:65` (response type).
- **What:**
  - New signature: `notify(userIds, [en,ar], [en,ar], db, meta?: { kind?, serviceRequestId?, relatedUserId? })`.
  - `GET /api/notifications` also returns `kind` and `serviceRequestId`.
  - Add `POST /api/notifications/:id/read` (an `updateMany` scoped to the signed-in user).
- **Why:**
  - Her 14 English-only `tx.notification.create` calls become `notify(…, tx, meta)`, which also satisfies the EN+AR rule.
  - Her screens' 6 calls to `/api/mechanics/notifications*` switch to `/api/notifications*`, so her duplicate inbox endpoints (`/api/mechanics/notifications*`, `/api/customer/notifications*`) can be dropped.
  - My mobile `bi()` (`features/provider/labels.ts:7`) already shows English-only text safely.
- **Effort:** S. **Risk:** low (additive). Depends on item 6.
- **Test:** existing tow/parts suites stay green. Add one small backend test: `notify` with `meta` stores the columns, `GET` returns them, and `:id/read` marks only the caller's row.

### 10. Guards: `requireMechanicsAdmin` and `requireMechanic`
- **Files:** `backend/src/middleware/auth.middleware.ts` (copy `requireTowAdmin` from line 110). Optional: the guard regex in `backend/scripts/four-roles-inventory.mjs` (a doc generator, not a test).
- **What:**
  - `requireMechanicsAdmin`: `SUPER_ADMIN`, or `ADMIN` holding `MANAGE_MECHANICS`. Message: "Mechanics administration access required."
  - `requireMechanic`: role `MECHANIC`.
  - **No** applicant guard: a customer who owns a profile is admitted inside her `own()` (§3, item 7).
- **Why:**
  - Her inline `reviewer()` (`mechanics.routes.ts`) and `requireReviewer` (`mechanic-workflow.routes.ts`) have exactly the `requireMechanicsAdmin` semantics. They collapse into one named guard at the transplant.
  - The admin request supervision she does not have (B5) needs it.
- **Effort:** S. **Risk:** low (unused until mounted).
- **Test:** backend `tsc`. The HTTP matrix rows in `four-roles-permissions.test.mjs` come with the seed personas (§2).

### 11. Work with MOTEXA: make it per-kind (refactor only, no new kind yet)
- **Backend files:**
  - `backend/src/routes/apply.routes.ts`: line 18 hard-codes `tow|parts`; lines 39–48 always require `businessName` and create a tow or parts profile.
  - `backend/src/services/applications.ts` lines 8–10 (`APPLY_KINDS`, `ROLE_FOR` typed to two roles).
- **Mobile files:**
  - `mobile/src/app/work-with-motexa.tsx`: lines 12–16 (`KINDS`; one `WIZARD = "/provider/onboarding"` for every kind) and line 139 (business-name field always shown).
  - `mobile/src/core/session/session.tsx` line 13 (`applications.kind: "TOW" | "PARTS"`).
- **What:**
  - Backend: look the kind up in `APPLY_KINDS[path]`. Keep a per-kind map of "create the DRAFT profile" functions. Business fields become per kind.
  - Mobile: `WIZARD` becomes `Record<WorkKind, Href>`. Add a `needsBusinessName` flag per kind and widen the `applications.kind` union.
  - Afterwards the mechanic kind (§2) is about 6 lines: `mechanicProfile.create({ userId, city, phoneNumber: phone, specializations: [], verificationStatus: "DRAFT", termsAcceptedAt })`, `ROLE_FOR.MECHANIC`, `WIZARD.MECHANIC = "/mechanic"`.
- **Why:** this is the decision path for mechanics, and today the code is shaped for exactly two kinds.
- **Effort:** S–M. **Risk:** low. Behaviour for tow and parts must stay byte-identical.
- **Test:** `npm test -- tests/apply.test.mjs tests/customer-signup.test.mjs`; mobile `tsc` + `node --test tests/provider-portal.test.mjs`.

### 12. Map: put back the `mech` pin and the route-map `kind` prop
- **Files:**
  - `mobile/src/features/shared/maps.tsx`: line 18 `type Kind`, line 433 `ServicePin.kind`.
  - `maps.web.tsx`.
  - `RequestRouteMap.tsx` line 32 (pin hard-coded `"tow"`).
- **What:** restore from `git show 378352f:mobile/src/features/shared/maps.tsx`: kind `"mech"` (colour `#3D7A3A`, wrench glyph, icon `construct-outline`). Add a `kind` prop to `RequestRouteMap`, default `"tow"`.
- **Why:** Phase 1 customer screens are rebuilt on my Garage kit and Leaflet map. They show workshops and the on-site mechanic's live point. Item 3 forbids them from using her `WorkshopMap`.
- **Effort:** S. **Risk:** low.
- **Test:** `node --test tests/service-map.test.mjs`; mobile `tsc`.

### 13. A rate-limit key for the AI assistant
- **Files:** `backend/src/middleware/rate-limit.ts` lines 31–43.
- **What:** `assistant: rateLimit("assistant", N, 60, actor)`. N is UNSURE; about 6 per minute is a reasonable start.
- **Why:**
  - Her `/api/intelligence/diagnose` has no limit.
  - One call can hold the local `qwen3:4b` model for up to 90 s.
  - The DB-backed limiter is the project standard; her limiters are in-memory.
- **Effort:** S. **Risk:** none. It can also ship with the transplant.
- **Test:** backend `tsc`. A 429 test once the route is mounted.

### 14. Email label for the third department
- **Files:** `backend/src/services/email.service.ts:83`.
- **What:** `MANAGE_MECHANICS: "Administration"` → `"Mechanics Management"` (what it was before `f7b9091`, and what hers says).
- **Effort:** S. **Risk:** none.
- **Test:** `npm test -- tests/admin-invitations.test.ts`.

**Optional (skip unless convenient):**
- `firstName()` is copied as a private helper in `parts-orders.routes.ts:35`, `tow-drivers.routes.ts:61` and `services/tow-dispatch.ts:51`. Exporting one copy (for example from `geo.ts` or a small `privacy.ts`) gives her new "first name only before accept" presenter something to import.
- Delete the empty leftover folders `mobile/src/app/mechanic/requests`, `src/app/garage`, `src/features/mechanics` and `src/features/garage` (untracked and empty).

---

## 2. Sockets in my project that must land in the SAME commit as her code (not before)

| Socket (my files) | Why it cannot go first |
|---|---|
| Error codes: `backend/src/services/error-codes.ts` + `mobile/src/core/session/errorText.ts` | `backend/tests/error-codes.test.ts` fails when a prefix is missing from `src`. `mobile/tests/error-codes-parity.test.mjs` needs both sides equal. Her handlers send `{success:false,message}`; route them through `errorBody(message)` and code the most-seen messages (not found, not approved, busy, request changed, deadline passed, chat closed, invalid action) |
| Core migration: `MechanicVerificationStatus`, the Mechanic\*, ServiceRequest\*, Workshop\*, MobileService\* and Intelligence\* tables, `User` back-relations, the `Notification.serviceRequestId` FK | Only her code uses them. `vehicleId` FKs point at `CustomerGarageCar` with `ON DELETE SET NULL` (§3, item 9) |
| `applications.ts` / `apply.routes.ts` mechanic kind, `applicationsOf`, `activeCustomerWork` (count open `ServiceRequest`s), `ROLE_FOR.MECHANIC` | Needs the `mechanicProfile` and `serviceRequest` tables. In `applicationsOf`, map her `NEEDS_COMPLETION→NEEDS_CHANGES` and `VERIFIED→APPROVED`, so my mobile status labels need no change |
| `mobile/src/core/session/landing.ts` (`MECHANIC → /mechanic`; ADMIN with `MANAGE_MECHANICS → /dept`), `session.tsx` (`canManageMechanics`, `isMechanic`), `mobile/tests/landing.test.mjs` | `typedRoutes` is on (`mobile/app.json:48`), so `/mechanic` must exist. An admin must not land in a `/dept` that has no mechanics department |
| Dept: `features/department/departments.ts`, `screens.tsx`, `applications.tsx`, `app/dept/review/[kind]/[id].tsx`, `app/dept/thread/[kind]/[id].tsx`, `core/nav/crumbs.ts` | They need her `/api/mechanics/admin*` endpoints. The review screens are **rebuilt** on `components/manage/*`: her `MechanicReviewScreen.tsx` uses MechanicUI and stays out (item 3) |
| Super Admin: `backend/src/routes/admin.routes.ts` (dashboard counts; providers filter at line 73), `features/admin/superAdmin.tsx`, `AdminManagement.tsx` (invite option), `app/auth/admin-activation.tsx` | Counts need the tables. Inviting a mechanics admin before the department exists gives them no landing |
| Server: `backend/src/server.ts` mounts **after** line 104 (`express.json({limit:"8mb"})`), plus 2 sweepers next to `startOfferSweeper()` at line 120 (her mobile-request expiry every 15 s and workshop expiry every 30 s; the consultation sweeper is Phase 2) | Her routers must exist first |
| Seeds: `src/seed/mechanics-demo.ts`, `seed:mechanics`, personas `mechanic@`, `mechanic.pending@`, `admin.mechanics@motexa.test`, new rows in `four-roles-permissions.test.mjs` | Need the role, the tables and the routes |
| Customer sockets: `features/mechanics/api.ts` (my `api()` + her endpoint names and types), Mechanics tab, Home tile, active card, My requests | Need her endpoints. Built on the Garage kit |
| Assets: `mobile/assets/fonts/CormorantGaramond-Editorial.ttf` and `GreatVibes-Regular.ttf` (missing in mine; used by 7 kit files such as `MechanicWorkspaceUI`, `MechanicJourneyHeader` and `MechanicFormSection`) | Binary assets copied with her kit. Licence UNSURE (§4) |

---

## 3. Do NOT change in my project: her code adapts

1. **`User.phone` stays. Do not add `User.phoneNumber`.**
   - Every Phase 1 use of `phoneNumber` is the profile column `MechanicProfile.phoneNumber` (`mechanics.routes.ts:192–217`, `mechanic-policy.ts:28,41`). It stays.
   - `User.phoneNumber` appears only in her `customer.routes.ts` (`/register`, `/account`) and `mechanic-registration.routes.ts`, and both are dropped.
   - When someone applies, fill the profile phone from the apply `phone` (item 11). Her phone regex gives way to my `PHONE` in `apply.routes.ts:9`.
2. **`create-receipt.ts` keeps its 4 operations. Do not add `"mechanic-request"`.**
   - Her creates are already idempotent through `clientRequestId` + `@@unique([customerId, clientRequestId])` + a field-by-field replay check, and through `MobileService.fingerprint` (a different body gets 409).
   - My `createSubmissionKey()` makes a UUID, which passes her `field(clientRequestId, 8, 80)`. Rebuilt customer screens send it in the body.
   - `security-run2.test.ts` stays "four create routes". Her `service-request-concurrency` test is ported instead.
3. **`core/config/api.ts` and `components/SessionStore.ts` stay.** Her `mechanic-api.ts` becomes a thin adapter:
   - `getAccessToken()` replaces `Store.getItemAsync("motexa_access_token")`. It applies the same "refresh when under a minute left" rule as her SessionStore.
   - `apiUrl(route)` replaces `EXPO_PUBLIC_API_URL + route`. Her routes start with `/api/…` and my `.env` URL already ends in `/api`, so as written she would call `/api/api/…`.
   - Read `data.errorCode ?? data.code`. Optionally, send non-streaming calls through `api(method, route, body)` to get the 401 refresh, upload progress and Arabic error text for free.
   - Her sign-out (`MechanicApplication.tsx:850`, `MechanicAccountSpace.tsx:78`) only deletes the token and goes to `/`. My in-memory session would send the user straight back, so it must call my sign-out.
4. **My shared mobile files stay as they are**: `components/Appearance.tsx`, `BrandSurfaces.tsx`, `BrandWordmark.tsx`, `DesignTokens.ts`, `MotexaDialog.tsx`, `SessionStore.ts` and `i18n/LanguageContext.tsx`.
   - Her folder gets 7 one-line shims that re-export mine.
   - Her shim `DesignTokens.ts` also holds her 4 token objects (`ownerShowcase`, `automotive`, `workspace`, `workshopJourney`).
   - Do not copy her versions: theme, language and fonts would stop following the user's settings. `MotexaVisual` gets only item 4.
5. **Root `mobile/src/app/_layout.tsx` stays.** Her provider order (`Appearance → Language → Visual`) is identical. Her `MechanicType` wraps only the mechanic tree.
6. **Auth stays whole**: `requireAuth`, JWT, refresh rotation, login limiter, 4 kb auth parser, `/auth/me`. Her backend imports only `prisma`, `requireAuth` and `requireSuperAdmin` from me, and her optional `sid` claim is ignored. Her `auth.routes.ts`, `AuthSession`, `SessionStore.ts`, `/customer/register` and `/auth/mechanic/register` are not brought over.
7. **`backend/tests/auth-security.test.mjs` stays.**
   - Her Phase 1 files write no role.
   - APPROVE calls `promoteApplicant` in `services/applications.ts`, which is already allowed.
   - The test already asserts that `/auth/mechanic/register` answers 404, which enforces "no direct signup".
   - Her `own()` (role MECHANIC) widens to "MECHANIC, or a CUSTOMER who owns a `MechanicProfile`".
   - Her APPROVE adds `approvalBlocked()` + `promoteApplicant(tx, userId, "MECHANIC", actorId)`. SUSPEND and REACTIVATE stay on `verificationStatus`, so `provider-suspension.ts` stays two-kind.
8. **`server.ts` order, CORS, headers and startup checks stay.** No router on bare `/api` has a path-less guard (checked), so her routers mounted after the 8 mb parser are not intercepted. Her `server.ts`, `request-observability` and in-memory limiters are not brought over.
9. **`CustomerGarageCar` and My Garage delete stay.**
   - Her `ServiceRequest.vehicleId` and `IntelligenceCase.vehicleId` reference `CustomerGarageCar` with `ON DELETE SET NULL`. A request keeps her free-text `vehicle` snapshot, so a saved car can still be deleted.
   - Her 3 `customerVehicle.findFirst({id, customerId, archivedAt:null})` calls (`mechanic-service-requests.routes.ts:48`, `mobile-service.routes.ts:271`, `intelligence.routes.ts:164`) become `customerGarageCar.findFirst({ where: { id, userId } })`. The raw `FOR SHARE` on `"CustomerVehicle"` (line 48) changes to `"CustomerGarageCar"`.
   - `Consultation.vehicleId` (`RESTRICT`) is Phase 2.
10. **The `Notification` text format stays `"English||العربية"`.** Her writes go through `notify()` (item 9). The one create without `kind` (`mechanics.routes.ts:362`, "Application submitted") adds `kind: "APPLICATION"`.
11. **`geo.ts` and `cities.ts` stay.** Her presenters use `round3`, `inBox` and `canonicalCity`, and her Nominatim `workshop-city.ts` is dropped. Her `GET /service-requests/mechanic` gets a first-name-only presenter for NEW and finished requests: phone and address only while ACCEPTED or IN_PROGRESS, no ETA in search (`estimatedMinutes`), and no WhatsApp (`mechanics.routes.ts:335` `normalizeWhatsAppNumber` plus the community endpoints go).
12. **`ProviderFile`, `files.routes.ts`, `providerFiles.ts` and `ProviderMessage` stay.** Her documents stay in `MechanicDocument` + `MECHANIC_DOCUMENT_DIR` (item 2c). Her helper `documentDir()` currently lives in `services/mechanic-academic-verification.ts:50`, which is dropped, so the one line moves into her mechanics service.
13. **`mobile/tests/ui-system.test.mjs` `AREAS` stays.** Do not add `app/mechanic`; item 3 adds the containment test instead.
14. **Both apps' `tsconfig.json`, `eslint.config.js`, Expo, RN, Router and Prisma versions stay.** They are identical to hers.
15. **`.gitignore` stays.** `**/.private/` already covers her document folder.
16. **Phase scoping happens on her side, not mine:**
    - Her Phase 1 routers import Phase 2 modules: `mechanics.routes.ts`, `mechanic-service-requests.routes.ts`, `workshop.routes.ts`, `mobile-service.routes.ts`, `customer.routes.ts` and `intelligence/triage-recommendations.ts` reach consultation-policy, expert-community, mechanic-interview, zoom-meeting and academic-verification.
    - Her APPROVE requires a recorded PASSED interview, and a test when one exists. In Phase 1 that gate comes out of her `decision` handler.
    - Her mechanic tree contains Consultation\*, ExpertCommunity\* and Interview\* components (tabs in `MechanicAccountSpace`), which are hidden in Phase 1.
    - Her `useMobileMechanicTracking.ts` drops the indoor hook (item 5). `workshop.routes.ts` drops `test-arrive`.
17. **The lint baseline (78 errors / 102 warnings) stays the gate for my files.** Her folder's lint count is UNSURE (lint was not run). Count it separately rather than editing `eslint.config.js`.

---

## 4. UNSURE (needs the owner, Diala or a real run)

1. Kit folder name: `mobile/src/mechanic/` (any folder at the same depth as `components/` works).
2. "Mechanic screen trees" taken as `app/mechanic/**` only, so her admin `MechanicReviewScreen` and her customer `Owner*` screens are rebuilt. Confirm.
3. The transplant branch name, and whether `CLAUDE.md` "UI FREEDOM" applies to it.
4. `@gorhom/bottom-sheet` and `expo-blur` in Expo Go on the real phone.
5. `fuel` on My Garage cars (item 7).
6. The AI limiter number (item 13), and whether `EXPO_PUBLIC_OSRM_URL` is needed in Phase 1.
7. Licence of the 2 extra fonts. Both names match Google Fonts families, but I did not verify the licence.
8. Whether her 115 mechanic-tree files and 44 backend files compile with zero TypeScript errors at `fb548a7`. Nothing was compiled.

## 5. Suggested commit order (one item = one commit, the owner commits)

`1 → 2 → 3 → 4 → 6 (+7 if yes) → 8 → 9 → 10 → 11 → 12 → 13 → 14`, with item 5 any time after the owner approves it. Then the transplant starts with §2.

After each commit: backend and mobile `npx tsc --noEmit` = 0, plus the item's tests. After items 6 and 8: the full backend `npm test` (390) and mobile `node --test "tests/*.test.mjs"` (114 + new) on a migrated `motexa_prep`, with the prep API stopped.
