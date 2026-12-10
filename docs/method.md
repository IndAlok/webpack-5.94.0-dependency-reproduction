# What the model counts

Pin the root to `webpack@5.94.0`. A dependency occurrence is a position in the tree of explanations for that root: if two parents both depend on a package, their two occurrences can select different versions. Two assignments differ if the chosen version differs at any occurrence. An edge removed or introduced by choosing a different manifest is part of that difference. We do not collapse trees that happen to install the same package versions after deduplication.

## Which versions are eligible?

A candidate satisfies the parent's range under [node-semver 7.6.3](https://github.com/npm/node-semver/tree/v7.6.3), and its frozen npm publication time is **at or before** the UTC cutoff. The pinned root must itself have been published. Default SemVer rules govern prereleases; the baseline does not opt into the wider prerelease candidate set. Only the regular dependency map expands. A matching version with no recorded time, a missing package or an unsupported reached dependency specification causes an error rather than silent omission.

## Why sums and products?

Fix a parent version. Its children can choose independently, so their counts multiply. Choices for two different parent versions cannot describe the same assignment, so the products add:

```text
C(package, range | active ancestors, cutoff)
  = sum over eligible versions:
      product over regular child requirements:
        1 if the child name is already on the active path,
        otherwise C(child, child range | updated ancestors, cutoff).
```

A leaf contributes one (the empty product); a requirement with no eligible versions contributes zero. The root is pinned, so no sum is needed there: multiply its 23 direct factors.

**Count seven by hand.** Suppose version A has no children. Version B has one child with choices X1/X2 and another with choices Y1/Y2/Y3. The possibilities are A alone, or B with one of (X1,Y1), (X1,Y2), (X1,Y3), (X2,Y1), (X2,Y2), (X2,Y3). The count is 1 + 2 × 3 = 7.

## Cycles and cached answers

A child whose **name** already appears on the active path contributes one without checking the closing range. This is a convention for terminating trees, not npm's installation algorithm. It never triggered in the 13 checkpoint runs. Under this rule a subtree's answer may depend on its ancestors: a child may be legal on one path and cut on another. The cache key is the package, range, and sorted active ancestor names; the cutoff is fixed for each counter. Candidate lists can be cached separately because they do not depend on the active path. The [implementation](../src/model.js) uses `BigInt` and serializes counts as decimal strings.

## Why the flat answer is zero

The distinct **flat model** requires one version per name throughout the graph. Webpack pins eslint-scope to 5.1.1. That manifest requires estraverse ^4.1.1 and esrecurse ^4.3.0. At these cutoffs esrecurse 4.3.0 is its only candidate; it requires estraverse ^5.2.0. No estraverse version lies in both major-version ranges. No global assignment exists. An occurrence tree can place 4.x on the first path and 5.x on the second. The contradiction does not prevent npm from installing webpack with multiple versions.

## Finding the rounding window

For positive integers with ordinary half-up rounding, the target band is [6.15 × 10⁴², 6.25 × 10⁴²). With fixed manifests, extending the cutoff only adds eligible versions. No count changes between releases. The [scanner](../src/release-deltas.js) collects releases of all package names reachable at the end of the scan (22 Aug through 10 Sep 2024). It groups releases with identical timestamps and compares the counts one millisecond before and exactly at each event. The first caniuse-lite release crossing the lower threshold is 1.0.30001657; the next, 1.0.30001658, takes the count above the upper threshold. See [all events](../evidence/release-events.json), not just the three selected checkpoints.
