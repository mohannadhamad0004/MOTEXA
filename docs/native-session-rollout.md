# Native session renewal rollout

Session renewal is disabled by default. The additive migration creates only the AuthSession table, its indexes, and a foreign key to User. Existing accounts, passwords, session versions, and access tokens do not require backfill. Browser clients and older mobile clients retain their existing sign-in behavior.

Before applying any migration, obtain approval for the named database. Take a fresh backup and verify that it can be restored to an isolated database. Confirm the pending migration list because Prisma deploy applies every pending migration. Leave MOTEXA_SESSION_RENEWAL_ENABLED off until the migration is applied and the server build is deployed.

On the approved staging deployment, set MOTEXA_SESSION_RENEWAL_ENABLED=true and sign in from a native build using HTTPS. Check access beyond 15 minutes with GPS, a consultation, and an admin action. Race two requests with one refresh credential and check that only one rotation succeeds. Check rejection of the old credential, sign-out, suspension, password reset, and expiry. Password reset and suspension use the existing account session version. Access lifetime remains 15 minutes. Native sessions have a fixed absolute lifetime of seven days for customers and mechanics and 12 hours for admins. Online sign-out revokes its session. Offline sign-out clears the device and server-side expiry still applies.

The login limiter is local to each API process. Deploy shared throttling at a trusted ingress for multi-instance traffic and verify that the ingress handles trusted client addresses. Add privileged MFA separately.

For call relays, setting MOTEXA_REQUIRE_TURN=true prevents a call from ringing when relay URLs or the shared credential are missing. Verify actual relay connectivity between iOS and Android over separate networks after configuring TURN.
