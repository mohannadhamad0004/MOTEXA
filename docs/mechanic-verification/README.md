# Academic mechanic document verification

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
