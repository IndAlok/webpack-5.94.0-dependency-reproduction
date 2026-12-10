'use strict';

const fs = require('node:fs');
const path = require('node:path');
const semver = require('semver');

function loadCache(directory) {
  const packages = new Map();
  for (const filename of fs.readdirSync(directory).filter(f => f.endsWith('.json')).sort()) {
    const doc = JSON.parse(fs.readFileSync(path.join(directory, filename), 'utf8'));
    if (typeof doc.name !== 'string' || !doc.versions || Array.isArray(doc.versions) ||
        filename !== doc.name.replaceAll('/', '__') + '.json' || packages.has(doc.name)) {
      throw new Error('Invalid or duplicate cache record: ' + filename);
    }
    packages.set(doc.name, doc.versions);
  }
  return packages;
}

function utcMilliseconds(value) {
  if (typeof value !== 'string' ||
      !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z$/.test(value)) {
    throw new Error('Expected an ISO UTC timestamp: ' + value);
  }
  const milliseconds = Date.parse(value);
  const canonical = value.includes('.') ? value : value.replace('Z', '.000Z');
  if (!Number.isFinite(milliseconds) || new Date(milliseconds).toISOString() !== canonical) {
    throw new Error('Invalid UTC timestamp: ' + value);
  }
  return milliseconds;
}

