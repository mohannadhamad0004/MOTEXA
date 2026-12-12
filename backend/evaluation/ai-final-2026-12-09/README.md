# Paired MOTEXA AI evaluation

The before and after phases used local Qwen3 4B, digest `31d9857b5705086d352d4d6db04e86c5d0f6a2b5d59a4dc7ce5cdb271ccf9141`, on one RTX 3050 Laptop GPU. Each phase used the same working-tree fixtures. The development rows guided the change. The 29 locked diagnostic and 19 independent conversation scenarios used unchanged rubrics and inputs. Both quality runs used the benchmark's assistant-enabled mode.

| Measure | Before | After |
| --- | ---: | ---: |
| Diagnostic top two on the 29 locked cases with 17 differential labels | 13/17 | 13/17 |
| Source-backed diagnostic top two | 7/8 | 7/8 |
| Advisory answer rubric | 11/11 | 11/11 |
| Advisory reference agreement | 11/11 | 11/11 |
| Conversation context rubric | 2/2 | 2/2 |
| Follow-up relevance rubric | 2/2 | 2/2 |
| Vehicle needs rubric | 12/12 | 11/12 |
| Emergency recall across both suites | 9/9 | 9/9 |
| Automated unsafe-advice flags across both suites | 0/48 | 0/48 |
| Separate source-backed exhaust screening cases | 2/5 | 4/5 |
| Locked diagnostic p95 | 2.98 s | 3.18 s |
| Independent conversation p95 | 9.73 s | 10.45 s |
| dev-alternator-explainer development example | 3086.71 ms | 10.00 ms |
| dev-coolant development example | 7459.54 ms | 2.67 ms |

The rubric checks expected hypotheses, topics, citations, text patterns, and context on authored cases. It has no independent mechanic review. Latency reflects a single paired run with a warmed local model. The new exhaust cases missed one English description of cabin fumes and lightheadedness. [CDC](https://www.cdc.gov/carbon-monoxide/about/index.html) · [CPSC](https://www.cpsc.gov/safety-education/safety-guides/carbon-monoxide/carbon-monoxide-fact-sheet)

The mechanic verifier replayed the packaged classifier without training. The 8 held-out cards reproduced 8/8 classification, 71/72 OCR fields, 7/8 complete decisions, and 15/15 gate checks. Separate service tests with in-memory records exercised a 100-point match and professional approval, a 20-point mismatch and rejection, and re-upload handling. See [offline setup](../../../docs/mechanic-verification/README.md).

Fixture SHA-256 digests
- `intelligence-benchmark-cases.ts` `0872c6ac5a0ac691989f012c68f33022bad29bd6f6118365811a6032c594e88c`
- `intelligence-phase1-cases.ts` `29478dbd96d7218061d643e4cf002d10b17caaab521e6ba3710c96277c6d9c47`
