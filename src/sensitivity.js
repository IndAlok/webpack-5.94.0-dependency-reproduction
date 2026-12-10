'use strict';
const { loadCache, makeCounter } = require('./model');
const path = require('node:path');
const semver = require('semver');
const root = ['webpack', '5.94.0'];
const rootManifest = require('../data/webpack-5.94.0.json');
const august = '2024-08-31T23:59:59.000Z',
  september = '2024-09-06T06:03:00.000Z';

// Diagnostic only. Repeated (name, range) calls return 1 globally, including
// repeats from different version branches. Preserve record/edge iteration order.
function firstOccurrence(cache, cutoff) {
  const counter = makeCounter(cache, cutoff),
    seen = new Set();
  function visit(name, range, ancestors) {
    const key = JSON.stringify([name, range]);
    if (seen.has(key)) return 1n;
    seen.add(key);
    let total = 0n;
    for (const v of counter.candidates(name, range)) {
      let ways = 1n;
      for (const [child, spec] of Object.entries(cache.get(name)[v].deps)) {
        if (ancestors.has(child) || !semver.validRange(spec)) continue;
        ways *= visit(child, spec, new Set([...ancestors, name]));
        if (!ways) break;
      }
      total += ways;
    }
    return total;
  }
  return visit(...root, new Set());
}

if (require.main === module) {
  const cache = loadCache(path.join(__dirname, '../data/compact'));
  const evaluate = (options) =>
    makeCounter(cache, august, options)
      .root(...root)
      .total.toString();
  const dev = makeCounter(cache, september);
  const [first] = Object.keys(rootManifest.devDependencies).sort();
  const subtree = dev.tree(first, rootManifest.devDependencies[first], new Set(['webpack']));
  const result = {
    augustCutoff: august,
    augustCounts: {
      base: evaluate({}),
      prerelease: evaluate({ includePrerelease: true }),
      peer: evaluate({ extraKinds: ['peer'] }),
      sharedOnce: firstOccurrence(cache, august).toString(),
    },
    strictFlat: makeCounter(cache, august)
      .flat(...root)
      .toString(),
    devCutoff: september,
    devName: first,
    devRange: rootManifest.devDependencies[first],
    rootDevEntries: Object.keys(rootManifest.devDependencies).length,
    oneDevFactor: subtree.toString(),
  };
  console.log(JSON.stringify(result, null, 2));
}
module.exports = { firstOccurrence };
