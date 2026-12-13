# Diala's code: analysis for the mechanics transplant

- **Author:** Claude Code. Read-only analysis. No file in either project changed except this report and the task log.
- **Date:** 2026-12-13
- **Her code:** `..\MOTEXA-partner`. It is a **git worktree of this repository**, in detached HEAD at `fb548a7` (= `origin/feature/motexa-full-platform`, 2026-12-12). The local branch named `feature/motexa-full-platform` points to `8ed2cb4`, which is a ui/blueprint merge. Use `fb548a7`. From here you can read any of her files with `git show fb548a7:<path>`.
- **My code:** `merge/prep-no-mechanics` at `d4c8748`. Socket IDs (D1–D12, B1–B26, M1–M33) come from `docs/merge/INVENTORY-claude.md` §7. The Codex inventory groups the same files differently. Every Codex row maps onto one of these IDs.
- **Task log:** `docs/agents/logs/2026-12-13-partner-analysis-claude.md`
- Nothing was installed, run, or connected to a database. "UNSURE" marks anything I could not prove by reading.

## 0. The ten facts that shape the merge

1. **Shared origin, separate histories.** `git merge-base fb548a7 merge/prep-no-mechanics` returns nothing. Her first 9 migrations are byte-identical to mine, from `20261009081440_init_auth` through `20261025120000_mechanic_onboarding`. Many backend files are identical or near-identical copies of the shared base: `admin-otp.routes.ts`, `password-reset.routes.ts`, `otp.service.ts`, `activation-link.service.ts`, `session-version.service.ts` and `seed/super-admin.ts` have 0 diff lines. Her `routes/mechanics.routes.ts` grew from the same file I deleted: it went from 535 lines at `378352f` to 792 lines, with the same `fail`/`MechanicError`/`text` helpers.
2. **She uses one `User` table and the same JWT.** The payload is HS256, 15 min, `sub` + `{role, sessionVersion}`, plus an optional `sid`. `res.locals.authUser = {id, role, status, sessionVersion}` has the same shape in both projects. Her routes therefore run behind **my** `requireAuth` without changes.
3. **Role name: `MECHANIC`, same as my old one.** She has **no `GARAGE_OWNER`, garages or staff mechanics**. A "workshop" is an attribute of the mechanic: `MechanicProfile.offersWorkshop`, `workshopName`, `workshopAddress` and `workshopLatitude/Longitude`. Every garage socket (B6, B7, B10, M2, M7, the garage parts of B14–B17 and D5–D7) can stay empty.
4. **Mechanics sign up directly.** `POST /api/auth/mechanic/register` creates a `MECHANIC` user with status `ACTIVE`, a `DRAFT` profile and **no email verification**. My model is different: a customer applies through Work with MOTEXA and approval promotes the role. This is the single biggest behaviour change in the transplant (§4, §11 step 4).
5. **Her module is much bigger than "mechanics".** It contains a mechanic onboarding pipeline (documents, question-bank test, interview scheduling with optional Zoom, document reviews, decision). It also has 3 customer service flows (workshop visit, on-site mobile mechanic, online consultation with chat and audio/video calls), an expert Q&A community with a WhatsApp hand-off, and an **AI car assistant**: a local Ollama LLM plus a rule-based knowledge base. Finally there is an academic licence verifier (Python OCR + ONNX, dev-only).
6. **Her schema has 32 models.** Ten share a name with mine. The real conflicts are `User.phoneNumber` vs my `User.phone`, `Notification` (she adds `kind`, `serviceRequestId`, `relatedUserId`), her `CustomerVehicle` against my `CustomerGarageCar`, and her `AuthSession` against my `RefreshToken` (§3).
7. **No route path clashes.** She has no `/garage` or `/catalog` paths. She uses the word "garage" in UI text only, for saved cars, which matches my My Garage. Her prefixes (`/api/mechanics`, `/api/service-requests`, `/api/workshop`, `/api/mobile-service`, `/api/consultations`, `/api/intelligence`, `/api/mechanic-workflow`, `/api/customer`) are free in my server (§5).
8. **Her mobile UI cannot be dropped in.** Her screens live in a flat `mobile/src/components/` folder (227 `.tsx` files). 174 files import `MechanicUI` (`MechanicPage`, `useMechanicTheme`…), which my `ui-system.test.mjs` forbids on provider and admin trees. The API client is her own (`mechanic-api.ts` + `SessionStore.ts`, raw `fetch`). Expo SDK, React Native and Router versions are **identical** to mine.
9. **Privacy gaps exist but are fixable.** A mechanic sees the customer's full name, typed phone and address on a NEW workshop request, and keeps seeing them after it ends. A customer gets a mechanic's WhatsApp number (with the mechanic's consent). The mobile search shows an invented ETA. Preview routes show fake workshops, ratings and reviews. Rate limits are in-memory. Consultations, the community and the AI write no audit rows (§9).
10. **No secrets are committed.** No `.env` is tracked. Her `.gitignore` covers `.env*`. A pattern scan found only placeholders: `postgresql://test:…@127.0.0.1:1/never_connect` in `backend/tests/expert-community.test.ts` and `intelligence-vehicle-assessment.test.ts`, and a test that reassigns `process.env.ZOOM_CLIENT_SECRET` in `backend/tests/assessment-package.test.mjs`. `backend/docs/zoom-interviews.md` names `ZOOM_CLIENT_SECRET=` with no value. No `node_modules` is committed.

---

## 1. Overview

### 1.1 What her branch contains

16 commits by `dialabakeer`, from 2026-09-29 to 2026-12-12. The last commit, `fb548a7` ("feat: complete mechanic service journeys and car owner workflows with initial AI integration"), alone touched 399 files (+67,289 / −854). Top level: `backend/`, `mobile/`, `docs/`, `README.md` (9 bytes), `.gitignore`.

| Folder | What is inside |
|---|---|
| `backend/src/routes` (20 files) | auth, admin, admin invitations/OTP, password reset (shared base); mechanics, mechanic-registration, mechanic-workflow, mechanic-service-requests, workshop, workshop-engagement, workshop-repair, mobile-service, consultation(+communications), expert-community, customer(+vehicles), intelligence, account-profile |
| `backend/src/services` (24) | mechanic policy/progress/services/interview/academic verification, consultation policy/media/turn, zoom-meeting, workshop city/engagement/repair, mobile-service policy, indoor tracking, vehicle photo, auth session, login limit, email, OTP, password reset |
| `backend/src/intelligence` (18) | AI assistant: diagnostic engine, knowledge base/retrieval/expansion, safety rules, Ollama provider, case store, feedback, service hand-off, triage |
| `backend/prisma` | `schema.prisma` (32 models), 29 migrations, `data/mechanic-questions.v3.ar.json` (question bank) |
| `backend/tests` (35) | `node:test` files that import `../dist/*` (they need a build) and use `DATABASE_URL` from `.env` |
| `backend/evaluation`, `backend/scripts` | AI benchmark results (JSON) and runners |
| `backend/models/ollama` | Ollama **manifests only** (no weights): `qwen3:4b`, `qwen2.5:7b`, `model-lock.json` |
| `mobile/src/app` (30 route files) | Mostly one-line stubs that re-export a component: `customer/index.tsx → components/CustomerWorkspace`, `mechanic/index.tsx → components/MechanicApplication`, `mechanics-admin/index.tsx → components/MechanicReviewScreen`. Plus `admin/(tabs)/*` (super admin), `auth/*` and dev/preview routes |
| `mobile/src/components` (299 files) | Every screen and helper, flat |
| `mobile/assets` | 135 images (100 MB), 58 fonts (7.9 MB), cinematic (13.6 MB), 3 videos (1.6 MB) |
| `docs/` | Design and journey notes, the handoff note `MOTEXA_HANDOFF_2026-11-23.txt`, `mechanic-verification/` (OCR + ONNX runtime, 20 synthetic licence samples), `cinematic/`, `workshop-owner-current/` screenshots |

### 1.2 Stack and versions (hers vs mine)

| Area | Mine (`merge/prep-no-mechanics`) | Hers (`fb548a7`) | Note |
|---|---|---|---|
| Node | not pinned (v24.21.0 on this PC) | not pinned (`@types/node ^24.19.1`) | same |
| Express | `^5.0.0` | `^5.0.0` | same |
| Prisma / client / adapter-pg | `^7.10.0`, client generated to `src/generated/prisma` | `^7.10.0`, same output path, same `PrismaPg` singleton in `src/prisma.ts` | same. Her `prisma.ts` has **no** `motexa_dev`/test-DB guard |
| argon2, jsonwebtoken, pg, sharp, nodemailer, resend, dotenv, cors | as listed in INVENTORY §1 | identical ranges | same |
| Backend extras | `@gltf-transform/*`, `meshoptimizer` (3D) | none | hers is a subset of mine |
| Module system | ESM, NodeNext, `.js` suffix | ESM, `.js` suffix | same |
| Validation | hand-written | hand-written (no Zod) | same |
| Expo SDK / expo-router | `~57.0.26` / `~57.0.24` | `~57.0.26` / `~57.0.24` | same |
| React Native / React | `0.86.3` / `19.2.3` | `0.86.3` / `19.2.3` | same |
| TypeScript (mobile) | `~6.0.3` | `~6.0.3` | same |
| reanimated / worklets / gesture-handler / screens / maps / webview | `4.5.1` / `0.10.1` / `~2.32.0` / `~4.26.0` / `1.27.2` / `13.16.1` | identical | same |
| Mobile packages only she has | — | `@gorhom/bottom-sheet ^5.2.14`, `expo-asset`, `expo-blur`, `expo-sensors` | JS libraries, or modules bundled in Expo Go. UNSURE until tried on the phone, but all are in the Expo Go SDK 57 set |
| Mobile packages only I have | `@expo-google-fonts/ibm-plex-mono`, `expo-image-manipulator` | — | |
| Minor bumps | `expo-image-picker ~57.0.20`, `expo-location ~57.0.21` | `~57.0.21`, `~57.0.23` | patch level |
| `mobile/app.config.js` | — | adds the `react-native-maps` plugin when `GOOGLE_MAPS_ANDROID_API_KEY` is set (dev builds only) | not needed in Expo Go |
| `mobile/eas.json` | — | dev/preview/prod build profiles | EXTRA, ignore |

**Verdict:** the stacks are the same. Nothing needs upgrading or downgrading. None of her 4 extra mobile packages is required if her screens are rebuilt on my kit.

### 1.3 Why the repo is so big (~110 MB download, 161 MB checked out)

The HEAD tree holds 959 files and 161,151,019 bytes (153.7 MiB). Across her whole history, blobs total 157 MB raw and 139 MB compressed. PNG, fonts and ONNX barely compress, so a zip or pack lands around 110–140 MB. **There is no committed `node_modules`, and history holds no large deleted files.**

| Bytes | Files | Path | What |
|---|---|---|---|
| 99.9 MB | 135 | `mobile/assets/images/` | AI-style renders, each 1.7–3.2 MB PNG: `owner-cabin-*-v5.png`, `owner-brand-*-v5.png`, `owner-studio-*`, `motexa-*-atlas.png`, `home-service-parts-store.png` (3.2 MB)… Many are versioned iterations (v1…v11) |
| 13.6 MB | 21 | `mobile/assets/cinematic/` | Cinematic home frames, including `generated/EXT_HERO_rejected_20261118.png`, a **rejected** asset that is still committed |
| 10.5 MB | 7 | `docs/mechanic-verification/runtime/` | `squeezenet.onnx` (5.0 MB), `eng.traineddata` (4.1 MB), `ara.traineddata` (1.4 MB) |
| 9.2 MB | ~41 | `docs/cinematic/` | Reference frames, hotspots, evidence screenshots |
| 7.9 MB | 58 | `mobile/assets/fonts/` | Font files |
| 2.4 MB | 21 | `docs/mechanic-verification/dataset/` | 20 synthetic licence images |
| ~4 MB | ~30 | `docs/workshop-owner-current/*.png`, `mobile/docs/*.png`, `mobile/owner-*.png`, `mobile/tests/*.png` | Screenshots |
| 1.6 + 1.3 MB | 3 + 7 | `mobile/assets/videos/`, `mobile/public/hero/` | Video and web hero |
| 0.6 MB | 2 | `backend/package-lock.json`, `mobile/package-lock.json` | Lockfiles |
| 0.36 MB | 1 | `mobile/motexa-workshop-review.txt` | A source dump (concatenated `.tsx` files); a stray file |

Other stray files: `backend/gitignore` (no dot), `mobile/src/components/MechanicReviewScreen-editor-backup.txt` and `mobile/src/components/mechanic-onboarding.test.mjs` (a test inside components). The real **source code is under 5 MB**.

**Transplant rule:** copy no binary folder wholesale. Pick the few images the new screens actually use (§11 step 7).

---

## 2. Feature inventory

Legend: **ONLY HERS**: no equivalent in my project. **OVERLAPS MINE**: both have it; the "Better" column says whose is more complete. **COPY OF MINE**: the shared base, where mine is newer or identical.

| # | Feature | Where (hers) | Class | Better / what hers adds |
|---|---|---|---|---|
| 1 | Mechanic self-registration | `routes/mechanic-registration.routes.ts`, `components/MechanicRegistration.tsx`, `app/choose-role.tsx` | OVERLAPS MINE (Work with MOTEXA) | **Mine** is the model to keep: customer applies, approval promotes, email verified. Hers adds nothing needed, and lacks email verification |
| 2 | Mechanic application wizard (profile, 6 specializations, 3 service modes, documents, submit, progress) | `routes/mechanics.routes.ts` (`/me*`), `services/mechanic-policy.ts`, `mechanic-services.ts`, `mechanic-progress.ts`; `components/MechanicApplication.tsx` (39 KB) and ~25 `Mechanic*.tsx` | ONLY HERS (my copy was deleted) | Hers is the evolved version of my deleted one, with service modes, workshop/on-site/online, coverage areas, progress panel and resubmission versioning |
| 3 | Mechanic review by `MANAGE_MECHANICS` admin (queue, dossier, interview, decision, suspend/reactivate) | `mechanics.routes.ts` (`/admin*`), `components/MechanicReviewScreen.tsx` (65 KB), `MechanicReviewHub/Brief/Studio`, `app/admin/mechanics/[id].tsx` | ONLY HERS | Hers adds interview **scheduling** (in person/online/phone, time zone, mechanic confirmation, simulation flag, optional Zoom auto-meeting) and `submissionVersion` guards |
| 4 | Question bank + professional tests + per-document review + applicant↔admin messages | `routes/mechanic-workflow.routes.ts`, `MechanicQuestion/Test/TestItem/DocumentReview/Message`, `prisma/data/mechanic-questions.v3.ar.json`, `scripts/seed-mechanic-question-drafts.ts`, `components/MechanicAssessmentPackage.tsx` | ONLY HERS | — |
| 5 | Academic licence verification (OCR + image classifier, bulk approve) | `services/mechanic-academic-verification.ts`, `docs/mechanic-verification/*` (Python `verify.py`, `squeezenet.onnx`, tesseract data) | ONLY HERS (research) | Active only when `MOTEXA_ACADEMIC_VERIFICATION=1`, `NODE_ENV≠production` **and** the DB is `motexa_academic` on localhost. Otherwise inert |
| 6 | Workshop visit requests (customer → chosen mechanic; NEW → ACCEPTED/DECLINED → IN_PROGRESS → COMPLETED; 24 h response expiry; optional visit time; issue photo) | `routes/mechanic-service-requests.routes.ts`, `services/workshop-engagement.ts`; UI `WorkshopVisitDirectory`, `WorkshopBookingOptions`, `OwnerBooking`, `CustomerRequests`, `MechanicServiceRequests` | ONLY HERS (replaces my deleted `MechanicRequest`) | My old flow had on-site/workshop modes with EN_ROUTE/ARRIVED. Hers splits into 3 flows (rows 6–9) |
| 7 | Workshop journey (customer drives to the workshop; optional live share to the mechanic; arrival check by GPS) and workshop repair stages (diagnose → proposal → approval → repair → complete) | `routes/workshop.routes.ts`, `workshop-repair.routes.ts`, `WorkshopJourney`, `WorkshopRepair`; UI `WorkshopJourney.tsx`, `WorkshopRepairPanel.tsx`, `Spatial*.tsx` | ONLY HERS | Includes dev-only "indoor tracking"/`test-arrive` (`services/indoor-tracking-policy.ts`, only when `NODE_ENV=development`) |
| 8 | On-site mobile mechanic (search near a point, 10 min offer, accept, depart, live mechanic position 30 s freshness, arrive within GPS radius, diagnose, proposal, customer approval, repair progress %, completion, rating) | `routes/mobile-service.routes.ts`, `services/mobile-service-policy.ts`, `MobileService`, `MobileIssuePhoto`; UI `MobileMechanicBooking`, `MobileServiceDetail`, `MobileMechanicAvailability`, `useMobileMechanicTracking` | ONLY HERS | — |
| 9 | Online consultation (match → room → chat with media/voice notes → audio/video calls by WebRTC in a WebView with TURN/STUN → report → rating; transfer to a workshop/on-site request) | `routes/consultation*.routes.ts`, `services/consultation-*.ts`, `Consultation*` models; UI `OnlineConsultationWorkspace`, `ConsultationCalls`, `ConsultationPeer.tsx` + `consultation-peer.ts` | ONLY HERS | — |
| 10 | Expert community (public Q&A, expert replies, follow-ups, selected answer) + WhatsApp click-to-chat with consent | `routes/expert-community.routes.ts`, `services/expert-community.ts`, `ExpertQuestion/Entry`; UI `ExpertCommunity`, `ExpertDirectory`, `ExpertCommunityContact` | ONLY HERS | — |
| 11 | **AI car assistant** (symptom chat, safety triage, possible causes with evidence and citations, vehicle assessment, hand-off to booking or tow, mechanic-confirmed diagnosis feedback) | `backend/src/intelligence/*`, `routes/intelligence.routes.ts`; UI `IntelligenceWorkspace.tsx` (39 KB), `VehicleAssessmentPanel`, `IntelligenceBookingOffer` | ONLY HERS | My AGENTS.md lists "AI diagnosis" as planned. See §7 |
| 12 | Customer saved cars ("garage") | `routes/customer-vehicles.routes.ts`, `CustomerVehicle`; UI `OwnerGarage`, `OwnerVehicleEditor`, `OwnerVehicleCard`, `OwnerCarPhotoPicker` | OVERLAPS MINE (`CustomerGarageCar`, `/api/catalog/garage*`, My Garage + 3D) | **Mine** (generations, 3D, parts fit). Hers adds `fuel`, a user car photo stored as bytes, soft archive (`archivedAt`), idempotent create (`clientVehicleId`) and a `version` lock |
| 13 | Customer signup | `routes/customer.routes.ts` `POST /register`, `app/auth/signup.tsx` | OVERLAPS MINE | **Mine**: email OTP, status PENDING until verified. Hers creates the user ACTIVE with no verification |
| 14 | Customer account edit (name, phone) | `customer.routes.ts` `/account`, `CustomerAccount.tsx` | OVERLAPS MINE (UNSURE where mine edits the phone) | Small |
| 15 | Notifications inbox | `/api/customer/notifications`, `/api/mechanics/notifications`, per-request `kind` | OVERLAPS MINE (`/api/notifications`, `notify()` EN‖AR) | **Mine** (bilingual, one inbox). Hers adds `kind` + `serviceRequestId` links |
| 16 | Login, refresh, logout | `routes/auth.routes.ts`, `services/auth-session.service.ts`, `AuthSession`, `components/SessionStore.ts` | OVERLAPS MINE | **Mine** (DB rate limiter, refresh rotation + family revoke, always on). Her refresh sits behind `MOTEXA_SESSION_RENEWAL_ENABLED` and the client opting in (`renewableSession`). Her login limiter is in-memory |
| 17 | Admin profile name edit | `routes/account-profile.routes.ts` (`PATCH /api/auth/profile`) | ONLY HERS (small) | Optional |
| 18 | Super Admin dashboard, providers, activity feed, service-request overview | `routes/admin.routes.ts` (+`/service-requests`, `/activity`), `app/admin/(tabs)/*`, `SuperAdminControlCenter.tsx`, `administration.tsx` (60 KB) | OVERLAPS MINE | **Mine** (tow, parts, departments). Hers adds the mechanics KPIs, a redacted cross-mode request list and an audit activity feed |
| 19 | Admin invitations + OTP activation | `admin-invitations.routes.ts`, `admin-otp.routes.ts`, `auth/admin-activation.tsx`, `ActivationExperience.tsx` | COPY OF MINE | Mine is newer (315 vs 268 lines; mine has the 4 kb parser and more). `admin-otp.routes.ts` is identical |
| 20 | Password reset | `password-reset.routes.ts` (identical), `services/password-reset*.ts` (7–25 diff lines), `PasswordRecoveryScreen.tsx` | COPY OF MINE | Mine |
| 21 | Tow and parts | Only the `UserRole` values `PARTS_PROVIDER`, `TOW_PROVIDER`, counts in the admin dashboard, and the login role chips `parts`/`towing` with no screens | COPY OF MINE (stubs) | **Mine** entirely. Her AI can recommend `TOWING` (`CONTACT_ROADSIDE_ASSISTANCE`), which is a plug point into my tow flow |
| 22 | Request observability (request id, uniform 500) | `middleware/request-observability.ts`, `/api/ready` | ONLY HERS (small) | Optional |
| 23 | City lookup | `services/workshop-city.ts`: Nominatim for **Nablus/Ramallah only** | OVERLAPS MINE (`geo.ts CITY_CENTRES`, 22 cities, offline) | **Mine** |
| 24 | Design/preview/dev routes with fixtures | `app/customer-preview.tsx`, `customer-cinematic-preview.tsx`, `customer-motion-proof.tsx`, `customer-care-review.tsx`, `design-review.tsx`, `auth/mechanic-preview.tsx`, `(dev)/cinematic-lab.tsx`; `components/data/mock.ts`, `customer-preview-api.ts`, `realtime/MockRealtimeService.ts` | ONLY HERS (dev) | Drop. They show fake workshops, ratings and reviews (§9) |
| 25 | Look and feel: launch film, role chooser, Owner*/Spatial*/Cinematic* scenes | `LaunchExperience`, `choose-role.tsx`, `Owner*.tsx` (~80 files), `Spatial*.tsx`, `cinematic/*` | ONLY HERS | My UI system wins (mandatory). Her visuals are optional inspiration |

---

## 3. Her schema

Source: `backend/prisma/schema.prisma` (741 lines) and `backend/prisma/migrations/` (29 folders + `migration_lock.toml`, postgresql).

### 3.1 Conventions

| Topic | Hers | Mine | Fit |
|---|---|---|---|
| IDs | `String @id @default(uuid())` everywhere. Exceptions: `ConsultationSignal.id Int @default(autoincrement())`; 1:1 children keyed by `requestId` (`WorkshopJourney`, `MobileService`, `WorkshopReview`, `WorkshopRepair`, `ConsultationHandoff`); composite `@@id` on `ConsultationInvitation`, `ConsultationPresence` | uuid everywhere | DIRECT (the one Int id is internal) |
| Status fields | **Free `String` + SQL `CHECK`**: `ServiceRequest.status` (NEW, ACCEPTED, IN_PROGRESS, COMPLETED, DECLINED, CANCELLED), `mode` (WORKSHOP, ON_SITE, ONLINE), `MobileService.stage`, `Consultation.status`, `ConsultationCall.status/kind`, `WorkshopJourney.state`, `WorkshopRepair.stage`, `MechanicQuestion.reviewStatus/difficulty`, `CustomerVehicle.fuel`. Only enum: `MechanicVerificationStatus` | Prisma enums | ADAPT is possible, but **keep her strings + CHECKs**. Converting means rewriting every query. Note it as a convention exception |
| Binary data | **Stored in Postgres `Bytes`**: `ServiceRequest.issuePhotoBytes`, `MobileIssuePhoto.bytes`, `ConsultationMedia.bytes` (voice/video notes), `ConsultationAvailability.avatar`, `CustomerVehicle.photoBytes` | files on disk via `ProviderFile` + `storage/` | ADAPT/decision. Keep `bytea` for the first transplant (it works and is private by query). Watch DB size |
| Mechanic documents | On disk in `MECHANIC_DOCUMENT_DIR` (default `.private/mechanic-documents`), row `MechanicDocument {kind IDENTITY/CERTIFICATE/WORKSHOP_PROOF, storageKey}` | `ProviderFile` (private) | ADAPT/decision (§11 step 3) |
| Timestamps | `createdAt` + `updatedAt` on most; state timestamps as separate columns | same | DIRECT |
| Partial unique indexes (raw SQL) | One ACCEPTED/IN_PROGRESS request per mechanic (`20261116170000`); one active saved vehicle per owner; one open mobile request per customer/mechanic (`20261130123000`); one MATCHING/ACTIVE consultation and one RINGING/ACTIVE call (`20261130160000`); one selected community answer | same technique (garage migration) | DIRECT. Copy the SQL into the new migration |
| Audit | Same `AuditLog` model | same | DIRECT |

### 3.2 Models and conflicts with mine

| Her model | In mine? | Conflict / decision |
|---|---|---|
| `User` | yes | Shape differs. Hers has `phoneNumber String?`, mine has `phone String?`. Hers has no `EmailVerificationOtp`/`RefreshToken` relations, adds ~16 back-relations, and has no `TOW_DRIVER`. **Keep mine.** Add only her back-relations. Rename `phoneNumber` → `phone` in the code we port (only `customer.routes.ts` uses `User.phoneNumber`, and we drop it) |
| `enum UserRole` | yes | Hers: SUPER_ADMIN, ADMIN, CUSTOMER, **MECHANIC**, PARTS_PROVIDER, TOW_PROVIDER. Mine has no MECHANIC and adds TOW_DRIVER. `ALTER TYPE "UserRole" ADD VALUE 'MECHANIC'` |
| `enum AccountStatus`, `InvitationStatus`, `AdminPermission`, `AdminInvitation`, `AdminInvitationOtp`, `AuditLog`, `PasswordResetRequest` | yes | Identical or near-identical. Keep mine |
| `Notification` | yes | **Same name, different shape.** She adds `kind String @default("APPLICATION")`, `serviceRequestId String?` (FK cascade + index), `relatedUserId String?`. Her text is English only; mine stores `"EN‖AR"`. Decision: **add her 3 nullable columns to mine** (additive). Her `/mobile-service/updates`, `/requests/:id/notifications/read` and the mobile kinds depend on them. Convert her `title/body` writes to my `notify()` with EN+AR |
| `AuthSession` | no (I have `RefreshToken`) | Drop. Her mobile must use my `/api/auth/refresh` |
| `MechanicEmailCheck` | no | **Dead**: no route writes it, only 2 tests mention it. Drop |
| `CustomerVehicle` | no (I have `CustomerGarageCar` + `CustomerCar`) | **Semantic duplicate of My Garage.** Drop. Repoint `ServiceRequest.vehicleId`, `Consultation.vehicleId` (**required**, `Restrict`) and `IntelligenceCase.vehicleId` to `CustomerGarageCar.id`. Her code reads `make, model, year, fuel`: mine has no `fuel`. Either add `fuel String?` to `CustomerGarageCar` (additive, CHECK PETROL/DIESEL/HYBRID/ELECTRIC) or let the AI snapshot omit fuel. Her `archivedAt` filter becomes "row exists" (mine hard-deletes saved cars; Consultation `Restrict` would then block deletion → decide, §10) |
| `MechanicProfile` | was mine (dropped by `20261211120000`) | **Same name, new shape** vs my old one. Hers: city, phoneNumber, nationalId, `*DocumentUrl` (legacy, never returned), specializations, years, summary, offersWorkshop/OnSite/Online, workshop name/address/lat/lng, coverageAreas, mobileAvailableAt + mobileLat/Lng, verificationStatus, review*, interview* (10 columns), ministryStatus, submittedAt/submissionVersion, termsAcceptedAt. Recreate from **her** shape in the new migration |
| `MechanicDocument`, `MechanicDocumentReview`, `MechanicQuestion`, `MechanicTest`, `MechanicTestItem`, `MechanicMessage` | `MechanicDocument` existed in my old schema with another shape | Recreate from hers |
| `ServiceRequest` (+`WorkshopJourney`, `WorkshopReview`, `WorkshopRepair`, `MobileService`, `MobileIssuePhoto`) | no (my old `MechanicRequest` is gone) | New. `customer`/`mechanic` FKs use `Restrict`. My user deletion paths (if any) must account for this. UNSURE whether mine deletes users anywhere |
| `Consultation*` (9 models), `ExpertQuestion`, `ExpertEntry` | no | New (EXTRA) |
| `IntelligenceCase/Turn/Feedback/Handoff` | no | New (EXTRA, AI) |

### 3.3 Enums

Only one real enum is new: `MechanicVerificationStatus {DRAFT, PENDING, NEEDS_COMPLETION, VERIFIED, REJECTED, SUSPENDED}`. It has exactly the values my old enum had, and `20261211120000_remove_mechanics` dropped the type, so it can be recreated with `CREATE TYPE`.

### 3.4 Migrations

| Range | Status vs my DB |
|---|---|
| `20261009081440_init_auth` … `20261025120000_mechanic_onboarding` (9) | **Same name, same SQL** as mine. Already applied in `motexa_prep` (and later undone by my own migrations) |
| `20261026140000_mechanic_admin_workflow` … `20261206150000_expert_community` (20) | **Only hers.** Every timestamp sorts **before** my `20261211120000_remove_mechanics`. Never copy them as folders: `migrate deploy` would try to apply old-dated migrations on top of a schema they do not expect, and the rule is additive and after the tail. Hand-merge their SQL into **one** new folder dated after `20261211120000` (for example `20261214090000_mechanics_core`) |

The SQL to carry over (CHECKs, partial indexes, FKs) is in: `20261027120000_question_bank_review`, `20261114130000_mechanic_interview_appointments`, `20261115140000_service_requests`, `20261116170000_one_active_service_per_mechanic`, `20261116210000_workshop_journey`, `20261127110000_workshop_visit_preferences`, `20261130123000_mobile_mechanic`, `20261130160000_online_consultation` (the biggest, about 226 lines), `20261130173000_workshop_engagement`, `20261130193000_workshop_repair`, `20261202130000/153000/173000_intelligence_*` and `20261206150000_expert_community`. Skip `20261115170000_customer_vehicles`, `20261116090000_customer_vehicle_management`, `20261116220000_customer_vehicle_photo`, `20261115180000_customer_contact` (User.phoneNumber) and `20261203120000_auth_sessions`.

---

## 4. Her auth and users

| Question | Answer from her code |
|---|---|
| Own login or shared User? | **Shared `User` table.** One account, one role. `POST /api/auth/login` (argon2, in-memory limiter `services/login-limit.service.ts` keyed by IP + email hash) returns `{accessToken, refreshToken?, user{id, fullName, email, role, status, adminPermissions}}`, the same shape as mine |
| Token | JWT HS256, 15 min, `sub`, `{role, sessionVersion, sid?}`. Her `requireAuth` also checks `AuthSession` when `sid` is present. **Mine ignores `sid`**, so her tokens are not needed. Her mobile simply uses my tokens |
| Refresh | `POST /api/auth/session/refresh` + `/session/revoke`, only when `MOTEXA_SESSION_RENEWAL_ENABLED=true` and the client sent `renewableSession:true`. Lifetime 7 days (12 h for admins). Replace with my `/api/auth/refresh` + `/logout` |
| Roles | `SUPER_ADMIN`, `ADMIN` (+ `AdminPermission` strings `MANAGE_MECHANICS`, `MANAGE_SPARE_PARTS`, `MANAGE_TOWING`), `CUSTOMER`, `MECHANIC`. `PARTS_PROVIDER`/`TOW_PROVIDER` exist but have no screens. `/auth/me` refuses them (403) |
| Guards | `requireAuth`, `requireSuperAdmin` (`middleware/auth.middleware.ts`, 118 lines). Everything else is **inline**: `own()` (role MECHANIC) and `reviewer()` (SUPER_ADMIN, or ADMIN with a `MANAGE_MECHANICS` row; same semantics as my removed `requireMechanicsAdmin`) in `mechanics.routes.ts`; `isReviewer/requireReviewer/access()` in `mechanic-workflow.routes.ts`; `role(res,'CUSTOMER')` / `actor(res,'MECHANIC')` in the request routers; `requireVerifiedMechanic` in `services/mechanic-policy.ts` (role MECHANIC + profile VERIFIED) |
| Mechanic sign-up | Direct, public: `POST /api/auth/mechanic/register {fullName, email, phoneNumber, city, password (8–128, upper/lower/digit/symbol), acceptTerms}` creates User `MECHANIC` + `ACTIVE` + `MechanicProfile{verificationStatus: DRAFT}`. In-memory IP limit of 20/hour. **No email verification** |
| Mechanic approval | The mechanic fills `PUT /api/mechanics/me` and uploads `IDENTITY`, `CERTIFICATE` (+ `WORKSHOP_PROOF` if offering workshop) → `POST /me/submit` (status PENDING, `submissionVersion++`, admins notified). The reviewer may assign a test package from the question bank (`/api/mechanic-workflow/applications/:userId/assessment-package`), review each document, schedule an interview (the mechanic confirms it), record PASSED/FAILED, then `POST /admin/:userId/decision` (APPROVE, NEEDS_COMPLETION, REJECT, SUSPEND, REACTIVATE). APPROVE requires a complete profile and documents, a recorded PASSED interview, and, when a test exists, a passed reviewed test with every current required document reviewed. **The role never changes** (the user is MECHANIC from sign-up). Only `verificationStatus` gates service endpoints |
| Customer sign-up | `POST /api/customer/register`: CUSTOMER + **ACTIVE**, no OTP |
| Garages | None. A workshop is part of the mechanic profile |
| Admins | Same invitation + OTP flow as mine (shared base) |

**Fit with mine:** keep my auth completely and drop her `auth.routes.ts` changes, `AuthSession`, `customer /register`, `mechanic-registration.routes.ts` and `SessionStore.ts`. The model gap is **who is a mechanic before approval**. Two options:
- **(A) Recommended, matches my rules:** a CUSTOMER applies (`POST /api/apply/mechanic`), which creates her `MechanicProfile` DRAFT on the customer account. Her `/api/mechanics/me*` routes accept "MECHANIC, or a CUSTOMER who owns a MechanicProfile" (change `own()`). APPROVE calls my `promoteApplicant` (CUSTOMER→MECHANIC, `sessionVersion++`, `ROLE_PROMOTED`). SUSPEND/REACTIVATE keep the role and change only `verificationStatus` (or use my `provider-suspension` pattern).
- **(B)** Keep her direct sign-up, but route it through my `/api/auth/register`-style OTP, and add a `role: MECHANIC` choice. This contradicts "ordinary registration is customer-only" (Codex inventory, mobile row on `signup.tsx`).

---

## 5. Her backend

### 5.1 Server (`backend/src/server.ts`)

`requestContext()` → `cors()`. CORS is **open to every origin** unless `MOTEXA_CORS_ORIGINS` is set. Then one global `express.json({limit:'8mb'})` serves **all** routes, including auth. 14 routers are mounted, followed by `unexpectedErrorHandler()`. Three `setInterval` sweepers run: mobile requests every 15 s, consultations every 15 s, workshop expiry every 30 s. The server binds to `127.0.0.1` in development unless `MOTEXA_BIND_HOST` is set, so a phone on the LAN cannot reach it by default. There is no `startupSecurity()`, no security headers and no `trust proxy` setting.

**Do not copy her `server.ts`.** Mount her routers in mine (B1).

### 5.2 Full endpoint list

Guard legend: **Auth** = `requireAuth`. **SA** = `requireSuperAdmin`. **Rev** = SUPER_ADMIN or ADMIN+`MANAGE_MECHANICS` (inline). **Mech** = role MECHANIC (inline). **VMech** = MECHANIC + profile VERIFIED. **Cust** = role CUSTOMER. **Party** = the request's customer or mechanic.

| Mount | Method + path | Guard | Keep? |
|---|---|---|---|
| — | GET `/api/health`, GET `/api/ready` (DB ping, optional TURN check) | public | mine has health; `/ready` optional |
| `/api/auth` | POST `/login` | public + in-memory limiter | drop (mine) |
| | POST `/session/refresh`, POST `/session/revoke` | public (refresh token) | drop (mine `/refresh`, `/logout`) |
| | GET `/me` | Auth (SA, ADMIN, MECHANIC, CUSTOMER only) | drop (mine is richer) |
| | POST `/admin/verify-invitation`, POST `/admin/activate` | public (token) | drop (mine) |
| | PATCH `/profile` (admin full name) | Auth + ADMIN/SA inline | optional EXTRA |
| `/api/auth/mechanic` | POST `/register` | public + in-memory IP limit | **drop** (option A) |
| `/api/auth/password-reset` | POST `/request-otp`, `/verify-otp`, `/reset` | public | drop (identical to mine) |
| `/api/auth/admin` | GET `/open-invitation`, POST `/request-otp`, `/verify-otp` | public | drop (identical) |
| `/api/admin-invitations` | POST `/`, GET `/`, PATCH `/:id/revoke`, PATCH `/:id/status` | Auth + SA | drop (mine) |
| `/api/admin-management` | GET `/`, `/dashboard`, `/providers` | Auth + SA | merge her mechanics counts into mine (B18) |
| | GET `/service-requests` (redacted: id, mode, status, dates) | Auth + SA | port (EXTRA) |
| | GET `/activity` (redacted audit feed, scope all/administrators/mechanics/parts/towing) | Auth + SA | optional EXTRA |
| `/api/customer` | POST `/register` | public + in-memory limiter | **drop** (mine) |
| | GET/PATCH `/account` | Auth + Cust | drop (UNSURE: check that mine can edit the phone) |
| | GET `/notifications`, POST `/notifications/:id/read` | Auth + Cust | drop (mine `/api/notifications`) |
| | GET `/workshop-city?city=nablus|ramallah` (Nominatim) | Auth + Cust | drop (use my `CITY_CENTRES`) |
| | GET `/vehicles`, POST `/vehicles`, GET `/vehicles/:id/photo`, POST `/vehicles/:id/select`, PATCH `/vehicles/:id`, DELETE `/vehicles/:id` | Auth + Cust | **drop** (My Garage `/api/catalog/garage*`) |
| | GET `/mechanics?mode=&city=`, GET `/mechanics/:id?mode=` (approved, active, by mode; workshop ratings) | Auth + Cust | **port** (move into a `mechanic-catalog.routes.ts`) |
| `/api/mechanics` | GET `/options` | Auth (any role) | port |
| | GET `/me/progress`, GET `/me`, PUT `/me`, PATCH `/me/service-profile`, POST `/me/documents` (base64 ≤ 5 MB, PNG/JPEG/PDF magic check), POST `/me/submit`, POST `/me/interview/confirm` | Auth + Mech | port (option A: allow the applicant CUSTOMER) |
| | GET `/me/service-access` | Auth + VMech | port |
| | GET `/notifications`, POST `/notifications/:id/read` | Auth (any role) | drop (mine) |
| | GET `/documents/:id` (base64 JSON; audit `MECHANIC_DOCUMENT_VIEWED`) | Auth + owner or Rev | port |
| | GET `/admin?status=&mode=&cursor=`, GET `/admin/:userId` | Auth + Rev | port |
| | POST `/admin/academic-verification/bulk` | Auth + Rev (404 unless academic mode) | **skip** |
| | POST `/admin/:userId/interview/schedule`, POST `/admin/:userId/interview`, POST `/admin/:userId/decision` | Auth + Rev | port |
| `/api/mechanic-workflow` | GET/POST `/questions`, PUT `/questions/:id`, POST `/questions/:id/review` | Auth + Rev | port |
| | GET `/applications/:userId/tests` | Auth + Rev or the mechanic himself | port |
| | GET `/applications/:userId/question-suggestions`, POST `/applications/:userId/assessment-package`, POST `/applications/:userId/tests`, POST `/tests/:id/review`, GET/POST `/applications/:userId/reviews` | Auth + Rev | port |
| | POST `/tests/:id/submit` | Auth + Mech (own test) | port |
| | GET/POST `/applications/:userId/messages` (applicant ↔ admin thread) | Auth + Rev or the owner | port |
| | POST `/notifications/read-all` | Auth | drop (mine `/api/notifications/read-all`) |
| `/api/service-requests` | POST `/` (create; `clientRequestId` idempotency) | Auth + Cust | port |
| | GET `/mechanic` | Auth + VMech | port (**privacy fix**) |
| | GET `/customer` | Auth + Cust | port |
| | GET `/:id/photo` | Auth + Party | port |
| | POST `/:id/action` (ACCEPT, DECLINE, START, COMPLETE; `version` lock; one active job per mechanic) | Auth + Mech (locks the verified profile) | port |
| | POST `/:id/cancel` | Auth + Cust | port |
| | GET/POST `/:id/messages` (workshop chat) | Auth + Party (read ACCEPTED..COMPLETED, write ACCEPTED/IN_PROGRESS) | port |
| | POST `/:id/review` (1–5 + text) | Auth + Cust, COMPLETED | port |
| | GET/POST `/:id/repair` (repair stages) | Auth + Party | port |
| `/api/workshop` | GET/PUT `/location` | Auth + Mech (PUT requires a verified workshop) | port |
| | GET `/requests/:id` | Auth + Party | port |
| | POST `/requests/:id/:action` (`start`, `point`, `stop`, `arrive`, `test-arrive`) | Auth + Cust (`test-arrive` dev only) | port; drop `test-arrive`/indoor |
| `/api/mobile-service` | GET/PUT `/availability` | Auth + Mech | port |
| | POST `/mechanics/search` | Auth + Cust | port (**remove the ETA**) |
| | POST `/requests` | Auth + Cust | port |
| | GET `/updates`, GET `/requests/active`, GET `/requests/:id`, POST `/requests/:id/notifications/read` | Auth + Party | port |
| | POST `/requests/:id/action` (13 transitions + CANCEL) | Auth + Party (per transition) | port |
| | POST `/requests/:id/tracking/:operation` | Auth + Mech, EN_ROUTE | port |
| | GET `/requests/:id/photos/:photoId`, GET/POST `/requests/:id/messages` | Auth + Party | port |
| `/api/consultations` | GET/PUT `/availability` | Auth + Mech | port (EXTRA) |
| | GET `/mechanics`, POST `/` | Auth + Cust | port |
| | GET `/feed`, GET `/:id`, POST `/:id/respond`, `/:id/select`, `/:id/close`, `/:id/report`, `/:id/review` | Auth + role per action | port |
| | POST `/media`, GET `/:id/media/:mediaId`, GET `/handoff/:requestId`, GET `/handoff/:requestId/media/:mediaId`, GET/POST `/:id/messages`, POST `/:id/presence`, GET `/:id/calls/config`, GET/POST `/:id/calls`, POST `/:id/calls/:callId/action`, GET/POST `/:id/calls/:callId/signals` | Auth + room member | port |
| | GET/POST `/community/questions`, GET `/community/questions/:id`, `/:id/perspectives`, POST `/community/questions/:id/entries`, `/:id/select` | Auth (Cust asks, Mech answers) | port (EXTRA) |
| | GET/PUT `/community/whatsapp-consent` | Auth + Mech | decision (§9) |
| | POST `/community/experts/:id/whatsapp` | Auth + Cust | decision (§9) |
| `/api/intelligence` | POST `/safety`, GET `/cases`, GET `/cases/:id`, GET/POST `/cases/:id/assessment`, POST `/cases/:id/handoffs`, GET `/handoffs/service/:id`, POST `/cases/:id/feedback`, GET/POST `/feedback/service/:id`, POST `/diagnose` (JSON or NDJSON stream) | Auth + (Cust or Mech) | port (AI, §7) |

### 5.3 Clashes with my routes

| Area | Result |
|---|---|
| `/api/catalog/garage*` (My Garage) | **No clash.** She has no `/catalog` routes. Her saved cars live at `/api/customer/vehicles*`, a duplicate concept, dropped |
| `/api/garage*`, `/garage/me*` | **No clash.** She has no garage routes. Her `/api/workshop/*` is a new free prefix |
| "garage" names | Her code uses "garage" only in UI copy for saved cars ("Choose a saved vehicle from your garage", `OwnerGarage.tsx`, `CustomerGarage.tsx`), which matches mine. Her **workshop** = mechanic's place. No receipt op named `garage-car` |
| `/api/auth/me`, `/login`, `/admin/*`, `/password-reset/*` | Same paths, my versions are richer → keep mine. Her mobile reads `user.role` and `adminPermissions` from them, which is compatible |
| `/api/admin-management/dashboard`, `/providers` | Same paths, different keys. Merge her `mechanics` and `pendingMechanics` into my response and keep my tow/parts keys (my Super Admin mobile depends on them) |
| `/api/notifications` (mine) vs `/api/customer/notifications` and `/api/mechanics/notifications` (hers) | No path clash. Duplicate concept → move her mobile to mine |
| `/api/auth/mechanic/register` | It sits under my `/api/auth` 4 kb parser. Dropped anyway |
| Body parser order | Her base64 bodies (documents ~7 MB, photos 4 MB, consultation media) rely on the global 8 mb parser. In my server, mount every one of her routers **after** `app.use(express.json({limit:"8mb"}))`, next to `applyRoutes`. That is simpler than the old pre-parser positions |

---

## 6. Her mobile

### 6.1 Navigation

Expo Router with a root `Stack` (`app/_layout.tsx`: `AppearanceProvider` → `LanguageProvider` → `VisualProvider`). No tabs at route level. **Each role is one big component with internal screen state:**

| Route | Component | Role |
|---|---|---|
| `/` | `LaunchExperience.tsx` → `/choose-role` | everyone |
| `/choose-role` | role cards (customer, mechanic, parts, towing, admins) → `/auth/login?role=` | everyone |
| `/auth/login`, `/auth/signup`, `/auth/forgot-password`, `/auth/admin-activation`, `/auth/customer-welcome`, `/auth/mechanic-preview` | login (routes by role: `CUSTOMER → /customer`, `MECHANIC → /mechanic`, `SUPER_ADMIN → /admin/(tabs)`, `ADMIN + MANAGE_MECHANICS → /mechanics-admin`; other admins get no destination) | |
| `/customer` | `CustomerWorkspace.tsx` (67 KB): home, service modes, workshop directory/map/profile/booking, on-site booking + live tracking, online consultation, community, AI assistant, requests, saved cars, account, notifications | CUSTOMER |
| `/mechanic` | `MechanicApplication.tsx` (39 KB): application wizard, then `MechanicAccountSpace`/`MechanicAccountHome` (service requests, mobile availability, consultations, community) | MECHANIC |
| `/mechanic/review` | `MechanicReviewHub.tsx` | MECHANIC (sees own review) |
| `/mechanics-admin`, `/admin/mechanics`, `/admin/mechanics/[id]` | `MechanicReviewScreen.tsx` (65 KB) + dossier pages | ADMIN+MANAGE_MECHANICS / SA |
| `/admin/(tabs)/{index, administration, providers, requests, more}`, `/admin/profile`, `/admin/admin-management` | Super Admin | SUPER_ADMIN |
| `/customer-preview`, `/customer-cinematic-preview`, `/customer-motion-proof`, `/customer-care-review`, `/design-review`, `/(dev)/cinematic-lab` | Previews with in-memory fixtures | dev only. **Drop** |

### 6.2 UI kit: does she use MechanicUI/MechanicPage? **Yes, everywhere.**

- `components/MechanicUI.tsx` exports `useMechanicTheme`, `MechanicPage`, `MechanicCard`, `MechanicField`, `MechanicButton`, `MechanicChoice`, `MechanicNote`, `MechanicServiceChoice`, `MechanicProgress`. **174 files** import it, including the admin `MechanicReviewScreen.tsx` and the customer screens.
- She has her own design system in `components/design-system/*` (Button, Card, Chip, Badge, BottomSheet on `@gorhom/bottom-sheet`, GlassPanel on `expo-blur`, MapView, Rating, StatusTimeline, WorkshopCard…), plus `PremiumUI`, `EditorialUI`, `OwnerUI`, `MechanicWorkspaceUI`, `GlassSurface`, `MotexaVisual` (fonts, reduced motion) and `Appearance`.
- My `mobile/tests/ui-system.test.mjs` forbids `MechanicUI` and `MechanicPage` (and `components/ui/*`, `blueprint/*`, `theme/useTheme`…) on pages under `app/dept`, `app/admin`, `app/provider` and `app/driver`. Her mechanic workspace and admin screens would therefore **fail** that test if moved under those trees, and a new `app/mechanic` tree would be added to the guard (M33).
- Conclusion: **port her screens onto my `components/manage/*` (provider/admin) and the Garage kit (customer).** Do not copy her component files.

### 6.3 i18n EN/AR

- Pattern: inline pairs `t('English','عربي')` / `m.t(en, ar)` with `m.ar`, `m.row` from `useMechanicTheme()`, plus `useLanguage()` (`i18n/LanguageContext.tsx`, a near copy of mine; `i18n/translations.ts` is identical to mine). This is the **same idea as my `useL().t(en, ar)`**, so the conversion is mechanical.
- Coverage: 163 of 227 component `.tsx` files contain Arabic text. Most of the other 64 are visual or no-text components. UNSURE whether every visible string is paired, so spot-check during the port.
- RTL: `flexDirection: ar ? 'row-reverse' : 'row'`, `textAlign`, and screen animation direction flips (`slide_from_left` in Arabic).
- **Gaps:** server messages are English only (`fail(400,'…')`, ~285 distinct messages), so Arabic users see English errors. Notifications are stored English only (`title/body`).
- Light/dark: `useAppearance().dark` everywhere. Hard-coded colours (`#211B17`, `#FFF9EF`, `#D4C1A4`…) rather than tokens.

### 6.4 API client

- `components/mechanic-api.ts` `mechanicApi(route, method, body, publicRequest, timeoutMs, onProgress, signal)`: raw `fetch` to `EXPO_PUBLIC_API_URL`, token from `SessionStore.getItemAsync("motexa_access_token")`, 30 s timeout, throws `MechanicApiError(message, status, code)`, reads NDJSON streams with a **fallback to the whole body when `response.body.getReader` is missing** (the React Native case).
- Wrappers: `consultation-api.ts`, `mobile-service-api.ts`, `intelligence-api.ts`, `mechanic-workflow-api.ts`, `customer-preview-api.ts` (in-memory fixture API).
- `components/SessionStore.ts`: SecureStore keys `motexa_access_token` / `motexa_native_session`, refresh via `/api/auth/session/refresh`.
- **Fit:** replace with my `api<T>(method, path, body?, createKey?)` from `core/config/api.ts` (note the different argument order: hers is `(route, method, body)`). Keep a tiny NDJSON-capable variant only for `/intelligence/diagnose`, or call it without `Accept: application/x-ndjson` (JSON mode works).
- Live updates use polling (`setInterval` in `MechanicServiceRequests.tsx`, `MobileServiceDetail.tsx`); `realtime/*` is a mock. That is fine for Expo Go.

### 6.5 Maps and location

- `WorkshopMap.native.tsx` uses `react-native-maps` (`MapView`, `UrlTile`, `Polyline`) and **detects Expo Go** (`Constants.executionEnvironment`) to fall back to `WorkshopLegacyMap.tsx`. `design-system/MapView.tsx` draws an SVG street map from a bundled `data/workshop-streets-nablus.json` (83 KB).
- Routing: `EXPO_PUBLIC_OSRM_URL` (OSRM directions). Tiles: `EXPO_PUBLIC_MOTEXA_OSM_DAY_TILES` / `_NIGHT_TILES`.
- Mine uses Leaflet/OSM in a WebView (`features/shared/maps.tsx`) → port her pins and routes onto mine (M20).
- `expo-location` foreground only (`app.json`: background disabled). `expo-sensors` is used for the indoor demo (`useIndoorJourneySteps.ts`) → drop.

---

## 7. The AI integration

| Item | Finding |
|---|---|
| What it does | A **customer car assistant** (`POST /api/intelligence/diagnose`, EN or AR). It takes a symptom message (≤1200 chars), the optional saved car and engine code, and previous turns. It returns: (1) a **safety triage** (`automotive-safety.ts`, rule-based hazard detection: EMERGENCY / STOP_DRIVING / CAUTION) with actions; (2) up to N **possible causes** with supporting/contradicting evidence, missing information and **citations** from a bundled bilingual knowledge base (`knowledge-base.ts`, `knowledge-expansion.ts`, `knowledge-retrieval.ts`, `symptom-aliases.ts`); (3) follow-up questions; (4) an **advisory answer** for general questions (`automotive-assistant.ts`); (5) **service recommendations** (WORKSHOP / ON_SITE / ONLINE with specialties, or `TOWING` → `CONTACT_ROADSIDE_ASSISTANCE`) (`triage-recommendations.ts`). Cases and turns are saved (`IntelligenceCase/Turn`). A case can be **handed off** to a booking (`IntelligenceHandoff`, attached on `POST /service-requests`, `/mobile-service/requests`, `/consultations`). The mechanic can later **confirm the real diagnosis** (`IntelligenceFeedback`). A vehicle assessment (`vehicle-assessment.ts`) uses the last 5 completed services of that car. A mechanic can use the assistant too (without a saved car) |
| Which service | A **local LLM through Ollama**: `ollama-provider.ts` posts to `/api/chat` with a JSON schema (`format`), `temperature 0`, `seed 42`, `num_ctx 4096`, 90 s timeout. Default model `qwen3:4b` (`model-selection.ts`); `qwen2.5:7b` is used only for benchmarks. The URL is **forced to localhost** (`127.0.0.1`, `[::1]`, `localhost`). **No cloud API and no key.** When Ollama is down, the engine falls back to the deterministic knowledge base (`source: 'REVIEWED_KNOWLEDGE'` or `'INSUFFICIENT_EVIDENCE'`) |
| Env names | `MOTEXA_OLLAMA_URL`, `MOTEXA_OLLAMA_MODEL` (both optional). For benchmarks: `MOTEXA_BENCHMARK_OFFLINE`. Weights are **not** in git (`backend/models/ollama` has manifests only). Setup per `docs/ai-runtime.md`: `ollama pull qwen3:4b`, `OLLAMA_MODELS=<repo>/backend/models/ollama`, `ollama serve` |
| Expo Go? | **Yes.** Inference runs on the backend PC. The phone sends JSON over HTTP. The NDJSON progress stream degrades to one JSON reply in React Native (`mechanic-api.ts readProgress` fallback). Nothing native is needed. The PC needs Ollama plus RAM for a 4B model (UNSURE: performance on the demo laptop) |
| Evaluation | `backend/evaluation/*.json` (before/after benchmarks), `backend/scripts/benchmark-*.ts`, tests `backend/tests/intelligence*.test.ts` (6 files) |
| Second "AI": academic licence verification | `services/mechanic-academic-verification.ts` runs `docs/mechanic-verification/verify.py` (Python, tesseract OCR eng+ara, SqueezeNet ONNX classifier) against the uploaded licence to check id, name, specialty and expiry, and can bulk-approve ≤ 4. Env: `MOTEXA_ACADEMIC_VERIFICATION`, `MOTEXA_ACADEMIC_PYTHON`, `MOTEXA_ACADEMIC_OCR_DEPS`, `MOTEXA_ACADEMIC_BULK_APPROVAL`, `MECHANIC_DOCUMENT_DIR`. **Hard-gated** to non-production and a local DB named `motexa_academic`. It works only with her 20 synthetic samples (`sample-NN@motexa-academic.invalid`). **Recommendation: do not transplant** (13 MB of binaries, Python dependency, demo-only). Keep it in her repo for the thesis chapter |
| How to plug into my app | (1) Copy `backend/src/intelligence/*` (18 files; they import only `prisma`, the generated client, `services/consultation-policy.js` and `services/mechanic-policy.js`; the route also uses `services/workshop-repair.js`) and `routes/intelligence.routes.ts`; mount `/api/intelligence` after the 8 mb parser. (2) Repoint vehicle reads from `customerVehicle` to `customerGarageCar` (`make, model, year`; fuel → see §3.2). (3) Add `limits.create`-style rate limits on `/diagnose` (an LLM call is expensive) and audit rows for case creation and hand-offs. (4) Error codes: map her `DiagnosticError` codes (`INVALID_INPUT`, `VEHICLE_NOT_FOUND`, `ASSESSMENT_UNAVAILABLE`…) into `ERROR_CODES` + `errorText.ts`. (5) Mobile: a new customer screen (Garage kit) calling `api('POST','/intelligence/diagnose',…)`. The "Book a workshop / on-site / online" buttons open the ported booking screens with `intelligenceHandoffId`; the **"Call a tow"** recommendation opens **my** tow request screen (`mobile/src/app/customer/towrequest/new.tsx`) |

---

## 8. Socket match

Fit legend: **DIRECT**: use as is. **ADAPT**: change described. **MISSING**: she has none. **EXTRA**: she has something with no socket. "Not needed" = MISSING, and her design makes it unnecessary.

### 8a. Database (D1–D12)

| # | Socket | Her equivalent | Fit |
|---|---|---|---|
| D1 | `UserRole` MECHANIC, GARAGE_OWNER | `MECHANIC` (same name). No GARAGE_OWNER | **DIRECT** for MECHANIC (`ALTER TYPE "UserRole" ADD VALUE 'MECHANIC'`). GARAGE_OWNER not needed |
| D2 | `User` back-relations | `mechanicProfile`, `sentServiceRequests @relation("RequestCustomer")`, `receivedServiceRequests @relation("RequestMechanic")`, `mechanicMessages`, `intelligenceCases`, `consultationAvailability`, `consultations`, `communityQuestions`, `communityEntries`, `consultationInvites/Messages/Media/Presence/Calls` | **ADAPT**: add these to my `User`. Skip `vehicles`, `authSessions`, `mechanicEmailChecks`. Her `User.phoneNumber` → my `phone` |
| D3 | Mechanic/garage models | `MechanicProfile` (new shape), `MechanicDocument`, `MechanicDocumentReview`, `MechanicQuestion`, `MechanicTest`, `MechanicTestItem`, `MechanicMessage`, `ServiceRequest` (replaces `MechanicRequest`), `WorkshopJourney`, `WorkshopRepair`, `WorkshopReview`, `MobileService`, `MobileIssuePhoto`. No `MechanicApplication` (folded into the profile), no `MechanicJobTrail` (live points live on `MobileService`/`WorkshopJourney` and are cleared), no `GarageProfile`/`GarageMechanic` | **ADAPT**: one new migration from her SQL; vehicle FKs → `CustomerGarageCar` |
| D4 | Mechanic enums | `MechanicVerificationStatus` only; the rest are strings + CHECK | **DIRECT** (`CREATE TYPE`, same 6 values as my old one) |
| D5 | `ProviderFile.garageId`, `garageMechanicId` | Docs in `MechanicDocument` + `MECHANIC_DOCUMENT_DIR`; photos/media as DB bytes | **MISSING** (decision, §11 step 3; recommended: keep hers first) |
| D6 | `ProviderFilePurpose` garage values | none | **MISSING / not needed** (if docs stay in `MechanicDocument`) |
| D7 | `ProviderMessage.garageId` | Applicant ↔ admin thread is `MechanicMessage` (`profileId`, `serviceRequestId = null`) via `/mechanic-workflow/applications/:userId/messages` | **EXTRA**: keep hers, not `ProviderMessage` |
| D8 | `CreateReceipt` op `mechanic-request` | Native idempotency: `ServiceRequest @@unique([customerId, clientRequestId])` + field-by-field replay check; `Consultation @@unique([customerId, clientKey])`; `ConsultationMessage`/`ExpertEntry` client keys; `MobileService.fingerprint` | **ADAPT**: keep her mechanism (equivalent: same key + same body → same row, different body → 409). Adapt the `security-run2.test.ts` matrix to send `clientRequestId`. Optionally also accept the `Idempotency-Key` header as `clientRequestId` |
| D9 | New migration after `20261211120000` | Her 20 extra migrations are dated before it | **ADAPT**: squash into one new hand-written migration (§3.4) |
| D10 | Seeds/personas | Only `seed/super-admin.ts` (identical to mine), `scripts/seed-mechanic-question-drafts.ts` (question bank from `prisma/data/mechanic-questions.v3.ar.json`), `docs/mechanic-verification/seed-live-fixtures.mjs` (academic) | **MISSING**: write `seed/mechanics-demo.ts` + personas (`mechanic@`, `mechanic.pending@`, `admin.mechanics@motexa.test`). Reuse her question-bank seeder |
| D11 | `vehicle-taxonomy snapshotReferences` | `ServiceRequest.vehicle` is a free-text snapshot (`"Make Model · Year"`) + `vehicleId` | **ADAPT**: read make/model via `vehicleId → CustomerGarageCar`, or skip (the snapshot text is not a taxonomy key) |
| D12 | `vehicle3d-management serviceHistory` | same | **ADAPT** (count `ServiceRequest` by `vehicleId`'s generation) or skip |

### 8b. Backend (B1–B26)

| # | Socket | Her equivalent | Fit |
|---|---|---|---|
| B1 | `server.ts` mounts | `/api/mechanics`, `/api/mechanic-workflow`, `/api/service-requests`, `/api/workshop`, `/api/mobile-service`, `/api/consultations`, `/api/intelligence`, mechanic catalog (from `/api/customer/mechanics*`); 3 sweepers | **ADAPT**: mount all **after** the 8 mb parser; start sweepers with my workers (`startOfferSweeper`…). Do not mount her auth/customer/register routers |
| B2 | `mechanics.routes.ts` | `routes/mechanics.routes.ts` (792 lines, same lineage) | **ADAPT**: `reviewer` → `requireMechanicsAdmin`; `own()` → applicant-aware; drop `/notifications*`; skip `/admin/academic-verification/bulk`; error codes; EN‖AR notifications |
| B3 | `catalog-mechanics.routes.ts` | `GET /api/customer/mechanics`, `/mechanics/:id`; `GET /api/consultations/mechanics`; `POST /api/mobile-service/mechanics/search` | **ADAPT**: own file; customers only (today) or public (my old catalog was public, UNSURE which you want); **round3** the workshop coordinates or keep them exact (decision §10); never phone/email (already excluded ✓) |
| B4 | `mechanic-requests.routes.ts` | Three flows: `/api/service-requests` (+ workshop chat, review, repair), `/api/workshop/*`, `/api/mobile-service/*`, `/api/consultations/*` | **ADAPT**: add `limits.create`/`limits.cancel`/`limits.chat`, privacy fixes (§9), EN‖AR `notify()`, error codes |
| B5 | `mechanics-admin.routes.ts` (dept supervision + cancel) | Only `GET /api/admin-management/service-requests` (super admin, redacted). No MANAGE_MECHANICS request view, no admin cancel | **MISSING**: write it (stats, list, detail, cancel, as before) |
| B6 | `garages.routes.ts` | none; workshop = mechanic attribute | **Not needed** |
| B7 | `provider-review` GARAGE router | Her review is `mechanics.routes /admin*` + `mechanic-workflow` | **Not needed** |
| B8 | `requireMechanicsAdmin`, `requireGarageOwner` | Inline `reviewer`/`requireReviewer` (identical semantics), `own()`, `role()`, `actor()` | **ADAPT**: re-add `requireMechanicsAdmin` (copy of `requireTowAdmin` with `MANAGE_MECHANICS`) + `requireMechanic`; no `requireGarageOwner`; update `scripts/four-roles-inventory.mjs` |
| B9 | `mechanic-policy.ts requireVerifiedMechanic` | `services/mechanic-policy.ts` (same lineage + `completeProfile`, `completeDocuments`, `SPECIALIZATIONS`) | **DIRECT** (copy). Plus `mechanic-services.ts`, `mechanic-progress.ts`, `mechanic-interview.ts` |
| B10 | `garage-staff.ts` | none | **Not needed** |
| B11 | `mechanicSkills.ts` (8 labels) | `SPECIALIZATIONS = PETROL_ENGINES, DIESEL_ENGINES, ELECTRIC_VEHICLES, TRANSMISSION, AUTO_ELECTRICAL, SUSPENSION`; EN/AR labels in mobile `mechanic-api.ts mechanicSpecializations` and in `mechanic-academic-verification.ts` | **ADAPT**: adopt her 6 IDs (her data, tests and questions use them) |
| B12 | `applications.ts` kinds | none (direct sign-up) | **ADAPT** (option A): `APPLY_KINDS.mechanic = "MECHANIC"`, `ROLE_FOR.MECHANIC = "MECHANIC"`, `applicationsOf` from `mechanicProfile.verificationStatus`, `activeCustomerWork` counts open `ServiceRequest`s as customer |
| B13 | `apply.routes.ts` branch | Her `mechanic-registration.routes.ts` profile-create block (`specializations: [], verificationStatus: DRAFT, termsAcceptedAt`) | **ADAPT**: move that block into `POST /api/apply/mechanic`; city/phone come from the wizard |
| B14 | `provider-onboarding.ts` GARAGE branches | Individual track: `/api/mechanics/me*` wizard + `mechanicProgress` | **Not needed** (her wizard stays separate). The approval gate becomes `requireVerifiedMechanic` |
| B15 | `provider-onboarding.routes.ts` garage branches | same | **Not needed** |
| B16 | `files.routes.ts` permission branches | `GET /api/mechanics/documents/:id` (owner or Rev, audited); photos via `/service-requests/:id/photo`, `/mobile-service/requests/:id/photos/:photoId`, `/consultations/:id/media/:mediaId` (party-scoped) | **ADAPT/decision**: keep her endpoints (already owner + matching admin + SA), or move docs to `ProviderFile` with a `mechanicProfileId` owner and a `MECHANIC_PURPOSES` → `MANAGE_MECHANICS` branch |
| B17 | `providerFiles GARAGE_PURPOSES` | Own magic-number sniff (PNG/JPEG/PDF) in `mechanics.routes.ts`; images via `services/vehicle-photo.ts` (sharp re-encode, EXIF strip, ≤ 4 MB) | **Not needed** if docs stay; else ADAPT as above |
| B18 | `admin.routes.ts` counts | `mechanics`, `pendingMechanics` + `/service-requests` + `/activity` | **ADAPT**: add her two counts (+ `activeServiceRequests`) to my dashboard; port `/service-requests`; `/activity` optional EXTRA |
| B19 | `error-codes.ts` MECHANIC_* | English `message` only (~285 distinct strings); codes only `MECHANIC_BUSY`, intelligence codes, consultation/mobile API codes | **MISSING**: add codes for the messages users see (at least: not found, not active/approved, busy, request changed (version), deadline expired, chat closed, invalid action), each with EN+AR in `errorText.ts` (parity test) |
| B20 | `create-receipt.ts` op | see D8 | **ADAPT** (keep her `clientRequestId`) |
| B21 | `email.service.ts` label | `MANAGE_MECHANICS: "Mechanics Management"` in her `email.service.ts:65` | **DIRECT**: restore that label in mine. No garage invite email needed |
| B22 | `presence.ts` | Own live-location columns: `MechanicProfile.mobileAvailableAt` (8 h) + `mobileLatitude/Longitude`, `MobileService.mechanicLatitude/positionAt` (30 s freshness), `WorkshopJourney` (customer position, optional) | **ADAPT (light)**: keep hers; reuse `geo.ts inBox` to reject points outside Palestine |
| B23 | `MANAGE_MECHANICS` allowlist | Her `admin-invitations.routes.ts` allows the same 3 permissions | **DIRECT** (already in mine) |
| B24 | `test.mjs MECHANIC_DOCUMENT_DIR` | `MECHANIC_DOCUMENT_DIR` (default `.private/mechanic-documents`, resolved from cwd) | **DIRECT** if docs stay on disk: re-add the env to `scripts/test.mjs` |
| B25 | `package.json seed:mechanics` | none | **MISSING** |
| B26 | comments in parts/tow routes | n/a | n/a |

### 8c. Mobile (M1–M33)

| # | Socket | Her equivalent | Fit |
|---|---|---|---|
| M1 | `app/mechanic/*` | `app/mechanic/index.tsx` → `MechanicApplication.tsx` (+ `MechanicAccountSpace`, `MechanicAccountHome`, `MechanicServiceRequests`, `MobileMechanicAvailability`, `MechanicServiceModes`…), `app/mechanic/review.tsx` → `MechanicReviewHub` | **ADAPT (L)**: rebuild as `app/mechanic/(tabs)` on `components/manage/*` (forbidden `MechanicUI`) |
| M2 | `app/garage/*` | none | **Not needed** (keep the `/garage` root free) |
| M3 | Customer Mechanics tab | Section inside `CustomerWorkspace.tsx` (`OwnerHomeServices`, `CustomerServiceModes`, `OwnerMechanics`) | **ADAPT**: add the tab item + `(tabs)/mechanics.tsx` (Garage kit) with 3 mode entries |
| M4 | Discovery, profile, request form, status | `WorkshopVisitDirectory`, `WorkshopProfile`/`SpatialWorkshopProfile`, `WorkshopBookingOptions`/`OwnerBooking`, `MobileMechanicBooking`, `MobileServiceDetail`, `WorkshopJourney`, `OnlineConsultationWorkspace`, `CustomerRequests` | **ADAPT (L)**: split into routes `customer/mechanics/*`, `customer/mechanic/[id]`, `customer/servicerequest/new`, `[id]` |
| M5 | Dept admin pages | `MechanicReviewScreen.tsx`, `app/admin/mechanics/[id].tsx`, dossier components, `MechanicAssessmentPackage`, `MechanicInterviewScheduler` | **ADAPT**: no live map and no admin request page in hers (B5 MISSING) |
| M6 | `features/mechanics/*` | Flat `components/` (`mechanic-api.ts`, `mechanic-workflow-api.ts`, `mobile-service-api.ts`, `consultation-api.ts`, `intelligence-api.ts`, labels) | **ADAPT**: move to `features/mechanics/*`, calls → `api()` |
| M7 | `features/garage/*` | none | **Not needed** |
| M8 | `department/mechanicsAdmin.tsx`, `mechanicActions.tsx` | `MechanicReviewScreen` + workflow API (tests, document reviews, interview, decision, messages, question bank) | **ADAPT**: much richer than my old one |
| M9 | `departments.ts` mechanics Dept | Stats from `GET /api/mechanics/admin` (`counts`, `workflowCounts`, `serviceCounts`, `totalMechanics`) | **ADAPT** |
| M10 | `screens.tsx` dispatch | — | **ADAPT** |
| M11 | `applications.tsx`, `applicationReview.tsx`, hero, context, profile | Her applicant thread is `mechanic-workflow` messages, not `ProviderMessage` | **ADAPT**: add a mechanic branch in `DeptThread`. Garage labels not needed |
| M12 | review/thread whitelists | — | **ADAPT**: add `mechanic` (no `garage`/`GARAGE`) |
| M13 | `landing.ts`, `session.tsx` | Her login: `MECHANIC → /mechanic`, `ADMIN+MANAGE_MECHANICS → /mechanics-admin`, `SA → /admin/(tabs)` | **ADAPT**: `MECHANIC → /mechanic`, ADMIN with MANAGE_MECHANICS → `/dept`; `canManageMechanics`; applications kind `MECHANIC` |
| M14 | `crumbs.ts` | Her routes are stubs (no crumbs system) | **ADAPT**: labels for every new path |
| M15 | `errorText.ts` | none (English server messages) | **MISSING** (pairs with B19) |
| M16 | Customer Home tile | `OwnerHomeServices`, `OwnerEqualServices` | **ADAPT**: count from the catalog; no fake numbers |
| M17 | Active request card | `CustomerServiceDock`, `OwnerRequestProgress`, `CustomerNextStep` | **ADAPT**: statuses NEW/ACCEPTED/IN_PROGRESS + mobile `stage` |
| M18 | My requests | `CustomerRequests.tsx` (`GET /service-requests/customer`, `/mobile-service/requests/active`) | **ADAPT** |
| M19 | Profile copy | — | **ADAPT** (copy only) |
| M20 | Maps | `react-native-maps` (`WorkshopMap.native.tsx`, Expo Go fallback), SVG `design-system/MapView.tsx` + Nablus street JSON, OSRM routing | **ADAPT**: use my Leaflet `maps.tsx` with a `"mech"` pin; drop the SVG Nablus map and the OSRM dependency (or keep OSRM only if allowed, UNSURE) |
| M21 | `garageBits` mech tones | her status colours/badges | **ADAPT** (optional) |
| M22 | Work with MOTEXA | `choose-role.tsx` + `MechanicRegistration.tsx` (direct sign-up) | **ADAPT** (option A): add the `MECHANIC` kind; `WIZARD.MECHANIC = "/mechanic"` |
| M23 | Provider onboarding GARAGE | Her own wizard (`MechanicApplication`) | **Not needed** |
| M24 | `documentPicker.ts` | `MechanicDocuments.tsx` uses `expo-document-picker` + `expo-file-system` `File` directly | **ADAPT**: use `pickProviderDocument` |
| M25 | `Thread.tsx`, `Chat.tsx` | `MobileServiceChat`, `WorkshopRequestEngagement`, `ConsultationConversation` | **ADAPT** (optional reuse of `ThreadPage`/`ChatScreen` for the mechanic side) |
| M26 | Super Admin, invitations, activation | `admin/(tabs)/*`, `administration.tsx`, `SuperAdminControlCenter`, `ActivationExperience` (older copies) | **ADAPT**: keep mine; add mechanics KPIs, the `MANAGE_MECHANICS` invite option and the label |
| M27 | login/signup copy | Her login/signup (older copies) | **ADAPT** (copy only; drop her screens) |
| M28 | `towrequest REFRESH_MS` | — | n/a |
| M29 | blueprint/garage hero art | Her own art (`Owner*`, `Cinematic*`, `Spatial*`, `RoleCinematicHero`) | **EXTRA**: optional |
| M30 | `photos.ts service.mechanics` | Her images (`owner-workshop-v3.png`, `owner-diagnostics-v3.png`…) | **ADAPT**: add 1–3 keys |
| M31 | Assets | `motexa-mechanic-registration-hero.png` is **the same blob** as mine at `378352f` (`c678d10`) + ~134 more | **ADAPT**: restore that one; pick a few others |
| M32 | dev labs | `(dev)/cinematic-lab.tsx`, preview routes | **Drop** |
| M33 | `ui-system.test.mjs` guard | She would fail it (`MechanicUI` in 174 files) | **ADAPT**: add `app/mechanic` to the guard after porting |

### 8d. EXTRA: things she has with no socket

| Extra | Files | Recommendation |
|---|---|---|
| AI assistant | `backend/src/intelligence/*`, `routes/intelligence.routes.ts`, `IntelligenceWorkspace.tsx` | Transplant (§7) |
| Online consultation + calls (WebRTC in a WebView; TURN/STUN via `MOTEXA_TURN_URLS`, `MOTEXA_TURN_SECRET`, `MOTEXA_STUN_URLS`, `MOTEXA_REQUIRE_TURN`) | `consultation*.ts`, `ConsultationPeer.tsx` | Transplant chat. **Calls: UNSURE in Expo Go** (the WebView needs camera/mic grants and a TURN server off-LAN) |
| Expert community + WhatsApp | `expert-community.*` | Transplant Q&A. WhatsApp → decision (§9) |
| Question bank + tests | `mechanic-workflow.routes.ts`, `MechanicQuestion*` | Transplant |
| Interview scheduling + Zoom (`ZOOM_ACCOUNT_ID`, `ZOOM_CLIENT_ID`, `ZOOM_CLIENT_SECRET`, `ZOOM_HOST_USER_ID`) | `services/zoom-meeting.ts`, `backend/docs/zoom-interviews.md` | Transplant scheduling. Zoom is optional (manual link works without it) |
| Workshop journey (customer → workshop, optional share), repair stages | `workshop*.ts` | Transplant. Drop indoor/test-arrive |
| On-site multi-stage service with proposal, approval and rating | `mobile-service*.ts` | Transplant |
| Ratings/reviews from real completed jobs | `WorkshopReview`, `MobileService.rating`, `Consultation.rating` | Transplant (real data, allowed). Show the count with the average |
| Academic licence verifier | `docs/mechanic-verification/*` | **Do not transplant** |
| Request id / `/api/ready` | `middleware/request-observability.ts` | Optional |
| Admin activity feed, cross-mode request view | `admin.routes.ts` | Optional |
| Preview fixtures | `data/mock.ts`, `customer-preview-api.ts`, `realtime/MockRealtimeService.ts` | **Drop** |

---

## 9. Privacy and security gaps vs my rules

| Rule (mine) | Her code | Gap | Fix in the port |
|---|---|---|---|
| Customers never see provider phone/email/plates/licences/documents | Catalog `select`s exclude phone, email and nationalId ✓ (`customer.routes.ts` `/mechanics`, `/mechanics/:id`; `mobile-service` search). `MechanicProfile.view()` strips `nationalId`/`*DocumentUrl` ✓. **But** `POST /api/consultations/community/experts/:id/whatsapp` returns a `wa.me` URL that contains the mechanic's phone (only if the mechanic opted in via `/community/whatsapp-consent`, and only for VERIFIED + online mechanics) | Rule breach by design (consented) | Decision for you and Diala (§10). Default: drop the WhatsApp endpoints and keep in-app consultation chat |
| Provider never sees customer phone/name before acceptance | `GET /api/service-requests/mechanic` returns **all** requests with `contactNumber`, `address`, `description`, `customer.fullName`, including **NEW** (not yet accepted), DECLINED, CANCELLED, EXPIRED and COMPLETED (`select` in `mechanic-service-requests.routes.ts:19`). Mobile flow `present()`: customer full name always; address/destination only from ACCEPTED ✓; phone never ✓ | **Gap** | Use a `presentForMechanic(row)` with the tow pattern: NEW → first name, car, problem, mode, no phone, no address; ACCEPTED/IN_PROGRESS → typed phone + address; finished → first name only (`firstName()` as in `tow-requests.routes.ts:163`). Restore a privacy test like `mechanic-request-privacy.test.mjs` |
| Approximate location before accept | Mobile discovery point `coarse()` 0.01° ✓; customer destination hidden until `ACCEPTED/EN_ROUTE/ARRIVED` ✓, cleared after (`clearDestination`) ✓; mechanic live point only EN_ROUTE, 30 s fresh, cleared ✓; workshop journey sharing is opt-in, only ACCEPTED, cleared on stop/start/complete ✓. **Workshop coordinates are exact** to every customer (`workshopLatitude/Longitude` in the catalog) | Mine rounds provider base (`round3`) | Decision: a workshop is a public business the customer drives to. Recommend exact coordinates **only after ACCEPTED** (journey), `round3` in the catalog |
| History masked (first name only outside the active job) | Full names in every status (see above); admin request view redacted ✓ | **Gap** | As above |
| Read-only finished chats | Workshop chat: read ACCEPTED..COMPLETED, write only ACCEPTED/IN_PROGRESS ✓. Mobile chat: write only assigned ✓. Consultation: `requireActive(room)` ✓. Applicant↔admin thread: UNSURE (no status check seen) | Mostly OK | Reuse `CHAT_CLOSED` error code. Check the applicant thread after a decision |
| Idempotent creates | `clientRequestId`/`clientKey` + DB unique + replay compare ✓ (service requests, consultations, messages, community entries, mobile fingerprint) | Different mechanism, same effect | Keep. Adapt the security matrix test |
| Rate limits (DB-backed, actor-keyed) | Login, mechanic register and customer register use **in-memory** `Map`s (reset on restart, per process). Messages: 15/min via DB count ✓. Location updates: ≥ 2 s ✓. **No limit** on request create/cancel, consultation create, community posts, document upload, interview actions or `/intelligence/diagnose` (LLM, 90 s) | **Gap** | `limits.create/cancel/chat/upload/moderation` from `middleware/rate-limit.ts` on every write; a dedicated limiter for `/diagnose` |
| Every state change atomic + audited | Atomic: `SELECT … FOR UPDATE` + `version` checks ✓ (good). Audits ✓ for MECHANIC_*, SERVICE_REQUEST_*, MOBILE_SERVICE_*, workshop journey/repair, customer account, vehicles, workflow (2). **No audit** in `consultation*.routes.ts`, `expert-community.routes.ts`, `intelligence.routes.ts`, `case-store.ts`, `case-feedback.ts` | **Gap** | Add audit rows for consultation create/select/close/report/review, call start/end, community post/select, AI case create/hand-off/feedback |
| Notifications EN+AR | English only, `kind` string | **Gap** | `notify()` with `[en, ar]`. Keep `kind`/`serviceRequestId` columns (§3.2) |
| Error codes EN+AR | English messages only | **Gap** | B19/M15 |
| Email verified before use | None for customers or mechanics | **Gap** | My signup + Work with MOTEXA (option A) |
| Body limits | Global 8 mb on everything, including login | Gap vs my 4 kb on auth | Solved by not mounting her auth routes |
| CORS / headers / startup secrets | `cors()` allows all when `MOTEXA_CORS_ORIGINS` is unset; no CSP/HSTS/nosniff; `JWT_SECRET` length checked only at login | Gap | Solved by using my `server.ts` |
| Test DB guard | Her `prisma.ts` has none; her tests use `.env` `DATABASE_URL` and import `../dist` | Risk if her tests run as is | Rewrite on my `test-api.mjs` pattern |
| No fake data on screen | Preview routes show **fake workshops, mechanic names, ratings 4.6–4.9 and reviews** (`components/data/mock.ts`, `customer-preview-api.ts`). **Invented ETA** `estimatedMinutes = km*2+5` + `available:true, verified:true` in `mobile-service.routes.ts` search. Static SVG Nablus street map | **Gap** | Drop previews and mock. Drop `estimatedMinutes` (show distance only). Use real map tiles |
| Documents private | Files on disk with `0o700`/`0o600`, magic-number check, owner or MANAGE_MECHANICS admin or SA only, every view audited ✓ | OK | Keep |
| Photo EXIF | `vehicle-photo.ts` re-encodes with sharp and strips EXIF/GPS ✓ | OK | Keep |
| External calls | Nominatim from the backend (city name only); OSRM/OSM tiles from the phone; Ollama localhost only ✓ | Minor | Drop Nominatim (use `CITY_CENTRES`) |
| Cities | Free text city; `workshop-city` knows only Nablus/Ramallah | Gap vs the 22-city list | Validate with `canonicalCity()` |

---

## 10. Questions for Diala (only what her code cannot answer)

1. Is `fb548a7` (2026-12-12) everything? Her `.gitignore` hides `**/workshop-gps/`, `**/recordings/`, `**/backups/` and `**/.private/`. Is any work only on your laptop?
2. Is **direct mechanic sign-up** a project requirement, or may mechanics apply from a customer account and be promoted on approval (my Work with MOTEXA model)?
3. **WhatsApp hand-off:** must customers be able to get a consenting mechanic's WhatsApp number, or is in-app chat enough? (My rule says customers never see provider phones.)
4. Should a mechanic see the customer's **phone and address before accepting** a workshop request? Is first name + car + problem enough until then?
5. **Workshop location:** may the exact workshop pin be public in the catalog, or only after the request is accepted?
6. **Calls:** have audio/video calls worked between two real Android phones in **Expo Go**? Is there a TURN server for the demo, or is LAN-only fine?
7. **Ollama:** which machine runs `qwen3:4b` at the demo, and is the knowledge-base fallback acceptable if it is slow?
8. **Zoom:** do you have a Zoom Server-to-Server app for interviews, or is a pasted meeting link (or simulation) enough?
9. **Academic licence verifier:** must it appear in the merged app, or only in your thesis evaluation?
10. **Question bank:** were the questions in `prisma/data/mechanic-questions.v3.ar.json` reviewed by a real mechanic, and should they be seeded as active?
11. **Images:** which of the 135 images are final, and are they free to use (AI-generated or licensed)? Which ones do you want kept?
12. **Saved cars:** may your flows use my My Garage (`CustomerGarageCar`) instead of `CustomerVehicle`? Is `fuel` required? Should a car with past consultations be deletable?
13. **Specialities:** keep your 6 IDs as the only list (the old 8 labels go)?
14. Which of your customer UI variants (`Owner*`, `Spatial*`, `Cinematic*`, v1…v14) is the one you consider final, so the rebuild follows its flow?

---

## 11. Transplant plan (refined for her real code)

Ground rules:
- A new branch off `merge/prep-no-mechanics` (the owner creates it and commits), one step per commit, so a revert is `git revert <sha>`.
- Read her files with `git show fb548a7:<path>` from this repo. Never copy her folders wholesale.
- After every step: backend and mobile `npx tsc --noEmit` = 0, the tests listed, and a task log update.

**Riskiest parts (⚠):** step 2 (one large hand-written migration with vehicle FK remapping), step 4 (applicant model + privacy rewrite of 3 request flows), step 7 (rebuilding about 60 large screens onto my UI kit without losing behaviour).

| Step | Do | Effort | Test | Undo |
|---|---|---|---|---|
| **0. Decisions** | Get answers to §10 (at least Q2–Q5, Q12). Write `docs/merge/MAPPING.md`: her file → my file per row of §8. Decide doc storage (recommended: keep `MechanicDocument` + `MECHANIC_DOCUMENT_DIR` for now) | S | — | delete the file |
| **1. DB enums** | Migration `20261214090000_mechanics_roles`: `ALTER TYPE "UserRole" ADD VALUE 'MECHANIC'`; `CREATE TYPE "MechanicVerificationStatus" AS ENUM (…6…)`. Schema edits. `npx prisma validate` → `migrate deploy` on `motexa_prep` → `generate` | S | `prisma validate`; full backend suite (390 stay green) | Down migration (rename/recreate dance as in `20261211120000`) |
| **2. DB tables** ⚠ | Migration `20261214100000_mechanics_core`, hand-merged from her 20 SQL files (§3.4): Mechanic* (7), ServiceRequest + WorkshopJourney/Review/Repair + MobileService/IssuePhoto, Consultation* (9), Expert* (2), Intelligence* (4), every CHECK and partial unique index. **Changes vs hers:** `vehicleId` FKs → `"CustomerGarageCar"("id")` (keep `Consultation.vehicleId` `RESTRICT` or make it `SET NULL` + nullable per Q12); no `CustomerVehicle`, `AuthSession`, `MechanicEmailCheck`; `ALTER TABLE "Notification" ADD COLUMN "kind" TEXT, "serviceRequestId" TEXT REFERENCES "ServiceRequest" ON DELETE CASCADE, "relatedUserId" TEXT` + index; optional `ALTER TABLE "CustomerGarageCar" ADD COLUMN "fuel" TEXT CHECK (…)`. User back-relations in `schema.prisma` | L | `prisma validate`; `migrate deploy` on a **fresh clone** of prep first; a catalog query that all 28 new tables and their CHECKs exist; full suite | Down migration dropping the new tables/columns; or rebuild `motexa_prep` (66 migrations + 9 seeds per REPORT) |
| **3. Backend shared pieces** | `auth.middleware.ts`: `requireMechanicsAdmin`, `requireMechanic` (B8). Copy `services/mechanic-policy.ts`, `mechanic-services.ts`, `mechanic-progress.ts`, `mechanic-interview.ts`, `zoom-meeting.ts`, `vehicle-photo.ts` (+ `workshop-engagement.ts`, `workshop-repair.ts`, `mobile-service-policy.ts`, `consultation-*.ts`, `expert-community.ts`) unchanged except imports. `error-codes.ts` + `errorText.ts` (B19/M15) together. `email.service.ts` label (B21). `applications.ts` + `apply.routes.ts` mechanic kind (B12/B13, option A). `scripts/test.mjs` `MECHANIC_DOCUMENT_DIR` (B24). Replace her `MechanicError` responses with `errorBody` (`{message, errorCode}`) in one shared error handler | M | `error-codes.test.ts`, mobile `error-codes-parity`, `apply.test.mjs`, `four-roles-permissions.test.mjs` (add MECHANIC), `auth-security.test.mjs` | `git revert` |
| **4. Backend mechanics routes** ⚠ | Port `mechanics.routes.ts` (applicant-aware `own()`, APPROVE → `promoteApplicant`, drop notifications/bulk), `mechanic-workflow.routes.ts`, `mechanic-service-requests.routes.ts` + `workshop-engagement` + `workshop-repair`, `workshop.routes.ts` (drop `test-arrive`/indoor), `mobile-service.routes.ts` (drop ETA), mechanic catalog (from `customer.routes.ts`, `round3` per Q5). For each: my `limits.*`, `notify()` EN‖AR, privacy presenters (§9), audits. New `mechanics-admin` supervision routes (B5). Dashboard counts (B18). Mount after the 8 mb parser; start the 3 sweepers in the workers block (B1). Vehicle reads → `customerGarageCar` | L | Port 6 of her tests onto `test-api.mjs` (`mechanic-onboarding`, `mechanic-workflow`, `service-requests`, `service-request-concurrency`, `mobile-service`, `workshop-engagement`). Restore `mechanic-request-privacy` (NEW vs ACCEPTED vs finished). `security-run2` idempotency matrix + `clientRequestId`. Full suite | `git revert` (step 3 stays valid) |
| **5. Backend extras + AI + seeds** | Port `consultation*.routes.ts` and `expert-community.routes.ts` (WhatsApp endpoints per Q3), `intelligence/*` + `intelligence.routes.ts` (rate limit, audits, `customerGarageCar`). Env names documented (no values): `MOTEXA_OLLAMA_URL/MODEL`, `MOTEXA_TURN_*`, `MOTEXA_STUN_URLS`, `ZOOM_*`. Seeds: `seed/mechanics-demo.ts` (gated by `ALLOW_DEV_SEED`; personas `mechanic@`, `mechanic.pending@`, `admin.mechanics@motexa.test`; verified demo workshop with real-looking but clearly demo data, **no ratings**), her question-bank seeder, `seed:mechanics` script (B25). Update the seed order (10) | M | `consultation.test.mjs`, `expert-community.test.ts`, `intelligence*.test.ts` (offline, no Ollama) ported. Rebuild prep from scratch, every seed exits 0, `npm test` | `git revert`; rebuild prep |
| **6. Mobile core** | M13 (`landing.ts`, `session.tsx`: MECHANIC, `canManageMechanics`, applications kind) + `landing.test.mjs`; M14 crumbs; M9–M12 (mechanics Dept, screens, whitelists `mechanic`); M26 (KPIs, invite option, labels); M22/M24 (Work with MOTEXA kind, `pickProviderDocument`). One `features/mechanics/api.ts` that wraps my `api()` with her endpoint names and types (from `mechanic-api.ts` type defs) | M | mobile `tsc`; `node --test 'tests/*.test.mjs'` (114 + new); `expo lint` ≤ 78/102 | `git revert` |
| **7. Mobile screens** ⚠ | Rebuild, without copying `MechanicUI`/design-system/Owner* code: mechanic workspace (`app/mechanic/(tabs)`: Home/progress, Application wizard, Requests (workshop + on-site), Online, Profile) on `components/manage/*`; admin dept review (dossier, documents, test package, interview, decision, question bank) on `manage/*`; customer (`(tabs)/mechanics.tsx`, directory + Leaflet map, mechanic profile, workshop booking, on-site booking + live tracking, workshop journey, consultation room + chat, community, AI assistant) on the Garage kit; My requests + active card (M16–M18). Every string `t(en, ar)`, RTL, dark/light, 390 px. Use 3–6 of her images (M30/M31). Add `app/mechanic` to `ui-system.test.mjs` (M33). Calls: ship chat-only if Q6 is "no TURN" | L | `ui-system.test.mjs`, `service-map.test.mjs`, tsc, lint; Expo Go smoke test per screen | `git revert` per sub-commit (split this step into 3 commits: mechanic / admin / customer) |
| **8. E2E (Expo Go, Android)** | Prep API, Metro, real phone: Work with MOTEXA → mechanic wizard → admin test + interview + approve (role promotion) → customer finds the workshop → request → mechanic sees first name only → accept → phone/address visible → chat → complete → review; the on-site flow with live position; a consultation; AI diagnose → book and → tow; super admin KPIs; EN+AR, light+dark. Regression: Tow, Parts, My Garage/3D. Clean up with `TEST_DATA_REMOVED` audits | M | Report like `docs/agents/e2e-remove-mechanics/REPORT.md` | Revert the failing step |
| **9. Docs** | `docs/guide/*` (the 9 files `f7b9091` touched), `TEST_ACCOUNTS.md`, AGENTS.md §7 (mechanics back; AI runtime note; the string-status exception), `STATUS.md` | S | — | `git revert` |

**What not to bring over at all:** her `server.ts`, `auth.routes.ts`, `auth-session.service.ts`, `login-limit.service.ts`, `customer.routes.ts` (except the mechanic catalog), `customer-vehicles.routes.ts`, `mechanic-registration.routes.ts`, `password-reset*`, `admin-*` (identical or older), `SessionStore.ts`, `mechanic-api.ts` (types only), `components/MechanicUI.tsx`, `design-system/*`, `Owner*`/`Spatial*`/`Cinematic*` visuals, preview routes and `data/mock.ts`, `docs/mechanic-verification/*`, `backend/evaluation/*`, `docs/cinematic/*`, screenshots, and the stray files (§1.3).
