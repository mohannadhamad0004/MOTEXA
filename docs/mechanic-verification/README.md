# Academic mechanic document verification

## Mechanics Admin review assistant

On the isolated academic queue, open **Mechanics Admin → Applications → Academic license verification → Decision details**. The document panel shows an **AI review suggestion** for marked specimens, including consistent fields, registration checks, expiry checks, an unclear photo, or fields requiring manual review. The same suggestion appears in a submitted application's Documents tab. It is stored with the reviewed submission version. Existing professional, license-only, and queue decisions follow their existing rule path independently of this suggestion.

The training fixtures contain 72 fictional cards. The 48 training identities are separate from the 24 held-out identities. The six cases cover a matching certificate, a wrong ID digit, a different name, a different specialty, expiry, and an unreadable image. Each case covers the six mechanic specialties supported by the registration workflow across the complete dataset. The source image informs layout and photo contrast. Only summary contrast from the printed heading is used for generation. Sample images contain neither pixels from the reference, a portrait, nor personal data from the reference. They carry overt English and Arabic specimen labels.

Reproduce the matcher without network access from this directory with the existing Python/OCR runtime. Use an untracked output directory for the fixtures and run the candidate against the supplied held-out split before copying a new model to `evaluation/review-assistant.npz`.

```powershell
$python = 'runtime/.private/venv/Scripts/python.exe'
& $python generate_review_dataset.py --output runtime/.private/reviewer-fixtures --font C:/Windows/Fonts/arial.ttf
& $python train_review_assistant.py --dataset runtime/.private/reviewer-fixtures --deps runtime --quality-head evaluation/classifier.npz --output runtime/.private/reviewer-output
```

Pass `--reference` to the generator to use contrast derived from a private reference heading. The trained matcher and its recorded held-out results are saved in `evaluation/review-assistant.npz` and `evaluation/review-assistant-results.json`. An expired document can have matching registration details. Keep the expiry check independent of the learned matcher.

The optional `train_review_quality.py` experiment adds anonymized fixed text-label crops from the reference image to robustness training. It tests blur, compression, reduced resolution, glare and mixed degradation, and keeps all derivatives of the reference out of the independent held-out set. Its weights and metrics are experimental artifacts. The application continues to use its existing readability model and uses the new matcher only as reviewer guidance.

The dataset contains 20 fictional Palestinian vocational qualification card specimens, five in each scenario. Each card uses the reference's three-column structure and bilingual labels for name, specialty, qualification number, issue date, expiry date, governorate, date of birth, ID number, and card number. The portrait column contains a placeholder. All cards carry prominent bilingual specimen markings. The manifest stores fictional registration fields separately from the expected document contents.

