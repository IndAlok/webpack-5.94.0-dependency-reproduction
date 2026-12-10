'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const semver = require('semver');
const { makeCounter, utcMilliseconds } = require('../src/model');

const cutoff = '2024-09-06T06:48:39.267Z';
const early = '2024-08-22T13:04:22.119Z';
const rec = (deps = {}, time = early) => ({ deps, time });
const single = deps => ({ '1.0.0': rec(deps) });
const leaves = (...versions) => Object.fromEntries(versions.map(v => [v, rec()]));
const graph = (root, others) => new Map(Object.entries({ root: single(root), ...others }));
const counter = (data, options) => makeCounter(data, cutoff, options);
const tree = data => counter(data).root('root', '1.0.0').total;

// This enumeration constructs the tree assignments as explicit arrays of
// path/version pairs. It is intentionally practical only for small graphs.
function enumerateTrees(data, name = 'root', spec = '1.0.0', trail = []) {
  if (trail.includes(name)) return [[]];
  const location = [...trail, name];
  return Object.entries(data.get(name)).flatMap(([version, manifest]) => {
    if (!semver.satisfies(version, spec)) return [];
    let assignments = [[[location, version]]];
    for (const [child, range] of Object.entries(manifest.deps)) {
      assignments = assignments.flatMap(prefix =>
        enumerateTrees(data, child, range, location).map(branch => prefix.concat(branch)));
    }
    return assignments;
  });
}

// Independently enumerate name/version/absent assignments first. Accept an
// assignment only if it satisfies all selected edges and has no unreachable
// assigned package.
function enumerateFlat(data) {
  const names = [...data.keys()].filter(name => name !== 'root');
  let assignments = [{ root: '1.0.0' }];
  for (const name of names) {
    assignments = assignments.flatMap(assignment =>
      [undefined, ...Object.keys(data.get(name))].map(version => ({ ...assignment, [name]: version })));
  }
  return assignments.filter(assignment => {
    const reachable = new Set(['root']);
    for (const name of reachable) {
      for (const [child, spec] of Object.entries(data.get(name)[assignment[name]].deps)) {
        if (!semver.satisfies(assignment[child], spec)) return false;
        reachable.add(child);
      }
    }
    return Object.values(assignment).filter(Boolean).length === reachable.size;
  });
}

function checkTree(data, expected) {
  const explicit = enumerateTrees(data);
  assert.equal(new Set(explicit.map(value => JSON.stringify(value))).size, explicit.length);
  assert.equal(BigInt(explicit.length), expected);
  assert.equal(tree(data), expected);
}

function checkFlat(data, expected) {
  assert.equal(BigInt(enumerateFlat(data).length), expected);
  assert.equal(counter(data).flat('root', '1.0.0'), expected);
}

test('one leaf with three satisfying versions', () => {
  checkTree(graph({ a: '^1' }, { a: leaves('1.0.0', '1.1.0', '1.2.0', '2.0.0') }), 3n);
});

test('independent branches multiply two and three', () => {
  checkTree(graph({ a: '^1', b: '^1' }, {
    a: leaves('1.0.0', '1.1.0'), b: leaves('1.0.0', '1.1.0', '1.2.0'),
  }), 6n);
});

test('version-dependent descendants give 1 + 2 × 3', () => {
  checkTree(graph({ a: '^1' }, {
    a: { '1.0.0': rec(), '1.1.0': rec({ b: '^1', c: '^1' }) },
    b: leaves('1.0.0', '1.1.0'), c: leaves('1.0.0', '1.1.0', '1.2.0'),
  }), 7n);
});

test('repeated package names in two branches give four occurrence assignments', () => {
  const data = graph({ a: '*', b: '*' }, {
    a: single({ c: '*' }), b: single({ c: '*' }), c: leaves('1.0.0', '2.0.0'),
  });
  checkTree(data, 4n);
  checkFlat(data, 2n);
});

