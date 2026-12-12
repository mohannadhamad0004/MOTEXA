# MOTEXA local development

Open two CMD terminals in VS Code. Keep the backend command running in the first terminal.

```cmd
cd /d "C:\Users\Zain\OneDrive\Dokumente\GitHub\MOTEXA\backend"
node_modules\.bin\prisma.cmd migrate status
set PORT=5055
set MOTEXA_BIND_HOST=127.0.0.1
npm run dev
```

Check `curl.exe --noproxy "*" http://127.0.0.1:5055/api/ready` before opening the app. A status of 200 confirms the HTTP listener and PostgreSQL. Setting `MOTEXA_CORS_ORIGINS` optionally restricts browser origins (comma-separated), for example `http://localhost:8082,http://127.0.0.1:8082`. Use the existing database credentials in backend `.env` and a JWT secret of at least 32 characters.

```cmd
cd /d "C:\Users\Zain\OneDrive\Dokumente\GitHub\MOTEXA\mobile"
set EXPO_PUBLIC_API_URL=http://127.0.0.1:5055
npm run web -- --localhost --port 8082
```

For physical-device development use an explicitly selected LAN bind address and a device-reachable API URL. Browser camera, microphone and location generally require HTTPS outside loopback. See [consultation setup](online-consultation.md) for FFprobe and TURN.

## Existing database

The Workshop repair migration creates a separate table. Back up and verify the target database before applying it. At a CMD prompt in the backend directory:

```cmd
"C:\Program Files\PostgreSQL\18\bin\pg_dump.exe" -h localhost -p 5433 -U postgres -W -Fc -f "%LOCALAPPDATA%\motexa-before-workshop-repair.dump" motexa_db
"C:\Program Files\PostgreSQL\18\bin\pg_restore.exe" --file NUL "%LOCALAPPDATA%\motexa-before-workshop-repair.dump"
node_modules\.bin\prisma.cmd migrate status
```

Proceed only if both backup commands succeed and the expected Workshop repair migration is the sole pending migration. `prisma migrate deploy` applies **all** pending migrations. Use a fresh archive filename when repeating the procedure. After approval, run `node_modules\.bin\prisma.cmd migrate deploy`, run `node_modules\.bin\prisma.cmd generate` and restart the backend. Previously working booking actions remain available before migration.

## Future assisted diagnosis

The current AI entry remains informational. An eventual server-side provider adapter should accept an authorized vehicle snapshot, the customer's symptoms, and optional consented media references. Return a structured set of possible faults, confidence and supporting observations, severity, safety guidance, and available mechanic referrals. Validate the response on the server and retain the uncertainty in the UI. Keep suggested referrals separate from booking creation. Deployment needs a validated automotive dataset or provider, media retention rules, evaluation against known cases, and a human review path for high-severity advice.
