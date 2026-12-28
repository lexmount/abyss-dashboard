import { describe, expect, it } from "vitest";
import { formatRuntime } from "./runtime";

describe("estimated runtime", () => {
  it.each([
    [1, "<1s"],
    [59999, "59s"],
    [62000, "1m 2s"],
    [3600000, "1h 0m"],
    [90120000, "25h 2m"],
  ] as const)("formats %i ms as %s", (ms, expected) => {
    expect(formatRuntime(ms, "en-US")).toBe(expected);
  });
});
