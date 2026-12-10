'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { setTimeout: delay } = require('node:timers/promises');
const semver = require('semver');
const { loadCache, makeCounter } = require('./model');

const project = path.resolve(__dirname, '..');
const output = process.argv[2];
const cutoff = '2024-08-31T23:59:59.000Z';
const requirementsCutoff = '2024-09-06T06:48:39.267Z';
const cache = loadCache(path.join(project, 'data/compact'));
const reference = require('../evidence/reference-closure.json');
const scan = makeCounter(cache, requirementsCutoff);
scan.root('webpack', '5.94.0');
const base = 'https://api.deps.dev/v3/systems/npm/packages/';
const sorted = entries => entries.sort(([a], [b]) => a.localeCompare(b, 'en'));

async function get(url) {
  const attempts = [];
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(12000) });
      const bytes = Buffer.from(await response.arrayBuffer());
      attempts.push({
        retrievedAt: new Date().toISOString(), status: response.status,
        sha256: createHash('sha256').update(bytes).digest('hex'),
      });
      if (response.ok) return { url, attempts, body: JSON.parse(bytes) };
      if (![429, 500, 502, 503, 504].includes(response.status)) break;
      const seconds = Number(response.headers.get('retry-after'));
      if (seconds > 30) break;
      await delay(Math.max(500 * (attempt + 1), seconds * 1000));
    } catch (error) {
      attempts.push({ retrievedAt: new Date().toISOString(), error: String(error) });
      await delay(500 * (attempt + 1));
    }
  }
  return { url, attempts, error: 'No successful response' };
}

async function pool(items, work) {
  const results = [];
  let next = 0;
  await Promise.all(Array.from({ length: 8 }, async () => {
    while (next < items.length) {
      const index = next++;
      results[index] = await work(items[index]);
    }
  }));
  return results;
}

function timestamp(value) {
  const milliseconds = Date.parse(value);
  return Number.isFinite(milliseconds) ? milliseconds : null;
}

async function comparePackage([pkg]) {
  const { body, ...request } = await get(base + encodeURIComponent(pkg));
  if (!body?.versions) return { pkg, request, error: 'No version payload' };
  const npmRecords = Object.entries(cache.get(pkg)).filter(([v]) => semver.valid(v));
  const depsRecords = body.versions.flatMap(row => semver.valid(row.versionKey?.version)
    ? [[row.versionKey.version, row.publishedAt]] : []);
  const npmTimes = new Map(npmRecords.map(([v, vm]) => [v, vm.time]));
  const depsTimes = new Map(depsRecords);
  const missingTimes = (records) => [...records].filter(([, t]) => timestamp(t) === null).map(([v]) => v);
  const before = (records) => new Set([...records].filter(([, t]) =>
    timestamp(t) !== null && timestamp(t) <= Date.parse(cutoff)).map(([v]) => v));
  const npm = before(npmTimes);
  const deps = before(depsTimes);
  const overlap = [...npm].filter(v => deps.has(v));
  return {
    pkg, request, npmCount: npm.size, depsdevCount: deps.size,
    onlyNpm: [...npm].filter(v => !deps.has(v)).sort(),
    onlyDepsdev: [...deps].filter(v => !npm.has(v)).sort(),
    missingNpmTimestamps: missingTimes(npmTimes),
    missingDepsdevTimestamps: missingTimes(depsTimes),
    comparedTimestamps: overlap.length,
    exactTimestampMatches: overlap.filter(v => timestamp(npmTimes.get(v)) === timestamp(depsTimes.get(v))).length,
    sameTimestampSecond: overlap.filter(v =>
      Math.floor(timestamp(npmTimes.get(v)) / 1000) === Math.floor(timestamp(depsTimes.get(v)) / 1000)).length,
    timestampSecondDifferences: overlap.filter(v =>
      Math.floor(timestamp(npmTimes.get(v)) / 1000) !== Math.floor(timestamp(depsTimes.get(v)) / 1000))
      .map(v => [v, npmTimes.get(v), depsTimes.get(v)]),
  };
}

async function compareRequirements([pkg, version]) {
  const url = base + encodeURIComponent(pkg) + '/versions/' + encodeURIComponent(version) + ':requirements';
  const { body, ...request } = await get(url);
  const group = body?.npm?.dependencies;
  if (!group) return { pkg, version, request, error: 'No npm requirements payload' };
  const record = cache.get(pkg)[version];
  const mismatch = {};
  for (const [local, remote] of [['deps', 'dependencies'], ['peer', 'peerDependencies'], ['optional', 'optionalDependencies']]) {
    const cached = sorted(Object.entries(record[local] ?? {}));
    const live = sorted((group[remote] ?? []).map(item => [item.name, item.requirement]));
    if (JSON.stringify(cached) !== JSON.stringify(live)) mismatch[remote] = { cached, live };
  }
  return { pkg, version, request, mismatch };
}

(async () => {
  const packages = await pool(reference, comparePackage);
  console.error('Completed', packages.length, 'package comparisons');
  const candidatePairs = [...scan.candidateVersions].flatMap(([pkg, versions]) =>
    [...versions].sort().map(version => [pkg, version]));
  const requirements = await pool(candidatePairs, compareRequirements);
  console.error('Completed', requirements.length, 'requirements comparisons');
  const result = JSON.stringify({ cutoff, requirementsCutoff, packages, requirements }, null, 2) + '\n';
  if (output) fs.writeFileSync(output, result, {flag: 'wx'}); else process.stdout.write(result);
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
