'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { loadCache } = require('./model');

const project = path.resolve(__dirname, '..');
const cache = loadCache(path.join(project, 'data/compact'));
const root = JSON.parse(fs.readFileSync(path.join(project, 'data/webpack-5.94.0.json')));
const checks = {
  webpack: ['5.94.0'],
  escalade: ['3.1.2', '3.2.0'],
  picocolors: ['1.0.1', '1.1.0'],
  'electron-to-chromium': ['1.5.15', '1.5.16'],
  'caniuse-lite': ['1.0.30001657', '1.0.30001658'],
  'eslint-scope': ['5.1.1'],
  esrecurse: ['4.3.0'],
  estraverse: ['4.3.0', '5.2.0'],
};
const canonical = entries => JSON.stringify(Object.entries(entries ?? {}).sort());

Promise.all(Object.entries(checks).map(async ([name, versions]) => {
  const url = 'https://registry.npmjs.org/' + encodeURIComponent(name);
  const response = await fetch(url, { signal: AbortSignal.timeout(20000) });
  const bytes = Buffer.from(await response.arrayBuffer());
  if (!response.ok) throw new Error(url + ' returned HTTP ' + response.status);
  const document = JSON.parse(bytes);
  const rows = versions.map(version => {
    const copy = cache.get(name)[version];
    const manifest = document.versions[version];
    return {
      version,
      cachedPublishedAt: copy.time,
      livePublishedAt: document.time[version],
      sameTimestamp: Date.parse(copy.time) === Date.parse(document.time[version]),
      sameRegularDependencies: canonical(copy.deps) === canonical(manifest.dependencies),
      dependencies: manifest.dependencies ?? {},
      ...(name === 'webpack' && {
        liveKinds: Object.fromEntries(['dependencies', 'devDependencies', 'peerDependencies', 'optionalDependencies']
          .map(kind => [kind, Object.keys(manifest[kind] ?? {}).length])),
        cacheRootFieldsAgree: ['dependencies', 'devDependencies', 'peerDependencies', 'optionalDependencies']
          .every(kind => canonical(root[kind]) === canonical(manifest[kind])),
      }),
    };
  });
  return {
    name, url, retrievedAt: new Date().toISOString(), status: response.status,
    sha256: createHash('sha256').update(bytes).digest('hex'), rows,
  };
})).then(rows => console.log(JSON.stringify(rows, null, 2))).catch(error => {
  console.error(error);
  process.exitCode = 1;
});
