import { expect, it } from "vitest";
import { groupCacheRows } from "./cache-read-model";

it("weights buckets by measured inputs, separates providers and preserves unknown volume", () => {
  const row = {
    model: "demo",
    provider: "a",
    bucket: 0,
    cache_read_tokens: 40,
    comparable_input_tokens: 100,
    unknown_events: 0,
  };
  const groups = groupCacheRows([
    row,
    {
      ...row,
      bucket: 1,
      cache_read_tokens: 0,
      comparable_input_tokens: 10,
      unknown_events: 2,
    },
    {
      ...row,
      provider: "b",
      comparable_input_tokens: 0,
      cache_read_tokens: 0,
      unknown_events: 1,
    },
  ]);
  expect(groups.map((g) => [g.read, g.input, g.unknown])).toEqual([
    [40, 110, 2],
    [0, 0, 1],
  ]);
  expect(groups[0].buckets.size).toBe(2);
});
