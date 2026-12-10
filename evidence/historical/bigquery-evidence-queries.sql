-- Historical audit queries, run in the BigQuery sandbox.
-- Each query is read-only. Apply the date partition filters before execution.

-- Aggregate evidence from the four scoped exports. Rows retain case and are ordered
-- by name and version. Hashes use UTF-8 lines with LF separators and no trailing LF.
WITH versions AS (
  SELECT SnapshotAt, Name, Version, UpstreamPublishedAt, DependenciesProcessed, DependencyError
  FROM `bigquery-public-data.deps_dev_v1.PackageVersions`
  WHERE System = 'NPM' AND DATE(SnapshotAt) IN (DATE '2024-08-19', DATE '2024-08-29', DATE '2024-09-02', DATE '2024-09-09')
    AND SnapshotAt IN (TIMESTAMP '2024-08-19 21:00:43.354481+00', TIMESTAMP '2024-08-29 04:39:16.121656+00', TIMESTAMP '2024-09-02 21:00:45.355914+00', TIMESTAMP '2024-09-09 21:00:43.146231+00')
    AND Name IN (
    '@jridgewell/gen-mapping', '@jridgewell/resolve-uri', '@jridgewell/set-array', '@jridgewell/source-map',
    '@jridgewell/sourcemap-codec', '@jridgewell/trace-mapping', '@types/estree', '@types/events',
    '@types/json-schema', '@types/node', '@webassemblyjs/ast', '@webassemblyjs/floating-point-hex-parser',
    '@webassemblyjs/helper-api-error', '@webassemblyjs/helper-buffer', '@webassemblyjs/helper-numbers', '@webassemblyjs/helper-wasm-bytecode',
    '@webassemblyjs/helper-wasm-section', '@webassemblyjs/ieee754', '@webassemblyjs/leb128', '@webassemblyjs/utf8',
    '@webassemblyjs/wasm-edit', '@webassemblyjs/wasm-gen', '@webassemblyjs/wasm-opt', '@webassemblyjs/wasm-parser',
    '@webassemblyjs/wast-printer', '@xtuc/ieee754', '@xtuc/long', 'acorn',
    'acorn-import-attributes', 'ajv', 'ajv-keywords', 'browserslist',
    'buffer-from', 'caniuse-lite', 'chrome-trace-event', 'commander',
    'electron-to-chromium', 'enhanced-resolve', 'es-module-lexer', 'escalade',
    'eslint-scope', 'esrecurse', 'estraverse', 'events',
    'fast-deep-equal', 'fast-json-stable-stringify', 'glob-to-regexp', 'graceful-fs',
    'has-flag', 'jest-worker', 'json-parse-even-better-errors', 'json-schema-traverse',
    'loader-runner', 'merge-stream', 'mime-db', 'mime-types',
    'neo-async', 'node-releases', 'picocolors', 'punycode',
    'randombytes', 'safe-buffer', 'schema-utils', 'serialize-javascript',
    'source-map', 'source-map-support', 'supports-color', 'tapable',
    'terser', 'terser-webpack-plugin', 'tslib', 'undici-types',
    'update-browserslist-db', 'uri-js', 'watchpack', 'webpack',
    'webpack-sources'
    )
),
req AS (
  SELECT SnapshotAt, Name, Version, Dependencies, PeerDependencies, OptionalDependencies
  FROM `bigquery-public-data.deps_dev_v1.NPMRequirements`
  WHERE DATE(SnapshotAt) IN (DATE '2024-08-19', DATE '2024-08-29', DATE '2024-09-02', DATE '2024-09-09')
    AND SnapshotAt IN (TIMESTAMP '2024-08-19 21:00:43.354481+00', TIMESTAMP '2024-08-29 04:39:16.121656+00', TIMESTAMP '2024-09-02 21:00:45.355914+00', TIMESTAMP '2024-09-09 21:00:43.146231+00')
    AND Name IN (
    '@jridgewell/gen-mapping', '@jridgewell/resolve-uri', '@jridgewell/set-array', '@jridgewell/source-map',
    '@jridgewell/sourcemap-codec', '@jridgewell/trace-mapping', '@types/estree', '@types/events',
    '@types/json-schema', '@types/node', '@webassemblyjs/ast', '@webassemblyjs/floating-point-hex-parser',
    '@webassemblyjs/helper-api-error', '@webassemblyjs/helper-buffer', '@webassemblyjs/helper-numbers', '@webassemblyjs/helper-wasm-bytecode',
    '@webassemblyjs/helper-wasm-section', '@webassemblyjs/ieee754', '@webassemblyjs/leb128', '@webassemblyjs/utf8',
    '@webassemblyjs/wasm-edit', '@webassemblyjs/wasm-gen', '@webassemblyjs/wasm-opt', '@webassemblyjs/wasm-parser',
    '@webassemblyjs/wast-printer', '@xtuc/ieee754', '@xtuc/long', 'acorn',
    'acorn-import-attributes', 'ajv', 'ajv-keywords', 'browserslist',
    'buffer-from', 'caniuse-lite', 'chrome-trace-event', 'commander',
    'electron-to-chromium', 'enhanced-resolve', 'es-module-lexer', 'escalade',
    'eslint-scope', 'esrecurse', 'estraverse', 'events',
    'fast-deep-equal', 'fast-json-stable-stringify', 'glob-to-regexp', 'graceful-fs',
    'has-flag', 'jest-worker', 'json-parse-even-better-errors', 'json-schema-traverse',
    'loader-runner', 'merge-stream', 'mime-db', 'mime-types',
    'neo-async', 'node-releases', 'picocolors', 'punycode',
    'randombytes', 'safe-buffer', 'schema-utils', 'serialize-javascript',
    'source-map', 'source-map-support', 'supports-color', 'tapable',
    'terser', 'terser-webpack-plugin', 'tslib', 'undici-types',
    'update-browserslist-db', 'uri-js', 'watchpack', 'webpack',
    'webpack-sources'
    )
)
SELECT
  SnapshotAt, COUNT(*) AS rows_total, COUNT(DISTINCT Name) AS packages,
  COUNTIF(req.Name IS NOT NULL) AS requirements_rows,
  COUNTIF(UpstreamPublishedAt IS NULL) AS missing_times,
  COUNTIF(DependencyError) AS dependency_errors,
  TO_HEX(SHA256(STRING_AGG(CONCAT(Name, '@', Version), '\n'
    ORDER BY Name, Version))) AS version_sha256,
  TO_HEX(SHA256(STRING_AGG(CONCAT(Name, '@', Version, '|',
    IFNULL(FORMAT_TIMESTAMP('%Y-%m-%dT%H:%M:%E3SZ', UpstreamPublishedAt, 'UTC'), '')), '\n'
    ORDER BY Name, Version))) AS timestamp_ms_sha256,
  TO_HEX(SHA256(STRING_AGG(CONCAT(Name, '@', Version, '|',
    IFNULL(FORMAT_TIMESTAMP('%Y-%m-%dT%H:%M:%SZ', UpstreamPublishedAt, 'UTC'), '')), '\n'
    ORDER BY Name, Version))) AS timestamp_seconds_sha256
