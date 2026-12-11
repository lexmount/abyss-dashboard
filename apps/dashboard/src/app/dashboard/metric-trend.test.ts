import { describe, expect, it } from "vitest";
import type { SummaryRow } from "@/api/usage";
import { activityByDay } from "./metric-trend";

const row = (day: string, agent: string, sessions: number, requests: number) =>
  ({ day, agent_name: agent, sessions, requests }) as SummaryRow;

describe("activityByDay", () => {
  it("adds a day's Agents up and fills the range's empty days", () => {
    const from = new Date(2026, 11, 1).toISOString();
    const to = new Date(2026, 11, 4).toISOString();
    const days = activityByDay(
      [row("2026-12-01", "codex", 2, 5), row("2026-12-01", "claude-code", 1, 3)],
      { from, to },
    );
    expect(days).toEqual([
      { day: "2026-12-01", sessions: 3, requests: 8, agents: 2 },
      { day: "2026-12-02", sessions: 0, requests: 0, agents: 0 },
      { day: "2026-12-03", sessions: 0, requests: 0, agents: 0 },
    ]);
  });

  it("starts an open range at its first day with events", () => {
    const days = activityByDay(
      [row("2026-12-02", "codex", 1, 1)],
      {},
      new Date(2026, 11, 3, 12),
    );
    expect(days.map((day) => day.day)).toEqual(["2026-12-02", "2026-12-03"]);
  });
});
