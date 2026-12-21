# MOTEXA Verify

MOTEXA Verify helps parts and towing administrators review new businesses. It uses a local text recognition model to read document images. Code compares the extracted details against the current application. An administrator makes the final decision on every real application.

## Using it

1. A customer opens **Work with MOTEXA**, selects a parts shop or tow company, uploads the requested documents and submits the application.
2. The app shows that the check is in progress. The applicant can leave the page. Their next update says the application is with the department.
3. The department administrator opens the submitted application and expands **MOTEXA Verify → Show checks**. For an existing pending application, select **Run document check**. The page refreshes every 15 seconds and supports pull to refresh.
4. Check the originals. The regular document acceptance, request changes, reject and final approval actions still apply. The reader cannot accept a document for a real account. A flag on its own never denies access.

## What the checks mean

| Evidence | Check |
| --- | --- |
| Commercial registration, both roles | Registration heading, declared business name in either language and expiry |
| Owner ID, both roles | ID heading, declared owner name and expiry |
| Parts trade licence | Licence heading, shop name and expiry |
| Parts storefront photo | Image can be decoded and has basic detail. Confirm the actual storefront visually. |
| Towing driver licence | Licence heading, registered owner name and expiry. Review any different driver manually. |
| Vehicle registration and insurance or operating licence | Document heading, plate and expiry for the corresponding truck |
| Truck photo | Image can be decoded and has basic detail. Confirm the actual truck visually. |

The existing submission checks cover phone format, map coordinates and business details. They do not independently validate the address. A positive text match cannot establish identity, issuer authenticity or ownership. A name difference can be a transliteration, a different driver, a layout problem or a recognition error. Inspect the originals before asking for changes.

**Possible corrections** include an expired date, a repeated file, an incomplete form or a hard-to-read image. **Manual review** covers PDFs, missing or ambiguous dates, mismatches, unfamiliar layouts, uncertainty, unavailable files and reader failures. Only clearly labelled expiry dates are used. Ambiguous dates need confirmation. **Matching details** means the compared text passed the rules. There is no percentage estimate of authenticity.

## Privacy and operation

- The backend runs Tesseract.js with English and Arabic language data packaged locally through npm. There is no cloud OCR request, API key or GPU requirement. Run the backend from its usual backend directory. Include `scripts/provider-ocr.cjs` when packaging the server.
- A database job is saved with each submission. One local reader per server processes up to 12 files per application, with a 45-second child-process deadline. Larger applications go to manual review. Startup and a periodic check recover unfinished work. Old results are hidden when the application changes. A pending result from a previous day can be checked again.
- The new table and audit entries contain outcome codes, upload fingerprints or references, versions and timestamps. Recognized text stays in memory. Existing document access controls remain in effect.
- The reader uses its OCR confidence only to choose when to defer. These thresholds have not been calibrated on a representative local document dataset. Test with properly authorized, independently labelled Arabic and English samples before reporting any accuracy score.

## Repeating the isolated demonstration

The backend integration test generates fictional images for both roles. Run `npm test -- tests/provider-verify.test.ts` from the backend with the prep API stopped. The existing project runner recreates the configured disposable test database from `motexa_prep`. Use a disposable test database and keep that database separate from development data.

The test submits two preselected fixtures and two ordinary test applications through the same HTTP entry point. The two preselected fixtures have reserved demo emails and server-side fingerprints fixed before submission. The test checks that the assigned shop and tow roles are granted, that the qualified truck is approved and that previous sessions are invalidated. The two ordinary applications must remain pending even if every text field matches.

Auto-approval requires the isolated local test environment, the exact preselected account and file set, the first submission, successful checks, an active eligible customer, no unfinished customer work and no intervening review. Only the test fixture helper creates the pins. There is no switch in the app or HTTP parameter for auto-approval. The demo does not use a government registry or certify genuine documents.
