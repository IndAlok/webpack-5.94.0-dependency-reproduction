# Inputs and provenance

The frozen input is **not** a copy of the authors' database or an npm snapshot captured in 2024. It is a later collection of package-version metadata. The model reconstructs eligibility by comparing each recorded npm publication time with a historical cutoff. It cannot recover versions missing from that collection.

## The frozen files

| File | Contents and purpose |
| --- | --- |
| [Compact package records](../data/compact/) | 214 JSON files, one per package name. Across 24,733 versions, every record includes a publication time and regular, peer and optional dependency metadata; bundled metadata is present for 22,132. The occurrence counter reads only regular requirements by default. No package tarballs or package source code are needed. |
| [Root manifest excerpt](../data/webpack-5.94.0.json) | Name, version and applicable dependency maps from the registry record. Contact data, scripts and unrelated manifest fields are omitted; this is **not** a byte-for-byte copy of the full registry response. |
| [Hash manifest](../data/SHA256SUMS) | SHA-256 of each of the 214 original compact files, plus a separate hash for the root excerpt. Hashes identify these bytes; they do not certify historic completeness. |
| [Reference closure](../evidence/reference-closure.json) | A fixed list of 74 package/version pairs from one reference resolution, used to select package names for the deps.dev version-list check. It is not the union over all occurrence assignments. |

The unabridged captured root manifest had SHA-256 `31ea47d502e958f25dd7ad1dd80736460f3865919f768b69344fcce70533a314`. The published excerpt selects the name, version and dependency-map fields that were present; absent maps are not fabricated.

The [registry manifest](https://registry.npmjs.org/webpack/5.94.0) and recorded Figure 3 comparison give the same 23 regular root requirements. The root declares 78 development entries and no peer or optional dependency maps. Publication timestamps in the compact records are quoted in UTC.

## External sources

- Josie Anugerah and Eve Martin-Jones, [“The Surprise of Multiple Dependency Graphs,” ACM Queue](https://doi.org/10.1145/3723000). The printed result and Figure 3 were recorded in the 8 December 2026 reader check. Access to the publisher on 10 December returned HTTP 403; no new page inspection is claimed. The figure in this repository is drawn from the computed event series.
- [npm registry](https://registry.npmjs.org/webpack) for the selected versions and manifests. [node-semver](https://github.com/npm/node-semver/tree/v7.6.3) supplies range semantics. The lockfile pins its version and integrity digest.
- Google Open Source Insights [deps.dev API](https://docs.deps.dev/api/v3/) for a present-day comparison. See the [dated request records](../evidence/observations/). Comparison outputs are derived observations, not a mirror of package contents.
- Google Open Source Insights [BigQuery exports](https://docs.deps.dev/bigquery/v1/) for historical version membership and direct resolved-graph requirements. The repository contains scoped queries, fingerprints and aggregated comparisons, not the underlying raw historical tables. Where the service supplies Google-generated resolved graph data, its documented [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) terms apply; that does not relicense the upstream metadata, article or this project's software.

The public snapshot contains no package-manager installation layout. It is enough to run the recurrence, tests, aggregate historical comparison and exact release scan without a private service, external archive or database login.
