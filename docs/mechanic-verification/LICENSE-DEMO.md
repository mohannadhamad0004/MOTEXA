# Local Mechanics Admin license demo

Install the backend and mobile dependencies, local PostgreSQL binaries, and the
offline Arabic and English OCR runtime described in [the runtime guide](README.md).
From the repository root run:

```powershell
$env:MOTEXA_DEMO_PG_BIN = 'C:/Program Files/PostgreSQL/18/bin'
node backend/scripts/license-demo.mjs
```

The launcher creates a fresh loopback-only PostgreSQL database and a separate upload
directory. It exports the real web app, creates the academic admin, and submits eight
fictional applications through the ordinary registration, profile, upload and
submission APIs. The eight images are generated from the existing marked specimen.
The terminal prints the fixture directory. The link
[fixture accounts](http://127.0.0.1:55192/license-fixtures/accounts.json) lists every
test email and its image name.

Open [Mechanics Admin](http://127.0.0.1:55192/license-demo) as
`license-admin@motexa-academic.invalid` with password `Motexa-License-Demo-2026!`.
Under **Applications → Academic license verification**, select one to four requests.
Run the scan, open **Decision details**, then **View document**. Choose a decision and
confirm. Sign in through [Mechanic login](http://127.0.0.1:55192/auth/login?selectedRole=mechanic)
as any fixture account with the same password to inspect the notification. Use an
unused `@motexa-academic.invalid` email and a synthetic ID of the form `AX-1234` to
run the registration and upload flow yourself.

The current-matching recommendation requires the identifying fields and current
dates. The admin still reviews the original. A read of the uploaded image does
not establish authenticity, and the local demo does not contact an issuing authority.
The fictional accounts, file links and password belong only to this disposable demo.