FROM versions LEFT JOIN req USING (SnapshotAt, Name, Version)
GROUP BY SnapshotAt
ORDER BY SnapshotAt;

-- Key release publication times and observed exports (no claim about ingestion time).
WITH versions AS (
  SELECT SnapshotAt, Name, Version, UpstreamPublishedAt, DependenciesProcessed, DependencyError
  FROM `bigquery-public-data.deps_dev_v1.PackageVersions`
  WHERE System = 'NPM' AND DATE(SnapshotAt) IN (DATE '2024-08-19', DATE '2024-08-29', DATE '2024-09-02', DATE '2024-09-09')
    AND SnapshotAt IN (TIMESTAMP '2024-08-19 21:00:43.354481+00', TIMESTAMP '2024-08-29 04:39:16.121656+00', TIMESTAMP '2024-09-02 21:00:45.355914+00', TIMESTAMP '2024-09-09 21:00:43.146231+00')
    AND Name IN (
    '@jridgewell/gen-mapping', '@jridgewell/resolve-uri', '@jridgewell/set-array', '@jridgewell/source-map',
    '@jridgewell/sourcemap-codec', '@jridgewell/trace-mapping', '@types/estree', '@types/events',
    '@types/json-schema', '@types/node', '@webassemblyjs/ast', '@webassemblyjs/floating-point-hex-parser',
    '@webassemblyjs/helper-api-error', '@webassemblyjs/helper-buffer', '@webassemblyjs/helper-numbers', '@webassemblyjs/helper-wasm-bytecode',
    '@webassemblyjs/helper-wasm-section', '@webassemblyjs/ieee754', '@webassemblyjs/leb128', '@webassemblyjs/utf8',
    '@webassemblyjs/wasm-edit', '@webassemblyjs/wasm-gen', '@webassemblyjs/wasm-opt', '@webassemblyjs/wasm-parser',
    '@webassemblyjs/wast-printer', '@xtuc/ieee754', '@xtuc/long', 'acorn',
    'acorn-import-attributes', 'ajv', 'ajv-keywords', 'browserslist',
    'buffer-from', 'caniuse-lite', 'chrome-trace-event', 'commander',
    'electron-to-chromium', 'enhanced-resolve', 'es-module-lexer', 'escalade',
    'eslint-scope', 'esrecurse', 'estraverse', 'events',
    'fast-deep-equal', 'fast-json-stable-stringify', 'glob-to-regexp', 'graceful-fs',
    'has-flag', 'jest-worker', 'json-parse-even-better-errors', 'json-schema-traverse',
    'loader-runner', 'merge-stream', 'mime-db', 'mime-types',
    'neo-async', 'node-releases', 'picocolors', 'punycode',
    'randombytes', 'safe-buffer', 'schema-utils', 'serialize-javascript',
    'source-map', 'source-map-support', 'supports-color', 'tapable',
    'terser', 'terser-webpack-plugin', 'tslib', 'undici-types',
    'update-browserslist-db', 'uri-js', 'watchpack', 'webpack',
    'webpack-sources'
    )
),
wanted AS (SELECT * FROM UNNEST([
  STRUCT('caniuse-lite' AS name, '1.0.30001657' AS version),
  STRUCT('caniuse-lite' AS name, '1.0.30001658' AS version),
  STRUCT('electron-to-chromium' AS name, '1.5.15' AS version),
  STRUCT('electron-to-chromium' AS name, '1.5.16' AS version),
  STRUCT('escalade' AS name, '3.1.2' AS version),
  STRUCT('escalade' AS name, '3.2.0' AS version),
  STRUCT('eslint-scope' AS name, '5.1.1' AS version),
  STRUCT('esrecurse' AS name, '4.3.0' AS version),
  STRUCT('estraverse' AS name, '4.3.0' AS version),
  STRUCT('estraverse' AS name, '5.2.0' AS version),
  STRUCT('picocolors' AS name, '1.0.1' AS version),
  STRUCT('picocolors' AS name, '1.1.0' AS version),
  STRUCT('webpack' AS name, '5.94.0' AS version)
]))
SELECT w.name AS package, w.version, MIN(v.UpstreamPublishedAt) AS published_at,
  COUNT(DISTINCT v.UpstreamPublishedAt) AS distinct_times,
  ARRAY_AGG(v.SnapshotAt IGNORE NULLS ORDER BY v.SnapshotAt) AS snapshots_seen
