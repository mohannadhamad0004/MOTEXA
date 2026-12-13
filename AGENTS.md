# MOTEXA — Agent Guide (shared by Codex and Claude Code)

Read this whole file before doing anything. It is the single source of truth for every AI agent working in this repo.

## 1. What MOTEXA is
Graduation project (An-Najah National University, Computer Engineering) by Mohannad Hamad and Diala Bakir, supervised by Dr. Sufyan Samara.
A car-services platform for Palestine: verified mechanics (arriving with the merge of Diala's code, see §7), a car-parts marketplace (shops), tow-truck companies with real trucks, customer requests, admin review, and an AI car assistant (Diala's, local Ollama with a knowledge-base fallback, arriving with the same merge).
Currency: ILS, shown as "₪ 120.00". Languages: English + Arabic (full RTL). Cities: the shared 22-city Palestinian list.

## 2. Repo layout
- `backend/` — Express 5 + TypeScript (tsx watch), PostgreSQL `motexa_prep` (`src/prisma.ts` refuses `motexa_dev`, the pre-removal backup), Prisma 7.x, argon2id, JWT access token (15 min) + rotating refresh token. Hand-written validation (no Zod). Every state change writes an AuditLog.
- `mobile/` — React Native, Expo SDK 57, Expo Router (routes in `mobile/src/app`), tested in **Expo Go on a real Android phone**.
  - `src/theme/` tokens (dark + light, bronze accent #E0A36F / #9A602D), `useTheme`, `makeStyles`
  - `src/core/` config (`apiUrl`), session, landing per role, constants (cities, categories, money, geo, files), hooks
  - `src/components/ui/` shared UI kit (Text, Button, Card, Badge, Chip, Input/SearchBar, Skeleton, EmptyState, ErrorState, Price, SectionHeader, StatusTimeline, ListRow, ImageTile…)
  - `src/components/layout/` Screen (safe area), DashboardLayout, AuthLayout, RoleGate, tab bar options
  - `src/components/*.tsx` (top level) = the original design components (Appearance, BrandSurfaces, EditorialUI, InteractiveButton, LanguageSwitch, MotexaVisual)
  - `src/features/*` feature-specific code (catalog, requests, tow, parts, shared/maps = Leaflet/OSM WebView)
- `apps/web/` — the web app (separate; React + Tailwind + shadcn). Not part of mobile work.

## 3. Ownership
Since 2026-11-18 Mohannad works on MOTEXA alone: every file in this repo is his to change. There is no partner-owned file list and no "listed bugs only" rule any more. The history of earlier partner changes stays in `docs/agents/STATUS.md`; new entries no longer need a "Changed in Diala's files" section.

## 4. Hard rules
1. Work on the current branch (`merge/unified` unless told otherwise). Never push. Never commit — the human commits (no AI co-author lines).
2. No destructive git: no `reset --hard`, `clean`, `checkout -- <file>` on others' work, `stash drop`, force push, rebase.
3. Database: additive migrations only. Never `prisma migrate reset`, `db push`, or editing applied migrations. On merged branches use `npx prisma migrate deploy`.
4. Never commit or print secrets. `.env` files, `storage/`, uploads stay out of git. API keys live only in `backend/.env`.
5. No fake data on screen: no fake ratings, sales counts, ETAs, discounts. Demo data only in the dev seed (`backend/src/seed/test-accounts.ts`, `ALLOW_DEV_SEED`).
6. Privacy: customers never see provider phone/email/plates/licences; documents are private (owner + matching admin only).
7. Mobile: every new native package must work in Expo Go (`npx expo install <pkg>`); ask the human first. No NativeWind/Tailwind/CSS on mobile — StyleSheet + theme tokens + shared UI kit. Every screen: EN + AR, RTL, dark + light, 390px wide without overflow. Merge exception: Diala's mechanic UI kit (MechanicUI and friends, kept in `mobile/src/mechanic/`) may be imported ONLY by screens under `app/mechanic/**`, `app/customer/mechanics/**` and `app/dept/mechanics/**`; `mobile/tests/mechanic-kit.test.mjs` fails on any other import.
8. Proposal first for anything non-trivial: read, propose (files, plan), STOP and wait for "approved".
9. Finish with: mobile `npx tsc --noEmit` = 0, backend `npx tsc --noEmit` = 0, `npx prisma validate` when schema changed, plus `git status --short`.
10. Test data cleanup: remove the test records you created, but ALWAYS keep their audit rows (the audit log is append-only); only add one `TEST_DATA_REMOVED` audit row per removal (`actorId` null, `details.by` = the agent). Never delete audit rows.

## 4a. 3D data rules
- A 3D model either EXISTS (published, or hidden by the Parts Admin while it is being fixed) or is DELETED. There is no "removed", "archived", "retired" or kept-old-version state anywhere: not in `docs/3d/models.json`, not in the DB, not in files, not in the UI.
- The Parts Admin is authorised to add, edit, replace and delete 3D models.
- Delete is permanent: the GLB file and its rows (revision, part map, zones, accessory auto-fits for that car, the import that produced it) go, even when in use. The app first shows what is affected, requires confirmation and writes an audit row (`VEHICLE3D_MODEL_DELETED`).
- Replace: customers keep the current model until the admin approves the new one; on approval the old model's file and rows are deleted (no revision history, no restore).
- Hide/Show stays: hidden = the model exists but customers don't get it.
- The Sketchfab duplicate check only looks at models and imports that exist.

## 5. Running locally (Windows, PowerShell)
- Backend: `cd backend; npm run dev` → health `http://<LAN-IP>:5000/api/health`. `backend/.env` may still name `motexa_dev`, which this backend refuses: first set `$env:DATABASE_URL` in the same PowerShell to the same URL with the database `motexa_prep` (dotenv never overrides a variable that is already set). Use the same override for `npx prisma migrate deploy`.
- Backend tests: `cd backend; npm test` clones `motexa_prep` into `motexa_test` (stop the prep API first) and refuses a prep database with an unapplied migration.
- Mobile: `cd mobile; npx expo start -c --offline` → scan with Expo Go. `mobile/.env`: `EXPO_PUBLIC_API_URL=http://<LAN-IP>:5000/api` (the laptop IP changes; check `ipconfig`).
- Dev seed: `cd backend; npx tsx src/seed/test-accounts.ts` (dev accounts `*@motexa.test`, password `Motexa-Dev-1234!`).
- Customer signup codes (and every other OTP) need `OTP_HASH_SECRET` (64 hex) in `backend/.env`. With no SMTP_* / RESEND_* set (dev), emails are not sent: the backend terminal prints them as a `[DEV EMAIL] to=… subject=MOTEXA | Email verification code | …` line with the 6-digit code.

## 6. Working in tandem (Codex + Claude Code)
- Only ONE agent edits a given file area at a time. Default split: **Claude Code builds, Codex reviews** (or the human assigns areas explicitly).
- If both must write at the same time, use separate git worktrees/branches; the human merges.
- After every task, append a short entry to `docs/agents/STATUS.md`: date, agent, task, files changed, checks run, open issues. Read it before starting.
- Reviews go to `docs/agents/REVIEW.md` (findings with file:line, severity, suggested fix). Reviewers do not edit code unless asked.

## 6a. Task log (mandatory for every agent, every task)
- At the start of a task, create `docs/agents/logs/YYYY-MM-DD-<short-task-name>.md` (if it already exists, read it first and continue from it).
- Write the task, the approved plan, and the rules given.
- Update the log AFTER EVERY STEP, not at the end: what changed (files), commands/tests run and results, decisions, problems.
- Always keep these three sections current: DONE / IN PROGRESS (exact file and step) / LEFT (ordered checklist).
- Always end with "Next step for a new session: ...".
- Never write secrets, keys, tokens or passwords in the log.
- A new session must read the latest log for its task before doing anything.
- Purpose: if an agent stops for any reason (credits, limits, crash), the log already shows everything done so far and how to continue.

## 7. Current state (update when it changes)
Merge work happens on `merge/unified` (branched from `merge/prep-no-mechanics`). This project is the base: customer accounts, My Garage and 3D, parts shops and payments, towing and dispatch, Parts and Tow administration, and Super Admin, on `motexa_prep`. `motexa_dev` is the backup for the pre-removal backend and is never touched. Diala's mechanics code (worktree `..\MOTEXA-partner`, commit `fb548a7`, read-only) is transplanted into this base. Analysis: `docs/merge/PARTNER-claude.md`; prep list: `docs/merge/PREP-EDITS.md` (§2 there = what lands together with her code).

Merge decisions (owner, 2026-12-13):
- Mechanics apply through Work with MOTEXA and an admin approves them. No direct mechanic signup.
- Customers never see provider phones (no WhatsApp). Customers get an approximate location until a request is accepted.
- My Garage cars (`CustomerGarageCar`, with optional `fuel`) replace her `CustomerVehicle`. No fake data.
- Her MechanicUI kit only in the three mechanic screen folders (rule 7). Everything else uses this project's kits.
- Keep her AI car assistant; drop her licence checker.
- **Phase 1:** mechanic apply + approval including tests and interviews, workshop and on-site requests with live tracking, admin review of mechanics and requests, AI car assistant.
- **Phase 2:** consultations and the expert community.

In progress: Phase 1 transplant (prep edits done, see `docs/agents/prep-edits/REPORT.md`).
Next: Phase 2. Later: Emergency (one-tap tow request), ratings/reviews.

8. Proposal first for anything non-trivial:
   read the relevant files, propose the files and implementation plan, then STOP
   and wait for "approved".

   Once the human says "approved", that approval covers the entire proposed scope.
   Continue autonomously through implementation, edits, local commands, tests,
   visual validation, and fixes required to satisfy the approved acceptance criteria.

   Do not repeatedly ask for permission for normal actions inside the approved scope.
   Ask again only if:
  - the scope must materially expand,
  - a destructive operation is required,
  - a new native dependency is required,
  - database/schema work not included in the proposal becomes necessary,
  - or a commit/push/deployment is requested.