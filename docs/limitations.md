# What changes the answer?

| Rule, 31 August 2024 at 23:59:59 UTC | Approximate assignments | Interpretation |
| --- | ---: | --- |
| Independent occurrences, regular requirements | 3.73 × 10⁴² | Baseline. |
| Widen ranges to include prereleases | 7.77 × 10⁴² | More candidates become eligible. |
| Count peer requirements as independent children | 1.41 × 10⁵⁰ | An artificial rule, not npm's peer-placement algorithm. |
| Count each (name, range) only on its first visit | 4.82 × 10²⁸ | An order-dependent traversal heuristic, not an equivalence-class count. |
| Exactly one version per package name | 0 | Two required ranges for estraverse conflict. |

Development dependencies answer another question. At 06:03 UTC on 6 September, including just the first alphabetical webpack development entry, `@babel/core@^7.24.7`, contributes a factor of about 6.99 × 10¹¹⁰. That is **one** of 78 requirements, not an estimate for all 78. [Exact values](../evidence/sensitivity.json) · [Repeat the comparisons](../src/sensitivity.js).

Baseline trees ignore optional, peer, bundled and development dependency handling, platform and engine restrictions, resolver defaults, lockfiles, hoisting and placement. Even two trees that differ under this definition might yield the same physical layout. The earliest and latest times in the matching band apply only to the frozen inputs and rounding rule.

A current npm or deps.dev response does not identify when the service first saw a release or establish a complete historical manifest. Versions that were unpublished or whose manifests were altered before collection may be missing. Historical BigQuery exports help check membership and root requirements, but do not supply all historical requirements. An exact recreation of the authors' procedure would require their graph-identity rule, resolver algorithm, snapshot and cutoff.
