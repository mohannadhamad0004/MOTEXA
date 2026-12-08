# MOTEXA parts checkout payment handoff

2026-12-08 · Codex · Implementation paused at the user’s request.

**Resumed on 2026-12-08.** The payment migration is now applied to local `motexa_dev`. The backend audits mismatched pending responses, reconciles queued refunds when Verify omits the transaction ID, and continues polling outstanding refunds beyond 72 hours. The payment, cash and layout checks from this follow-up are recorded in `docs/agents/STATUS.md`. The remaining device check requires a Lahza test secret in `backend/.env` and Android Expo Go. The pause notes below describe the original handoff.

## Task and approved scope

Add **Pay online (card)** alongside the existing cash checkout for parts pickup and delivery. Use Lahza’s hosted WebView and real Lahza test transactions in dev. Mocks belong in automated tests. The backend sets the amount from the saved order total in ILS agorot. A shop only receives an online order after server verification. Stock is reserved at Accept under the existing order rules.

The approved proposal includes the additive Prisma migration, Lahza service, customer pay and confirm endpoints, signed raw-body webhook, 30-minute expiry, cash fallback, refunds, role-specific status badges, parts-admin payment filter and Refund pending view, automated tests, guide and phone steps. It allows online delivery with a known fee, including zero. Delivery priced by agreement keeps its existing cash path. Use the already installed WebView and the existing EN/AR, RTL, and theme components.

The user approved with these four changes.

1. Derive the mode from the configured Lahza key. Test keys require a test verification result and live keys require a live result. A later key change must require no code change.
2. Require exact amount in agorot, currency, and MOTEXA reference. Audit any mismatch, keep it from counting as paid, and refund the original charge when it was charged.
3. `backend/.env.example` contains only blank placeholders. Keep the actual credentials in `backend/.env` and keep them out of output.
4. Never run git commands. The user commits their own work. Leave `graphify-out/` alone.

## Done

- **Schema and migration.** `backend/prisma/schema.prisma` and `backend/prisma/migrations/20261208090000_parts_order_online_payments/migration.sql` add `ONLINE_CARD`, the payment enum, order status fields, and the related attempt record. The migration was created and applied successfully on the test database by the suite runner. It was not applied to the dev database during this turn. Prisma Client was regenerated locally.
- **Backend.** Added `backend/src/services/payments/lahza.ts`, `backend/src/services/parts-order-payments.ts`, and `backend/src/services/parts-order-shared.ts`. Updated `backend/src/services/parts-orders.ts`, `backend/src/routes/parts-orders.routes.ts`, `backend/src/services/provider-portal.ts`, `backend/src/services/provider-onboarding.ts`, `backend/src/services/error-codes.ts`, and `backend/src/server.ts`. Covered feature availability, server-owned single-reference checkout, app and webhook confirmation, transactional submission and notification, shop catalog privacy, expiry, cash fallback, and refund reconciliation. Customer endpoints are `POST /api/parts-orders/:id/pay`, `/pay/confirm`, and `/pay/cash`. The webhook is `POST /api/payments/lahza/webhook`.
- **Mobile.** Added `mobile/src/app/customer/order/pay/[id].tsx` and `mobile/src/features/orders/checkoutRedirect.ts`. Updated `mobile/src/app/customer/checkout.tsx`, `mobile/src/app/customer/order/[id].tsx`, `mobile/src/app/provider/parts/orders/[id].tsx`, `mobile/src/app/dept/orders/index.tsx`, `mobile/src/app/dept/orders/[id].tsx`, `mobile/src/features/orders/ordersService.ts`, `mobile/src/features/orders/orderBits.tsx`, and `mobile/src/core/session/errorText.ts`. The payment screen shows the exact saved total before opening Lahza and offers recovery after an incomplete session. The parts-admin list uses a server-side payment filter, with Refund pending available as its own view. An admin detail for a pending refund shows the MOTEXA transaction reference.
- **Test files and runner.** Added `backend/tests/parts-order-payments.test.ts` and `mobile/tests/payment-checkout.test.mjs`. Extended `backend/tests/parts-orders.test.ts` for cash. Updated `backend/scripts/test.mjs` and `backend/scripts/test-no-paid-provider.mjs` to isolate Lahza from the network in tests. The integration fixture exercises the real router and database with a mocked Lahza transport.
- **Documentation and config.** Created `backend/.env.example` with blank `LAHZA_SECRET_KEY` and `LAHZA_CURRENCY` entries. Updated `docs/guide/05-features.md` with the flow, configuration, public webhook, official test cards, and Android Expo Go steps. The backend defaults to ILS when its currency setting is blank. No dev credentials were set or printed.

### Checks and results at pause

