# MOTEXA AI runtimes

## Customer automotive assistant

The existing customer workspace opens the assistant through the Intelligence API in `backend/src/routes/intelligence.routes.ts`. The diagnostic engine, bilingual knowledge base, retrieval, safety rules, Ollama provider and deterministic fallback are in `backend/src/intelligence`. Benchmark cases and runners are in `backend/scripts`, stored results are in `backend/evaluation`, and tests are in `backend/tests/intelligence*.test.ts`.

The repository's Ollama store at `backend/models/ollama` contains `qwen3:4b` for the assistant and `qwen2.5:7b` for the existing comparison benchmark. The saved manifests pin the model layers, metadata and licenses. Check the local copy from the repository root with `node backend/scripts/check-intelligence-models.mjs`.

With Ollama installed, set its model directory before starting Ollama for local development:

```powershell
$env:OLLAMA_MODELS = (Resolve-Path backend/models/ollama).Path
ollama serve
```

The backend defaults to `qwen3:4b` at `http://127.0.0.1:11434`. `MOTEXA_OLLAMA_URL` and `MOTEXA_OLLAMA_MODEL` remain optional overrides. The bundled knowledge fallback remains available when inference is unavailable.

Large model blobs are kept in the local checkout and intentionally Git-ignored. A fresh team clone can populate the same repository-local model directory from Ollama using `ollama pull qwen3:4b` and, for the comparison benchmark, `ollama pull qwen2.5:7b`. Run the model check to confirm the downloaded versions match the saved manifests. If a registry tag has changed, use the saved blobs from this checkout to reproduce the recorded run.

## Mechanic document verification

The verifier, twenty synthetic specimens, trained classifier head, pretrained image backbone, OCR data, dependency locks, and evaluation are in [mechanic-verification](mechanic-verification/README.md). The existing backend registration and professional review routes and the Mechanics Admin Documents tab use the verifier only in the academic configuration.

Use the standard backend and mobile project dependency setup and a separately configured local database for live application work. Credentials, database state, uploaded documents and local test output stay in private environment or ignored runtime directories.
