# Online mechanic consultation

Customers invite up to five verified, available specialists from their existing garage workflow. Mechanics accept or decline in **Requests → Online consultations**. The customer selects a mechanic, which activates the private room and claims the existing cross-service assignment slot. Both parties can exchange messages, media and calls. The mechanic saves the report to close the consultation. Customers can review the mechanic and explicitly share the original problem, its attachments and the report when booking a recommended workshop or mobile service.

## Local startup

Use a dedicated test database for verification. The original local MOTEXA database requires separate approval before any migration. The Prisma migration `20261130160000_online_consultation` adds tables, relations, indexes and constraints. Existing migrations, including Workshop Visit preferences and Mobile Mechanic, must already be applied in order. Prisma deploys **every** pending migration on the target database.

In the backend directory, install dependencies, set the environment, generate the client and start the server.

```powershell
npm ci
$env:DATABASE_URL = 'postgresql://postgres@127.0.0.1:55439/motexa'
$env:JWT_SECRET = '<your-development-secret>'
$env:PORT = '5055'
$env:MOTEXA_FFPROBE_PATH = '<absolute path to ffprobe.exe>'
npx prisma migrate deploy
npx prisma generate
npm run build
npm start
```

The example assumes an existing **isolated** PostgreSQL instance. Use your configured PostgreSQL password if the isolated server requires one. For the app, run these commands in the mobile directory.

```powershell
npm ci
$env:EXPO_PUBLIC_API_URL = 'http://localhost:5055'
npx expo start --web
```

Expose the API through HTTPS for remote devices. Use an HTTPS app origin for browser capture outside localhost. For Android or iOS, point `EXPO_PUBLIC_API_URL` to an address reachable from the device and create a development build with the camera and microphone permissions in `app.json`. The consultation uses the existing WebView dependency. Run `npx expo run:android` with the Android SDK or `npx expo run:ios` on a machine with Xcode. Rebuild native binaries after the permission change.

## Calls and media

- Voice notes are recorded as 16-bit PCM WAV and validated on the server. PDF documents can be sent as private attachments. Set `MOTEXA_FFPROBE_PATH` to a maintained FFprobe executable for other audio and video formats. Photos are decoded, re-encoded and stripped of metadata using the existing image pipeline. Media sizes are capped at 5 MB per file, videos at 60 seconds and audio at 120 seconds.
- Configure `MOTEXA_STUN_URLS` with comma-separated STUN URLs if using a STUN service. For peers behind restrictive NATs, configure `MOTEXA_TURN_URLS` with comma-separated TURN/TURNS URLs and `MOTEXA_TURN_SECRET` with the matching coturn shared authentication secret. Only time-limited credentials are returned to authenticated participants. Use TLS and configure TURN relay ports in the deployment firewall. Without TURN, some networks cannot connect.
- A sandboxed browser iframe and the existing native WebView host the same WebRTC and recording engine. A speaker selector is shown when the browser exposes audio output selection. Native audio routing otherwise follows the OS. The app rings for incoming calls while the consultation inbox or conversation is open, with persisted notifications and missed-call history. Background ringing and mobile push are outside this integration.
- Messaging, invitations, presence and signaling use authenticated polling. The server relays SDP and ICE only to the two assigned participants. Audio and video travel through WebRTC and are never recorded by the server. Signaling payloads are removed when the call closes.

## API and updates

All paths are relative to `/api/consultations` and use the existing bearer session.

| Path | Methods and purpose |
| --- | --- |
| `/availability`, `/feed` | GET availability, occupancy and paginated history. PUT availability and optional profile photo. The feed includes unread counts. |
| `/`, `/:id`, `/:id/respond`, `/:id/select`, `/:id/close` | POST a request, respond, assign or close. GET consultation state and permitted detail. |
| `/media`, `/:id/media/:mediaId`, `/:id/messages`, `/:id/presence` | Stage and fetch private media, read or send paginated messages, and publish typing, presence and read/delivery receipts. |
| `/:id/calls`, `/:id/calls/config`, `/:id/calls/:callId/action`, `/:id/calls/:callId/signals` | Start and list calls, obtain ICE configuration, answer or end, and send or poll signaling. |
| `/:id/report`, `/:id/review` | Submit the required mechanic report and the customer's one permitted review. |
| `/handoff/:requestId`, `/handoff/:requestId/media/:mediaId` | Access the report and original problem media shared with a follow-up booking. |

Consultation events use the existing persistent notification system with the `CONSULTATION_` prefix. Live room updates include invitation decisions, assignments, message state, presence, typing, and call state. Calls exchange `OFFER`, `ANSWER`, `ICE` and `RESTART`.

## Two-account check

1. Sign in as a verified mechanic who offers online consultation and has passed the current assessment if one was assigned. Open **Requests → Online consultations** and enable availability. A third acting mechanic can verify that unselected invitations close.
2. Sign in as a customer in a separate browser profile or device. Choose a garage vehicle, describe the problem and invite specialists. Accept from the mechanic session, then select that mechanic from the customer session.
3. Exchange messages and attachments, record and play a clip, and verify presence and read receipts. Start an audio call and a video call from different accounts. Test both local and separate networks, denial of camera access, mute, camera, reconnect, end and missed-call history.
4. Submit the report from the mechanic session. Reopen it from customer history, review the mechanic and start the recommended follow-up. Check that the new service is sent only after the customer confirms the existing booking flow.

For the new HTTP integration suite, set `MOTEXA_ISOLATED_TEST=1` and use a loopback test database on port 55439. Run `node --test tests/consultation.test.mjs` from backend after building. For the headless client media test, run `node --test tests/consultation-peer.test.mjs` from mobile. Set `MOTEXA_CHROME_PATH` to a Chromium executable or install Playwright Chromium. This test uses camera and microphone fixtures only as input to real browser WebRTC.
