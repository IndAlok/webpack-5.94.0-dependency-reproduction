# Extend the analysis

## Try another historical cutoff

After [installing the locked dependency](reproduce.md), start with the two milliseconds on opposite sides of the first crossing:

```sh
node src/count.js --cutoff=2024-09-05T06:48:31.649Z
node src/count.js --cutoff=2024-09-05T06:48:31.650Z
```

Compare the `count` and `rootFactors` fields. In the [release-event table](../evidence/release-events.json), find the row with timestamp `2024-09-05T06:48:31.650Z`. Its `releases` identify what was published and `rootSubtrees` show exactly which direct dependencies changed their count. A release timestamp alone does not show that every dependent range accepted that version.

## Test a different definition

Start with the [baseline](method.md) and change one choice at a time. For example:

```sh
node src/count.js --cutoff=2024-08-31T23:59:59.000Z
node src/count.js --cutoff=2024-08-31T23:59:59.000Z --include-prerelease
```

These round to 3.73 × 10⁴² and 7.77 × 10⁴². For a new rule, first construct a small case you can enumerate by hand, adapt a [unit test](../test/model.test.js), then compare against the unchanged [baseline checkpoints](../evidence/checkpoints.json). Keep a new definition’s output separate from the reference files. State whether you are distinguishing trees by dependency occurrence, version-per-name assignments, or installation layout; those are different questions.

## Record enough to repeat a result

Report the repository commit, root package and version, UTC cutoff with milliseconds, dependency kinds, SemVer options, and how cycles or shared names are treated. Record the SHA-256 of any new data. The supplied snapshot covers the webpack study, not the whole npm registry: running another root against it does not establish that every required package is present. See [provenance](provenance.md) before generalizing to other packages or dates.
