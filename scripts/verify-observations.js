'use strict';

// Validate the dated comparisons without asking a provider for fresh data.
const assert = require('node:assert/strict');
const data = require('../evidence/validation-2026-12-10.json');
const npm = require('../evidence/observations/2026-12-10-npm.json');
const deps = require('../evidence/observations/2026-12-10-depsdev.json');
const series = require('../evidence/observations/depsdev-history.json');
const sum = key => deps.packages.reduce((a, p) => a + p[key], 0);
const root = npm.find(p => p.name === 'webpack').rows[0];
assert.ok(root.cacheRootFieldsAgree);
assert.equal(root.liveKinds.dependencies, 23);
assert.equal(root.liveKinds.devDependencies, 78);
let passed = 0;
for (const doc of npm) {
  assert.equal(doc.status, 200);
  for (const version of doc.rows) {
    assert.ok(version.sameTimestamp && version.sameRegularDependencies);
    passed++;
  }
}
assert.equal(passed, 13);
for (const row of [...deps.packages, ...deps.requirements]) {
  assert.ok(!row.error);
  assert.equal(row.request.attempts.at(-1).status, 200);
}
for (const row of deps.packages) {
  assert.deepEqual(row.onlyNpm, []);
  assert.deepEqual(row.onlyDepsdev, []);
  assert.deepEqual(row.timestampSecondDifferences, []);
}
for (const row of deps.requirements) assert.deepEqual(row.mismatch, {});
const observed = {
  selectedNpmVersions: passed,
  referencePackageNames: deps.packages.length,
  comparedTimestamps: sum('comparedTimestamps'),
  sameTimestampSecond: sum('sameTimestampSecond'),
  exactTimestampMatches: sum('exactTimestampMatches'),
  requirementNames: new Set(deps.requirements.map(row => row.pkg)).size,
  requirementRecords: deps.requirements.length,
};
for (const [key, value] of Object.entries(observed)) {
  if (key !== 'selectedNpmVersions') assert.equal(value, data.liveDepsDev[key], key);
}
assert.equal(series.at(-1).exactMilliseconds, observed.exactTimestampMatches);
assert.equal(series.at(-1).sameUTCSecond, observed.sameTimestampSecond);
console.log(JSON.stringify(observed, null, 2));
