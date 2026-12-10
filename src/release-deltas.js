'use strict';

const path = require('node:path');
const semver = require('semver');
const { loadCache, makeCounter, utcMilliseconds } = require('./model');

const cache = loadCache(process.argv[2] ?? path.resolve(__dirname, '../data/compact'));
const from = process.argv[3] ?? '2024-08-22T13:04:22.119Z';
const through = process.argv[4] ?? '2024-09-10T23:59:59.000Z';
const start = utcMilliseconds(from);
const end = utcMilliseconds(through);
if (start > end) throw new Error('Scan starts after its end');
const root = ['webpack', '5.94.0'];
const asUtc = milliseconds => new Date(milliseconds).toISOString();
const low = 615n * 10n ** 40n;
const high = 625n * 10n ** 40n;
const matches = count => count >= low && count < high;
const memo = new Map();

function evaluate(time) {
  if (!memo.has(time)) {
    const counter = makeCounter(cache, asUtc(time));
    memo.set(time, { ...counter.root(...root), counter });
  }
  return memo.get(time);
}

// With fixed manifests and inclusive publication filtering, every candidate
// occurrence at an earlier cutoff remains reachable at the end of this scan.
const horizon = evaluate(end);
const releasesByTime = new Map();
for (const name of [...horizon.counter.reached.keys()].sort()) {
  for (const [version, record] of Object.entries(cache.get(name))) {
    const time = utcMilliseconds(record.time);
    if (time < start || time > end) continue;
    if (!releasesByTime.has(time)) releasesByTime.set(time, []);
    releasesByTime.get(time).push({ name, version });
  }
}

const intervals = [];
const events = [];
let begin = matches(evaluate(start - 1).total) ? from : null;
for (const [time, releases] of [...releasesByTime].sort(([a], [b]) => a - b)) {
  const before = evaluate(time - 1);
  const after = evaluate(time);
  const timestamp = asUtc(time);
  const rootSubtrees = Object.entries(after.rootFactors).filter(([name, count]) =>
    count !== before.rootFactors[name])
    .map(([name, count]) => [name, before.rootFactors[name] ?? null, count]);
  for (const release of releases) {
    const incoming = after.counter.edgesByChild.get(release.name);
    release.satisfiedParentEdges = [...(incoming?.values() ?? [])]
      .filter(([, , spec]) => semver.satisfies(release.version, spec));
  }
  events.push({
    timestamp, releases,
    before: before.total.toString(),
    after: after.total.toString(),
    ratio: before.total === 0n ? null : [after.total.toString(), before.total.toString()],
    approximateFactor: before.total === 0n ? null : Number(after.total) / Number(before.total),
    rootSubtrees,
  });
  if (!matches(before.total) && matches(after.total)) begin = timestamp;
  if (matches(before.total) && !matches(after.total)) {
    intervals.push({ inclusiveStart: begin, exclusiveEnd: timestamp });
    begin = null;
  }
  memo.delete(time - 1);
  if (time !== end) memo.delete(time);
}
if (begin) intervals.push({ inclusiveStart: begin, throughInclusive: through });
console.log(JSON.stringify({ from, through, packageCount: horizon.counter.reached.size, intervals, events }, null, 2));
