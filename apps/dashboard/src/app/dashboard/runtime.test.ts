import { describe, expect, it } from "vitest";
import { formatRuntime, runtimeAxis } from "./runtime";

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

describe("runtime chart scale", () => {
  it.each([
    [999, 1, "1ms"],
    [1000, 1000, "1s"],
    [59999, 1000, "1s"],
    [60000, 60000, "1m"],
    [3600000, 3600000, "1h"],
    [90000000, 3600000, "1h"],
  ] as const)("uses one unit for all columns up to %i ms", (max, divisor, tick) => {
    const axis = runtimeAxis(max, "en-US");
    expect(axis.divisor).toBe(divisor);
    expect(axis.formatTick(1)).toBe(tick);
  });
});
