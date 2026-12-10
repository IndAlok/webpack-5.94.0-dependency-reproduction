# How many dependency trees can webpack 5.94.0 have?

[Read the illustrated study (PDF)](webpack-dependency-count.pdf) · [Download editable figures and tables (PowerPoint)](webpack-dependency-count.pptx)

The 35 pages follow one question: how can a fixed version of webpack permit about 6.2 × 10⁴² dependency trees? The answer depends on what distinguishes two trees and which releases are eligible at a given time.

| Pages | Topic | Underlying evidence |
| --- | --- | --- |
| 1–4 | The published estimate and the independent numerical match | [Original article](https://doi.org/10.1145/3723000), [exact checkpoints](../evidence/checkpoints.json) |
| 5–15 | Version ranges, independent choices, and why two shared-name requirements conflict | [Counting rules and worked examples](../docs/method.md) |
| 16–20 | The release events at the edges of the rounding window | [Event-by-event counts](../evidence/release-events.json) |
| 21–26 | Alternative definitions and checks against current and historical records | [Sensitivity](../docs/limitations.md), [evidence index](../docs/evidence.md) |
| 27–30 | Repeating the calculation and interpreting the result | [Reproduction guide](../docs/reproduce.md) |
| 31–35 | Exact integers, boundary comparisons, root requirements, and source map | [Frozen root manifest](../data/webpack-5.94.0.json), [provenance](../docs/provenance.md) |

The PDF and PowerPoint contain the same 30 main pages and five appendices. [SHA-256 checksums](SHA256SUMS) identify both files.
