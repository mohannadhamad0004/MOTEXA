# MOTEXA AI runtimes

## Customer automotive assistant

The customer assistant defaults to `MOTEXA_INTELLIGENCE_MODE=rules`. In `selective` mode, local Ollama can clarify ambiguous observations and help select grounded evidence. Safety and diagnosis remain available through the rules when Ollama is unavailable. Use the [graduation demo](intelligence-graduation.md) to start a private database and an Expo Web build with synthetic accounts.

The files in `backend/models/ollama` and the [earlier Intelligence handoff](automotive-intelligence-local.md) document previous experiments. The demo keeps the optional E5 path disabled.

## Mechanic document verification

The verifier, twenty synthetic specimens, trained classifier head, pretrained image backbone, OCR data, dependency locks, and evaluation are in [mechanic-verification](mechanic-verification/README.md). The existing backend registration and professional review routes and the Mechanics Admin Documents tab use the verifier only in the academic configuration.

Use the standard backend and mobile project dependency setup and a separately configured local database for live application work. Credentials, database state, uploaded documents and local test output stay in private environment or ignored runtime directories.
