export interface CacheReadRow {
  bucket: number;
  provider: string;
  model: string;
  cache_read_tokens: number;
  comparable_input_tokens: number;
  unknown_events: number;
}

interface ModelCacheUsage {
  key: string;
  model: string;
  provider: string;
  read: number;
  input: number;
  unknown: number;
  buckets: Map<number, CacheReadRow>;
}

/** Sum disjoint counts before calculating a rate across differently sized buckets. */
export function groupCacheRows(rows: CacheReadRow[]) {
  const groups = new Map<string, ModelCacheUsage>();
  for (const row of rows) {
    const key = JSON.stringify([row.provider, row.model]);
    const group = groups.get(key) ?? {
      key,
      model: row.model,
      provider: row.provider,
      read: 0,
      input: 0,
      unknown: 0,
      buckets: new Map<number, CacheReadRow>(),
    };
    group.read += row.cache_read_tokens;
    group.input += row.comparable_input_tokens;
    group.unknown += row.unknown_events;
    group.buckets.set(row.bucket, row);
    groups.set(key, group);
  }
  return [...groups.values()].sort(
    (a, b) => b.input - a.input || a.key.localeCompare(b.key),
  );
}
