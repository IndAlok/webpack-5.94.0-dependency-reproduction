# Evidence and its limits

| Question | Result | Inspect |
| --- | --- | --- |
| Do the implementations count the same assignments? | On 10 December 2026, the reference and corrected implementations agreed at 13 cutoffs with zero registry fetches by the reference run. A separate acyclic implementation reproduced all 13 on the same frozen records and SemVer library. | [Validation record](../evidence/validation-2026-12-10.json), [checkpoint factors](../evidence/checkpoints.json), [second implementation](../scripts/independent-check.cjs) |
| Does the recurrence work on small cases? | 22 unit tests passed, including explicit enumeration of small occurrence and flat graphs. A regression covers ancestor-dependent memoization. | [Tests](../test/model.test.js) |
| Do alternative rules reproduce the saved results? | The 10 December reference rerun matched 64 of 64 outputs across eight cutoffs. The public reproduction checks all 64; eight are traversal-order heuristics, not graph-equivalence counts. | [Sensitivity series](../evidence/sensitivity-series.json), [interpretation](limitations.md) |
| Where does the rounded match begin and end? | 36 release instants for 77 package names; one interval. Exact integer comparisons at both endpoints and one millisecond before each. | [Before/after event rows](../evidence/release-events.json), [dated counts](../evidence/series.json) |
| Do selected current npm records agree? | On 10 December 2026: 13 of 13 selected version timestamps and regular requirement maps agreed. This is a sample, not verification of every registry entry. | [Request dates, digests and rows](../evidence/observations/2026-12-10-npm.json) |
| Do two data providers agree? | On 10 December: the 74 reference-package version sets agreed through the August cutoff. All 9,019 compared timestamps agreed to the second; **10** matched to the millisecond. For a separate September cutoff, regular, peer and optional maps agreed for 2,676 versions across 77 names. | [Request-level records](../evidence/observations/2026-12-10-depsdev.json), [8–10 December comparison](../evidence/observations/depsdev-history.json) |
| What historical coverage is available? | Four BigQuery exports (19 Aug, 29 Aug, 2 Sep, 9 Sep): 36,418 version rows in aggregate for 77 package names. Membership and whole-second times match after one adjustment. Three resolved graphs agree on all 23 root requirements. | [SQL and fingerprints](../evidence/historical/), [offline comparison](../evidence/historical/verified.json), [verifier](../src/verify-bigquery.js) |

The 2 September export contains picocolors 1.1.0 although npm dates its publication about 2 h 45 min after the export label. Comparing by that label alone would put one row on the wrong side; the exported membership and publication cutoff are different predicates. The historical version table does not supply complete 2024 transitive manifests. The observed full-requirements partitions begin in January 2026. Counts using export membership still use the frozen npm requirement maps.

The [evidence checksum manifest](../evidence/SHA256SUMS) identifies the exact saved tables, observations and query text.

To recalculate the dated npm and deps.dev summaries from the stored request records, run `node scripts/verify-observations.js`.

The BigQuery query outputs were captured on 8 December and compared **offline**, including the 10 December verification. No new BigQuery job was needed for that verification. The live npm and deps.dev checks are dated observations, not evidence of what either provider had ingested in 2024.

The [reproduction guide](reproduce.md) shows how to regenerate the computational checks and, separately, how to request fresh API comparisons. The preserved 10 December full-source replay checked 283 source files; the public quick start verifies the curated scientific inputs, not the larger source collection.