test('flat overlapping ranges have one common choice', () => {
  checkFlat(graph({ a: '*', b: '*' }, {
    a: single({ c: '^1' }), b: single({ c: '>=1.2.0' }), c: leaves('1.0.0', '1.2.0', '2.0.0'),
  }), 1n);
});

test('flat disjoint ranges give zero', () => {
  checkFlat(graph({ a: '*', b: '*' }, {
    a: single({ c: '^1' }), b: single({ c: '^2' }), c: leaves('1.0.0', '2.0.0'),
  }), 0n);
});

test('estraverse-style contradiction has one tree and zero flat assignments', () => {
  const data = graph({ 'eslint-scope': '5.1.1' }, {
    'eslint-scope': { '5.1.1': rec({ estraverse: '^4.1.1', esrecurse: '^4.3.0' }) },
    esrecurse: { '4.3.0': rec({ estraverse: '^5.2.0' }) },
    estraverse: leaves('4.3.0', '5.2.0'),
  });
  checkTree(data, 1n);
  checkFlat(data, 0n);
});

test('prerelease controls follow the comparator and tuple rules', () => {
  const data = graph({}, { a: leaves('1.0.0', '1.0.1-beta.1', '1.1.0-beta.1') });
  assert.deepEqual(counter(data).candidates('a', '^1.0.0'), ['1.0.0']);
  assert.deepEqual(counter(data).candidates('a', '>1.0.1-beta.0 <2'), ['1.0.1-beta.1']);
  assert.deepEqual(counter(data, { includePrerelease: true }).candidates('a', '^1.0.0'),
    ['1.0.0', '1.0.1-beta.1', '1.1.0-beta.1']);
});

test('cutoff includes exact equality but excludes +1 millisecond and +1 second', () => {
  const data = graph({ a: '*' }, { a: {
    '1.0.0': rec({}, '2024-09-06T06:48:38.267Z'),
    '1.0.1': rec({}, '2024-09-06T06:48:39.266Z'),
    '1.0.2': rec({}, cutoff),
    '1.0.3': rec({}, '2024-09-06T06:48:39.268Z'),
    '1.0.4': rec({}, '2024-09-06T06:48:40.267Z'),
  } });
  assert.equal(tree(data), 3n);
  assert.equal(makeCounter(data, '2024-09-06T06:48:38.267Z').root('root', '1.0.0').total, 1n);
  assert.equal(makeCounter(data, '2024-09-06T06:48:39.266Z').root('root', '1.0.0').total, 2n);
});

test('missing and invalid publication timestamps fail explicitly', () => {
  for (const [time, message] of [[null, /Missing publication time/], ['2024-02-30T00:00:00Z', /Invalid UTC timestamp/]]) {
    assert.throws(() => tree(graph({ a: '*' }, { a: { '1.0.0': rec({}, time) } })), message);
  }
  assert.throws(() => utcMilliseconds('2024-09-06T06:48:39'), /Expected an ISO UTC timestamp/);
});

test('self edge and ancestor edge both terminate under the tree cycle rule', () => {
  checkTree(graph({ a: '*' }, { a: single({ a: '^2' }) }), 1n);
  const cycle = graph({ a: '*' }, { a: single({ b: '*' }), b: single({ a: '*' }) });
  checkTree(cycle, 1n);
  checkFlat(cycle, 1n);
  checkFlat(graph({ a: '*' }, { a: single({ b: '*' }), b: single({ a: '^2' }) }), 0n);
});

test('unsupported npm specs fail strictly or are labelled when omitted', () => {
  for (const spec of ['npm:alias@^1', 'latest', 'git+https://example.com/repo.git', 'file:./local',
    'https://example.com/a.tgz', 'workspace:*', 'link:../local', '==0.26.0']) {
    const data = graph({ a: spec }, {});
    assert.throws(() => tree(data), /Unsupported dependency specification/);
    const c = counter(data, { omitUnsupported: true });
    assert.equal(c.root('root', '1.0.0').total, 1n);
    assert.deepEqual([...c.unsupported.values()], [{ name: 'root', version: '1.0.0', child: 'a', spec }]);
  }
  assert.ok(semver.validRange('=0.26.0'));
});

