# FastFIX

## MOTEXA web

From the project root, run:

```sh
npm --prefix mobile run build:web
npm --prefix backend run build
npm --prefix backend run start:web
```

The backend serves the Expo export alongside `/api` and uses the existing backend environment and database. The web client uses the address it was opened from. Native builds still use `EXPO_PUBLIC_API_URL`.

For phone access, serve MOTEXA over HTTPS with a certificate trusted by the phone. Set `MOTEXA_TLS_CERT_FILE` and `MOTEXA_TLS_KEY_FILE` to use Node's HTTPS listener, or terminate HTTPS at the server's reverse proxy. Set `MOTEXA_BIND_HOST` and `PORT` for that deployment. The microphone requires permission and a browser with MediaRecorder support.

Web dictation runs on the MOTEXA backend. Install `backend/scripts/requirements-speech.txt` into `backend/.private/speech-deps` with `python -m pip install --target backend/.private/speech-deps -r backend/scripts/requirements-speech.txt`, then place the files from `Systran/faster-whisper-base` in `backend/.private/whisper-base`. The defaults can be overridden with `MOTEXA_WHISPER_PYTHON` and `MOTEXA_WHISPER_MODEL_DIR`. The backend processes the recording in memory and returns editable text.
