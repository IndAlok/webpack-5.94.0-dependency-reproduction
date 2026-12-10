'use strict';
// Run after npm ci. No network, ambient npm cache, external archive or cloud login is used.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { execFileSync } = require('node:child_process');
const { loadCache, makeCounter } = require('../src/model');
const root = path.resolve(__dirname, '..');
const load = (name) => JSON.parse(fs.readFileSync(path.join(root, name), 'utf8'));
const run = (...args) =>
  JSON.parse(execFileSync(process.execPath, args, { cwd: root, maxBuffer: 10 * 1024 * 1024 }));
const hash = (f) =>
  createHash('sha256')
    .update(fs.readFileSync(path.join(root, f)))
    .digest('hex');
const checksum = (name) =>
  fs
    .readFileSync(path.join(root, name), 'utf8')
    .trimEnd()
    .split('\n')
    .map((row) => {
      const m = /^([0-9a-f]{64})  ([^\r\n]+)$/.exec(row);
      assert.ok(m, 'invalid manifest row');
      assert.equal(hash(m[2]), m[1], m[2]);
      return m[2];
    });
const evidenceFiles = checksum('evidence/SHA256SUMS');
console.log('Evidence: ' + evidenceFiles.length + ' files verified (SHA-256).');
const files = checksum('data/SHA256SUMS'),
  names = fs.readdirSync(path.join(root, 'data/compact')).sort();
assert.deepEqual(
  files
    .filter((f) => f.startsWith('data/compact/'))
    .map((f) => path.basename(f))
    .sort(),
  names
);
assert.equal(names.length, 214);
assert.equal(files.length, 215);
console.log('Inputs: 214 compact records and 1 root manifest verified (SHA-256).');
const data = loadCache(path.join(root, 'data/compact')),
  pinned = ['webpack', '5.94.0'];
const manifest = load('data/webpack-5.94.0.json');
assert.deepEqual(data.get(pinned[0])[pinned[1]].deps, manifest.dependencies);
assert.equal(Object.keys(manifest.dependencies).length, 23);
assert.equal(Object.keys(manifest.devDependencies).length, 78);
const cases = load('evidence/checkpoints.json'),
  series = load('evidence/series.json');
for (const row of cases) {
  const c = makeCounter(data, row.cutoff),
    { total, rootFactors } = c.root(...pinned);
  assert.equal(total.toString(), row.count, row.label);
  assert.deepEqual({ ...rootFactors }, row.rootFactors, row.label);
  assert.equal(c.cycleCuts, row.cycleCuts);
  assert.equal(c.reached.size, row.reachedPackages);
  assert.equal(c.unsupported.size, 0);
  assert.equal(c.flat(...pinned), 0n, row.label + ' strict flat');
}
assert.equal(cases.length, 13);
console.log('13/13 checkpoint integers and root factors match; strict flat = 0 at all 13.');
for (const row of series.daily) {
  const c = makeCounter(data, row.cutoff);
  assert.equal(c.root(...pinned).total.toString(), row.exact, row.cutoff);
  assert.equal(c.cycleCuts, row.cycles);
  assert.equal(c.reached.size, row.reached);
}
for (const row of series.hourly)
  for (const variant of row.rows) {
    const c = makeCounter(data, row.cutoff, { includePrerelease: variant.name === 'prerelease' });
    assert.equal(
      c.root(...pinned).total.toString(),
      variant.exact,
      row.cutoff + ' ' + variant.name
    );
  }
console.log(
  'Reference series: ' +
    series.daily.length +
    ' daily counts; ' +
    series.hourly.reduce((s, r) => s + r.rows.length, 0) +
    ' hourly/model values.'
);
const obs = run('src/release-deltas.js'),
  referenceEvents = load('evidence/release-events.json');
assert.deepEqual(obs, referenceEvents);
assert.equal(obs.packageCount, 77);
assert.equal(obs.events.length, 36);
const [interval] = obs.intervals;
assert.equal(obs.intervals.length, 1);
const low = 615n * 10n ** 40n,
  high = 625n * 10n ** 40n,
  inBand = (n) => n >= low && n < high;
for (const [key, value, expected] of [
  ['inclusiveStart', interval.inclusiveStart, [false, true]],
  ['exclusiveEnd', interval.exclusiveEnd, [true, false]],
]) {
  const at = Date.parse(value),
    observed = [at - 1, at].map((t) =>
      inBand(makeCounter(data, new Date(t).toISOString()).root(...pinned).total)
    );
  assert.deepEqual(observed, expected, key);
}
console.log(
  '36 release events / 77 reachable names; interval [' +
    interval.inclusiveStart +
    ', ' +
    interval.exclusiveEnd +
    ').'
);
const s = run('src/sensitivity.js'),
  expected = load('evidence/sensitivity.json');
assert.deepEqual(s.augustCounts, expected.augustCounts);
assert.equal(s.strictFlat, expected.strictFlat.correctedFlat);
assert.equal(s.oneDevFactor, expected.oneDevelopmentRequirement.subtree);
assert.equal(s.devName, expected.oneDevelopmentRequirement.name);
const { firstOccurrence } = require('../src/sensitivity');
const variantOptions = {
  base: {},
  peer: { extraKinds: ['peer'] },
  optional: { extraKinds: ['optional'] },
  peerOptional: { extraKinds: ['peer', 'optional'] },
  prerelease: { includePrerelease: true },
  cycleChoices: { backEdgeChoices: true },
  latestResolved: { latestGreatest: true },
};
const variantSeries = load('evidence/sensitivity-series.json');
assert.equal(variantSeries.length, 64);
for (const { cutoff, variant, count } of variantSeries) {
  assert.ok(variant === 'sharedOnce' || Object.hasOwn(variantOptions, variant), variant);
  const n =
    variant === 'sharedOnce'
      ? firstOccurrence(data, cutoff)
      : makeCounter(data, cutoff, variantOptions[variant]).root(...pinned).total;
  assert.equal(n.toString(), count, cutoff + ' ' + variant);
}
console.log(
  'Sensitivity series: 64/64 integer outputs, including eight order-dependent heuristic results.'
);
const independent = run('scripts/independent-check.cjs');
const audited = load('evidence/validation-2026-12-10.json').independentVerifier.samples;
assert.deepEqual(
  independent.sort((a, b) => a.label.localeCompare(b.label)),
  audited.sort((a, b) => a.label.localeCompare(b.label))
);
console.log('Separate acyclic verifier: all 13 counts and flat-model contradiction confirmed.');
const hist = run('src/verify-bigquery.js');
assert.deepEqual(hist, load('evidence/historical/verified.json'));
console.log(
  'Sensitivity checks match. Historical fingerprints: ' +
    hist.comparedExports.reduce((n, e) => n + e.exportedVersionRows, 0) +
    ' rows in four saved exports (offline).'
);
run('scripts/verify-observations.js');
console.log('Dated npm and deps.dev comparison summaries agree with their saved request records.');
console.log('REPRODUCTION PASSED');
