-- Query in a Cloud project with access to bigquery-public-data.deps_dev_v1.
-- Select the nearest complete export on both sides of each date-end cutoff.
WITH targets AS (
  SELECT cutoff
  FROM UNNEST([
    TIMESTAMP '2024-08-22 23:59:59+00', TIMESTAMP '2024-08-29 23:59:59+00',
    TIMESTAMP '2024-09-02 23:59:59+00', TIMESTAMP '2024-09-05 23:59:59+00',
    TIMESTAMP '2024-09-06 23:59:59+00'
  ]) AS cutoff
)
SELECT cutoff,
  MAX(IF(s.Time <= cutoff, s.Time, NULL)) AS at_or_before,
  MIN(IF(s.Time >= cutoff, s.Time, NULL)) AS at_or_after
FROM targets
CROSS JOIN `bigquery-public-data.deps_dev_v1.Snapshots` AS s
GROUP BY cutoff
ORDER BY cutoff;
