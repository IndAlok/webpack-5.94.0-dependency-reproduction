#!/usr/bin/env node
'use strict';

const { parseArgs } = require('node:util');
const { resolve } = require('node:path');
const { loadCache, makeCounter } = require('./model');

const { values } = parseArgs({ options: {
  cutoff: { type: 'string' },
  cache: { type: 'string', default: resolve(__dirname, '../data/compact') },
  root: { type: 'string', default: 'webpack' },
  version: { type: 'string', default: '5.94.0' },
  'include-prerelease': { type: 'boolean' },
  'omit-unsupported': { type: 'boolean' },
  flat: { type: 'boolean' },
} });

const data = loadCache(values.cache);
const counter = makeCounter(data, values.cutoff, {
  includePrerelease: values['include-prerelease'],
  omitUnsupported: values['omit-unsupported'],
});
const { total, rootFactors } = counter.root(values.root, values.version);
console.log(JSON.stringify({
  cutoff: values.cutoff,
  root: [values.root, values.version],
  count: total.toString(),
  rootFactors,
  cycleCuts: counter.cycleCuts,
  reachedPackages: counter.reached.size,
  unsupported: [...counter.unsupported.values()],
  flat: values.flat ? counter.flat(values.root, values.version).toString() : undefined,
}, null, 2));
