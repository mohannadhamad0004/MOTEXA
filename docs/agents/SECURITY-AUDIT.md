# MOTEXA security and robustness audit

**2026-12-08 · Step 1 of 2 · Backend and mobile**

The highest-priority application findings are premature and historical exposure of exact tow locations, visible truck plates, stale-state writes in fleet and order inventory, and conflicting provider approvals. A customer can also create duplicate orders after an ambiguous response. The same order's Lahza confirmation and refund paths already have separate concurrency controls.

This is a source and lockfile audit. Findings describe the conditions visible in code. No attack traffic, device tests, database writes, payment calls, dependency installs, or Git commands were used. The owner already checked secret tracking and history. Deployment configuration, actual stored secrets, and existing database contents were outside this review.

## Findings

Source paths below are relative to the repository. Route paths include the `/api` prefix in the authorization inventory. Severity reflects application impact and prerequisites, except dependency rows which use the registry's advisory severity.

| Finding | File:line | Severity | How it could be abused or fail | Proposed fix |
| --- | --- | --- | --- | --- |
| P01 · Tow pickup and destination are exact before acceptance and in history | `backend/src/routes/tow-requests.routes.ts:98`, `:156`, `:329`; `backend/src/routes/tow-drivers.routes.ts:69`, `:140` | High | A receiving company or offered driver can see exact customer pins, addresses and contact phone on pending or historical jobs. The same serializer feeds admin detail. Work-state gating only applies to the driver's live point. | Give the assigned provider an approximate area before acceptance and only exact job details during authorized active states. Redact the provider history and scope any support exception. |
| P02 · Customer-facing tow cards expose truck plates | `backend/src/routes/tow-requests.routes.ts:148`; `backend/src/services/tow-cards.ts:46` | High | The customer sees a full current truck plate when a request is past REQUESTED, including completed history. A list containing the same driver on an older job can also promote the card on a pending job. Public catalog cards contain a partial plate. The project rule excludes plates. | Omit the plate from customer cards and check uploaded truck photos for visible plates. Keep the provider and department serializers separate. |
| P03 · Public file URL checks visibility alone | `backend/src/routes/files.routes.ts:23`; `backend/src/services/tow-dispatch.ts:102`; `backend/src/services/garage-staff.ts:62`; `backend/src/routes/parts.routes.ts:394`, `:476` | Medium | A known public ID can still serve a product, truck or staff photo while the parent is unapproved, archived, hidden or suspended, as applicable. Public IDs can outlive the catalog projection, and the endpoint caches for five minutes. Private IDs do not pass the filter. | Check a purpose allowlist and current parent visibility at read time. Align with storefront and provider-media rules. |
| P04 · Online staff tracking is broader than active-job tracking | `backend/src/routes/garages.routes.ts:219`, `:286`; `backend/src/routes/tow-drivers.routes.ts:283`, `:306`; `backend/src/services/presence.ts:22` | Medium | Linked owners and department admins can see precise duty positions even while no job is active. Garage presence includes stale coordinates with a flag. This is an intentional code path and exceeds a literal active-job-only policy. | Confirm whether opt-in duty maps are an authorized exception. Enforce viewer, duty state and expiry server-side, with idle precision/retention constrained to the approved policy. |
| P05 · Rounded public pins still depend on precise coordinates | `backend/src/services/tow-cards.ts:70`; `backend/src/routes/catalog.routes.ts:417`, `:453`; `backend/src/routes/garages.routes.ts:348` | Medium | Exact base points can influence nearest-first ranking and rounded distances across queries. This can erode the privacy of a rounded base pin, especially where a base is somebody's home. | Compute public ranking and distances from the same rounded point or city centroid returned to customers. |
| P06 · Parts department order history retains exact delivery data | `backend/src/routes/parts-orders.routes.ts:73`, `:96`, `:105`, `:432` | Medium | Final-order shop views redact the delivery pin and note. Department list and detail use a different serializer that retains both. | Apply historical masking in the admin serializer and specify any narrowly scoped support exception and audit. |
| P07 · Fitment search returns exact warehouse stock | `backend/src/routes/parts.routes.ts:531`, `:549`, `:562`; `backend/src/routes/catalog.routes.ts:68` | Medium | Any signed-in account can see raw stock counts on matching products. The main catalog exposes a bounded available quantity and stock state. The fitment response also ignores reserved units for the stock field. | Reuse catalog stock projection and active-shop visibility checks for customer fitment search. |
| A01 · Participant reads can outlive driver/mechanic service approval | `backend/src/routes/mechanic-requests.routes.ts:275`, `:310`, `:332`; `backend/src/routes/tow-job-extras.routes.ts:28`, `:55`; `backend/src/middleware/auth.middleware.ts:285` | Medium | An active account whose service approval was withdrawn retains certain assigned mechanic reads or tow chat rights. The mechanic detail can still use the active-job exact-location serializer. Tow chat checks participant and job state, without the eligibility checks used by dispatch writes. | Centralize the eligibility gate for active job access and chat writes. Preserve only scoped historical access if required. |
| A02 · Portal asset route accepts an unrelated public asset | `backend/src/routes/provider-portal.routes.ts:21`; `backend/src/services/provider-media.ts:54` | Low | An authenticated provider can read another provider's already-published media through the portal asset URL. Unpublished bytes require matching owner ID. | Bind the portal read to the caller's owner and portal area and leave public reads to the catalog route. |
| A03 · Tow Admin can edit a provider's shared account name via driver edit | `backend/src/services/tow-dispatch.ts:225`, `:244`; `backend/src/routes/tow-drivers.routes.ts:366` | Low | A self-driver shares the company owner's user record. Editing the driver name through the department route changes the account-wide name as well. This is within towing scope but has a broader effect than the driver profile. | Make the shared-account effect explicit or give self-drivers a separate display name. |
| A04 · Private file denial distinguishes existence | `backend/src/routes/files.routes.ts:40`, `:56`; `backend/src/routes/mechanics.routes.ts:325` | Low | If an opaque ID is known, an unrelated authenticated caller can distinguish an existing forbidden record from a missing one. | Return a uniform 404 on non-entitlement and retain authorization failures in redacted logs. |
| R01 · Order creation has no replay identity | `backend/src/routes/parts-orders.routes.ts:137`; `backend/src/services/parts-orders.ts:116`, `:140` | High | A double submit or a retry after a committed request loses its response can create multiple orders and distinct hosted payments. The open-order cap counts outside creation. | Persist an actor- and endpoint-scoped idempotency key, request digest and result in the same transaction as the order. Serialize the cap check. Reconcile an ambiguous checkout by key. |
| R02 · Provider approvals and reviews race with each other and with uploads | `backend/src/routes/provider-review.routes.ts:126`, `:150`, `:184`, `:218`; `backend/src/routes/provider-onboarding.routes.ts:201`, `:242`, `:258`; `backend/src/routes/tow.routes.ts:766`, `:797`; `backend/src/routes/parts.routes.ts:654`; `backend/src/services/tow-dispatch.ts:259`; `backend/src/services/garage-staff.ts:163` | High | Prechecks use a snapshot, while the final profile/file/staff update generally matches ID alone. Decisions or a document edit can invalidate the approval evidence, generate contradictory messages or leave a promoted account with a rejected profile. Legacy department decisions share the same underlying state. | Lock the applicant/profile and affected review rows, revalidate version/state/evidence, share one transition function across aliases, and queue auditable notifications in the transaction. |
| R03 · Application exclusivity and existing-work check race | `backend/src/routes/apply.routes.ts:25`; `backend/src/services/applications.ts:32`, `:44`, `:53` | High | Parallel requests can create drafts in different tables. An approval can also race with creating new customer work. EN_ROUTE and ARRIVED mechanic jobs are omitted from the active-work check. Promotion revokes the old session and can strand access. | Serialize application creation and approval by user, make one live application invariant durable, share the full active-status set, and check work creation and role promotion under the same guard. Decide how active inquiries are handed off. |
| R04 · Fleet availability/edit/delete can overlap an acceptance | `backend/src/routes/tow.routes.ts:548`, `:628`, `:651`, `:848`; `backend/src/services/tow-dispatch.ts:180`, `:315`, `:378` | High | A truck can be checked as idle then edited, made available or archived after another request claimed it. Assignment and acceptance do not consistently lock/revalidate driver, truck and company together. | Use one transactional lock order and conditional writes for truck, driver, company and job state. Enforce active capacity at the database boundary and preserve legacy fleet rules. |
| R05 · Inventory edits can race with reservation | `backend/src/routes/parts.routes.ts:460`, `:469`, `:507`; `backend/src/services/parts-orders.ts:169`, `:193` | High | A shop or Parts Admin can change stock using a stale reserved count. Product removal checks active reservations separately from deleting the product. This can invalidate commitments or cause a conflict after another order is accepted. | Lock product rows in a consistent order for reservation and stock mutation, use conditional stock updates and enforce stock/reservation invariants. |
| R06 · Location writes can land after cleanup or reassignment | `backend/src/routes/mechanic-requests.routes.ts:376`; `backend/src/services/tow-dispatch.ts:450`; `backend/src/services/parts-orders.ts:260`; `backend/src/services/garage-staff.ts:182` | High | Job/staff eligibility and throttle checks run before an ID-only update or trail insertion. An in-flight location ping can persist exact data after terminal cleanup or a duty-off toggle. Tow Admin trail detail reads trail rows without filtering job status. | Claim against current owner, status and last-ping timestamp inside the same transaction as the write, apply the same ordering on cleanup, and gate read-side trail access. |
| R07 · Tow assignment and chat are vulnerable to stale relationships | `backend/src/services/tow-dispatch.ts:294`, `:315`; `backend/src/services/tow-offers.ts:20`; `backend/src/routes/tow-job-extras.routes.ts:28`, `:44`; `backend/src/routes/tow-requests.routes.ts:413` | High | An assignment snapshot can become stale while an offer changes. Chat checks the current driver and then writes separately, with messages later queried by job alone. A replacement assignee can inherit earlier conversation and an in-flight write can land after their predecessor lost access. The company status path can also advance a driver-managed job using a different state machine. | Include company, assignment version and offer state in writes. Scope chat to the intended participants/assignment, consolidate state transitions, and make notifications reflect the committed assignment. |
| R08 · Duplicate inquiries and dispatch requests | `backend/src/routes/part-inquiries.routes.ts:129`; `backend/src/routes/tow-requests.routes.ts:233`; `backend/src/routes/mechanic-requests.routes.ts:209`, `:229` | Medium | Open-request checks or caps preceding inserts can race at ordinary isolation. The same operation can also be issued again after response loss. | Add idempotency and lock per logical customer/target scope or enforce an appropriate open-request uniqueness constraint. |
| R09 · Chat and observations have side effects outside the write | `backend/src/routes/parts-orders.routes.ts:261`, `:351`; `backend/src/routes/tow-job-extras.routes.ts:49`, `:86`; `backend/src/services/provider-onboarding.ts:311` | Medium | Messages, reports and notifications may duplicate after retries or stop partway. The inquiry transaction guards against posting to a closed thread, but repeated sends can still duplicate and concurrent replies can last-write the unread status. | Give each message/report a stable client ID. Enforce timeline state and unread markers transactionally and emit notifications by outbox. |
| R10 · Login and signup admission can overshoot on parallel attempts | `backend/src/routes/auth.routes.ts:62`, `:97`, `:138`, `:193`; `backend/src/services/auth-session.service.ts:59` | High | Login checks the counter before Argon2 and increments after failure. Parallel attempts can all be admitted. Signup OTP resend checks are separate from issue, and a stale signup update can race with verification of the account. | Use atomic pre-work admission, limit Argon2 concurrency, and serialize signup credential change, code issuance and verification for the same account. |
| R11 · Invitations and garage assignment have additional stale-read paths | `backend/src/routes/admin-invitations.routes.ts:65`, `:231`, `:277`; `backend/src/services/garage-staff.ts:215` | Medium | Concurrent invitation creation can send multiple valid invites for one email. Status/revoke predicates limit repeat changes, with separate audits. Garage assignment protects request state and current assignee, but its eligibility/capacity reads need the same lock if exclusive work is required. | Reserve each invite atomically by normalized email, use state/versioned writes and in-transaction audit, and test competing admin and assignment actions. |
| I01 · Auth field and body size are oversized for their workload | `backend/src/server.ts:79`; `backend/src/routes/auth.routes.ts:134`, `:175`, `:394` | High | Login and verify email accept unbounded strings up to the HTTP limit. Activation hashes a password with no maximum before the invitation transaction establishes eligibility. Large requests and repeated hash work can consume memory and CPU. | Apply small auth parsers before route validation, enforce email/password/token byte limits and validate invitation eligibility before expensive work. Keep signup/password-reset policy aligned. |
| I02 · IDs, bodies and enum filters lack consistent schema validation | `backend/src/routes/garages.routes.ts:267`; `backend/src/routes/apply.routes.ts:17`; `backend/src/routes/parts-orders.routes.ts:31`; `backend/src/routes/mechanic-requests.routes.ts:278`; `backend/src/routes/provider-review.routes.ts:184` | Medium | Raw string-coerced identifiers, enum casts and loosely shaped JSON can drive costly database parsing, 500s, or misleading fallback behaviour. Application-kind lookup accepts inherited object properties before the switch falls through. Review input arrays need item and count validation. | Validate plain DTO objects, allowlisted enum/keys, expected identifier forms, and per-field limits. Reject unknown fields as appropriate. |
| I03 · Unbounded fetching before pagination | `backend/src/routes/catalog.routes.ts:205`, `:231`, `:278`, `:453`; `backend/src/routes/catalog-mechanics.routes.ts:98`; `backend/src/services/tow-cards.ts:63`; `backend/src/routes/parts.routes.ts:333`, `:642`; `backend/src/routes/tow.routes.ts:83`, `:699` | Medium | Catalog result pages can scan/sort all matching rows. Driver availability and order unread counts add per-row queries. Legacy provider/admin lists and nested profiles can return their full inventory. | Push filtering, ordering and bounded cursor paging into queries. Batch availability/counts, cap child collections and expose explicit complete exports if needed. |
| I04 · Chat and fixed-cap lists can silently omit current data | `backend/src/routes/tow-job-extras.routes.ts:41`; `backend/src/routes/parts-orders.routes.ts:115`; `backend/src/services/provider-onboarding.ts:342`; `backend/src/routes/provider-onboarding.routes.ts:338` | Medium | Oldest-first caps can make the latest messages unreachable through the default fetch. Timestamp-only cursors can lose tied messages. Other newest-first caps limit historical access without pagination. Flooding makes this visible sooner. | Page with `(createdAt,id)` cursors, fetch recent messages first, and distinguish unread total from currently loaded rows. |
| I05 · Date, Unicode and field truncation semantics vary | `backend/src/uploads/providerFiles.ts:28`, `:55`; `backend/src/routes/tow-job-extras.routes.ts:19`; `backend/src/routes/mechanic-requests.routes.ts:192`; `mobile/src/features/requests/garageBits.tsx:18` | Medium | UTF-16 slicing can split emoji and silently truncate Arabic, allow invisible control characters, or change a value after client validation. UTC chat grouping can label the wrong day locally. Date-only expiry is treated as an instant at UTC midnight. | Define Unicode and length policies by field type, reject over-limit input with localized errors, handle date-only separately, and group display dates in local time. |
| L01 · Auth limits are partial and business endpoints lack admission limits | `backend/src/routes/auth.routes.ts:16`; `backend/src/routes/admin-otp.routes.ts:30`, `:166`; `backend/src/routes/password-reset.routes.ts:46`; `backend/src/services/password-reset.service.ts:118`; `backend/src/server.ts:42` | High | Signup/login have DB limits, resets have account controls and an in-process limiter, and invitation OTPs lock by token. Refresh, invitation/activation traffic, payment starts/confirms, uploads, chat, dispatch and inquiry/apply traffic can still consume DB, CPU, mail and provider capacity. Peer-IP bucketing can group a whole proxy. | Put shared admission at the edge and add actor/resource limits with pre-body or pre-work placement. Keep HMAC webhook handling separately sized and rate limited. |
| U01 · Legacy image uploads preserve metadata and trust image signatures | `backend/src/uploads/providerFiles.ts:13`, `:35`, `:63`; `backend/src/services/provider-onboarding.ts:241`; `backend/src/routes/mechanics.routes.ts:193` | High | Public images can retain GPS, device and author metadata. Existing file handlers accept magic-byte matches and store original content without full decoding, frame/pixel limits or canonicalization. Private images remain sensitive even when correctly authorized. | Decode under bounds, re-encode photos without metadata and scan/backfill existing public images. Treat private originals and previews according to a document retention policy. |
| U02 · Private PDFs and MP4s receive shallow validation | `backend/src/services/provider-onboarding.ts:241`; `backend/src/routes/mechanics.routes.ts:206`; `backend/src/services/provider-media.ts:13`; `backend/src/routes/files.routes.ts:14` | Medium | A PDF prefix or MP4 structure check does not establish safe content or strip embedded data/location metadata. Private PDF serving can allow inline viewing depending on client. | Scan/quarantine files, prefer safe PDF downloads or rendered previews, and sanitize or constrain video metadata and codecs with a bounded pipeline. |
| U03 · Storage, memory, and media replacement quotas are incomplete | `backend/src/services/provider-media.ts:39`, `:53`; `backend/src/routes/provider-onboarding.routes.ts:47`; `backend/src/routes/provider-review.routes.ts:44`; `backend/src/routes/files.routes.ts:15` | Medium | Base64 is buffered in JSON and again after decoding. Old portal media remains on disk after delete/replacement. Per-owner live-row cap cannot bound accumulated disk bytes. Many authenticated upload/read requests can fill storage or increase memory pressure. | Enforce bytes and concurrent uploads before decoding. Stream authorized media and add a reference-aware cleanup policy and quotas. |
| H01 · HTTP defaults lack deployment boundaries | `backend/src/server.ts:39`, `:42`, `:79`, `:94` | Medium | Any origin is allowed to read permitted cross-origin responses. There is no explicit trust-proxy policy, no global security headers, and default Express identification remains enabled. Most late mounts share the 8 MB parser, with a fixed misleading 413 message. | Allowlist documented web origins, configure exact trusted proxy topology, disable `x-powered-by`, add appropriate security and privacy headers and use route-specific parsers/errors. |
| H02 · Production API URL can use cleartext | `mobile/src/core/config/api.ts:7`, `:101`; `backend/src/server.ts:95` | High | If a release points to HTTP and the client/platform permits it, bearer and refresh credentials and personal data can travel in cleartext. The source also supports a deliberate local HTTP development path. | Enforce HTTPS origin in released app builds and trusted-proxy TLS configuration, with an explicitly development-only exception. |
| S01 · Required secret checks occur after startup | `backend/src/server.ts:37`, `:95`; `backend/src/middleware/auth.middleware.ts:24`; `backend/src/services/auth-session.service.ts:10`; `backend/src/services/otp.service.ts:14`; `backend/src/services/payments/lahza.ts:9`, `:17` | High | A server can start and pass health while signing/OTP fails. Bearer verification accepts any nonempty configured JWT secret even where signing refuses a short one. Lahza validates prefix/mode and currency on use and can be unavailable while health passes. Actual secret strength was outside scope. | Validate secrets and approved callback URL before listening, separate readiness from liveness, and make payment enablement explicit per environment. Never log values. |
| S02 · Exceptions and invitation URLs need consistent redaction | `backend/src/routes/auth.routes.ts:125`, `:170`, `:226`; `backend/src/routes/admin-invitations.routes.ts:115`; `backend/src/services/email.service.ts:48`, `:107`, `:145`; `backend/src/routes/admin-otp.routes.ts:19` | Medium | Raw Prisma and integration exceptions can include record metadata/client-supplied inputs. Invitation links put credential tokens in URL queries, which can be retained by a proxy or browser. The documented development email path can print OTPs and activation links if production is launched without `NODE_ENV=production`. | Use allowlisted structured error logging and query redaction, validate production mode explicitly, and keep short-lived invitation links and no-store/no-referrer controls. |
| M01 · Regular mobile requests lack an application timeout | `mobile/src/core/config/api.ts:28`, `:51`, `:111`; `mobile/src/core/session/session.tsx:44`; `mobile/src/features/vehicle3d/api.ts:38` | Medium | Plain fetch, session probes and side paths can leave screens waiting. Large XHR times out after 120 s but collapses timeout and network errors. An upload error can say it never reached the server even when the commit is ambiguous. | Add timeout/abort and localized error types to shared transport and direct fetches. Retry eligible reads only. Reconcile ambiguous writes by operation key. |
| M02 · Refresh and expiry can lose or misattribute an in-flight action | `mobile/src/core/config/api.ts:85`, `:115`; `mobile/src/core/session/sessionExpiry.ts:28`; `backend/src/services/auth-session.service.ts:30` | Medium | A lost successful refresh response leaves a stale token whose reuse can revoke its family. If a different session was saved during refresh, the refresher can return that session's access token and the caller can replay its original write using it. On terminal expiry the app redirects without a shared draft recovery mechanism. | Bind retry to the original session generation/account, make refresh claim and successor issuance atomic, retain replay detection, and preserve drafts plus mutation identity on reauth. |
| M03 · Native storage is secure, but browser tokens and document previews have exposure | `mobile/src/components/SessionStore.ts:1`; `mobile/src/core/config/api.ts:134`; `mobile/src/core/constants/files.ts:14`; `mobile/src/features/mechanics/documents.tsx:51` | Medium | Expo Web keeps bearer/refresh tokens in tab sessionStorage, accessible to origin scripts. Native photo base64 can remain in the JS cache. Private preview/file paths need explicit eviction and lifecycle rules. | Preserve native SecureStore, narrow browser script policy and evaluate an HttpOnly session if web is shipped. Release private image buffers and expire any preview copies. |
| M04 · Checkout WebView navigation is broader than the provider integration | `mobile/src/app/customer/order/pay/[id].tsx:71`; `backend/src/services/payments/lahza.ts:9` | Medium | The WebView accepts arbitrary HTTPS destinations after checkout starts. A redirect or compromised linked page can put an unexpected payment-like screen inside the app. Server-side verification still decides payment status. | Document the provider/3DS redirect set and enforce a verified navigation policy, with a controlled external-browser path if required. |
| M05 · HEIC, tall images and picker consistency require device coverage | `mobile/src/core/hooks/pickPhoto.ts:22`, `:39`; `mobile/src/core/constants/files.ts:21`; `backend/src/uploads/providerFiles.ts:13` | Medium | Shared picker attempts JPEG conversion, including HEIC. Width-only resize can leave extremely tall images, and flows with original-file reads rely on server support that excludes HEIC. Source review cannot confirm iPhone decode, EXIF orientation or metadata removal on all paths. | Route every photo through one canonical conversion path, cap both dimensions, and test real iPhone HEIC/HEIF, Android images and document-picker rejection copy. |
| M06 · Mobile hook lint exposes runtime error risk | `mobile/src/app/customer/(tabs)/mechanics.tsx:199`, `:301`; `mobile/src/app/customer/(tabs)/tow.tsx:265` | Medium | Conditional hook paths can fail when loading, data, or role branches change between renders. | Move hooks above early returns or split child components and test loading, error, and populated branches in both languages. |