The 12 training and 8 held-out images use disjoint fictional names and IDs. A linear ridge head trains on frozen [ImageNet SqueezeNet features](https://huggingface.co/onnxmodelzoo/squeezenet1.1-7). The image classifier predicts legibility. Tesseract reads fixed field regions in Arabic and English. The matching score awards 50 points for ID, 30 for name, and 20 for specialty. Arabic and English corroborate name and specialty when both registration values exist. A clear disagreement between language lanes goes to manual review. Expiry is a separate gate, so an expired card can score 100 and still be rejected.

The in-memory simulation approves a document match only when the pending application has a complete profile, complete reviewed documents, a recorded passed interview, and a submitted, reviewed, passed professional test for the current submission. It rejects a confidently mismatching or expired readable document and sends uncertain evidence to manual review. The operational approval path has no dependency on this simulation.

## Measured results

| Held-out measure | Correct | Accuracy |
| --- | ---: | ---: |
| Image legibility | 8/8 | 100% |
| OCR fields on the six readable cards | 71/72 | 98.6% |
| English OCR fields | 54/54 | 100% |
| Arabic OCR fields | 17/18 | 94.4% |
| End-to-end decisions | 7/8 | 87.5% |

Two matching cases were approved, three cases rejected, and three sent to manual review. One mismatching ID was transcribed correctly but had insufficient OCR confidence for automatic rejection. All 15 gate checks passed, including missing, failed, unsubmitted, unreviewed, and stale professional tests. This small held-out set measures performance on the same synthetic template and corruption process.

## Local runtime

The checkout includes the pretrained SqueezeNet backbone, the trained classifier head, and Arabic and English OCR data. Install the locked runtime from the repository root with Python 3.13 and Node.js.

```powershell
$scripts = 'docs/mechanic-verification'
$deps = "$scripts/runtime"
python -m venv "$deps/.private/venv"
$python = "$deps/.private/venv/Scripts/python.exe"
& $python -m pip install -r "$scripts/requirements.txt"
npm.cmd ci --prefix $deps --ignore-scripts --no-audit --no-fund
```

On macOS or Linux, use `python3.13`, the virtual environment's `bin/python`, and `npm`. Model and language asset provenance is recorded in [THIRD_PARTY.md](runtime/THIRD_PARTY.md).

Smoke-test the shipped head and OCR with one fictional registration. This runs offline without training or database access.

```powershell
$sample = (Get-Content "$scripts/dataset/manifest.json" -Raw -Encoding utf8 | ConvertFrom-Json)[16]
$sample.registration | ConvertTo-Json | Set-Content -Encoding utf8 "$deps/.private/registration.json"
& $python "$scripts/verify.py" check --image "$scripts/dataset/$($sample.file)" --registration "$deps/.private/registration.json" --head "$scripts/evaluation/classifier.npz" --deps $deps --as-of 2026-12-08
```

### Reproduce the saved evaluation offline

The Windows Python 3.13 wheelhouse and npm cache live under the ignored `runtime/.private` directory. Populate them once on each platform before disconnecting:

```powershell
& $python -m pip download --only-binary=:all: --dest "$deps/.private/wheels" -r "$scripts/requirements.txt"
npm.cmd ci --prefix $deps --cache "$deps/.private/npm-cache" --ignore-scripts --no-audit --no-fund
```

Later, install into a clean virtual environment with pip's `--no-index --find-links "$deps/.private/wheels"` and use npm's `--offline` with the same cache. From the repository root, evaluate the trained head with the repository's bundled model and OCR files:

```powershell
& $python "$scripts/verify.py" evaluate --dataset "$scripts/dataset" --deps $deps --output "$deps/.private/replay" --head "$scripts/evaluation/classifier.npz"
```

From `backend`, run `node --import tsx --test tests/mechanic-academic-offline.test.mjs` to exercise real OCR and approval, rejection, and re-upload with in-memory application records. The test uses only the repository dependencies.

The generator and evaluation commands remain available via `generate.py --help` and `verify.py evaluate --help`. Generating specimens requires an Arabic-capable font.

Set `EXPO_PUBLIC_MOTEXA_ACADEMIC_VERIFICATION=1` in the simulation build to show the read-only **Document verification simulation** panel in Mechanic Admin → Applications. The panel displays the generated held-out report and field evidence for the fictional records.

## Registration workflow in the academic environment

Use a separate schema-ready PostgreSQL database named `motexa_academic` on loopback. Set the academic database URL and a test-only JWT secret in the backend environment. Enable the academic verifier after preparing the dependencies above.

```powershell
$env:MOTEXA_ACADEMIC_VERIFICATION = '1'
```

The backend checks the flag, non-production environment, loopback database name, and fictional registration. It uses the repository's `runtime` directory and `backend/.private/academic-mechanic-documents` by default. Optional overrides are `MOTEXA_ACADEMIC_PYTHON`, `MOTEXA_ACADEMIC_OCR_DEPS` relative to this directory, and `MECHANIC_DOCUMENT_DIR` relative to the backend. Absolute overrides remain supported.

Register through the existing mechanic signup using the manifest name and a reserved fixture address such as `sample-17@motexa-academic.invalid`. The simulation assigns its fictional ID at registration. For sample 17 choose **Petrol engines**, upload sample 17 as the vocational certificate, and provide the existing identity and any applicable workshop proof. Select a service mode and submit. The live academic workflow uses the current Palestine date for expiry.

The certificate score, field evidence, reason, and decision are stored by submission version in the existing audit log and shown in the submitted application's **Documents** tab in Mechanic Admin. Standard application states and notifications carry the outcome. Existing manual document reviews, the current submitted and reviewed professional test, and a recorded passed interview remain required for automatic approval. An unreadable or unsupported certificate requests a clear template PNG or JPEG. An uncertain result or verifier failure goes to manual review. The simulation processes only the vocational certificate automatically.

The integration test invokes the real Express routes directly. From `backend`, set `MOTEXA_ACADEMIC_INTEGRATION=1`, `MOTEXA_ACADEMIC_OCR_DEPS=runtime`, and `MECHANIC_DOCUMENT_DIR=.private/academic-integration-uploads`, then run `node --import tsx --test tests/mechanic-academic-verification.test.mjs` against a disposable academic database.

The [live browser runner](live-check.mjs), [optional fixture seed](seed-live-fixtures.mjs), and [recorded outcomes](evaluation/live/results.json) are also saved here. Use a disposable academic API at `127.0.0.1:55185`, Expo web at `localhost:58143`, a Mechanics Admin and car owner under `@motexa-academic.invalid`, two approved exam questions, and unused mechanic fixture emails. From the repository root, set `MOTEXA_ACADEMIC_LIVE_TEST=1` and a consistent test-only `MOTEXA_ACADEMIC_TEST_PASSWORD`. Run `node docs/mechanic-verification/live-check.mjs <stage>` for `prepare`, `browser-before`, `finish`, and `browser-after` in order. Each stage accepts a JSON array on stdin containing the admin and owner's `email` and `password`. Browser checks require the mobile project's Playwright dependency and Edge on Windows or Playwright Chromium on other platforms. The optional seed accepts the same array with addresses `mechanics-admin@motexa-academic.invalid` and `car-owner@motexa-academic.invalid`. Set the academic backend variables first and run `node --import tsx ../docs/mechanic-verification/seed-live-fixtures.mjs seed` from `backend` against the dedicated local test instance on port 55482.

### Optional bulk license-only review

Set `MOTEXA_ACADEMIC_BULK_APPROVAL=1` alongside `MOTEXA_ACADEMIC_VERIFICATION=1` on the isolated academic backend. In **Mechanics Admin → Applications → AI Bulk Approval**, select up to four pending fictional applications and confirm. The panel shows each matching percentage, decision, and reason. A current matched license grants service access, confirmed conflicts or expiry are rejected, and unclear or unreadable evidence requests another upload. Temporary OCR failures leave applications pending. The existing manual Decisions screen retains its normal professional gates.

### Durable academic license queue

Run this feature on a disposable PostgreSQL database named `motexa_academic` on loopback. The API requires a non-production runtime and both flags below. Use isolated document storage, a test JWT secret, and the bundled synthetic cards. Initialize the standard schema and the academic queue tables in that database before starting the API. A fresh Prisma schema push creates the queue tables. For an existing disposable database, apply only [the queue migration](../../backend/prisma/migrations/20261212193000_academic_verification_queue/migration.sql) once.

```powershell
$env:DATABASE_URL = 'postgresql://motexa_test@127.0.0.1:55491/motexa_academic'
$env:MOTEXA_ACADEMIC_VERIFICATION = '1'
$env:MOTEXA_ACADEMIC_QUEUE = '1'
$env:MECHANIC_DOCUMENT_DIR = 'C:\motexa-academic-test\uploads'
```

1. Start the isolated backend and set `EXPO_PUBLIC_API_URL` to its URL in the Expo process.
2. Register a synthetic mechanic using an unused `@motexa-academic.invalid` address. The app reveals the synthetic registration ID field in this environment. Enter the name and AX-prefixed ID from the [fixture manifest](dataset/manifest.json). Sample 17 and the **Petrol engines** specialization give a complete matching case. Upload the marked card as the certificate and finish the standard application form and required uploads.
3. Sign in as an administrator with `MANAGE_MECHANICS`. In **Applications → Academic license verification**, select the pending application, press **Verify with AI**, and confirm.
4. Open **Decision details** to see the verdict, field comparisons, qualification number, and dates. Reopen Applications to see persisted progress. Sign in as the mechanic again to check the application status and in-app notification.

The worker processes one OCR job concurrently across API processes and handles up to four items per polling cycle. PostgreSQL stores up to 100 pending items and rejects duplicate submission versions. An expired lease can be recovered by another worker. The worker records the OCR recommendation and marks the queue item complete. The administrator reviews the original document, then records Accept, Reject, Request Completion or Manual Review. The resulting application state, notification, review evidence and queue result are saved in one transaction. A changed submission invalidates the recommendation.

The queue uses offline Arabic and English Tesseract. It reads the uploaded image, recognizes supported vocational license headings and extracts available fields. Specimen marks identify demo images for people. They do not contribute to matching or establish authenticity. See [the local interactive demo](LICENSE-DEMO.md) for a separate database and eight ready-to-scan accounts.

To run the opted-in API integration test after compiling the backend, use the dedicated test database on port 55491.

```powershell
$env:MOTEXA_ACADEMIC_QUEUE_INTEGRATION = '1'
node --test tests/mechanic-onboarding.test.mjs tests/academic-verification-queue.test.mjs
```

## Supervised image-to-registration matching experiment

The matcher learns from OCR features paired with fictional registration records. Each card supplies exact matches and hard negatives such as a one-digit ID change, a one-letter name change, or a different specialty. The train and test splits keep every version of a card together. Tests include Arabic-only, English-only, and bilingual registration names. Readability and the academic specimen mark gate every prediction. The matcher can return match, mismatch, or review.

From this directory, use the existing Python and offline OCR runtime.

```powershell
& runtime/.private/venv/Scripts/python.exe train_license_matcher.py train --dataset dataset --deps runtime --quality-head evaluation/classifier.npz --output runtime/.private/license-matcher
```

To check a separate marked academic specimen, pass its image and a JSON file with a fictional AX-prefixed ID, name, and specialty. Use `name_ar` and `specialty_ar` for Arabic values or the corresponding English fields. The command reports the learned match beside the current rules, including the expiry result.

```powershell
& runtime/.private/venv/Scripts/python.exe train_license_matcher.py check --image dataset/sample-17.jpg --registration runtime/.private/registration.json --model runtime/.private/license-matcher/license-matcher.npz --deps runtime --quality-head evaluation/classifier.npz
```

The experiment leaves the approval workflow and its operational model files in place. A text match on a synthetic card does not establish document authenticity or professional eligibility.
