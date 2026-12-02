import { describe, expect, it, vi } from "vitest";
import { classify, defaultRules, inspectSession } from "./model";
import { fetchEventConversation, fetchSessionTurns } from "@/api/usage";

vi.mock("@/api/usage", () => ({
  fetchSessionTurns: vi.fn(),
  fetchEventConversation: vi.fn(),
}));
describe("topic trial", () => {
  it.each([
    ["Please WRITE  tests for this endpoint", "testing"],
    ["Update the README", "documentation"],
    ["Fix the test environment", "troubleshooting"],
    ["Write tests and update the docs", "unclassified"],
    ["Debugging tools", "unclassified"],
    ["", "unclassified"],
  ])("classifies %s as %s", (text, topic) =>
    expect(classify(text, defaultRules)).toBe(topic),
  );
  it("treats configured metacharacters literally", () => {
    expect(classify("use f(x)", { ...defaultRules, testing: "f(x)" })).toBe("testing");
    expect(classify("use fx", { ...defaultRules, testing: "f(x)" })).toBe(
      "unclassified",
    );
  });
  const session = { session_id: "s", session_pk: "p" };
  const range = { from: "2026-01-02T00:00:00Z", to: "2026-01-03T00:00:00Z" };
  const signal = new AbortController().signal;
  function turn(start: string, event_pk: string) {
    return {
      turn: 1,
      turn_id: null,
      start,
      end: start,
      exchange_count: 1,
      new_context: true,
      executors: [],
      label: { event_pk, entry_index: 3, text: "short preview", length: 123 },
    };
  }
  it("reads the full indexed user entry for the first eligible turn", async () => {
    vi.mocked(fetchSessionTurns).mockResolvedValue({
      session_pk: "p",
      turns: [
        turn("2026-01-01T12:00:00Z", "old"),
        turn(range.from, "source"),
        turn(range.to, "late"),
      ],
    });
    vi.mocked(fetchEventConversation).mockResolvedValue({
      event_pk: "source",
      completeness: "complete",
      entries_total: 4,
      omitted_entries: 3,
      omitted_bytes: 20,
      attachments: [],
      chunks: [{ from: 3, entries: [{ role: "user", text: "Please write tests." }] }],
    });
    expect(await inspectSession(session, range, defaultRules, signal)).toEqual({
      session,
      bucket: "testing",
      event: "source",
      text: "Please write tests.",
    });
    expect(fetchEventConversation).toHaveBeenCalledWith(
      "source",
      { entries: "3" },
      signal,
    );
  });
  it("retains metadata-only and end-boundary sessions without requesting text", async () => {
    vi.mocked(fetchEventConversation).mockClear();
    vi.mocked(fetchSessionTurns).mockResolvedValue({
      session_pk: "p",
      turns: [{ ...turn(range.from, "empty"), label: null }, turn(range.to, "late")],
    });
    expect(await inspectSession(session, range, defaultRules, signal)).toEqual({
      session,
      bucket: "unclassified",
    });
    expect(fetchEventConversation).not.toHaveBeenCalled();
  });
});
