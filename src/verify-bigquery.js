'use strict';

const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { resolve } = require('node:path');
const semver = require('semver');
const { loadCache, makeCounter } = require('./model');

const names = require('../evidence/historical/bigquery-package-names.json');
const snapshots = require('../evidence/historical/bigquery-snapshot-summary.json');
const observed = require('../evidence/historical/bigquery-history-observations.json');
const cache = loadCache(resolve(__dirname, '../data/compact'));
const toSeconds = iso => iso.replace(/\.\d+Z$/, 'Z');
const toMilliseconds = iso => iso.replace(/(\.\d{3})\d{3}Z$/, '$1Z');
const ordered = ([a], [b]) => a < b ? -1 : a > b ? 1 : 0;
const hashRows = rows => createHash('sha256').update(rows.join('\n')).digest('hex');

function versionRows(by) {
  return [...names].sort().flatMap(name => Object.entries(cache.get(name))
    .sort(ordered)
    .filter(([version, meta]) => semver.valid(version) && Date.parse(meta.time) <= Date.parse(by))
    .map(([version, meta]) => ({ name, version, meta })));
}

function fingerprints(rows) {
  return {
    version: hashRows(rows.map(({ name, version }) => name + '@' + version)),
    milliseconds: hashRows(rows.map(({ name, version, meta }) => name + '@' + version + '|' + meta.time)),
    seconds: hashRows(rows.map(({ name, version, meta }) => name + '@' + version + '|' + toSeconds(meta.time))),
  };
}

function restrictedCache(rows) {
  const data = new Map(names.map(name => [name, {}]));
  for (const { name, version, meta } of rows) data.get(name)[version] = meta;
  return data;
}

function countWithCachedRequirements(rows, cutoff) {
  const membership = restrictedCache(rows);
  if (!membership.get('webpack')['5.94.0']) return null;
  return makeCounter(membership, cutoff).root('webpack', '5.94.0').total.toString();
}

const comparedKeyReleases = observed.keyReleases.map(([name, version, publishedAt, seen]) => {
  const cachedPublishedAt = cache.get(name)[version].time;
  assert.equal(toSeconds(cachedPublishedAt), publishedAt);
  return {
    name, version, publishedAt, cachedPublishedAt,
    seenIn: seen.map(index => snapshots[index].snapshot),
  };
});

const comparedExports = snapshots.map((data, index) => {
  const expected = versionRows(data.snapshot);
  const futureRows = observed.keyReleases
    .filter(([name, version, , seen]) => seen.includes(index) &&
      Date.parse(cache.get(name)[version].time) > Date.parse(data.snapshot))
    .map(([name, version]) => ({ name, version, meta: cache.get(name)[version] }));
  const byMembership = expected.concat(futureRows).sort((a, b) =>
    ordered([a.name], [b.name]) || ordered([a.version], [b.version]));
  const byTimestamp = fingerprints(expected);
  const againstExport = fingerprints(byMembership);
  assert.equal(data.packages, names.length);
  assert.equal(data.rows, byMembership.length);
  assert.equal(data.versionHash, againstExport.version);
  assert.equal(data.secondHash, againstExport.seconds);
  assert.equal(data.requirementRows, 0);
  return {
    snapshot: data.snapshot,
    exportedVersionRows: data.rows,
    publicationFilteredCacheRows: expected.length,
    matchWithoutAdjustingMembership: data.versionHash === byTimestamp.version,
    rowsPublishedAfterExportLabel: futureRows.map(({ name, version, meta }) => [name, version, meta.time]),
    equalMembershipAfterAdjustment: true,
    equalOneSecondPublicationTimes: true,
    equalMillisecondPublicationTimes: data.millisecondHash === againstExport.milliseconds,
    matchedMembershipWithCachedRequirements: countWithCachedRequirements(byMembership, '2024-09-10T23:59:59Z'),
    exportTimeCutoffWithCachedRequirements: countWithCachedRequirements(byMembership, toMilliseconds(data.snapshot)),
  };
});

const root = cache.get('webpack')['5.94.0'].deps;
const rootHash = hashRows(Object.entries(root).sort(ordered).map(([name, range]) => name + '|' + range));
const comparedGraphRoots = observed.resolvedWebpackGraphs.map(([index, edges, directEdges, hash]) => {
  assert.equal(directEdges, Object.keys(root).length);
  assert.equal(hash, rootHash);
  return { snapshot: snapshots[index].snapshot, edges, directEdges, sameDirectRequirements: true };
});

const nearestExports = observed.cutoffToNeighborIndices.map(([cutoff, before, after]) => {
  const atOrAfter = snapshots[after].snapshot;
  const laterMembership = versionRows(atOrAfter);
  // All scoped versions published by this cutoff are covered by the reconciled
  // later export. Its one observed future-labelled row is after the only target
  // cutoff for which that export is the following snapshot (29 August).
  const filtered = laterMembership.filter(row => Date.parse(row.meta.time) <= Date.parse(cutoff));
  assert.equal(filtered.length, versionRows(cutoff).length);
  const modelAWithLaterExportMembership = countWithCachedRequirements(filtered, cutoff);
  const expected = require('../evidence/series.json').daily.find(row => Date.parse(row.cutoff) === Date.parse(cutoff));
  assert.ok(expected, 'missing saved reference: ' + cutoff);
  assert.equal(modelAWithLaterExportMembership, expected.exact);
  return { cutoff, atOrBefore: snapshots[before].snapshot, atOrAfter, modelAWithLaterExportMembership };
});

const septemberMembership = versionRows(snapshots.at(-1).snapshot);
const checkedBoundaries = require('../evidence/series.json').boundaries.map(row => {
  const count = countWithCachedRequirements(septemberMembership, row.cutoff);
  assert.equal(count, row.exact);
  return { cutoff: row.cutoff, count };
});

console.log(JSON.stringify({
  nearestExports,
  comparedExports,
  requirementPartitionCoverage: observed.requirementsPartitions,
  comparedKeyReleases,
  comparedGraphRoots,
  checkedBoundaries,
}, null, 2));