- Backend `npx prisma generate`, `npx prisma validate`, and `npx tsc --noEmit` passed. The TypeScript result predates the final small admin-reference/translation edits. Run it again after finishing.
- Mobile `node --test 'tests/*.test.mjs'` passed **103/103**, before the last translation and display edits. An initial mobile typecheck failed because Expo’s local route types were stale. Starting Metro offline regenerated the payment route types. The subsequent mobile `npx tsc --noEmit` exited **0**, just before the last admin-reference/checkout-lint fixes.
- The first full backend `npm test` applied all migrations. The fixture copy then failed because its `SELECT *` inserted `NULL` into the new non-null payment status when the dev schema had no payment column. The runner now inserts only columns present in the source, allowing additive target defaults to apply. A full retry was still running as command session `90803` when handed off. Its command redirects output to `$env:TEMP\motexa-lahza-backend-tests.log` and prints the tail at exit. No confirmed backend suite result yet.
- `npx expo lint` automatically created `mobile/eslint.config.js`, then reported 205 errors and 109 warnings across the repository. Package and lockfile timestamps were unchanged. A targeted run reported two issues in the checked payment screens, an existing event handler mistaken for a hook and an unused import. Both were corrected after that run. The generated ESLint config is still present and should be removed after the targeted lint rerun so it stays out of the feature changes.
- Metro was started offline on port `8099` to generate Expo Router types, command session `52347`. No Android device or real Lahza transaction was exercised. No git commands were run.

## In progress at the pause

- `backend/tests/parts-order-payments.test.ts` is written. Its first execution after the fixture-copy fix is part of the running full suite. Verify the integration fixtures and resolve observed failures within scope.
- `backend/src/services/parts-order-payments.ts`, `backend/src/services/payments/lahza.ts`, and `backend/src/routes/parts-orders.routes.ts` implement the approved path. Final review was interrupted. A successful mismatched verify is audited and a full refund is attempted. A non-success verify currently returns early. Check whether to audit mismatched fields on non-success responses as well to satisfy the literal “any mismatch” requirement. Check refund reconciliation when Verify omits the provider transaction ID, since the documented refund list can return a numeric transaction ID even when checkout used the reference. The worker checks pending refunds by polling. The raw-body webhook currently handles `charge.success`. Lahza also documents a `refund.processed` event if extra reconciliation is needed for refunds that process beyond the polling window.
- `mobile/src/app/customer/order/pay/[id].tsx` and the admin payment screens are implemented but await final lint, narrow-screen and device verification. The most recent patch added a selectable admin refund reference and corrected two targeted lint findings. It was applied before the stop request and has not been rechecked.
- `docs/guide/05-features.md` is written. The required completion entry in `docs/agents/STATUS.md` is pending verified results.

## Decisions and surprises

- Lahza signs the raw webhook body with HMAC-SHA256 using `x-lahza-signature`. The handler checks the signature before parsing. The app intercepts the callback and `https://api.lahza.io/close` and asks the backend to verify. Neither redirect counts as payment proof.
- Cash fallback converts the same order after checking the outstanding payment. The attempt stays linked, so any later charge is refundable while the shop sees and fulfills the cash order. Separate fulfillment and refund statuses preserve that distinction in the UI.
- Lahza can reply with a queued refund. Keep **Refund pending** until a processed result arrives. The backend claims the POST durably once and polls after an ambiguous outcome, because resubmitting could duplicate a refund. A failed refund remains visible for admin resolution.
- The order has a durable online release timestamp. Paid orders stay visible to shops when refunded. Charges found after cancellation or with mismatched details do not expose the order to the shop. `rawVerify` stores selected verification fields, without card authorization or other customer payload fields.
- The local callback is a reserved HTTPS hostname intercepted by Expo Go. A hosted deployment can configure `LAHZA_CALLBACK_URL` and register the public webhook. See [Lahza hosted checkout](https://docs.lahza.io/guide/checkout-in-a-mobile-webview.md), [verification](https://docs.lahza.io/payments/verify-payments.md), [webhooks](https://docs.lahza.io/payments/webhooks.md), and [refunds API](https://api-docs.lahza.io/api-endpoints/refunds).

## Remaining checklist

1. Collect the running backend suite result. If unavailable, run the focused payment and cash tests below, fix failures, and rerun `npm test` from `backend` for the full suite.
2. Finish reviewing mismatch handling, refund reconciliation, and the payment and expiry races. Add focused tests for any uncovered correction within the approved scope.
3. Rerun both `npx tsc --noEmit` checks, `npx prisma validate`, the full mobile tests, and targeted lint on edited mobile screens. Remove the ESLint config created by the linter. The full app lint baseline needs separate work if it continues to fail in unrelated files.
4. Check EN/AR and RTL at 390 px in light and dark themes. Use a configured Lahza test key and Android Expo Go for actual hosted checkout verification when available. The exact phone steps and official test cards are in `docs/guide/05-features.md`. Report device verification as pending if the phone or key is unavailable. Stop any task-owned Metro process after use.
5. Append the completion entry to `docs/agents/STATUS.md`. Report changed files, migration, actual results, and exact phone steps. Do not run git commands.

## Exact next step

Retrieve command session `90803` using `write_stdin` with an empty `chars` value, or inspect the existing test log if it is accessible. If the previous run cannot be retrieved, open PowerShell at the repo root and run the following.

```powershell
Set-Location backend
npm test -- tests/parts-order-payments.test.ts tests/parts-orders.test.ts
```