## Authorization observations

- Orders, payment actions, inquiries, requests, customer garage cars and notifications generally derive identity from the authenticated principal and constrain the relevant owner or participant in the lookup. The Parts Admin refund is department-gated. Webhook signature validation uses the raw bytes, and the service verifies reference, mode, amount and currency before settling. A valid callback page visit alone does not settle an order.
- Standard customer serializers for shop, garage, mechanic, and tow phone/email fields use explicit selections or remove the field. Driver/company-side phone fields and applicants' contact details are scoped to the calling role. Free text, message content, public photos and exact location descriptions can still contain personal data supplied by a person. No arbitrary customer-to-customer ID access or generic cross-department admin bypass was established by source review. Findings P01–P06 and A01–A04 describe confirmed or specifically scoped gaps.
- Private provider documents check owner or super-admin/matching department. Mechanic documents use the profile owner or Mechanics Admin and audit the read. 3D private assets bind to owning shop or Parts Admin depending on the route. Public model file serving checks publication. Existing cache headers and exact location gates vary by route.
- Customer-facing mechanic location is active only in EN_ROUTE/ARRIVED. The shop's courier point is exposed only when OUT_FOR_DELIVERY and fresh. Partner mechanic views use approximate customer data until acceptance and redact it after active status. Tow driver live coordinates have an active-state guard, while the separate pickup, destination and duty presence issues are in the findings.
- No direct `...req.body` or passthrough `data: req.body` Prisma writes were found in mounted routers. Spread values generally come from field allowlists, typed projections or model-specific configuration parsing. The mechanic raw-query helper uses constant SQL and a bound parameter. Schema and update-condition regressions still merit tests.
## Dependencies

Read-only registry result for the checked-in lockfiles. Backend **1 critical / 6 high / 3 moderate** (10 total). Mobile **1 critical / 7 high / 10 moderate** (18 total), compared with the owner's earlier **1 / 7 / 5**. npm counts affected packages, including parent packages affected via their dependencies. Severity below follows npm and does not itself establish reachability in MOTEXA.

Both non-forced fix previews (`npm audit fix --dry-run --ignore-scripts --package-lock-only --json`) returned zero planned changes in this environment, with their original lockfile hashes intact. The table labels candidates based on advisory ranges, declared dependency ranges and registry metadata. Re-resolve and re-audit a candidate lockfile during implementation. No reported fix justifies changing the Expo SDK.

