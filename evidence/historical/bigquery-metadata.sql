-- Use the distinct exports from bigquery-nearest.sql as @snapshots
-- (ARRAY<TIMESTAMP>) and bigquery-package-names.json as @names (ARRAY<STRING>).
-- Compare each export to cached versions filtered by the desired cutoff,
-- including upstream publication time, requirement fields, and late arrivals.
SELECT
  p.SnapshotAt, p.Name, p.Version, p.UpstreamPublishedAt,
  TIMESTAMP_DIFF(p.SnapshotAt, p.UpstreamPublishedAt, SECOND) AS age_at_export_seconds,
  p.DependenciesProcessed, p.DependencyError,
  r.Name IS NOT NULL AS has_requirements_row,
  r.Dependencies, r.PeerDependencies, r.OptionalDependencies
FROM `bigquery-public-data.deps_dev_v1.PackageVersions` AS p
LEFT JOIN (
  SELECT SnapshotAt, Name, Version, Dependencies, PeerDependencies, OptionalDependencies
  FROM `bigquery-public-data.deps_dev_v1.NPMRequirements`
  WHERE SnapshotAt IN UNNEST(@snapshots) AND Name IN UNNEST(@names)
) AS r
USING (SnapshotAt, Name, Version)
WHERE p.SnapshotAt IN UNNEST(@snapshots)
  AND p.System = 'NPM'
  AND p.Name IN UNNEST(@names)
ORDER BY p.SnapshotAt, p.Name, p.Version;
