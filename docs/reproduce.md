# Reproduce the calculation

## Environment

Use Node.js 20+ and npm. The recorded verification used Node.js 26.14.0 and npm 11.21.3 on Debian 13 (x86-64). The only package dependency is semver 7.6.3. The optional chart renderer uses Python 3.11+ with no third-party modules.

## Clean checkout

Run these commands in the repository root. Only the first command needs network access unless the npm package is already cached.

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm test
npm run reproduce
```

Expected: 22 passing tests; 214 compact records and one root excerpt pass SHA-256 verification; all 13 checkpoint counts and 23-factor products match; each strict-flat count is zero. The runner compares 22 daily counts, 50 hourly/model combinations, all 36 release events, both rounding endpoints, 64 sensitivity outcomes and the four historical exports. It ends with `REPRODUCTION PASSED`; an assertion or missing input exits nonzero. No output files are overwritten.

## Inspect the result

```sh
node src/count.js --cutoff=2024-09-06T06:03:00.000Z --flat
node src/sensitivity.js
node scripts/independent-check.cjs
node src/verify-bigquery.js
node scripts/verify-observations.js
```

At 06:03 the first command returns `count: "6204303733826120101455030148929476760698880"` and `flat: "0"`. Counts are decimal strings: read them as integers, not binary floating-point numbers.

To save diagnostics in a fresh temporary directory:

```sh
out=$(mktemp -d)
node src/release-deltas.js > "$out/events.json"
python3 scripts/plot.py "$out/events.json" > "$out/cutoff.svg"
```

The scanner defaults to 22 August–10 September 2024. Its JSON includes every release timestamp, count before and at the event, changed root factors, and the matching interval. The plotted values are scaled for readability; band decisions use exact integers, never chart coordinates.

## Optional live metadata checks

```sh
out=$(mktemp -d)
node src/registry-check.js > "$out/npm.json"
node src/depsdev-compare.js "$out/depsdev.json"
```

These commands contact the public npm registry and deps.dev. The second makes 74 version-list and 2,676 requirements requests for this frozen scope; allow time and honor provider limits. Inspect per-request results for failures, not just the command's exit code. The stored [evidence](evidence.md) stays unchanged. To repeat only the historical verification, use `node src/verify-bigquery.js`; it compares saved aggregate fingerprints offline and does not submit a BigQuery job.