test('scoped package and build-metadata identities', () => {
  checkTree(graph({ '@scope/a': '1.0.0' }, { '@scope/a': leaves('1.0.0+first', '1.0.0+second') }), 2n);
});

test('malformed versions do not enter the candidate set', () => {
  const data = graph({ a: '*' }, { a: leaves('1.0.0', 'unknown') });
  assert.deepEqual(counter(data).candidates('a', '*'), ['1.0.0']);
});

test('a missing manifest fails instead of looking like an empty candidate set', () => {
  assert.throws(() => tree(graph({ absent: '*' }, {})), /missing from offline cache/);
});

test('a non-reference version can introduce another package', () => {
  const data = graph({ a: '*' }, {
    a: { '1.0.0': rec({ b: '*' }), '2.0.0': rec() }, b: leaves('1.0.0', '2.0.0'),
  });
  checkTree(data, 3n);
  checkFlat(data, 3n);
});

test('a non-reference branch recursively introduces previously unseen descendants', () => {
  const data = graph({ a: '*' }, {
    a: { '1.0.0': rec({ b: '*' }), '2.0.0': rec() },
    b: single({ c: '*' }), c: leaves('1.0.0', '2.0.0', '3.0.0'),
  });
  checkTree(data, 4n);
  checkFlat(data, 4n);
});

test('an indirect ancestor cut cannot contaminate a memoized result in another branch', () => {
  const others = {
    a: { '1.0.0': rec(), '2.0.0': rec({ d: '*' }) },
    b: single({ d: '*' }), d: single({ e: '*' }), e: single({ a: '*' }),
  };
  checkTree(graph({ a: '*', b: '*' }, others), 4n);
  checkTree(graph({ b: '*', a: '*' }, others), 4n);
});

test('counts beyond Number.MAX_SAFE_INTEGER remain exact', () => {
  const deps = {};
  const packages = { leaf: leaves('1.0.0', '2.0.0') };
  for (let i = 0; i < 60; i++) {
    deps['branch' + i] = '*';
    packages['branch' + i] = single({ leaf: '*' });
  }
  assert.equal(tree(graph(deps, packages)), 2n ** 60n);
});

test('root version is a literal pin and is subject to the cutoff', () => {
  const data = new Map([['root', { '1.0.0': rec({}, '2024-09-06T06:48:39.268Z'), '1.0.0+other': rec() }]]);
  assert.equal(tree(data), 0n);
  assert.equal(counter(data).root('root', '1.0.0+other').total, 1n);
});

test('peer and optional sensitivity variants add independent occurrences', () => {
  const data = graph({}, { a: leaves('1.0.0', '1.1.0'), b: leaves('1.0.0', '2.0.0', '3.0.0') });
  Object.assign(data.get('root')['1.0.0'], { peer: { a: '*' }, optional: { b: '*' } });
  assert.equal(tree(data), 1n);
  assert.equal(counter(data, { extraKinds: ['peer', 'optional'] }).root('root', '1.0.0').total, 6n);
});

test('cycle-candidate and highest-version tag heuristics differ from the base rules', () => {
  const cycle = graph({ a: '*' }, { a: { '1.0.0': rec({ a: '*' }), '2.0.0': rec() } });
  assert.equal(tree(cycle), 2n);
  assert.equal(counter(cycle, { backEdgeChoices: true }).root('root', '1.0.0').total, 3n);
  const tagged = graph({ a: 'latest' }, { a: { '1.0.0': rec(), '2.0.0': rec({ b: '*' }) }, b: leaves('1.0.0', '2.0.0') });
  assert.equal(counter(tagged, { latestGreatest: true }).root('root', '1.0.0').total, 2n);
});
