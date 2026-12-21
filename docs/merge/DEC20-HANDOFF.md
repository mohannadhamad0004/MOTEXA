# MOTEXA integration notes for Diala and Mohannad

The last published base at the time of review was `handoff/mohannad-premerge` at `cadc904`. These notes describe the follow-up changes that accompany this file. The partner source reviewed was `feature/motexa-full-platform` at `3a80588` (20 December 2026). Before starting, check that this file and migration `20261221210000_garage_vehicle_context` are present in the base you receive.

## What to keep from the base

| Shared area | Integration choice |
| --- | --- |
| Admin invitations | Keep the base invitation, OTP and auth routes, OTP service and mobile admin activation screen together. The base accepts Diala’s proof format and retains department permissions and audit history. A successful verify-otp returns activationProof. Pass it with token and password to activate. A new challenge invalidates the previous proof. A 403 returns the app to verification. Roll out backend and app together. |
| API address | Keep `mobile/src/components/api-origin.ts`. It resolves the server origin without a trailing /api. Diala’s paths that start with /api can use this helper. The base `apiUrl()` in `core/config/api.ts` adds /api once. Use one convention per request. |
| Session | Keep the base login, password recovery, SessionStore, rotating refresh and account routing. Adapt the imported client to the base `getAccessToken()` and the existing sign-out operation. Diala’s SessionConnectionError, saveSignIn and /auth/session endpoints do not match the base. Handle connectivity separately from an expired login. Never add a second token store. |
| Sign-out | Keep `components/SignOutDialog.tsx` with visible, loading, onConfirm and onCancel. Base admin screens use the shared LogOut component in `components/manage/Page.tsx`. |
| My Garage | Use `CustomerGarageCar` and the existing /api/catalog/garage routes. Use the authenticated owner and a selected garage ID for the assistant. Existing parts recommendations still use the full garage. |

## Connecting the assistant during integration

1. Apply the base migrations on the intended integration database and regenerate its Prisma client. Skip the partner migration `20261218160000_customer_vehicle_diagnostic_context` because it alters CustomerVehicle. The equivalent fields already live on CustomerGarageCar. Adapt the academic verification migration separately when its dependent models land.
2. In the imported `backend/src/routes/intelligence.routes.ts`, resolve the selected vehicle with `prisma.customerGarageCar.findFirst` using `where: { id: vehicleId, userId: actorId }`. Return VEHICLE_NOT_FOUND for a missing or unowned ID. The partner query uses customerId and archivedAt, which this model does not have. Review vehicle references in history and service requests before adding foreign keys.
3. Select make, model, year, fuel, engineType, transmission, drivetrain and mileageKm. Treat missing values as unknown. Diala’s OwnerVehicle also expects a version and photo metadata. Map only the fields needed by the assistant instead of casting a garage car to OwnerVehicle. On mobile, use the entry in `useGarage().garageCars` by ID. The smaller activeCar view does not carry all these fields.
4. Keep the current garage editor and avoid registering a second customer vehicle router. Empty optional fields are nullable. PATCH preserves omitted fields and clears explicit nulls. The legacy /my-car endpoint stays unchanged.

| Optional field | Accepted values |
| --- | --- |
| fuel | PETROL, DIESEL, HYBRID, PHEV, ELECTRIC |
| engineType | TURBO, NATURALLY_ASPIRATED |
| transmission | MANUAL, AUTOMATIC, CVT, DCT, SINGLE_SPEED, POWER_SPLIT |
| drivetrain | FWD, RWD, AWD, 4WD |
| mileageKm | Whole kilometers from 0 to 5,000,000 |

## Remaining integration work

- Bring over the mechanic routes, application review queue, tests, interviews and AI modules in dependency order. Use Work with MOTEXA and admin approval. Keep the existing parts, tow and Super Admin routing. Leave consultations and community for phase two.
- When transplanting UI, check imports for ownerShowcase, automotive, workspace and workshopJourney. The base DesignTokens lacks these exports. Adapt the extra BrandHeader options such as onLogoLongPress and floating for screens that use them. Keep the mechanic kit within the approved directories.
- Reconcile package manifests selectively and rebuild lockfiles after deciding on each dependency. Review pdf-parse for documents, expo-audio and expo-speech-recognition for voice, and expo-asset and expo-sensors for imported components. No new packages, web hosting, microphone permissions or academic workers are included in this preparation.
- Verify with two customers that a garage ID cannot cross accounts. Test an unknown fuel, a plug-in hybrid, zero mileage, sign-out and an expired invite code. Then check both languages and themes on Android. Keep the standalone sound and X-Ray prototype outside this merge.