FROM wanted w LEFT JOIN versions v ON w.name = v.Name AND w.version = v.Version
GROUP BY w.name, w.version
ORDER BY w.name, w.version;

-- Check the provider's actual historical requirement coverage.
SELECT table_name,
  MIN(SAFE.PARSE_DATE('%Y%m%d', partition_id)) AS earliest_daily_partition,
  MAX(SAFE.PARSE_DATE('%Y%m%d', partition_id)) AS newest_daily_partition,
  COUNTIF(SAFE.PARSE_DATE('%Y%m%d', partition_id)
    BETWEEN DATE '2024-08-19' AND DATE '2024-09-09') AS partitions_in_target_range,
  SUM(IF(SAFE.PARSE_DATE('%Y%m%d', partition_id)
    BETWEEN DATE '2024-08-19' AND DATE '2024-09-09', total_rows, 0)) AS rows_in_target_range
FROM `bigquery-public-data.deps_dev_v1.INFORMATION_SCHEMA.PARTITIONS`
WHERE table_name IN ('NPMRequirements', 'PackageVersions')
GROUP BY table_name ORDER BY table_name;

-- Fallback check of root requirement pairs in the archived resolved graphs.
SELECT SnapshotAt, COUNT(*) AS graph_edges,
  COUNTIF(`From`.Name = 'webpack' AND `From`.Version = '5.94.0') AS direct_edges,
  TO_HEX(SHA256(STRING_AGG(IF(`From`.Name = 'webpack' AND `From`.Version = '5.94.0',
    CONCAT(`To`.Name, '|', Requirement), NULL), '\n'
    ORDER BY `To`.Name, Requirement))) AS direct_requirement_sha256
FROM `bigquery-public-data.deps_dev_v1.DependencyGraphEdges`
WHERE System = 'NPM' AND Name = 'webpack' AND Version = '5.94.0'
  AND DATE(SnapshotAt) IN (DATE '2024-08-19', DATE '2024-08-29', DATE '2024-09-02', DATE '2024-09-09')
  AND SnapshotAt IN (TIMESTAMP '2024-08-19 21:00:43.354481+00', TIMESTAMP '2024-08-29 04:39:16.121656+00', TIMESTAMP '2024-09-02 21:00:45.355914+00', TIMESTAMP '2024-09-09 21:00:43.146231+00')
GROUP BY SnapshotAt ORDER BY SnapshotAt;
