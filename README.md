# Counting webpack’s possible dependency trees

Josie Anugerah and Eve Martin-Jones report that webpack 5.94.0 has about **6.2 × 10⁴²** possible dependency graphs in [“The Surprise of Multiple Dependency Graphs” (*ACM Queue*, 2025)](https://doi.org/10.1145/3723000). What definition of “different” could produce so many graphs?

This independent reproduction obtains **6.2 × 10⁴² to two significant figures** by allowing each occurrence of a regular dependency to choose a version independently. With the included data, the count rounds to that value for **24 hours and 7.617 seconds**: from **5 September 2024 at 06:48:31.650 UTC** (inclusive) to **6 September at 06:48:39.267 UTC** (exclusive). This recovers the printed number, **not** the article’s exact algorithm, snapshot or cutoff.

[Read the illustrated study (PDF)](presentation/webpack-dependency-count.pdf) · [Editable PowerPoint](presentation/webpack-dependency-count.pptx) · [Page-by-page source map](presentation/README.md)

## What counts as one possibility?

If two packages both depend on the same library, one may select version 4 while the other selects version 5, provided each satisfies its own declared range. Two trees differ whenever at least one such choice differs. A release is eligible only if npm records it as published by the chosen cutoff. The result is a count of **version assignments**, not of distinct lockfiles or physical installations. Requiring just one version per package name gives **zero** at every checked cutoff: two requirements on `estraverse` are incompatible. The [method](docs/method.md) works through a seven-assignment example and the real `estraverse` conflict.

| Inclusive publication cutoff (UTC) | Assignments, rounded |
| --- | ---: |
| 31 Aug 2024, 23:59:59 | 3.73 × 10⁴² |
| 5 Sep 2024, 23:59:59 | 6.18 × 10⁴² |
| 6 Sep 2024, 06:03:00 | 6.20 × 10⁴² |

![Step charts of the count by cutoff, with an expanded view of the one-day rounding interval](figures/cutoff-sensitivity.svg)

Two successive releases of `caniuse-lite` move the count into and out of the rounding interval. Inspect the [counts before and after each release](evidence/release-events.json) or the [13 checkpoints and their 23 root factors](evidence/checkpoints.json).

## Reproduce it

From a checkout of this repository, with **Node.js 20 or newer** and npm:

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm test
npm run reproduce
```

The first command installs the one locked dependency, `semver@7.6.3`. The tests and reproduction run offline using the [frozen metadata](data/SHA256SUMS). Expect **22 passing tests** and a final line of `REPRODUCTION PASSED`. For a single result:

```sh
node src/count.js --cutoff=2024-09-06T06:03:00.000Z --flat
```

The JSON reports `count: "6204303733826120101455030148929476760698880"` and `flat: "0"`. Counts are strings to preserve every digit.

## Follow the evidence

- **Learn the model:** [count a small example by hand](docs/method.md), then [compare alternative definitions](docs/limitations.md).
- **Verify the findings:** [run the checks, regenerate the chart, or repeat a provider comparison](docs/reproduce.md). The [evidence index](docs/evidence.md) separates numerical agreement from evidence for the historical inputs.
- **Inspect the data:** [provenance and dates](docs/provenance.md) document the npm records, present-day deps.dev checks, and partial historical BigQuery coverage.
- **Build on the analysis:** [change a cutoff or counting rule without losing the baseline](docs/extensions.md).

## Cite the study and the source separately

For **this reproduction**, cite IndAlok, *Counting webpack’s possible dependency trees* (2026), the [repository](https://github.com/IndAlok/webpack-5.94.0-dependency-reproduction), and the commit you used (`git rev-parse HEAD`). [Machine-readable citation](CITATION.cff).

For **the original claim**, cite Josie Anugerah and Eve Martin-Jones, [“The Surprise of Multiple Dependency Graphs”](https://doi.org/10.1145/3723000), *ACM Queue* 23(1), 64–84 (2025). The article’s DOI identifies the article, not this reproduction.

No project software license is specified. The article, third-party packages and source data retain their respective terms; see [provenance](docs/provenance.md).
