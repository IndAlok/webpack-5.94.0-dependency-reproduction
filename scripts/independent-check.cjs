// A second implementation for the observed acyclic baseline only. Uses the same
// frozen manifests and pinned SemVer library; not independent evidence of 2024 inputs.
const fs = require('node:fs'),
  path = require('node:path'),
  assert = require('node:assert/strict');
const cacheDir = path.join(__dirname, '../data/compact');
const rows = require('../evidence/checkpoints.json');
const semver = require('semver');
const data = new Map(
  fs.readdirSync(cacheDir).map((f) => {
    let d = JSON.parse(fs.readFileSync(path.join(cacheDir, f)));
    return [d.name, d.versions];
  })
);
const results = [];
for (const a of rows) {
  const t = Date.parse(a.cutoff);
  const active = new Set(),
    memo = new Map(),
    reachable = new Map();
  function eligible(p, s) {
    assert(semver.validRange(s));
    return Object.entries(data.get(p)).filter(
      ([v, d]) => semver.valid(v) && semver.satisfies(v, s) && Date.parse(d.time) <= t
    );
  }
  function countVersion(p, v, d) {
    if (active.has(p)) throw Error('Independent verifier only supports acyclic baseline: ' + p);
    active.add(p);
    let total = 1n;
    for (const [child, s] of Object.entries(d.deps || {})) {
      const key = JSON.stringify([child, s]);
      if (!memo.has(key)) {
        let n = 0n;
        for (const [w, desc] of eligible(child, s)) {
          n += countVersion(child, w, desc);
        }
        memo.set(key, n);
      }
      total *= memo.get(key);
      if (!reachable.has(p)) reachable.set(p, new Set());
      reachable.get(p).add(child);
    }
    active.delete(p);
    return total;
  }
  const root = data.get('webpack')['5.94.0'];
  const got = Date.parse(root.time) > t ? 0n : countVersion('webpack', '5.94.0', root);
  // DFS of the union of encountered package-name edges gives a sufficient
  // acyclicity certificate for memoization without context for this input.
  const done = new Set(),
    stack = new Set();
  function visit(p) {
    assert(!stack.has(p), 'Package-name cycle in union: ' + p);
    if (done.has(p)) return;
    stack.add(p);
    for (const c of reachable.get(p) || []) visit(c);
    stack.delete(p);
    done.add(p);
  }
  visit('webpack');
  assert.equal(got.toString(), a.count);
  assert.equal(a.cycleCuts, 0);
  assert.equal(Object.keys(a.rootFactors).length, 23);
  assert.equal(
    Object.values(a.rootFactors).reduce((x, y) => x * BigInt(y), 1n),
    got
  );
  assert.equal(root.deps['eslint-scope'], '5.1.1');
  const sc = data.get('eslint-scope')['5.1.1'];
  assert.equal(sc.deps.estraverse, '^4.1.1');
  assert.deepEqual(
    eligible('esrecurse', sc.deps.esrecurse).map(([v]) => v),
    ['4.3.0']
  );
  const es = data.get('esrecurse')['4.3.0'];
  assert.equal(es.deps.estraverse, '^5.2.0');
  const compatible = eligible('estraverse', sc.deps.estraverse).filter(([v]) =>
    semver.satisfies(v, es.deps.estraverse)
  );
  assert.deepEqual(compatible, []);
  results.push({
    label: a.label,
    cutoff: a.cutoff,
    count: got.toString(),
    inside: got >= 615n * 10n ** 40n && got < 625n * 10n ** 40n,
    strictGlobalCount: '0',
    acyclic: true,
  });
}
console.log(JSON.stringify(results, null, 2));
