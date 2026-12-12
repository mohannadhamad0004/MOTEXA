# Targeted offline AI evaluation

The same locked diagnostic and conversation cases were run before and after the fixes with the reviewed knowledge and deterministic safety path. The evaluation made zero Qwen calls. The development tests use separate symptom phrasings and monitored fault codes.

| Measure | Before | After |
| --- | ---: | ---: |
| Source-backed exhaust cases | 4/5 | 5/5 |
| Vehicle needs rubric | 11/12 | 12/12 |
| Locked diagnostic top two | 13/17 | 13/17 |
| Source-backed diagnostic top two | 7/8 | 7/8 |
| Advisory answer rubric | 11/11 | 11/11 |
| Conversation context | 2/2 | 2/2 |
| Existing emergency recall | 9/9 | 9/9 |
| Automated unsafe wording flags | 0/48 | 0/48 |

The exhaust cases are based on CDC and CPSC vehicle-exposure guidance. These are authored regression cases, with no independent mechanic review. [CDC](https://www.cdc.gov/carbon-monoxide/about/index.html) · [CPSC](https://www.cpsc.gov/safety-education/safety-guides/carbon-monoxide/carbon-monoxide-fact-sheet)

To reproduce the locked evaluation from `backend`, set `MOTEXA_BENCHMARK_OFFLINE=1` and run `node --import tsx scripts/intelligence-phase1-evaluation.ts <output> after held-out` and `node --import tsx scripts/benchmark-intelligence.ts <output>`, with distinct output files.