function makeCounter(packages, cutoff, {
  includePrerelease = false,
  omitUnsupported = false,
  extraKinds = [],
  backEdgeChoices = false,
  latestGreatest = false,
} = {}) {
  const deadline = utcMilliseconds(cutoff);
  const compiled = new Map();
  const candidateCache = new Map();
  const memo = new Map();
  const unsupported = new Map();
  const reached = new Map();
  const candidateVersions = new Map();
  const edgesByChild = new Map();
  let cycleCuts = 0;

  function records(name) {
    const versions = packages.get(name);
    if (!versions) throw new Error('Package missing from offline cache: ' + name);
    return versions;
  }

  function publishedBy(name, version, record) {
    if (!record?.time) throw new Error('Missing publication time: ' + name + '@' + version);
    return utcMilliseconds(record.time) <= deadline;
  }

  function rangeFor(spec) {
    if (!compiled.has(spec)) {
      compiled.set(spec, typeof spec === 'string'
        ? semver.validRange(spec, { includePrerelease }) : null);
    }
    return compiled.get(spec);
  }

  function candidates(name, spec) {
    const key = JSON.stringify([name, spec]);
    if (candidateCache.has(key)) return candidateCache.get(key);
    const range = rangeFor(spec);
    const useGreatest = latestGreatest && spec === 'latest';
    if (range === null && !useGreatest) {
      throw new Error('Unsupported dependency specification: ' + name + '@' + spec);
    }
    const versions = Object.entries(records(name))
      .filter(([version, record]) =>
        semver.valid(version) &&
        (useGreatest || semver.satisfies(version, spec, { includePrerelease })) &&
        publishedBy(name, version, record))
      .map(([version]) => version);
    if (useGreatest) {
      versions.sort(semver.rcompare);
      versions.splice(1);
    }
    candidateCache.set(key, versions);
    return versions;
  }

  function dependencies(name, version, record) {
    const entries = [];
    for (const kind of ['deps', ...extraKinds]) {
      for (const [child, spec] of Object.entries(record[kind] ?? {})) {
        if (rangeFor(spec) === null && !(latestGreatest && spec === 'latest')) {
          const edge = { name, version, child, spec };
          if (!omitUnsupported) throw new Error('Unsupported dependency specification: ' + JSON.stringify(edge));
          unsupported.set(JSON.stringify(edge), edge);
          continue;
        }
        entries.push([child, spec]);
      }
    }
    return entries;
  }

  function noteOccurrence(name, spec, versions) {
    if (!reached.has(name)) reached.set(name, new Set());
    if (!candidateVersions.has(name)) candidateVersions.set(name, new Set());
    reached.get(name).add(spec);
    for (const version of versions) candidateVersions.get(name).add(version);
  }

  function tree(name, spec, ancestors = new Set()) {
    const key = JSON.stringify([name, spec, [...ancestors].sort()]);
    if (memo.has(key)) return memo.get(key);
    const versions = candidates(name, spec);
    noteOccurrence(name, spec, versions);
    let total = 0n;
    for (const version of versions) {
      total += subtree(name, version, dependencies(name, version, records(name)[version]), ancestors);
    }
    memo.set(key, total);
    return total;
  }

  function subtree(name, version, entries, ancestors, factors) {
    const active = new Set([...ancestors, name]);
    let product = 1n;
    for (const [child, spec] of entries) {
      if (!edgesByChild.has(child)) edgesByChild.set(child, new Map());
      const edge = [name, version, spec];
      edgesByChild.get(child).set(JSON.stringify(edge), edge);
      // A back-edge terminates the occurrence and contributes one by definition.
      // Its range is ignored. This rule defines a finite tree model on cycles.
      let factor = 1n;
      if (active.has(child)) {
        cycleCuts++;
        if (backEdgeChoices) factor = BigInt(candidates(child, spec).length);
      } else {
        factor = tree(child, spec, active);
      }
      if (factors) factors[child] = (BigInt(factors[child] ?? 1) * factor).toString();
      product *= factor;
    }
    return product;
  }

  function pinned(name, version) {
    const record = records(name)[version];
    if (!semver.valid(version) || !record) throw new Error('Invalid or absent pinned version: ' + name + '@' + version);
    return publishedBy(name, version, record) ? record : null;
  }

  function root(name, version) {
    const record = pinned(name, version);
    const rootFactors = Object.create(null);
    if (!record) return { total: 0n, rootFactors };
    noteOccurrence(name, version, [version]);
    const entries = dependencies(name, version, record);
    const total = subtree(name, version, entries, new Set(), rootFactors);
    return { total, rootFactors };
  }

  // Strict one-version-per-name assignments. Reachability grows only along
  // selected manifests. Every active edge is checked against assigned versions.
  function flat(name, version, maxStates = 100000) {
    if (omitUnsupported || extraKinds.length || backEdgeChoices || latestGreatest) {
      throw new Error('The flat model requires supported regular dependency specifications');
    }
    const record = pinned(name, version);
    if (!record) return 0n;
    const assignment = new Map([[name, version]]);
    let states = 0;

    function search(requirements) {
      if (++states > maxStates) throw new Error('Flat search exceeded its state budget');
      let nextName;
      let nextVersions;
      for (const [child, specs] of requirements) {
        if (assignment.has(child)) {
          if (!specs.every(spec => candidates(child, spec).includes(assignment.get(child)))) return 0n;
          continue;
        }
        const [first, ...rest] = specs;
        const versions = candidates(child, first).filter(v =>
          rest.every(spec => candidates(child, spec).includes(v)));
        if (versions.length === 0) return 0n;
        if (!nextVersions || versions.length < nextVersions.length) {
          nextName = child;
          nextVersions = versions;
        }
      }
      if (!nextVersions) return 1n;
      let total = 0n;
      for (const candidate of nextVersions) {
        assignment.set(nextName, candidate);
        total += search(addRequirements(requirements, dependencies(nextName, candidate, records(nextName)[candidate])));
        assignment.delete(nextName);
      }
      return total;
    }

    return search(addRequirements(new Map(), dependencies(name, version, record)));
  }

  return {
    candidates, root, tree, flat, unsupported, reached, candidateVersions, edgesByChild,
    get cycleCuts() { return cycleCuts; },
  };
}

function addRequirements(requirements, entries) {
  const expanded = new Map(requirements);
  for (const [child, spec] of entries) {
    const existing = expanded.get(child) ?? [];
    if (!existing.includes(spec)) expanded.set(child, [...existing, spec]);
  }
  return expanded;
}

module.exports = { loadCache, makeCounter, utcMilliseconds };