| Finding | File:line | Severity | How it could be abused or fail | Proposed fix |
| --- | --- | --- | --- | --- |
| D01 · Both trees use `cross-spawn` 7.0.6 | `backend/package-lock.json:2210`; `mobile/package-lock.json:4476` | Critical | Windows command/argument injection in toolchains that pass untrusted values to a vulnerable spawn path. Registry severity applies to the package. Direct request-to-vulnerable-call reachability was not established. | Same-major update to at least 7.1.1. Exercise local backend tooling and Expo on Windows. [Command injection advisory](https://github.com/advisories/GHSA-ghv9-86vm-4v8m) · [Latest minimum in the audit](https://github.com/advisories/GHSA-w3gc-668g-rf8f) |
| D02 · Backend `body-parser` 2.3.0 | `backend/package-lock.json:1983` | High | Runtime parser can terminate or deny service on compressed input. Public auth routes reach JSON parsing. | Update to 2.4.0+ within Express 5's compatible parser range. Disable compressed request bodies where unnecessary and test normal and rejected inputs. [Advisory](https://github.com/advisories/GHSA-27r3-jxmh-p828) |
| D03 · Backend Prisma toolchain (`prisma`, `@prisma/config`, `deepmerge-ts`, `mysql2`, `effect`) | `backend/package-lock.json:2395`, `:2498`, `:3272`, `:3672` | High | Toolchain DoS and MySQL client risks. MOTEXA uses PostgreSQL and direct MySQL runtime exposure was not found. | Upgrade together within Prisma 7. Registry Prisma 7.10.1 moves `mysql2` to 3.24.4 and `deepmerge-ts` to 8.0.2 via its supported config, but still pins `effect` 3.20.0. That advisory needs a supported Prisma release or narrowly tested same-major Effect override above 3.22.0. Review Prisma install-script allowlist and generation. [Deepmerge advisory](https://github.com/advisories/GHSA-ggr8-5vv4-36mx) · [Effect advisory](https://github.com/advisories/GHSA-7589-6fvf-x4pw) · [MySQL advisory](https://github.com/advisories/GHSA-3f6p-5ww8-9rcr) |
| D04 · Backend `fast-uri` and `qs` | `backend/package-lock.json:2738`, `:3765` | Medium | URI confusion and a specific stringify DoS pattern. Presence in the tree does not imply the vulnerable modes are used by the API. | In-range updates to `fast-uri` 3.1.9+ and `qs` above 6.16.0. [URI advisory](https://github.com/advisories/GHSA-w74x-v6f9-j3xg) · [qs advisory](https://github.com/advisories/GHSA-6pq8-jhm2-2vcw) |
| D05 · Backend `nodemailer` 10.1.2 | `backend/package-lock.json:3396`; `backend/src/services/email.service.ts:15` | Medium | Address parsing can misroute sensitive mail if specially structured addressing reaches SMTP. Existing input checks reduce reach. | In-range 10.1.4+ update. Verify one normalized destination in each mail flow, with mocked SMTP. [Address parser advisory](https://github.com/advisories/GHSA-8c8m-p3m8-cjg8) |
| D06 · Mobile `@expo/cli` / `zod` | `mobile/package-lock.json:6293`, `:12501` | High | CLI's affected Zod dependency can exhaust memory on oversized constrained collections. ESLint also brings a Zod range. | Use SDK-57 CLI 57.0.35 or another patched SDK-57 version. Registry metadata for 57.0.35 removes the direct Zod pin. Re-audit remaining copies. A direct override from Zod 3 to 4.6.6+ is a major change for consumers pinned to 3. Evaluate independently with the ESLint/toolchain tests. [Zod advisory](https://github.com/advisories/GHSA-mrhx-c7xc-m3w5) |
| D07 · Mobile `expo-router` / `query-string` / `decode-uri-component` | `mobile/package-lock.json:4626`, `:5970`, `:10081` | High | Decoding of malformed URL input can deny service in the router's URL/deep-link path if it reaches the affected parser. | npm proposes Router 58.0.34, outside the SDK-57 line. Registry Router 57.0.32 still declares `query-string ^7.1.3`. The affected range runs through 9.4.1, and the nested decoder's fixed line is outside its current 0.2 range. Keep SDK 57. Use a supported SDK-57 backport or a reviewed compatible dependency patch/override with bounded URL handling and navigation regression tests. [Decoder advisory](https://github.com/advisories/GHSA-vcc3-ghjq-m6fr) |
| D08 · Mobile `node-forge` and `ws` | `mobile/package-lock.json:6489`, `:9333`, `:12367` | High | Crypto/certificate processing and dev-server WebSocket DoS advisories. Scope depends on enabled Expo tooling and which tree is bundled. | Update Forge above 1.4.3 within 1.x. Update both WebSocket branches within their majors to 7.5.14+ and 8.22.3+. Check dev server, doctor, export and code-signing workflows. [Forge advisory](https://github.com/advisories/GHSA-5cwg-6vw7-rj6p) · [ws advisory](https://github.com/advisories/GHSA-37g9-w4hg-h9qr) |
| D09 · Mobile `expo` / `@expo/fingerprint` / `minimatch`, `glob`, five TypeScript ESLint packages | `mobile/package-lock.json:1565`, `:5659`, `:6937`, `:9179` | Medium | Glob matching can consume filesystem/CPU resources. The affected ESLint packages are plugin, parser, type-utils, typescript-estree and utils. | npm suggests Expo 52.0.49 for the fingerprint branch. Keep SDK 57. Existing minimatch 10.2.6 and glob 13.0.7 are the latest registry releases in those majors checked and are still in reported ranges. Prefer supported SDK-57 parent patches with updated prerequisites. Test any scoped override for glob/minimatch compatibility and refresh TypeScript ESLint's supported 8.x line independently. [Minimatch advisory](https://github.com/advisories/GHSA-g3hv-75wg-m249) · [Glob advisory](https://github.com/advisories/GHSA-3g3m-2fjr-6pw4) |
| D10 · Mobile `terser` 5.51.2 | `mobile/package-lock.json:11506` | Medium | Sourcemaps can expose input source content when emitted/shared. | Update above 5.51.2 within Terser 5, verify export and restrict sourcemap publishing. [Advisory](https://github.com/advisories/GHSA-6jpm-p5cq-9q44) |

## Admission limits by route family

| Routes | Existing limit or guard | Proposed coverage |
| --- | --- | --- |
| Signup, login, email verify | `auth.routes.ts:16–25`, `:62–69`, `:135–153`, `:191–207`. DB email/IP windows (signup 5/email, 20/IP per hour and failed login 5/email, 20/IP per 15 min), per-OTP tries and resend rules. | Atomic pre-work limit and per-IP concurrency, then account-specific rules with safe generic responses. |
| Password reset, invitation, admin OTP, refresh/logout | `password-reset.routes.ts:46–128`, `password-reset.service.ts:118`; `admin-otp.routes.ts:50–115`, `:188–243`; `auth.routes.ts:235–252`, `:339–434`. Password reset has durable account limits plus local IP admission. Admin OTP uses a locked invitation and cooldown/tries. Refresh has atomic token claim. | Shared token/email/IP limits for all auth operations, including invalid invitation tokens and repeated refresh. Preserve the OTP purpose and lock protections. |
| Apply and provider onboarding | `apply.routes.ts:14`; `provider-onboarding.routes.ts:47`. Active roles/app state and some uniqueness checks. | Per-account and per-resource application, edit, submit, upload and resend limits. |
| Pay, confirm, cash, webhook, refund retry | `parts-orders.routes.ts:178–230`, `:444`; `parts-order-payments.ts:189–210`. Verified signature, refund cooldown/claim, bounded provider call timeout. | Protect financial mutations and confirmation polling by actor/order, and signed webhooks by workload plus signature validation. Count provider calls, bound concurrency and distinguish transient responses. |
| Uploads, admin edits, 3D generation/import/validation/fits | Route/table below. Auth, parser/byte limits and some quotas exist. | Use pre-decode rate, byte and concurrency budgets by actor/parent. Set separate quotas for expensive rendering and financial/provider-credit jobs. |
| Chat, inquiries, orders, tow, mechanic and garage requests | `part-inquiries.routes.ts:129`; `tow-requests.routes.ts:233`; `mechanic-requests.routes.ts:229`; `tow-job-extras.routes.ts:44`; `parts-orders.routes.ts:261`. State and some per-customer open-work checks. | Per participant and thread for chat and reads, per customer/target for requests. Bound invite/report/notification amplification. |
| Tracking, lists, public media | `tow-dispatch.ts:450`; `mechanic-requests.routes.ts:376`; catalog and file routes. Job pings have application timing checks. Other workloads primarily rely on natural limits. | Atomic tracking throttle, per-account/query budgets for expensive lists, edge limits, caching for eligible public assets. |

## Upload inventory

| Upload entry points | Byte/body limit and validation | Metadata and read-side scope |
| --- | --- | --- |
| Shop product create/edit (provider and Parts Admin) and admin storefront photo | `parts.routes.ts:262`, `:269`, `:375`, `:433`, `:729`, `:813`. 25 MB JSON, 5 MiB per file, JPEG/PNG/WebP magic. The product photo has a minimum byte threshold. | Raw stored bytes. Product images public by visibility. Storefront storage is private and customer reads require the approved-shop storefront route. |
| Truck create/edit and truck documents (provider/applicant and Tow Admin) | `tow.routes.ts:281–300`, `:313`, `:451`, `:511`, `:841`. 25 MB JSON, 5 MiB each by shared image parser and fixed document kinds. | Raw bytes. Truck photo PUBLIC and vehicle documents PRIVATE. File owner or department checks apply to private delivery. |
| Tow driver add/edit and garage mechanic add/edit | `tow-drivers.routes.ts:46`, `:236`, `:244`; `garages.routes.ts:42`, `:143`, `:151`; `tow-dispatch.ts:95–103`; `garage-staff.ts:54–62`. 14 MB JSON, 5 MiB per photo, shared magic checks. | Raw bytes. Staff portrait PUBLIC, licence/ID PRIVATE. Company/garage owner stores their employee's files. |
| Provider onboarding document, provider application chat attachment, Tow/Parts/Garage admin chat attachment | `provider-onboarding.routes.ts:47`, `:201`, `:309`; `provider-review.routes.ts:44`, `:285`; `provider-onboarding.ts:241`, `:311`. 25 MB JSON, 5 MiB per file, image or PDF magic with purpose rules. | Raw private bytes. Application claims and attachment department determine file access. Review/admin reads are subject to the shared file gate. |
| Independent mechanic identity/certificate | `server.ts:79`; `mechanics.routes.ts:193–228`, `:325`. 8 MB JSON, encoded limit then 5 MiB decoded, PNG/JPEG/PDF signature with matching claimed MIME. | Raw private bytes. Dedicated authenticated scoped read returns base64 and audits access. |
| Tow/parts provider portal media | `provider-portal.routes.ts:19`; `provider-media.ts:11–29`, `:54`. 29 MB JSON, 20 MiB decoded. Images decoded with pixel cap, re-encoded as JPEG. Tow MP4 uses bounded structural checks, keeps original bytes. | JPEG re-encoding drops metadata. Video can retain metadata. Owner or published parent controls reads. |
| Accessory photos / shop model | `accessory3d.routes.ts:26`, `:39–40`; `accessory3d.ts:207–215`, `:442`, `:762`. Photo 7 MB body/encoded cap, JPEG/PNG decode, 25M pixels and two-dimension resize. Shop GLB 12 MB parser and decoded model cap/validation. | JPEG re-encoding drops metadata. Shop/Parts review assets private. Installed photo served through published/approved projection. |
| Parts Admin car GLB and external model import | `vehicle-catalog.routes.ts:10`, `:24–26`; `vehicle3d-imports.ts:33`; `vehicle3d-validation.ts:11`, `:27`; `sketchfab-client.ts:136`, `:161`; `meshy-client.ts:60`. Manual body 29 MB, GLB cap default 8 MiB (configurable 1–20), safe parsing and geometry/texture/resource limits. External downloads use separate size/time limits, allowed host checks and disabled redirects. | Draft source/preview assets stay behind Parts Admin. Published geometry passes the model visibility gate. Job chat for orders/tow/inquiries does not expose a file-upload route. |

## Mobile and data edge cases

- Native access and refresh tokens use SecureStore. The browser adapter uses tab sessionStorage. Source inspection found `EXPO_PUBLIC_API_URL` as the app's only `EXPO_PUBLIC_` input and no hard-coded production API secret in the reviewed mobile source. Build artifacts and private environment files were outside scope. The dev seed and external map/video providers are separate from mobile credential storage. `mobile/src/components/SessionStore.ts:1`; `mobile/src/core/config/api.ts:7`, `:71`.
- Access tokens expire after 15 minutes. The client attempts proactive refresh and retries a bearer 401 once after a single-flight refresh. The refresh token is hashed in the backend, rotated, and reuse triggers family revocation. A successful refresh does not trigger general retry on transport failure, and direct image/model paths have a different expiry/error flow. `backend/src/services/auth-session.service.ts:7–43`; `mobile/src/core/config/api.ts:51–67`, `:115–144`; `mobile/src/core/session/sessionExpiry.ts:28`.
- Source timestamps use server-created Date instants and ISO JSON serialization. Request display includes local date/time formatting. The mobile chat section groups by UTC while showing a local date. Truck eligibility uses a UTC calendar-day comparison, and some document badges use a direct timestamp check, which can disagree on the expiry day. Preferred time is currently free text, so strict appointment scheduling/time-zone conversion does not apply to it. Test Palestinian daylight-saving transitions, midnight in Hebron and devices in other zones. `backend/src/services/truck-eligibility.ts:13`; `backend/src/routes/mechanic-requests.routes.ts:192`; `mobile/src/features/requests/requestBits.ts:9`; `mobile/src/features/requests/garageBits.tsx:18–32`; `mobile/src/components/manage/Page.tsx:280`.
- Treat Arabic and emoji as valid in human-readable fields, with expected constraints on IDs, enum selections, model years, phones, OTP and passwords. Cover display names, bilingual business/product names, search, vehicle and part identifiers, descriptions, addresses, hours, application and review notes, filenames, chat, reports and notifications. Include combining marks, ZWJ emoji, mixed Arabic/Latin/digits, pasted bidi controls, one-over-limit values, line breaks and 390 px RTL rendering. Current text policies are not uniformly field-appropriate. Email, phone and numeric normalization require separate tests. `backend/src/routes/auth.routes.ts:85–95`; `backend/src/routes/parts.routes.ts:138–182`; `backend/src/services/vehicle-taxonomy.ts:8`; `mobile/src/core/constants/bidi.ts:1`.

## Creation and concurrency by operation

There is no common server idempotency-key ledger for create routes. The table distinguishes logical uniqueness, transaction/state guards and remaining replay risk. The authorization inventory below lists the exact mounted methods and paths.

| Operations | Replay/concurrency protection today | Remaining work |
| --- | --- | --- |
| Register / login / verify-email, customer OTP and sessions | Unique account email. Email verify conditionally consumes OTP and activates the user in one transaction. Login can create a new refresh family, signup can issue a code or account notice. Refresh claims one token with a conditional write, then issues the successor separately. Logout revokes by family. | R10 and M02. Join credential/OTP changes under one account lock, cap work and handle response loss. `auth.routes.ts:85–252`; `auth-session.service.ts:22–49`. |
| Password reset OTP request, OTP verify, final reset | User/OTP locks and per-account cooldown, purpose binding, and single-use reset completion. Successful reset revokes sessions. | Replay of an email request should respect cooldown and return an opaque generic response. Include simultaneous verification and final reset in tests. `password-reset.service.ts:42`; `password-reset-completion.service.ts`. |
| Admin invitation create, handoff, request-OTP, verify-OTP and activate | Invitation creation checks active invites then inserts. Verify/activate locks invitation and consumes state. Revoke/status use conditional writes. | R11. Concurrent creation and post-commit email/audit need single durable operation. Token-gated mail endpoints need admission limits. `admin-invitations.routes.ts:65–145`, `:231`; `admin-otp.routes.ts:49`, `:188`; `auth.routes.ts:426–500`. |
| Apply to any of four departments, mechanic profile bootstrap | Existing application can be returned for the same kind. Per-table user uniqueness prevents duplicate same-kind rows. The mechanics GET bootstrap catches the unique collision. | Cross-kind exclusivity and active work are separate checks (R03). `apply.routes.ts:25–50`; `mechanics.routes.ts:130–140`. |
| Onboarding profile info, upload/delete document, submit; department file review, approve, request changes, reject, and legacy tow/parts approvals | One application row owns the writes. The upload uses a replace transaction, submit and reviews often match the record ID after prior state/requirements reads. Legacy truck and company review update by ID. | R02. Use locked application/document snapshots and a review revision. File replacement needs a single committed DB/filesystem outcome. `provider-onboarding.routes.ts:111–278`; `provider-review.routes.ts:126–230`; `parts.routes.ts:654–685`; `tow.routes.ts:766–833`. |
| Mechanics profile edit/submit/document replace, independent mechanic interview and approval/rejection | Profile row locked via bound `FOR UPDATE`. The lock protects edit/submit state and documents upsert by kind. Review reads locked profile and checks submission version and required evidence. Two administrators may still record interviews for the same version in sequence. Promotion checks active work separately. | Preserve locks. Make review sub-state/version semantics explicit and include active-work consistency and retry-safe file operations. `mechanics.routes.ts:66–76`, `:171`, `:231`, `:265`, `:409`, `:453`. |
| Provider/admin thread messages and read marks, including attachments and notifications read/read-all | Scoped threads and user IDs. Message create is an independent action. Read marks use conditional updates where implemented. | Stable message IDs and outbox. Read commands are convergent markers and generally do not need create idempotency. `provider-onboarding.routes.ts:299–350`; `provider-review.routes.ts:275–296`; `mechanics.routes.ts:318`. |
| Customer garage add, edit/delete/activate and legacy My Car put/delete | Per-user lock, capacity and active-car selection in transaction. Legacy PUT updates active row or can create one when empty. POST still creates another car on replay. | Preserve serialized active-car invariant. Use create operation identity and replay the original result. `garage.ts:61–119`. |
| Part inquiry create, both roles send message or close | Create checks open inquiries before insert. Message transaction conditionally moves the still-open inquiry. Closing conditionally checks open status. | R08/R09. Add creation keys and compare-and-set semantics for concurrent replies/read state. `part-inquiries.routes.ts:86–148`. |
| Parts order create, shop status moves and customer cancel | Order and initial payment state are transactional, no replay key. Shop move and customer cancel use conditional status checks in transactions, stock reservations are bounded conditional SQL. One acceptance per order wins, and competing orders cannot reserve the same units past stock while inventory is unchanged. | R01/R05. Coordinate stock editing/deletion, buyer order cap, and after-commit effects. `parts-orders.ts:116–246`. |
| Parts-order pay, confirm, cash switch, Lahza webhook and refund retry | One payment/order and unique provider reference. Start and reconciliation lock the order. Cash switch locks and checks state. Expiry uses a conditional claim. The provider refund POST has durable compare-and-set and cooldown, with read-before-send and ambiguous-outcome reconciliation. Refund settlement locks order. | Test duplicate webhook/manual confirmation and retry-versus-worker with mocked provider. Preserve the rule that an ambiguous submission is looked up before another attempt. Payment init has a provider-call versus database-commit failure window, so explicitly test recovery from a lost provider response. `parts-order-payments.ts:29–118`, `:135–270`. |
| Parts-order messages and read, courier location, delivery settings | Order ownership and shop visibility. Message create, read update and notification happen separately. Courier status checked before write. Settings use allowed fields and last-write-wins updates. | Stable message IDs, transactionally scoped location claim. Version settings edits if they must reject stale clients. `parts-orders.routes.ts:261–402`; `parts-orders.ts:260`. |
| Tow request create, customer cancel, company accept/decline/status/cancel, Admin cancel | Create has an open check and insert in a transaction without per-customer serialization. Company accept conditionally claims truck and request. Transitions check company and state. Customer/company/admin cancel use conditional status and cleanup. | R04/R07/R08. Test old and new dispatch surfaces together, including accept versus cancel and removal of unrelated/stale reservations. `tow-requests.routes.ts:233–245`, `:291–446`; `tow-drivers.routes.ts:433`. |
| Tow offer assignment, expiry/reoffer, driver accept/decline/status/cancel | Assignment compares prior driver/status. Driver accept claims truck and matching assigned request in a transaction, so two drivers cannot both accept that same request. Decline, progress/cancel and expiry/reoffer use state/stage conditions. Some audit/notification writes and eligibility checks are outside the state change. | R04/R07. Check latest company/assignee/offer deadline and current truck eligibility within the same guard. Commit side effects together or queue once. `tow-dispatch.ts:294–445`; `tow-offers.ts:14–45`. |
| Tow chat, reviews, reports, report close, driver live/duty | Chat/report creates no key. Review request ID unique, transaction creates audit with review. Report close is a conditional `closedAt IS NULL` update. Tracking checks eligibility/time and writes separately from terminal cleanup. | R06/R07/R09. Idempotent reports and messages, lifecycle-safe pings and participant checks. Keep uniqueness and conditional close. `tow-job-extras.routes.ts:28–95`; `tow-drivers.routes.ts:468`; `tow-dispatch.ts:450–485`. |
| Mechanic request create (direct or garage), customer/admin cancel, mechanic accept/en-route/arrived/start/complete/decline, garage assign/decline | Create reads the open cap before insert. State changes use conditional updates. Assigned mechanic is part of the write predicate, so simultaneous acceptance of the same request by two mechanics is blocked. Garage assignment compares prior assignee and REQUESTED status. Terminal transitions clear tracking in transaction. | R06/R08/R11. Recheck target eligibility and capacity and preserve actor/state predicates. Test stale reassignment, pings and parallel creation against the same cap. `mechanic-requests.routes.ts:229–245`, `:286–389`; `garages.routes.ts:199–211`; `garage-staff.ts:215–249`; `mechanics-admin.routes.ts:102–116`. |
| Garage profile patch, garage mechanic add/edit/invite/review/duty and tow company update, truck create/edit/status/delete/archive, driver add/edit/invite/review | Staff registration uses unique account email. Self-driver uses unique user. Fleet has plate uniqueness and several role/state prechecks. Staff review and many profile/status edits are last-write-wins. Invites and duty pings lack request identifiers. | R02/R04/R06/R11. Preserve unique natural keys, lock state/evidence, add mail and media budgets, with duplicate/replay tests. `garage-staff.ts:77–200`; `tow-dispatch.ts:112–265`; `tow.routes.ts:356–665`, `:848–932`. |
| Shop product create/edit/delete/hide, provider/admin profile, storefront and portal media create/replace/delete | Product create has no logical replay key. Portal uploads serialize their owner quota, check replacement owner/slot, and create inside a transaction. A repeated fresh upload adds a row. Storefront and product photo replacement also have storage side effects. Profile/visibility edits update existing rows. | R05/U03. Add create/upload keys, transactional versioned adjustments, and cleanup for stored-but-unreferenced bytes. `parts.routes.ts:372–525`, `:693`, `:753–846`; `provider-media.ts:39–57`; `provider-portal.routes.ts:25`. |
| 3D admin brand/model/generation create/edit/delete, manual GLB upload, Sketchfab inspect/queue, retry/discard/validate/publish, and model config/show/hide/delete | Catalog mutations run under a database advisory lock and natural duplicate checks. Sketchfab queue checks existing source, worker paths use leases. A manual upload is a separate import each time. Publish/config/delete use catalog locking and expected state/journal in relevant paths. Manual concurrent validation can duplicate processing. The final update takes a row lock and rechecks state. | Keys for import and costly operations, single validation claim/version, and regression coverage for publish versus hide/delete or replacement. Keep permanent-delete and crash recovery semantics. `vehicle-taxonomy.ts:12`, `:26–79`; `vehicle3d-imports.ts:33–91`; `vehicle3d-link-imports.ts:28–66`; `vehicle3d-management.ts:114–171`. |
| Accessory save, delete, add/remove photo, model upload, submit/revise and admin accept/reject/start/preview/regenerate/validate/use model/refit/publication/discard/publish, credit/zone/part map/fit writes and fit-job create/cancel/resume | Accessory keyed by product+kit part. Core transitions recheck state with row locks. Model/photo writes can replace known slots. Fresh photo inserts and render/validation calls lack general replay identity. Paid generation claims and credits are state/lease guarded. Fit jobs serialize on accessory and active job state. Part-map, zone and individual fit changes edit existing state or upsert a known target. | Test stale review/preview/fit changes, job creation and retries, repeated expensive start/render, and publish versus unpublish/discard. Add operation identity for paid/expensive work and revision checks for editor writes. `accessory3d.ts:352–770`; `accessory-fit-jobs.ts:54–101`; `accessory3d.routes.ts:65–98`. |

## Mounted API route inventory

360 explicit entries, including generated route definitions, server/static routes and retired prefixes. Express can dispatch HEAD to GET handlers and CORS middleware can answer OPTIONS preflight. These implicit methods do not add a separate application permission. `/**` covers the mounted path and its descendants.

| Guard | Authentication and role |
| --- | --- |
| A | `requireAuth` validates a bearer JWT with HS256, then loads the current ACTIVE account, role and session version from the database. |
| C, TP, PP, GO | A plus `requireCustomer`, `requireTowProvider`, `requirePartsProvider` or `requireGarageOwner`, respectively. |
| +V | `requireApprovedProvider` verifies approval for the current provider's matching profile. |
| D | A plus `requireTowDriver`. Both TOW_DRIVER and TOW_PROVIDER pass the role filter. Job endpoints identify the driver's own row or check the caller's company where indicated. |
| Mechanic, verified mechanic | A plus inline MECHANIC role check or the verified mechanic middleware, as indicated. Core writes also use current independent/garage eligibility. |
| Tow applicant | A plus TOW_PROVIDER or CUSTOMER with their own tow application. Status checks for writes occur in the handler. |
| Applicant | A plus an owned tow/parts/garage application for CUSTOMER or the matching provider role and profile. |
| SA, TA, PA, MA | A plus SUPER_ADMIN for SA. TA/PA/MA accept SUPER_ADMIN or an ADMIN with MANAGE_TOWING, MANAGE_SPARE_PARTS or MANAGE_MECHANICS respectively. MA reviewer in the mechanic router checks the same permission. |
| Public, Inline JWT, HMAC | Public routes have no bearer middleware. Where applicable they verify password, OTP, invitation or refresh credentials. Inline JWT is the separate self-session verifier. HMAC is the Lahza webhook signature guard. |

Guard definitions are in `backend/src/middleware/auth.middleware.ts:7`, `:91`, `:110`, `:146`, `:182`, `:201`, `:211`, `:247`, `:266`, `:285`, and `backend/src/services/provider-onboarding.ts:377`. The table cites the registration lines and describes the effective data scope in the handler or its service. The three department application routers are expanded separately.

### Server and static assets

| Method | Path | Guard / role | Ownership, relationship or visibility | Line |
| --- | --- | --- | --- | --- |
| GET | `/api/health` | Public | Static health response. | [81](../../backend/src/server.ts#L81) |
| GET / HEAD | `/api/3d/**` | Public | Publication allowlist before static serving. | [50](../../backend/src/server.ts#L50) |
| GET / HEAD | `/api/cars/**` | Public | Static catalog photos in the public cars directory. | [57](../../backend/src/server.ts#L57) |

### auth.routes.ts

| Method | Path | Guard / role | Ownership, relationship or visibility | Line |
| --- | --- | --- | --- | --- |
| POST | `/api/auth/register` | Public | Customer-only signup, normalized email and account policy | [85](../../backend/src/routes/auth.routes.ts#L85) |
| POST | `/api/auth/verify-email` | Public | Customer email + signup password + latest matching OTP | [131](../../backend/src/routes/auth.routes.ts#L131) |
| POST | `/api/auth/login` | Public | Email/password and active account status | [175](../../backend/src/routes/auth.routes.ts#L175) |
| POST | `/api/auth/refresh` | Public | Possession of a valid rotating refresh token | [235](../../backend/src/routes/auth.routes.ts#L235) |
| POST | `/api/auth/logout` | Public | Possession of the refresh token to revoke | [247](../../backend/src/routes/auth.routes.ts#L247) |
| GET | `/api/auth/me` | Inline JWT | Bearer verification with own token subject, active status and session version. | [257](../../backend/src/routes/auth.routes.ts#L257) |
| POST | `/api/auth/admin/verify-invitation` | Public | Possession of valid pending admin invitation token | [339](../../backend/src/routes/auth.routes.ts#L339) |
| POST | `/api/auth/admin/activate` | Public | Pending admin invitation token plus verified OTP and password policy | [394](../../backend/src/routes/auth.routes.ts#L394) |

### admin-otp.routes.ts

| Method | Path | Guard / role | Ownership, relationship or visibility | Line |
| --- | --- | --- | --- | --- |
| GET | `/api/auth/admin/open-invitation` | Public | Activation handoff page with invitation link token | [19](../../backend/src/routes/admin-otp.routes.ts#L19) |
| POST | `/api/auth/admin/request-otp` | Public | Pending admin invitation token, locked invitation and purpose-bound OTP flow | [30](../../backend/src/routes/admin-otp.routes.ts#L30) |
| POST | `/api/auth/admin/verify-otp` | Public | Pending admin invitation token, locked invitation and purpose-bound OTP flow | [166](../../backend/src/routes/admin-otp.routes.ts#L166) |

### password-reset.routes.ts

| Method | Path | Guard / role | Ownership, relationship or visibility | Line |
| --- | --- | --- | --- | --- |
| POST | `/api/auth/password-reset/request-otp` | Public | Email initiation with generic response | [46](../../backend/src/routes/password-reset.routes.ts#L46) |
| POST | `/api/auth/password-reset/verify-otp` | Public | Email and purpose-bound OTP | [70](../../backend/src/routes/password-reset.routes.ts#L70) |
| POST | `/api/auth/password-reset/reset` | Public | Valid one-time reset token for that account | [111](../../backend/src/routes/password-reset.routes.ts#L111) |

### admin.routes.ts

| Method | Path | Guard / role | Ownership, relationship or visibility | Line |
| --- | --- | --- | --- | --- |
| GET | `/api/admin-management` | SA | Global super-admin data | [15](../../backend/src/routes/admin.routes.ts#L15) |
| GET | `/api/admin-management/dashboard` | SA | Global super-admin data | [29](../../backend/src/routes/admin.routes.ts#L29) |
| GET | `/api/admin-management/providers` | SA | Global super-admin data | [82](../../backend/src/routes/admin.routes.ts#L82) |

### admin-invitations.routes.ts

| Method | Path | Guard / role | Ownership, relationship or visibility | Line |
| --- | --- | --- | --- | --- |
| POST | `/api/admin-invitations` | SA | Super-admin may invite a new department ADMIN to a validated email. | [16](../../backend/src/routes/admin-invitations.routes.ts#L16) |
| GET | `/api/admin-invitations` | SA | Super-admin invitation scope | [175](../../backend/src/routes/admin-invitations.routes.ts#L175) |
| PATCH | `/api/admin-invitations/:id/revoke` | SA | Invitation ID, pending status and super-admin guard. | [220](../../backend/src/routes/admin-invitations.routes.ts#L220) |
| PATCH | `/api/admin-invitations/:id/status` | SA | Target ADMIN user only | [265](../../backend/src/routes/admin-invitations.routes.ts#L265) |

### apply.routes.ts

| Method | Path | Guard / role | Ownership, relationship or visibility | Line |
| --- | --- | --- | --- | --- |
| POST | `/api/apply/:kind` | Customer (inline) | Own user ID, existing application and active customer work checks. See R03. | [14](../../backend/src/routes/apply.routes.ts#L14) |

### provider-onboarding.routes.ts

| Method | Path | Guard / role | Ownership, relationship or visibility | Line |
| --- | --- | --- | --- | --- |
| GET | `/api/provider/onboarding` | Applicant | Own linked Tow, Parts or Garage profile. Writes to info/documents/submit require editable status. Document deletion checks application file membership. Threads use application relation. | [91](../../backend/src/routes/provider-onboarding.routes.ts#L91) |
| GET | `/api/provider/onboarding/status` | Applicant | Caller’s linked provider application and own unread notification count. | [99](../../backend/src/routes/provider-onboarding.routes.ts#L99) |
| PUT | `/api/provider/onboarding/info` | Applicant | Own linked Tow, Parts or Garage profile. Writes to info/documents/submit require editable status. Document deletion checks application file membership. Threads use application relation. | [111](../../backend/src/routes/provider-onboarding.routes.ts#L111) |
| POST | `/api/provider/onboarding/documents` | Applicant | Own linked Tow, Parts or Garage profile. Writes to info/documents/submit require editable status. Document deletion checks application file membership. Threads use application relation. | [201](../../backend/src/routes/provider-onboarding.routes.ts#L201) |
| DELETE | `/api/provider/onboarding/documents/:id` | Applicant | Own linked Tow, Parts or Garage profile. Writes to info/documents/submit require editable status. Document deletion checks application file membership. Threads use application relation. | [242](../../backend/src/routes/provider-onboarding.routes.ts#L242) |
| POST | `/api/provider/onboarding/submit` | Applicant | Own linked Tow, Parts or Garage profile. Writes to info/documents/submit require editable status. Document deletion checks application file membership. Threads use application relation. | [258](../../backend/src/routes/provider-onboarding.routes.ts#L258) |
| GET | `/api/provider/messages` | Applicant | Own linked Tow, Parts or Garage profile. Writes to info/documents/submit require editable status. Document deletion checks application file membership. Threads use application relation. | [290](../../backend/src/routes/provider-onboarding.routes.ts#L290) |
| POST | `/api/provider/messages/read` | Applicant | Own linked Tow, Parts or Garage profile. Writes to info/documents/submit require editable status. Document deletion checks application file membership. Threads use application relation. | [299](../../backend/src/routes/provider-onboarding.routes.ts#L299) |
| POST | `/api/provider/messages` | Applicant | Own linked Tow, Parts or Garage profile. Writes to info/documents/submit require editable status. Document deletion checks application file membership. Threads use application relation. | [309](../../backend/src/routes/provider-onboarding.routes.ts#L309) |
| GET | `/api/notifications` | A | Notification user ID is caller | [334](../../backend/src/routes/provider-onboarding.routes.ts#L334) |
| POST | `/api/notifications/read-all` | A | Notification user ID is caller | [347](../../backend/src/routes/provider-onboarding.routes.ts#L347) |

### provider-review.routes.ts

| Method | Path | Guard / role | Ownership, relationship or visibility | Line |
| --- | --- | --- | --- | --- |
| GET | `/api/admin/providers/tow/counts` | TA | Department table and application ID. Document and thread rows match that application. See R02 for decision races. | [73](../../backend/src/routes/provider-review.routes.ts#L73) |
| GET | `/api/admin/providers/parts/counts` | PA | Department table and application ID. Document and thread rows match that application. See R02 for decision races. | [73](../../backend/src/routes/provider-review.routes.ts#L73) |
| GET | `/api/admin/providers/garage/counts` | MA | Department table and application ID. Document and thread rows match that application. See R02 for decision races. | [73](../../backend/src/routes/provider-review.routes.ts#L73) |
| GET | `/api/admin/providers/tow/applications` | TA | Department table and application ID. Document and thread rows match that application. See R02 for decision races. | [85](../../backend/src/routes/provider-review.routes.ts#L85) |
| GET | `/api/admin/providers/parts/applications` | PA | Department table and application ID. Document and thread rows match that application. See R02 for decision races. | [85](../../backend/src/routes/provider-review.routes.ts#L85) |
| GET | `/api/admin/providers/garage/applications` | MA | Department table and application ID. Document and thread rows match that application. See R02 for decision races. | [85](../../backend/src/routes/provider-review.routes.ts#L85) |
| GET | `/api/admin/providers/tow/applications/:id` | TA | Department table and application ID. Document and thread rows match that application. See R02 for decision races. | [117](../../backend/src/routes/provider-review.routes.ts#L117) |
| GET | `/api/admin/providers/parts/applications/:id` | PA | Department table and application ID. Document and thread rows match that application. See R02 for decision races. | [117](../../backend/src/routes/provider-review.routes.ts#L117) |
| GET | `/api/admin/providers/garage/applications/:id` | MA | Department table and application ID. Document and thread rows match that application. See R02 for decision races. | [117](../../backend/src/routes/provider-review.routes.ts#L117) |
| PATCH | `/api/admin/providers/tow/applications/:id/documents/:docId` | TA | Department table and application ID. Document and thread rows match that application. See R02 for decision races. | [126](../../backend/src/routes/provider-review.routes.ts#L126) |
| PATCH | `/api/admin/providers/parts/applications/:id/documents/:docId` | PA | Department table and application ID. Document and thread rows match that application. See R02 for decision races. | [126](../../backend/src/routes/provider-review.routes.ts#L126) |
| PATCH | `/api/admin/providers/garage/applications/:id/documents/:docId` | MA | Department table and application ID. Document and thread rows match that application. See R02 for decision races. | [126](../../backend/src/routes/provider-review.routes.ts#L126) |
| POST | `/api/admin/providers/tow/applications/:id/approve` | TA | Department table and application ID. Document and thread rows match that application. See R02 for decision races. | [150](../../backend/src/routes/provider-review.routes.ts#L150) |
| POST | `/api/admin/providers/parts/applications/:id/approve` | PA | Department table and application ID. Document and thread rows match that application. See R02 for decision races. | [150](../../backend/src/routes/provider-review.routes.ts#L150) |
| POST | `/api/admin/providers/garage/applications/:id/approve` | MA | Department table and application ID. Document and thread rows match that application. See R02 for decision races. | [150](../../backend/src/routes/provider-review.routes.ts#L150) |
| POST | `/api/admin/providers/tow/applications/:id/request-changes` | TA | Department table and application ID. Document and thread rows match that application. See R02 for decision races. | [184](../../backend/src/routes/provider-review.routes.ts#L184) |
| POST | `/api/admin/providers/parts/applications/:id/request-changes` | PA | Department table and application ID. Document and thread rows match that application. See R02 for decision races. | [184](../../backend/src/routes/provider-review.routes.ts#L184) |
| POST | `/api/admin/providers/garage/applications/:id/request-changes` | MA | Department table and application ID. Document and thread rows match that application. See R02 for decision races. | [184](../../backend/src/routes/provider-review.routes.ts#L184) |
| POST | `/api/admin/providers/tow/applications/:id/reject` | TA | Department table and application ID. Document and thread rows match that application. See R02 for decision races. | [218](../../backend/src/routes/provider-review.routes.ts#L218) |
| POST | `/api/admin/providers/parts/applications/:id/reject` | PA | Department table and application ID. Document and thread rows match that application. See R02 for decision races. | [218](../../backend/src/routes/provider-review.routes.ts#L218) |
| POST | `/api/admin/providers/garage/applications/:id/reject` | MA | Department table and application ID. Document and thread rows match that application. See R02 for decision races. | [218](../../backend/src/routes/provider-review.routes.ts#L218) |
| GET | `/api/admin/providers/tow/threads` | TA | Department table and application ID. Document and thread rows match that application. See R02 for decision races. | [241](../../backend/src/routes/provider-review.routes.ts#L241) |
| GET | `/api/admin/providers/parts/threads` | PA | Department table and application ID. Document and thread rows match that application. See R02 for decision races. | [241](../../backend/src/routes/provider-review.routes.ts#L241) |
| GET | `/api/admin/providers/garage/threads` | MA | Department table and application ID. Document and thread rows match that application. See R02 for decision races. | [241](../../backend/src/routes/provider-review.routes.ts#L241) |
| GET | `/api/admin/providers/tow/applications/:id/messages` | TA | Department table and application ID. Document and thread rows match that application. See R02 for decision races. | [266](../../backend/src/routes/provider-review.routes.ts#L266) |
| GET | `/api/admin/providers/parts/applications/:id/messages` | PA | Department table and application ID. Document and thread rows match that application. See R02 for decision races. | [266](../../backend/src/routes/provider-review.routes.ts#L266) |
| GET | `/api/admin/providers/garage/applications/:id/messages` | MA | Department table and application ID. Document and thread rows match that application. See R02 for decision races. | [266](../../backend/src/routes/provider-review.routes.ts#L266) |
| POST | `/api/admin/providers/tow/applications/:id/messages/read` | TA | Department table and application ID. Document and thread rows match that application. See R02 for decision races. | [275](../../backend/src/routes/provider-review.routes.ts#L275) |
| POST | `/api/admin/providers/parts/applications/:id/messages/read` | PA | Department table and application ID. Document and thread rows match that application. See R02 for decision races. | [275](../../backend/src/routes/provider-review.routes.ts#L275) |
| POST | `/api/admin/providers/garage/applications/:id/messages/read` | MA | Department table and application ID. Document and thread rows match that application. See R02 for decision races. | [275](../../backend/src/routes/provider-review.routes.ts#L275) |
| POST | `/api/admin/providers/tow/applications/:id/messages` | TA | Department table and application ID. Document and thread rows match that application. See R02 for decision races. | [285](../../backend/src/routes/provider-review.routes.ts#L285) |
| POST | `/api/admin/providers/parts/applications/:id/messages` | PA | Department table and application ID. Document and thread rows match that application. See R02 for decision races. | [285](../../backend/src/routes/provider-review.routes.ts#L285) |
| POST | `/api/admin/providers/garage/applications/:id/messages` | MA | Department table and application ID. Document and thread rows match that application. See R02 for decision races. | [285](../../backend/src/routes/provider-review.routes.ts#L285) |

### provider-portal.routes.ts

| Method | Path | Guard / role | Ownership, relationship or visibility | Line |
| --- | --- | --- | --- | --- |
| GET | `/api/tow/me/portal/summary` | TP | Caller’s profile plus owned resource or target association. | [16](../../backend/src/routes/provider-portal.routes.ts#L16) |
| GET | `/api/parts/me/portal/summary` | PP | Caller’s profile plus owned resource or target association. | [16](../../backend/src/routes/provider-portal.routes.ts#L16) |
| GET | `/api/tow/me/portal/identity` | TP | Caller’s profile plus owned resource or target association. | [17](../../backend/src/routes/provider-portal.routes.ts#L17) |
| GET | `/api/parts/me/portal/identity` | PP | Caller’s profile plus owned resource or target association. | [17](../../backend/src/routes/provider-portal.routes.ts#L17) |
| GET | `/api/tow/me/portal/media` | TP | Caller’s profile plus owned resource or target association. | [18](../../backend/src/routes/provider-portal.routes.ts#L18) |
| GET | `/api/parts/me/portal/media` | PP | Caller’s profile plus owned resource or target association. | [18](../../backend/src/routes/provider-portal.routes.ts#L18) |
| POST | `/api/tow/me/portal/media` | TP+V | Caller’s profile plus owned resource or target association. | [19](../../backend/src/routes/provider-portal.routes.ts#L19) |
| POST | `/api/parts/me/portal/media` | PP+V | Caller’s profile plus owned resource or target association. | [19](../../backend/src/routes/provider-portal.routes.ts#L19) |
| DELETE | `/api/tow/me/portal/media/:id` | TP+V | Media owner, area and caller’s approved provider. | [20](../../backend/src/routes/provider-portal.routes.ts#L20) |
| DELETE | `/api/parts/me/portal/media/:id` | PP+V | Media owner, area and caller’s approved provider. | [20](../../backend/src/routes/provider-portal.routes.ts#L20) |
| GET | `/api/tow/me/portal/media/:id/asset` | TP | Portal owner profile, then photo owner OR any published media. See A02. | [21](../../backend/src/routes/provider-portal.routes.ts#L21) |
| GET | `/api/parts/me/portal/media/:id/asset` | PP | Portal owner profile, then photo owner OR any published media. See A02. | [21](../../backend/src/routes/provider-portal.routes.ts#L21) |
| GET | `/api/parts/me/portal/profile` | PP | Caller’s profile plus owned resource or target association. | [23](../../backend/src/routes/provider-portal.routes.ts#L23) |
| GET | `/api/tow/me/portal/public-drivers` | TP | Caller’s profile plus owned resource or target association. | [24](../../backend/src/routes/provider-portal.routes.ts#L24) |
| PATCH | `/api/parts/me/portal/profile` | PP+V | Caller’s profile plus owned resource or target association. | [25](../../backend/src/routes/provider-portal.routes.ts#L25) |
| GET | `/api/parts/me/portal/3d` | PP | Caller’s profile plus owned resource or target association. | [26](../../backend/src/routes/provider-portal.routes.ts#L26) |
| GET | `/api/parts/me/portal/3d/:productId` | PP | Caller’s profile plus owned resource or target association. | [27](../../backend/src/routes/provider-portal.routes.ts#L27) |
| GET | `/api/catalog/provider-media/:id` | Public | Media parent publication. | [28](../../backend/src/routes/provider-portal.routes.ts#L28) |

### files.routes.ts

| Method | Path | Guard / role | Ownership, relationship or visibility | Line |
| --- | --- | --- | --- | --- |
| GET | `/api/files/public/:id` | Public | PUBLIC visibility. See P03 for parent publication scope. | [23](../../backend/src/routes/files.routes.ts#L23) |
| GET | `/api/files/private/:id` | A | Visibility PRIVATE and file owner, super-admin or matching department by purpose/application. | [37](../../backend/src/routes/files.routes.ts#L37) |

### catalog.routes.ts

| Method | Path | Guard / role | Ownership, relationship or visibility | Line |
| --- | --- | --- | --- | --- |
| GET | `/api/catalog/parts` | A | Published or customer-visible catalog data, where applicable. | [117](../../backend/src/routes/catalog.routes.ts#L117) |
| GET | `/api/catalog/brands` | A | Published or customer-visible catalog data, where applicable. | [225](../../backend/src/routes/catalog.routes.ts#L225) |
| GET | `/api/catalog/categories` | A | Published or customer-visible catalog data, where applicable. | [247](../../backend/src/routes/catalog.routes.ts#L247) |
| GET | `/api/catalog/parts/:id` | A | Published or customer-visible catalog data, where applicable. | [265](../../backend/src/routes/catalog.routes.ts#L265) |
| GET | `/api/catalog/shops` | A | Approved shop catalog, limited public fields. | [276](../../backend/src/routes/catalog.routes.ts#L276) |
| GET | `/api/catalog/shops/:id` | A | Approved shop catalog, limited public fields. | [301](../../backend/src/routes/catalog.routes.ts#L301) |
| GET | `/api/catalog/shops/:id/storefront` | A | Approved shop and storefront-photo relation. | [339](../../backend/src/routes/catalog.routes.ts#L339) |
| GET | `/api/catalog/vehicle-list` | A | Published or customer-visible catalog data, where applicable. | [360](../../backend/src/routes/catalog.routes.ts#L360) |
| GET | `/api/catalog/vehicles` | A | Published or customer-visible catalog data, where applicable. | [374](../../backend/src/routes/catalog.routes.ts#L374) |
| GET | `/api/catalog/tow/companies` | A | Approved company/fleet catalog and limited public fields. | [437](../../backend/src/routes/catalog.routes.ts#L437) |
| GET | `/api/catalog/tow/companies/:id` | A | Approved company/fleet catalog and limited public fields. | [512](../../backend/src/routes/catalog.routes.ts#L512) |

### catalog-mechanics.routes.ts

| Method | Path | Guard / role | Ownership, relationship or visibility | Line |
| --- | --- | --- | --- | --- |
| GET | `/api/catalog/mechanics` | A | Verified independent mechanic or approved garage/staff catalog. Explicit projection. | [81](../../backend/src/routes/catalog-mechanics.routes.ts#L81) |
| GET | `/api/catalog/mechanic-skills` | A | Verified independent mechanic or approved garage/staff catalog. Explicit projection. | [137](../../backend/src/routes/catalog-mechanics.routes.ts#L137) |
| GET | `/api/catalog/mechanics/:id` | A | Verified independent mechanic or approved garage/staff catalog. Explicit projection. | [148](../../backend/src/routes/catalog-mechanics.routes.ts#L148) |

### garage.routes.ts

| Method | Path | Guard / role | Ownership, relationship or visibility | Line |
| --- | --- | --- | --- | --- |
| GET | `/api/catalog/garage` | C | Own car or active car by caller’s user ID. | [17](../../backend/src/routes/garage.routes.ts#L17) |
| POST | `/api/catalog/garage` | C | Own car or active car by caller’s user ID. | [18](../../backend/src/routes/garage.routes.ts#L18) |
| PATCH | `/api/catalog/garage/:id` | C | Own car or active car by caller’s user ID. | [19](../../backend/src/routes/garage.routes.ts#L19) |
| DELETE | `/api/catalog/garage/:id` | C | Own car or active car by caller’s user ID. | [20](../../backend/src/routes/garage.routes.ts#L20) |
| POST | `/api/catalog/garage/:id/activate` | C | Own car or active car by caller’s user ID. | [21](../../backend/src/routes/garage.routes.ts#L21) |
| GET | `/api/catalog/my-car` | C | Own car or active car by caller’s user ID. | [22](../../backend/src/routes/garage.routes.ts#L22) |
| PUT | `/api/catalog/my-car` | C | Own car or active car by caller’s user ID. | [23](../../backend/src/routes/garage.routes.ts#L23) |
| DELETE | `/api/catalog/my-car` | C | Own car or active car by caller’s user ID. | [24](../../backend/src/routes/garage.routes.ts#L24) |

### mechanics.routes.ts

| Method | Path | Guard / role | Ownership, relationship or visibility | Line |
| --- | --- | --- | --- | --- |
| GET | `/api/mechanics/options` | A | Shared options. | [123](../../backend/src/routes/mechanics.routes.ts#L123) |
| GET | `/api/mechanics/me` | Mechanic or Customer (inline) | Caller’s own mechanic application. Writes check editable state and lock the profile. | [130](../../backend/src/routes/mechanics.routes.ts#L130) |
| PUT | `/api/mechanics/me` | Mechanic or Customer (inline) | Caller’s own mechanic application. Writes check editable state and lock the profile. | [143](../../backend/src/routes/mechanics.routes.ts#L143) |
| POST | `/api/mechanics/me/documents` | Mechanic or Customer (inline) | Caller’s mechanic profile and allowed document kind. The profile is locked for replacement. | [193](../../backend/src/routes/mechanics.routes.ts#L193) |
| POST | `/api/mechanics/me/submit` | Mechanic or Customer (inline) | Caller’s own mechanic application. Writes check editable state and lock the profile. | [261](../../backend/src/routes/mechanics.routes.ts#L261) |
| GET | `/api/mechanics/me/service-access` | Verified mechanic | Caller’s mechanic profile. | [305](../../backend/src/routes/mechanics.routes.ts#L305) |
| GET | `/api/mechanics/notifications` | A | Own notification user ID. | [308](../../backend/src/routes/mechanics.routes.ts#L308) |
| POST | `/api/mechanics/notifications/:id/read` | A | Own notification user ID. | [318](../../backend/src/routes/mechanics.routes.ts#L318) |
| GET | `/api/mechanics/documents/:id` | A | Document profile owner or MA reviewer. | [325](../../backend/src/routes/mechanics.routes.ts#L325) |
| GET | `/api/mechanics/admin` | MA (reviewer) | Mechanic profile resolved by target user ID, department-wide. | [359](../../backend/src/routes/mechanics.routes.ts#L359) |
| GET | `/api/mechanics/admin/:userId` | MA (reviewer) | Mechanic profile resolved by target user ID, department-wide. | [401](../../backend/src/routes/mechanics.routes.ts#L401) |
| POST | `/api/mechanics/admin/:userId/interview` | MA (reviewer) | Mechanic profile resolved by target user ID, department-wide. | [404](../../backend/src/routes/mechanics.routes.ts#L404) |
| POST | `/api/mechanics/admin/:userId/decision` | MA (reviewer) | Mechanic profile resolved by target user ID, department-wide. | [434](../../backend/src/routes/mechanics.routes.ts#L434) |

### mechanic-requests.routes.ts

| Method | Path | Guard / role | Ownership, relationship or visibility | Line |
| --- | --- | --- | --- | --- |
| POST | `/api/requests/mechanic` | C | Creates for caller, approved eligible mechanic or garage target. | [181](../../backend/src/routes/mechanic-requests.routes.ts#L181) |
| GET | `/api/requests/mechanic/mine` | C | Requested by caller’s customer ID. | [263](../../backend/src/routes/mechanic-requests.routes.ts#L263) |
| GET | `/api/requests/mechanic/:id` | A | Customer or assigned mechanic user ID on request. See A01. | [275](../../backend/src/routes/mechanic-requests.routes.ts#L275) |
| POST | `/api/requests/mechanic/:id/cancel` | C | Requested by caller’s customer ID. | [286](../../backend/src/routes/mechanic-requests.routes.ts#L286) |
| GET | `/api/mechanic/requests` | Mechanic | Assigned mechanic user ID on inbox rows. See A01. | [310](../../backend/src/routes/mechanic-requests.routes.ts#L310) |
| POST | `/api/mechanic/requests/:id/accept` | Mechanic | Assigned mechanic user ID and currently eligible mechanic. | [341](../../backend/src/routes/mechanic-requests.routes.ts#L341) |
| POST | `/api/mechanic/requests/:id/en-route` | Mechanic | Assigned mechanic user ID and currently eligible mechanic. | [341](../../backend/src/routes/mechanic-requests.routes.ts#L341) |
| POST | `/api/mechanic/requests/:id/arrived` | Mechanic | Assigned mechanic user ID and currently eligible mechanic. | [341](../../backend/src/routes/mechanic-requests.routes.ts#L341) |
| POST | `/api/mechanic/requests/:id/start` | Mechanic | Assigned mechanic user ID and currently eligible mechanic. | [341](../../backend/src/routes/mechanic-requests.routes.ts#L341) |
| POST | `/api/mechanic/requests/:id/complete` | Mechanic | Assigned mechanic user ID and currently eligible mechanic. | [341](../../backend/src/routes/mechanic-requests.routes.ts#L341) |
| POST | `/api/mechanic/requests/:id/decline` | Mechanic | Assigned mechanic user ID and currently eligible mechanic. | [341](../../backend/src/routes/mechanic-requests.routes.ts#L341) |
| POST | `/api/mechanic/requests/:id/location` | Mechanic | Assigned mechanic user ID and currently eligible mechanic. | [376](../../backend/src/routes/mechanic-requests.routes.ts#L376) |

### mechanics-admin.routes.ts

| Method | Path | Guard / role | Ownership, relationship or visibility | Line |
| --- | --- | --- | --- | --- |
| GET | `/api/admin/mechanics/stats` | MA | Department-wide mechanic requests, but cancel requires eligible status. | [55](../../backend/src/routes/mechanics-admin.routes.ts#L55) |
| GET | `/api/admin/mechanics/requests` | MA | Department-wide mechanic requests, but cancel requires eligible status. | [74](../../backend/src/routes/mechanics-admin.routes.ts#L74) |
| GET | `/api/admin/mechanics/requests/:id` | MA | Department-wide mechanic requests, but cancel requires eligible status. | [90](../../backend/src/routes/mechanics-admin.routes.ts#L90) |
| POST | `/api/admin/mechanics/requests/:id/cancel` | MA | Department-wide mechanic requests, but cancel requires eligible status. | [102](../../backend/src/routes/mechanics-admin.routes.ts#L102) |

### garages.routes.ts

| Method | Path | Guard / role | Ownership, relationship or visibility | Line |
| --- | --- | --- | --- | --- |
| GET | `/api/garage/me` | GO+V | Own garage, staff or request. Assignment also checks target staff membership. | [92](../../backend/src/routes/garages.routes.ts#L92) |
| PATCH | `/api/garage/me` | GO+V | Own garage, staff or request. Assignment also checks target staff membership. | [114](../../backend/src/routes/garages.routes.ts#L114) |
| GET | `/api/garage/me/mechanics` | GO+V | Own garage, staff or request. Assignment also checks target staff membership. | [134](../../backend/src/routes/garages.routes.ts#L134) |
| POST | `/api/garage/me/mechanics` | GO+V | Own garage, staff or request. Assignment also checks target staff membership. | [143](../../backend/src/routes/garages.routes.ts#L143) |
| PATCH | `/api/garage/me/mechanics/:id` | GO+V | Own garage, staff or request. Assignment also checks target staff membership. | [151](../../backend/src/routes/garages.routes.ts#L151) |
| POST | `/api/garage/me/mechanics/:id/invite` | GO+V | Own garage, staff or request. Assignment also checks target staff membership. | [159](../../backend/src/routes/garages.routes.ts#L159) |
| GET | `/api/garage/me/requests` | GO+V | Own garage, staff or request. Assignment also checks target staff membership. | [169](../../backend/src/routes/garages.routes.ts#L169) |
| GET | `/api/garage/me/requests/:id` | GO+V | Own garage, staff or request. Assignment also checks target staff membership. | [186](../../backend/src/routes/garages.routes.ts#L186) |
| POST | `/api/garage/me/requests/:id/assign` | GO+V | Own garage, staff or request. Assignment also checks target staff membership. | [199](../../backend/src/routes/garages.routes.ts#L199) |
| POST | `/api/garage/me/requests/:id/decline` | GO+V | Own garage, staff or request. Assignment also checks target staff membership. | [209](../../backend/src/routes/garages.routes.ts#L209) |
| GET | `/api/garage/me/live` | GO+V | Own garage, staff or request. Assignment also checks target staff membership. | [219](../../backend/src/routes/garages.routes.ts#L219) |
| GET | `/api/mechanic/me/duty` | MECHANIC (inline) | Caller’s garage-mechanic staff row. | [235](../../backend/src/routes/garages.routes.ts#L235) |
| PUT | `/api/mechanic/me/availability` | MECHANIC (inline) | Caller’s own staff row. Availability/ping check approval. | [247](../../backend/src/routes/garages.routes.ts#L247) |
| POST | `/api/mechanic/me/location` | MECHANIC (inline) | Caller’s own staff row. Availability/ping check approval. | [255](../../backend/src/routes/garages.routes.ts#L255) |
| GET | `/api/admin/garages/mechanics` | MA | Department-wide garage mechanics and live jobs. | [267](../../backend/src/routes/garages.routes.ts#L267) |
| POST | `/api/admin/garages/mechanics/:id/review` | MA | Department-wide garage mechanics and live jobs. | [277](../../backend/src/routes/garages.routes.ts#L277) |
| GET | `/api/admin/mechanics/live` | MA | Department-wide garage mechanics and live jobs. | [286](../../backend/src/routes/garages.routes.ts#L286) |
| GET | `/api/catalog/garages` | C | Approved garage catalog. | [333](../../backend/src/routes/garages.routes.ts#L333) |
| GET | `/api/catalog/garages/:id` | C | Approved garage catalog. | [354](../../backend/src/routes/garages.routes.ts#L354) |

### tow.routes.ts

| Method | Path | Guard / role | Ownership, relationship or visibility | Line |
| --- | --- | --- | --- | --- |
| GET | `/api/tow/me/company` | TP | Own company. | [342](../../backend/src/routes/tow.routes.ts#L342) |
| PATCH | `/api/tow/me/company` | TP | Own company. | [356](../../backend/src/routes/tow.routes.ts#L356) |
| GET | `/api/tow/me/trucks` | Tow applicant | Own company and its trucks. Mutation subject to fleet status checks. | [410](../../backend/src/routes/tow.routes.ts#L410) |
| GET | `/api/tow/me/trucks/:id` | Tow applicant | Own company and its trucks. Mutation subject to fleet status checks. | [441](../../backend/src/routes/tow.routes.ts#L441) |
| POST | `/api/tow/me/trucks` | Tow applicant | Own company and its trucks. Mutation subject to fleet status checks. | [510](../../backend/src/routes/tow.routes.ts#L510) |
| PATCH | `/api/tow/me/trucks/:id` | Tow applicant | Own company and its trucks. Mutation subject to fleet status checks. | [626](../../backend/src/routes/tow.routes.ts#L626) |
| PATCH | `/api/tow/me/trucks/:id/status` | TP+V | Own company and truck. | [628](../../backend/src/routes/tow.routes.ts#L628) |
| DELETE | `/api/tow/me/trucks/:id` | Tow applicant | Own company and its trucks. Mutation subject to fleet status checks. | [651](../../backend/src/routes/tow.routes.ts#L651) |
| GET | `/api/admin/tow/stats` | TA | Department-wide company or truck. Company/truck relationship enforced where applicable. | [677](../../backend/src/routes/tow.routes.ts#L677) |
| GET | `/api/admin/tow/companies` | TA | Department-wide company or truck. Company/truck relationship enforced where applicable. | [693](../../backend/src/routes/tow.routes.ts#L693) |
| GET | `/api/admin/tow/trucks` | TA | Department-wide company or truck. Company/truck relationship enforced where applicable. | [732](../../backend/src/routes/tow.routes.ts#L732) |
| GET | `/api/admin/tow/companies/:id` | TA | Department-wide company or truck. Company/truck relationship enforced where applicable. | [742](../../backend/src/routes/tow.routes.ts#L742) |
| PATCH | `/api/admin/tow/companies/:id/decision` | TA | Department-wide company or truck. Company/truck relationship enforced where applicable. | [766](../../backend/src/routes/tow.routes.ts#L766) |
| PATCH | `/api/admin/tow/trucks/:id/decision` | TA | Department-wide company or truck. Company/truck relationship enforced where applicable. | [797](../../backend/src/routes/tow.routes.ts#L797) |
| POST | `/api/admin/tow/companies/:id/trucks` | TA | Department-wide company or truck. Company/truck relationship enforced where applicable. | [843](../../backend/src/routes/tow.routes.ts#L843) |
| PATCH | `/api/admin/tow/trucks/:id` | TA | Department-wide company or truck. Company/truck relationship enforced where applicable. | [844](../../backend/src/routes/tow.routes.ts#L844) |
| PATCH | `/api/admin/tow/trucks/:id/archive` | TA | Department-wide company or truck. Company/truck relationship enforced where applicable. | [848](../../backend/src/routes/tow.routes.ts#L848) |
| PATCH | `/api/admin/tow/companies/:id` | TA | Department-wide company or truck. Company/truck relationship enforced where applicable. | [875](../../backend/src/routes/tow.routes.ts#L875) |

### tow-requests.routes.ts

| Method | Path | Guard / role | Ownership, relationship or visibility | Line |
| --- | --- | --- | --- | --- |
| POST | `/api/requests/tow` | C | Creates for caller. Target approved company or eligible driver, with routing by selected mode. | [190](../../backend/src/routes/tow-requests.routes.ts#L190) |
| GET | `/api/requests/tow` | C | Own customer ID. Create selects eligible target company / driver. | [257](../../backend/src/routes/tow-requests.routes.ts#L257) |
| GET | `/api/requests/tow/:id` | C | Own customer ID. Create selects eligible target company / driver. | [275](../../backend/src/routes/tow-requests.routes.ts#L275) |
| PATCH | `/api/requests/tow/:id/cancel` | C | Own customer ID. Create selects eligible target company / driver. | [283](../../backend/src/routes/tow-requests.routes.ts#L283) |
| GET | `/api/tow/me/requests` | TP+V | Caller’s company and its request. Truck acceptance also checks truck’s company. | [329](../../backend/src/routes/tow-requests.routes.ts#L329) |
| GET | `/api/tow/me/requests/:id` | TP+V | Caller’s company and its request. Truck acceptance also checks truck’s company. | [340](../../backend/src/routes/tow-requests.routes.ts#L340) |
| PATCH | `/api/tow/me/requests/:id/accept` | TP+V | Caller’s company and its request. Truck acceptance also checks truck’s company. | [349](../../backend/src/routes/tow-requests.routes.ts#L349) |
| PATCH | `/api/tow/me/requests/:id/decline` | TP+V | Caller’s company and its request. Truck acceptance also checks truck’s company. | [394](../../backend/src/routes/tow-requests.routes.ts#L394) |
| PATCH | `/api/tow/me/requests/:id/status` | TP+V | Caller’s company and its request. Truck acceptance also checks truck’s company. | [413](../../backend/src/routes/tow-requests.routes.ts#L413) |
| PATCH | `/api/tow/me/requests/:id/cancel` | TP+V | Caller’s company and its request. Truck acceptance also checks truck’s company. | [435](../../backend/src/routes/tow-requests.routes.ts#L435) |

### tow-drivers.routes.ts

| Method | Path | Guard / role | Ownership, relationship or visibility | Line |
| --- | --- | --- | --- | --- |
| GET | `/api/driver/me` | D | Own driver identity (a provider needs their own driver row). | [98](../../backend/src/routes/tow-drivers.routes.ts#L98) |
| PUT | `/api/driver/me/availability` | D | Own driver identity (a provider needs their own driver row). | [126](../../backend/src/routes/tow-drivers.routes.ts#L126) |
| GET | `/api/driver/jobs/:id` | D | Own driver identity and current assignment. Actions verify eligibility. | [140](../../backend/src/routes/tow-drivers.routes.ts#L140) |
| POST | `/api/driver/jobs/:id/accept` | D | Own driver identity and current assignment. Actions verify eligibility. | [147](../../backend/src/routes/tow-drivers.routes.ts#L147) |
| POST | `/api/driver/jobs/:id/decline` | D | Own driver identity and current assignment. Actions verify eligibility. | [155](../../backend/src/routes/tow-drivers.routes.ts#L155) |
| POST | `/api/driver/jobs/:id/status` | D | Own driver identity and current assignment. Actions verify eligibility. | [163](../../backend/src/routes/tow-drivers.routes.ts#L163) |
| POST | `/api/driver/jobs/:id/cancel` | D | Own driver identity and current assignment. Actions verify eligibility. | [171](../../backend/src/routes/tow-drivers.routes.ts#L171) |
| POST | `/api/driver/me/location` | D | Own driver identity (a provider needs their own driver row). | [180](../../backend/src/routes/tow-drivers.routes.ts#L180) |
| POST | `/api/driver/jobs/:id/location` | D | Own driver identity and current assignment. Actions verify eligibility. | [187](../../backend/src/routes/tow-drivers.routes.ts#L187) |
| GET | `/api/tow/me/drivers` | TP+V | Own company, driver, or assigned company request. See R04 for assignment race. | [205](../../backend/src/routes/tow-drivers.routes.ts#L205) |
| POST | `/api/tow/me/drivers` | TP+V | Own company, driver, or assigned company request. See R04 for assignment race. | [236](../../backend/src/routes/tow-drivers.routes.ts#L236) |
| PATCH | `/api/tow/me/drivers/:id` | TP+V | Own company, driver, or assigned company request. See R04 for assignment race. | [244](../../backend/src/routes/tow-drivers.routes.ts#L244) |
| POST | `/api/tow/me/drivers/:id/invite` | TP+V | Own company, driver, or assigned company request. See R04 for assignment race. | [252](../../backend/src/routes/tow-drivers.routes.ts#L252) |
| POST | `/api/tow/me/requests/:id/assign` | TP+V | Own company, driver, or assigned company request. See R04 for assignment race. | [260](../../backend/src/routes/tow-drivers.routes.ts#L260) |
| GET | `/api/tow/me/live` | TP+V | Own company, driver, or assigned company request. See R04 for assignment race. | [283](../../backend/src/routes/tow-drivers.routes.ts#L283) |
| GET | `/api/tow/me/requests/:id/nearest` | TP+V | Own company, driver, or assigned company request. See R04 for assignment race. | [294](../../backend/src/routes/tow-drivers.routes.ts#L294) |
| GET | `/api/admin/tow/online` | TA | Department-wide records. | [306](../../backend/src/routes/tow-drivers.routes.ts#L306) |
| GET | `/api/catalog/tow/companies/:id/drivers` | C | Free, approved drivers of approved companies. | [317](../../backend/src/routes/tow-drivers.routes.ts#L317) |
| GET | `/api/catalog/tow/drivers` | C | Free, approved drivers of approved companies. | [330](../../backend/src/routes/tow-drivers.routes.ts#L330) |
| GET | `/api/admin/tow/drivers` | TA | Department-wide records. | [344](../../backend/src/routes/tow-drivers.routes.ts#L344) |
| PATCH | `/api/admin/tow/drivers/:id` | TA | Department-wide records. | [366](../../backend/src/routes/tow-drivers.routes.ts#L366) |
| POST | `/api/admin/tow/drivers/:id/review` | TA | Department-wide records. | [374](../../backend/src/routes/tow-drivers.routes.ts#L374) |
| GET | `/api/admin/tow/active-jobs` | TA | Department-wide records. | [386](../../backend/src/routes/tow-drivers.routes.ts#L386) |
| GET | `/api/admin/tow/jobs/:id` | TA | Department-wide records. | [394](../../backend/src/routes/tow-drivers.routes.ts#L394) |
| GET | `/api/admin/tow/jobs` | TA | Department-wide records. | [409](../../backend/src/routes/tow-drivers.routes.ts#L409) |
| POST | `/api/admin/tow/jobs/:id/cancel` | TA | Department-wide records. | [433](../../backend/src/routes/tow-drivers.routes.ts#L433) |
| GET | `/api/admin/tow/reports` | TA | Department-wide records. | [454](../../backend/src/routes/tow-drivers.routes.ts#L454) |
| POST | `/api/admin/tow/reports/:id/close` | TA | Department-wide records. | [468](../../backend/src/routes/tow-drivers.routes.ts#L468) |
| GET | `/api/tow/me/stats` | TP+V | Own company, driver, or assigned company request. See R04 for assignment race. | [482](../../backend/src/routes/tow-drivers.routes.ts#L482) |

### tow-job-extras.routes.ts

| Method | Path | Guard / role | Ownership, relationship or visibility | Line |
| --- | --- | --- | --- | --- |
| GET | `/api/requests/tow/:id/messages` | C | Own tow customer ID. Review/report also check job status. | [57](../../backend/src/routes/tow-job-extras.routes.ts#L57) |
| POST | `/api/requests/tow/:id/messages` | C | Own tow customer ID. Review/report also check job status. | [58](../../backend/src/routes/tow-job-extras.routes.ts#L58) |
| GET | `/api/driver/jobs/:id/messages` | D | Assigned driver user ID. See A01. | [59](../../backend/src/routes/tow-job-extras.routes.ts#L59) |
| POST | `/api/driver/jobs/:id/messages` | D | Assigned driver user ID. See A01. | [60](../../backend/src/routes/tow-job-extras.routes.ts#L60) |
| GET | `/api/tow/me/requests/:id/messages` | D | Owning tow company user ID. | [61](../../backend/src/routes/tow-job-extras.routes.ts#L61) |
| POST | `/api/requests/tow/:id/review` | C | Own tow customer ID. Review/report also check job status. | [63](../../backend/src/routes/tow-job-extras.routes.ts#L63) |
| POST | `/api/requests/tow/:id/report` | C | Own tow customer ID. Review/report also check job status. | [86](../../backend/src/routes/tow-job-extras.routes.ts#L86) |

### parts.routes.ts

| Method | Path | Guard / role | Ownership, relationship or visibility | Line |
| --- | --- | --- | --- | --- |
| GET | `/api/parts/me/shop` | PP | Own shop/products. | [311](../../backend/src/routes/parts.routes.ts#L311) |
| GET | `/api/parts/me/products` | PP | Own shop/products. | [322](../../backend/src/routes/parts.routes.ts#L322) |
| GET | `/api/parts/me/products/:id` | PP | Own shop/products. | [358](../../backend/src/routes/parts.routes.ts#L358) |
| POST | `/api/parts/me/products` | PP+V | Own shop and product. | [423](../../backend/src/routes/parts.routes.ts#L423) |
| PATCH | `/api/parts/me/products/:id` | PP+V | Own shop and product. | [505](../../backend/src/routes/parts.routes.ts#L505) |
| DELETE | `/api/parts/me/products/:id` | PP+V | Own shop and product. | [507](../../backend/src/routes/parts.routes.ts#L507) |
| GET | `/api/parts/fitment-search` | A | Authenticated fitment search over eligible catalog products. | [531](../../backend/src/routes/parts.routes.ts#L531) |
| GET | `/api/admin/parts/stats` | PA | Department-wide shop or product. | [579](../../backend/src/routes/parts.routes.ts#L579) |
| GET | `/api/admin/parts/shops` | PA | Department-wide shop or product. | [597](../../backend/src/routes/parts.routes.ts#L597) |
| GET | `/api/admin/parts/shops/:id` | PA | Department-wide shop or product. | [638](../../backend/src/routes/parts.routes.ts#L638) |
| PATCH | `/api/admin/parts/shops/:id/decision` | PA | Department-wide shop or product. | [654](../../backend/src/routes/parts.routes.ts#L654) |
| PATCH | `/api/admin/parts/products/:id/visibility` | PA | Department-wide shop or product. | [693](../../backend/src/routes/parts.routes.ts#L693) |
| POST | `/api/admin/parts/shops/:id/products` | PA | Department-wide shop or product. | [731](../../backend/src/routes/parts.routes.ts#L731) |
| PATCH | `/api/admin/parts/products/:id` | PA | Department-wide shop or product. | [732](../../backend/src/routes/parts.routes.ts#L732) |
| GET | `/api/admin/parts/products/:id` | PA | Department-wide shop or product. | [735](../../backend/src/routes/parts.routes.ts#L735) |
| PATCH | `/api/admin/parts/shops/:id` | PA | Department-wide shop or product. | [753](../../backend/src/routes/parts.routes.ts#L753) |
| PUT | `/api/admin/parts/shops/:id/storefront` | PA | Department-wide shop or product. | [813](../../backend/src/routes/parts.routes.ts#L813) |

### part-inquiries.routes.ts

| Method | Path | Guard / role | Ownership, relationship or visibility | Line |
| --- | --- | --- | --- | --- |
| POST | `/api/requests/part-inquiries` | C | Own inquiry customer ID. Create checks approved visible shop/product. | [111](../../backend/src/routes/part-inquiries.routes.ts#L111) |
| GET | `/api/requests/part-inquiries` | C | Own inquiry customer ID. Create checks approved visible shop/product. | [158](../../backend/src/routes/part-inquiries.routes.ts#L158) |
| GET | `/api/requests/part-inquiries/:id` | C | Own inquiry customer ID. Create checks approved visible shop/product. | [181](../../backend/src/routes/part-inquiries.routes.ts#L181) |
| POST | `/api/requests/part-inquiries/:id/messages` | C | Own inquiry customer ID. Create checks approved visible shop/product. | [189](../../backend/src/routes/part-inquiries.routes.ts#L189) |
| PATCH | `/api/requests/part-inquiries/:id/close` | C | Own inquiry customer ID. Create checks approved visible shop/product. | [200](../../backend/src/routes/part-inquiries.routes.ts#L200) |
| GET | `/api/parts/me/inquiries` | PP+V | Inquiry belongs to caller’s shop. | [228](../../backend/src/routes/part-inquiries.routes.ts#L228) |
| GET | `/api/parts/me/inquiries/:id` | PP+V | Inquiry belongs to caller’s shop. | [244](../../backend/src/routes/part-inquiries.routes.ts#L244) |
| POST | `/api/parts/me/inquiries/:id/messages` | PP+V | Inquiry belongs to caller’s shop. | [253](../../backend/src/routes/part-inquiries.routes.ts#L253) |
| PATCH | `/api/parts/me/inquiries/:id/close` | PP+V | Inquiry belongs to caller’s shop. | [265](../../backend/src/routes/part-inquiries.routes.ts#L265) |

### parts-orders.routes.ts

| Method | Path | Guard / role | Ownership, relationship or visibility | Line |
| --- | --- | --- | --- | --- |
| POST | `/api/catalog/orders` | C | Caller’s customer ID, approved shop and valid products. | [137](../../backend/src/routes/parts-orders.routes.ts#L137) |
| GET | `/api/catalog/orders` | C | Own customer ID and order/payment reference where relevant. | [148](../../backend/src/routes/parts-orders.routes.ts#L148) |
| GET | `/api/parts-orders/payment-options` | C | Global payment availability. | [168](../../backend/src/routes/parts-orders.routes.ts#L168) |
| POST | `/api/parts-orders/:id/pay` | C | Own customer ID and order/payment reference where relevant. | [178](../../backend/src/routes/parts-orders.routes.ts#L178) |
| POST | `/api/parts-orders/:id/pay/confirm` | C | Own customer ID and order/payment reference where relevant. | [187](../../backend/src/routes/parts-orders.routes.ts#L187) |
| POST | `/api/parts-orders/:id/pay/cash` | C | Own customer ID and order/payment reference where relevant. | [199](../../backend/src/routes/parts-orders.routes.ts#L199) |
| GET | `/api/payments/lahza/callback` | Public | Static callback response. | [210](../../backend/src/routes/parts-orders.routes.ts#L210) |
| POST | `/api/payments/lahza/webhook` | HMAC | Raw-body provider signature and stored payment reference. Verify reconciles payment. | [214](../../backend/src/routes/parts-orders.routes.ts#L214) |
| GET | `/api/catalog/orders/:id` | C | Own customer ID and order/payment reference where relevant. | [234](../../backend/src/routes/parts-orders.routes.ts#L234) |
| POST | `/api/catalog/orders/:id/cancel` | C | Own customer ID and order/payment reference where relevant. | [243](../../backend/src/routes/parts-orders.routes.ts#L243) |
| GET | `/api/catalog/orders/:id/messages` | C | Own customer ID and order/payment reference where relevant. | [252](../../backend/src/routes/parts-orders.routes.ts#L252) |
| POST | `/api/catalog/orders/:id/messages` | C | Own customer ID and order/payment reference where relevant. | [261](../../backend/src/routes/parts-orders.routes.ts#L261) |
| POST | `/api/catalog/orders/:id/read` | C | Own customer ID and order/payment reference where relevant. | [274](../../backend/src/routes/parts-orders.routes.ts#L274) |
| GET | `/api/parts/me/orders` | PP+V | Order is visible to caller’s shop and belongs to it. | [294](../../backend/src/routes/parts-orders.routes.ts#L294) |
| GET | `/api/parts/me/orders/:id` | PP+V | Order is visible to caller’s shop and belongs to it. | [313](../../backend/src/routes/parts-orders.routes.ts#L313) |
| POST | `/api/parts/me/orders/:id/status` | PP+V | Order is visible to caller’s shop and belongs to it. | [322](../../backend/src/routes/parts-orders.routes.ts#L322) |
| POST | `/api/parts/me/orders/:id/location` | PP+V | Order is visible to caller’s shop and belongs to it. | [333](../../backend/src/routes/parts-orders.routes.ts#L333) |
| GET | `/api/parts/me/orders/:id/messages` | PP+V | Order is visible to caller’s shop and belongs to it. | [342](../../backend/src/routes/parts-orders.routes.ts#L342) |
| POST | `/api/parts/me/orders/:id/messages` | PP+V | Order is visible to caller’s shop and belongs to it. | [351](../../backend/src/routes/parts-orders.routes.ts#L351) |
| POST | `/api/parts/me/orders/:id/read` | PP+V | Order is visible to caller’s shop and belongs to it. | [364](../../backend/src/routes/parts-orders.routes.ts#L364) |
| GET | `/api/parts/me/delivery` | PP+V | Own shop’s delivery settings. | [375](../../backend/src/routes/parts-orders.routes.ts#L375) |
| PUT | `/api/parts/me/delivery` | PP+V | Own shop’s delivery settings. | [385](../../backend/src/routes/parts-orders.routes.ts#L385) |
| GET | `/api/parts/admin/orders` | PA | Department-wide orders and payment metadata or refund action. | [407](../../backend/src/routes/parts-orders.routes.ts#L407) |
| GET | `/api/parts/admin/orders/active-deliveries` | PA | Department-wide orders and payment metadata or refund action. | [424](../../backend/src/routes/parts-orders.routes.ts#L424) |
| GET | `/api/parts/admin/orders/:id` | PA | Department-wide orders and payment metadata or refund action. | [432](../../backend/src/routes/parts-orders.routes.ts#L432) |
| POST | `/api/parts/admin/orders/:id/refund/retry` | PA | Department-wide orders and payment metadata or refund action. | [444](../../backend/src/routes/parts-orders.routes.ts#L444) |

### vehicle3d.routes.ts

| Method | Path | Guard / role | Ownership, relationship or visibility | Line |
| --- | --- | --- | --- | --- |
| GET | `/api/catalog/3d-models` | A | Published model catalog. | [20](../../backend/src/routes/vehicle3d.routes.ts#L20) |
| ANY | `/api/catalog/vehicle-3d-submissions/**` | C | Retired prefix returns 410. | [28](../../backend/src/routes/vehicle3d.routes.ts#L28) |
| ANY | `/api/admin/parts/vehicle-3d-submissions/**` | PA | Retired prefix returns 410. | [29](../../backend/src/routes/vehicle3d.routes.ts#L29) |

### vehicle3d-management.routes.ts

| Method | Path | Guard / role | Ownership, relationship or visibility | Line |
| --- | --- | --- | --- | --- |
| GET | `/api/admin/parts/vehicle-3d-models` | PA | Department-wide managed vehicle model, selected by model key. | [15](../../backend/src/routes/vehicle3d-management.routes.ts#L15) |
| GET | `/api/admin/parts/vehicle-3d-models/:key/model` | PA | Department-wide managed vehicle model, selected by model key. | [16](../../backend/src/routes/vehicle3d-management.routes.ts#L16) |
| GET | `/api/admin/parts/vehicle-3d-models/:key/delete-impact` | PA | Department-wide managed vehicle model, selected by model key. | [17](../../backend/src/routes/vehicle3d-management.routes.ts#L17) |
| GET | `/api/admin/parts/vehicle-3d-models/:key` | PA | Department-wide managed vehicle model, selected by model key. | [18](../../backend/src/routes/vehicle3d-management.routes.ts#L18) |
| PATCH | `/api/admin/parts/vehicle-3d-models/:key/config` | PA | Department-wide managed vehicle model, selected by model key. | [19](../../backend/src/routes/vehicle3d-management.routes.ts#L19) |
| POST | `/api/admin/parts/vehicle-3d-models/:key/publication` | PA | Department-wide managed vehicle model, selected by model key. | [20](../../backend/src/routes/vehicle3d-management.routes.ts#L20) |
| DELETE | `/api/admin/parts/vehicle-3d-models/:key` | PA | Department-wide managed vehicle model, selected by model key. | [21](../../backend/src/routes/vehicle3d-management.routes.ts#L21) |

### vehicle-catalog.routes.ts

| Method | Path | Guard / role | Ownership, relationship or visibility | Line |
| --- | --- | --- | --- | --- |
| ANY | `/api/catalog/vehicle-requests/**` | C | Retired prefix returns 410. | [13](../../backend/src/routes/vehicle-catalog.routes.ts#L13) |
| ANY | `/api/admin/parts/vehicle-requests/**` | PA | Retired prefix returns 410. | [14](../../backend/src/routes/vehicle-catalog.routes.ts#L14) |
| GET | `/api/admin/parts/vehicles` | PA | Department-wide vehicle taxonomy or import. Target by ID, lease/state rules where applicable. | [15](../../backend/src/routes/vehicle-catalog.routes.ts#L15) |
| GET | `/api/admin/parts/vehicles/suggestions` | PA | Department-wide vehicle taxonomy or import. Target by ID, lease/state rules where applicable. | [16](../../backend/src/routes/vehicle-catalog.routes.ts#L16) |
| GET | `/api/admin/parts/vehicles/generations/:id/usage` | PA | Department-wide vehicle taxonomy or import. Target by ID, lease/state rules where applicable. | [17](../../backend/src/routes/vehicle-catalog.routes.ts#L17) |
| POST | `/api/admin/parts/vehicles/brands` | PA | Department-wide vehicle taxonomy or import. Target by ID, lease/state rules where applicable. | [19](../../backend/src/routes/vehicle-catalog.routes.ts#L19) |
| POST | `/api/admin/parts/vehicles/models` | PA | Department-wide vehicle taxonomy or import. Target by ID, lease/state rules where applicable. | [19](../../backend/src/routes/vehicle-catalog.routes.ts#L19) |
| POST | `/api/admin/parts/vehicles/generations` | PA | Department-wide vehicle taxonomy or import. Target by ID, lease/state rules where applicable. | [19](../../backend/src/routes/vehicle-catalog.routes.ts#L19) |
| PATCH | `/api/admin/parts/vehicles/brands/:id` | PA | Department-wide vehicle taxonomy or import. Target by ID, lease/state rules where applicable. | [20](../../backend/src/routes/vehicle-catalog.routes.ts#L20) |
| PATCH | `/api/admin/parts/vehicles/models/:id` | PA | Department-wide vehicle taxonomy or import. Target by ID, lease/state rules where applicable. | [20](../../backend/src/routes/vehicle-catalog.routes.ts#L20) |
| PATCH | `/api/admin/parts/vehicles/generations/:id` | PA | Department-wide vehicle taxonomy or import. Target by ID, lease/state rules where applicable. | [20](../../backend/src/routes/vehicle-catalog.routes.ts#L20) |
| DELETE | `/api/admin/parts/vehicles/brands/:id` | PA | Department-wide vehicle taxonomy or import. Target by ID, lease/state rules where applicable. | [21](../../backend/src/routes/vehicle-catalog.routes.ts#L21) |
| DELETE | `/api/admin/parts/vehicles/models/:id` | PA | Department-wide vehicle taxonomy or import. Target by ID, lease/state rules where applicable. | [21](../../backend/src/routes/vehicle-catalog.routes.ts#L21) |
| DELETE | `/api/admin/parts/vehicles/generations/:id` | PA | Department-wide vehicle taxonomy or import. Target by ID, lease/state rules where applicable. | [21](../../backend/src/routes/vehicle-catalog.routes.ts#L21) |
| GET | `/api/admin/parts/vehicle-3d-imports` | PA | Department-wide vehicle taxonomy or import. Target by ID, lease/state rules where applicable. | [23](../../backend/src/routes/vehicle-catalog.routes.ts#L23) |
| POST | `/api/admin/parts/vehicle-3d-imports/sketchfab/inspect` | PA | Department-wide vehicle taxonomy or import. Target by ID, lease/state rules where applicable. | [24](../../backend/src/routes/vehicle-catalog.routes.ts#L24) |
| POST | `/api/admin/parts/vehicle-3d-imports/sketchfab` | PA | Department-wide vehicle taxonomy or import. Target by ID, lease/state rules where applicable. | [25](../../backend/src/routes/vehicle-catalog.routes.ts#L25) |
| POST | `/api/admin/parts/vehicle-3d-imports` | PA | Department-wide vehicle taxonomy or import. Target by ID, lease/state rules where applicable. | [26](../../backend/src/routes/vehicle-catalog.routes.ts#L26) |
| GET | `/api/admin/parts/vehicle-3d-imports/:id` | PA | Department-wide vehicle taxonomy or import. Target by ID, lease/state rules where applicable. | [27](../../backend/src/routes/vehicle-catalog.routes.ts#L27) |
| GET | `/api/admin/parts/vehicle-3d-imports/:id/model` | PA | Department-wide vehicle taxonomy or import. Target by ID, lease/state rules where applicable. | [28](../../backend/src/routes/vehicle-catalog.routes.ts#L28) |
| POST | `/api/admin/parts/vehicle-3d-imports/:id/retry` | PA | Department-wide vehicle taxonomy or import. Target by ID, lease/state rules where applicable. | [29](../../backend/src/routes/vehicle-catalog.routes.ts#L29) |
| POST | `/api/admin/parts/vehicle-3d-imports/:id/discard` | PA | Department-wide vehicle taxonomy or import. Target by ID, lease/state rules where applicable. | [30](../../backend/src/routes/vehicle-catalog.routes.ts#L30) |
| POST | `/api/admin/parts/vehicle-3d-imports/:id/validate` | PA | Department-wide vehicle taxonomy or import. Target by ID, lease/state rules where applicable. | [31](../../backend/src/routes/vehicle-catalog.routes.ts#L31) |
| POST | `/api/admin/parts/vehicle-3d-imports/:id/publish` | PA | Department-wide vehicle taxonomy or import. Target by ID, lease/state rules where applicable. | [32](../../backend/src/routes/vehicle-catalog.routes.ts#L32) |

### accessory3d.routes.ts

| Method | Path | Guard / role | Ownership, relationship or visibility | Line |
| --- | --- | --- | --- | --- |
| GET | `/api/parts/me/products/:productId/accessory-3d` | PP | Own shop product and associated accessory/part asset. | [36](../../backend/src/routes/accessory3d.routes.ts#L36) |
| PUT | `/api/parts/me/products/:productId/accessory-3d` | PP+V | Own shop product and associated accessory/part asset. | [37](../../backend/src/routes/accessory3d.routes.ts#L37) |
| DELETE | `/api/parts/me/products/:productId/accessory-3d` | PP+V | Own shop product and associated accessory/part asset. | [38](../../backend/src/routes/accessory3d.routes.ts#L38) |
| POST | `/api/parts/me/products/:productId/accessory-3d/photos/:kind` | PP+V | Own shop product and associated accessory/part asset. | [39](../../backend/src/routes/accessory3d.routes.ts#L39) |
| POST | `/api/parts/me/products/:productId/accessory-3d/model-file` | PP+V | Own shop product and associated accessory/part asset. | [40](../../backend/src/routes/accessory3d.routes.ts#L40) |
| DELETE | `/api/parts/me/products/:productId/accessory-3d/photos/:photoId` | PP+V | Own shop product and associated accessory/part asset. | [41](../../backend/src/routes/accessory3d.routes.ts#L41) |
| POST | `/api/parts/me/products/:productId/accessory-3d/submit` | PP+V | Own shop product and associated accessory/part asset. | [42](../../backend/src/routes/accessory3d.routes.ts#L42) |
| POST | `/api/parts/me/products/:productId/accessory-3d/revise` | PP+V | Own shop product and associated accessory/part asset. | [43](../../backend/src/routes/accessory3d.routes.ts#L43) |
| GET | `/api/parts/me/products/:productId/accessory-3d/assets/:asset` | PP | Own shop product and associated accessory/part asset. | [44](../../backend/src/routes/accessory3d.routes.ts#L44) |
| GET | `/api/admin/parts/accessory-3d` | PA | Department-wide accessory, fit/job, model key or shop. | [47](../../backend/src/routes/accessory3d.routes.ts#L47) |
| GET | `/api/admin/parts/accessory-3d/:id` | PA | Department-wide accessory, fit/job, model key or shop. | [48](../../backend/src/routes/accessory3d.routes.ts#L48) |
| GET | `/api/admin/parts/accessory-3d/:id/assets/:asset` | PA | Department-wide accessory, fit/job, model key or shop. | [49](../../backend/src/routes/accessory3d.routes.ts#L49) |
| POST | `/api/admin/parts/accessory-3d/:id/approve` | PA | Department-wide accessory, fit/job, model key or shop. | [50](../../backend/src/routes/accessory3d.routes.ts#L50) |
| POST | `/api/admin/parts/accessory-3d/:id/reject` | PA | Department-wide accessory, fit/job, model key or shop. | [51](../../backend/src/routes/accessory3d.routes.ts#L51) |
| POST | `/api/admin/parts/accessory-3d/:id/start` | PA | Department-wide accessory, fit/job, model key or shop. | [52](../../backend/src/routes/accessory3d.routes.ts#L52) |
| POST | `/api/admin/parts/accessory-3d/:id/preview` | PA | Department-wide accessory, fit/job, model key or shop. | [53](../../backend/src/routes/accessory3d.routes.ts#L53) |
| POST | `/api/admin/parts/accessory-3d/:id/regenerate` | PA | Department-wide accessory, fit/job, model key or shop. | [54](../../backend/src/routes/accessory3d.routes.ts#L54) |
| POST | `/api/admin/parts/accessory-3d/:id/validate` | PA | Department-wide accessory, fit/job, model key or shop. | [55](../../backend/src/routes/accessory3d.routes.ts#L55) |
| POST | `/api/admin/parts/accessory-3d/:id/use-shop-model` | PA | Department-wide accessory, fit/job, model key or shop. | [56](../../backend/src/routes/accessory3d.routes.ts#L56) |
| POST | `/api/admin/parts/accessory-3d/:id/refit` | PA | Department-wide accessory, fit/job, model key or shop. | [57](../../backend/src/routes/accessory3d.routes.ts#L57) |
| POST | `/api/admin/parts/accessory-3d/:id/unpublish` | PA | Department-wide accessory, fit/job, model key or shop. | [58](../../backend/src/routes/accessory3d.routes.ts#L58) |
| POST | `/api/admin/parts/accessory-3d/:id/reactivate` | PA | Department-wide accessory, fit/job, model key or shop. | [59](../../backend/src/routes/accessory3d.routes.ts#L59) |
| POST | `/api/admin/parts/accessory-3d/:id/discard-candidate` | PA | Department-wide accessory, fit/job, model key or shop. | [60](../../backend/src/routes/accessory3d.routes.ts#L60) |
| POST | `/api/admin/parts/accessory-3d/:id/publish` | PA | Department-wide accessory, fit/job, model key or shop. | [61](../../backend/src/routes/accessory3d.routes.ts#L61) |
| PUT | `/api/admin/parts/shops/:id/accessory-3d-credits` | PA | Department-wide accessory, fit/job, model key or shop. | [65](../../backend/src/routes/accessory3d.routes.ts#L65) |
| GET | `/api/admin/parts/accessory-zones` | PA | Department-wide accessory, fit/job, model key or shop. | [66](../../backend/src/routes/accessory3d.routes.ts#L66) |
| PUT | `/api/admin/parts/accessory-zones/:key/:type` | PA | Department-wide accessory, fit/job, model key or shop. | [67](../../backend/src/routes/accessory3d.routes.ts#L67) |
| GET | `/api/admin/parts/part-maps` | PA | Department-wide accessory, fit/job, model key or shop. | [70](../../backend/src/routes/accessory3d.routes.ts#L70) |
| GET | `/api/admin/parts/part-maps/:key/model` | PA | Department-wide accessory, fit/job, model key or shop. | [71](../../backend/src/routes/accessory3d.routes.ts#L71) |
| GET | `/api/admin/parts/part-maps/:key` | PA | Department-wide accessory, fit/job, model key or shop. | [72](../../backend/src/routes/accessory3d.routes.ts#L72) |
| POST | `/api/admin/parts/part-maps/:key/segment` | PA | Department-wide accessory, fit/job, model key or shop. | [73](../../backend/src/routes/accessory3d.routes.ts#L73) |
| PUT | `/api/admin/parts/part-maps/:key/cuts/:label` | PA | Retired 410. | [75](../../backend/src/routes/accessory3d.routes.ts#L75) |
| PUT | `/api/admin/parts/part-maps/:key/sizes/:label` | PA | Retired 410. | [76](../../backend/src/routes/accessory3d.routes.ts#L76) |
| PUT | `/api/admin/parts/part-maps/:key` | PA | Department-wide accessory, fit/job, model key or shop. | [77](../../backend/src/routes/accessory3d.routes.ts#L77) |
| GET | `/api/admin/parts/auto-fits/summary` | PA | Department-wide accessory, fit/job, model key or shop. | [81](../../backend/src/routes/accessory3d.routes.ts#L81) |
| GET | `/api/admin/parts/auto-fits` | PA | Department-wide accessory, fit/job, model key or shop. | [82](../../backend/src/routes/accessory3d.routes.ts#L82) |
| GET | `/api/admin/parts/accessory-3d/:id/fits/similar/:generationId` | PA | Department-wide accessory, fit/job, model key or shop. | [86](../../backend/src/routes/accessory3d.routes.ts#L86) |
| GET | `/api/admin/parts/accessory-3d/:id/fits` | PA | Department-wide accessory, fit/job, model key or shop. | [87](../../backend/src/routes/accessory3d.routes.ts#L87) |
| POST | `/api/admin/parts/accessory-3d/:id/fits/bulk` | PA | Department-wide accessory, fit/job, model key or shop. | [88](../../backend/src/routes/accessory3d.routes.ts#L88) |
| POST | `/api/admin/parts/accessory-3d/:id/fits/approve` | PA | Department-wide accessory, fit/job, model key or shop. | [89](../../backend/src/routes/accessory3d.routes.ts#L89) |
| POST | `/api/admin/parts/accessory-3d/:id/fits/jobs` | PA | Department-wide accessory, fit/job, model key or shop. | [91](../../backend/src/routes/accessory3d.routes.ts#L91) |
| GET | `/api/admin/parts/accessory-3d/:id/fits/jobs/current` | PA | Department-wide accessory, fit/job, model key or shop. | [92](../../backend/src/routes/accessory3d.routes.ts#L92) |
| POST | `/api/admin/parts/accessory-3d/:id/fits/jobs/:jobId/cancel` | PA | Department-wide accessory, fit/job, model key or shop. | [93](../../backend/src/routes/accessory3d.routes.ts#L93) |
| POST | `/api/admin/parts/accessory-3d/:id/fits/jobs/:jobId/resume` | PA | Department-wide accessory, fit/job, model key or shop. | [94](../../backend/src/routes/accessory3d.routes.ts#L94) |
| PUT | `/api/admin/parts/auto-fits/:accessoryId/:generationId` | PA | Department-wide accessory, fit/job, model key or shop. | [96](../../backend/src/routes/accessory3d.routes.ts#L96) |
| GET | `/api/catalog/products/:productId/accessory-3d/garage` | C | Caller’s garage cars and per-car availability of this catalog accessory. | [100](../../backend/src/routes/accessory3d.routes.ts#L100) |
| GET | `/api/catalog/products/:productId/accessory-3d` | A | Customer-visible product and published accessory/fit. | [105](../../backend/src/routes/accessory3d.routes.ts#L105) |
| GET | `/api/catalog/products/:productId/accessory-3d/adjust` | C | Caller’s adjustment association. | [106](../../backend/src/routes/accessory3d.routes.ts#L106) |
| PUT | `/api/catalog/products/:productId/accessory-3d/adjust` | C | Always returns 403. | [107](../../backend/src/routes/accessory3d.routes.ts#L107) |
| GET | `/api/catalog/accessory-3d/support` | A | Shared supported-vehicle data by accessory type. | [108](../../backend/src/routes/accessory3d.routes.ts#L108) |
| GET | `/api/catalog/accessory-3d/photos/:photoId` | A | Installed-photo approval plus visible product and approved shop with an active account. Photo approval is independent of GLB publication. | [109](../../backend/src/routes/accessory3d.routes.ts#L109) |

## Verification

- Backend and mobile TypeScript each passed with `npx --no-install tsc --noEmit --incremental false`. The flag prevented incremental output.
- Mobile unit suite passed 103/103 with `node --test tests/*.test.mjs`. These checks do not exercise live network/device scenarios.
- Mobile lint ran through the installed Expo flat config in memory, without generating a config or cache. Existing results were 200 errors and 109 warnings. Representative runtime-relevant hook findings are in M06.
- npm advisory queries and non-forced previews ran for both lockfiles. Both lockfile hashes matched before and after the previews. They did not validate an installed remediation candidate.
- The route inventory was cross-checked against the server mounts and registration sites, including generated routes and HTTP 410 handlers. No schema checks were required because the schema did not change. Backend integration suites, device and payment E2E and live authorization checks were outside this source-audit pass.

## Run 1 remediation · 2026-12-08

- Tow staff now receive 0.01° pickup and destination pins on pending offers. Exact pins, addresses, phone and customer notes are available to assigned staff during active states. Staff history masks those fields. Customer driver and truck cards omit structured plate numbers. Parts Admin final-order views keep the delivery area while masking the exact pin and note.
- The approved duty-location exception allows the latest point to reach only the staff member's company or garage and the responsible department while Online. The server hides it after five minutes. Customer tow tracking reads job-specific trail points.
- Photo upload paths that publish product, storefront, truck and staff images now decode, orient, resize both dimensions to at most 1,800 px and re-encode without metadata. Portal and accessory photos already apply metadata-free bounded encoding. Private verification documents retain their original upload handling.
- Development cleanup scanned 39 public photos. **Dry-run count 2, backup count 2, changed count 2.** The follow-up dry run selected 0. Both original files are retained under `backend/storage/_backup-exif-2026-12-08/` with their relative paths.
- Installed same-major fixes for cross-spawn, body-parser, Effect, MySQL2, Forge and both affected WebSocket branches. Registry results after installation were **backend 0 critical, 3 high, 2 moderate** and **mobile 0 critical, 5 high, 10 moderate**.
- Both TypeScript checks passed. The backend suite passed 379/379 on motexa_test with no skips. Mobile unit tests passed 103/103. Targeted mobile lint reported four existing errors and 19 warnings. Expo Go on Pixel 8 verified pending, active and completed tow privacy plus Parts Admin final-delivery redaction using dedicated motexa_test fixtures. Test fixtures were removed with audit entries retained.

## Run 2 implementation

- Orders, tow requests, mechanic requests, parts inquiries and Garage car adds accept an `Idempotency-Key` header. Mobile reuses the key when retrying the same submission, including a retry after refreshing authentication. The API scopes receipts to the signed-in actor and operation, commits the receipt with the resource and rejects a different payload under the same key with HTTP 409. Existing clients can still omit the header and use the prior create contract.
- Configure `CORS_ALLOWED_ORIGINS` as a comma-separated list of exact HTTP(S) browser origins, such as `http://localhost:8081,https://app.example.com`. Empty configuration grants no cross-origin browser access. Native requests without an Origin continue to work. Express omits its identification header. Responses carry CSP, frame denial, content-type sniffing protection and referrer policy. Production also sends HSTS.
- Auth and invitation JSON is limited to 4 KiB. Startup requires a JWT secret of at least 32 characters and a 64-hex OTP secret. If a Lahza key is configured, startup checks its mode and currency and validates the HTTPS callback URL. The server reports configuration failures without logging secret values.
- Login and email verification reserve the per-account and peer-IP slots atomically before password verification. A 15-minute window permits five failures or in-flight checks per account and 20 per IP. Successful password checks release their slots. Successful sign-in clears earlier failures for the account while preserving concurrent reservations.
- Auth token and OTP traffic and the Lahza webhook use peer-IP buckets. Customer creates, cancellation, provider moderation including legacy decisions, dispatch, payments and refund retry, chat, invitations, applications, and large uploads use authenticated actor buckets. Payments also have a per-order bucket. Limits return HTTP 429 with `Retry-After`. The dedicated suspension and cancellation handlers still enforce their existing roles and state rules.
- Expo Go on `emulator-5554` received two taps on Place order. The isolated database contained one cash pickup order, one create receipt and one placement audit for the dedicated buyer. Cleanup kept that audit and added eight removal audits. [Checkout](e2e-security-run2/01-checkout-before-double-tap.png) and [placed order](e2e-security-run2/02-order-placed-once.png)
- The final isolated backend suite passed 399/399 with zero skips and six known pg 8 relation-loader warnings. Mobile passed 114/114. Both TypeScript checks and Prisma validation passed. Mobile lint reported 91 errors and 103 warnings, matching the pre-Run 2 counts. The additive migration was applied to `motexa_test` for verification.

## Known limitations / future work

The owner approved a reduced, three-run scope on 2026-12-08. Each run ends after verification so the owner can commit. The findings above describe the original audit baseline.

- Prisma's internal relation loading can emit the pg warning about an already executing query, even when the application awaits a single Prisma call. This warning is harmless on pg 8, where the driver queues the queries. Keep the backend on pg 8 and revisit the warning when Prisma updates.
- Deferred backend work includes message/report replay and outbox work (R09), secondary replay/state issues (R11), remaining input and pagination findings (I02–I05), public asset authorization and privacy follow-ups (P03, P05, P07 and A01–A04), PDF/video content validation (U02), storage and media quotas (U03), and broader error and URL redaction (S02).
- Deferred mobile work includes transport and refresh recovery (M01–M02), browser session and document preview lifecycle (M03), checkout WebView navigation (M04), and remaining photo and device edge cases (M05). Run 3 covers only runtime-relevant hook errors (M06) and the stated small conditional-write/status fixes. Record any larger R02–R07 work as deferred after that run.
- Run 1 removes structured plate values from customer responses. It does not recognize plates embedded in photographs or user-entered text. The existing-photo script selects public ProviderFile rows and catalog-published portal and accessory photos. Private ProviderFile rows stay outside the rewrite, including legacy storefront images stored under private row visibility.
- After Run 1, the backend registry still reports the Prisma/Deepmerge chain. The available Prisma 7 patch would move Deepmerge from 7 to 8. Mobile still reports the Expo CLI/Zod and Expo Router/query-string/decoder chains. Patched SDK 57 CLI releases checked move Glob from 13 to 14, and the available SDK 57 Router patch keeps the affected parser range. D04, D05, D09 and D10 are outside the approved dependency scope.

### Release checklist

- [ ] H02. Require an HTTPS API origin in release builds and verify the actual deployed certificate and trusted proxy path on device. Verify login, refresh, protected files and payment callbacks use HTTPS. Keep the local HTTP configuration development-only.

## Proposed fix plan

| Phase | Scope and files | Verification |
| --- | --- | --- |
| **1A · Critical/high dependencies and public entry points** | Update the relevant `backend/package.json`, `backend/package-lock.json`, `mobile/package.json`, `mobile/package-lock.json` paths for D01–D03 and D06–D08. Keep Expo SDK 57. Land supported same-range changes first and track remaining Router/Effect issues with a compatible fix or scoped mitigation. Harden `backend/src/server.ts`, auth/OTP/reset routes and services, `payments/lahza.ts`, and `mobile/src/core/config/api.ts` for R10, I01, L01, H02 and S01. | Lockfile re-audit, both typechecks, Expo Go/deep-link/export smoke, Express parser and production readiness tests, test-key/callback mode checks, and parallel auth/admission tests on an isolated database. |
| **1B · Critical/high privacy and state integrity** | Address P01–P02, R01–R07 and U01 in `tow-requests.routes.ts`, `tow-drivers.routes.ts`, `tow-job-extras.routes.ts`, `services/tow-dispatch.ts`, `services/tow-offers.ts`, `services/tow-cards.ts`, `mechanic-requests.routes.ts`, `garages.routes.ts`, `services/garage-staff.ts`, `parts-orders.routes.ts`, `services/parts-orders.ts`, `parts.routes.ts`, `tow.routes.ts`, provider onboarding/review and mechanics routes, `apply.routes.ts`, `services/applications.ts` and `uploads/providerFiles.ts`. Add only needed additive migrations in `backend/prisma` for uniqueness/idempotency/state and any outbox. Have mobile order checkout and upload clients send stable request identity. | Test customer A/B, provider A/B, assignee changes, approved/unapproved and department role matrix, and serializer privacy by status. Race order submit/accept vs stock edit, two acceptors, driver/truck edits vs acceptance, approval vs rejection/upload/work, and ping vs completion/reassignment. Confirm no duplicate Lahza initialization/refund with a mocked provider. Verify uploaded image GPS removal and no private-file exposure. |
| **2 · Medium/low backend and remaining dependencies** | Address remaining P/A, R, I, U, H and S findings in catalog/files/admin/inquiry routes, provider media/onboarding/3D services, `server.ts`, and shared validation/logging modules. Resolve D04/D05/D09/D10 within supported dependency lines. Document duty-map policy, location retention, and asset publication rules. | Expand existing authorization and configuration suites, add cursor/tie/last-message tests, rate and quota tests, supported-format/size and sanitized-log tests, payment retry and 3D publication regression tests. Validate additive schema changes and run the isolated backend suite. |
| **3 · Medium mobile resilience and edge cases** | Address M01–M06 and display/input aspects of I05 in `mobile/src/core/config/api.ts`, `core/session/`, `core/hooks/pickPhoto.ts`, `core/constants/files.ts`, `components/SessionStore.ts`, `features/requests/`, auth/customer/provider form screens, and order checkout. Align with backend input/date contracts. | Extend `mobile/tests/session-refresh.test.mjs`, `payment-checkout.test.mjs`, `bidi.test.mjs` and suite coverage for network loss, slow server, tapped-twice/committed-response-loss, switched account and expiry. Test Arabic/English, dark/light and 390 px. Run HEIC capture/selection on iPhone and checkout/location on Android Expo Go. Run mobile lint and both typechecks. |

Phase 1 contains all critical/high findings. Re-audit after each dependency phase. Implementation starts only after approval of the plan.
