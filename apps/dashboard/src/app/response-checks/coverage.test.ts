import { afterEach, describe, expect, it, vi } from "vitest";
import { assistantText, classify, preview, readText } from "./coverage";
import { advance } from "./checkpoint";

afterEach(() => vi.unstubAllGlobals());

describe("historical response checks", () => {
  const entries = [
    { role: "user", text: "ERR-42" },
    { role: "reasoning", text: "ERR-42" },
    { role: "tool_call", text: "ERR-42" },
    { role: "assistant", text: "err-42" },
  ];
  it("checks only complete captured assistant text, with literal case-sensitive matching", () => {
    const read = (completeness: string, omitted: string[]) =>
      assistantText({ conversation: { entries, completeness }, omitted });
    expect(classify(read("complete", []), "ERR-42")).toBe("clear");
    expect(classify(read("complete", ["images"]), "err-42")).toBe("matched");
    expect(classify(read("partial", []), "err-42")).toBe("skipped");
    expect(classify(read("complete", ["conversation_text"]), "err-42")).toBe("skipped");
    expect(assistantText({ omitted: [] })).toEqual([]);
  });

  it("freezes unique original events across overlapping pages within the selected bounds", async () => {
    const row = (id: string) => ({
      id,
      event_id: "external-" + id,
      session_pk: "session",
    });
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(
        Response.json({ events: [row("a"), row("b")], next_page_token: "2" }),
      )
      .mockResolvedValueOnce(
        Response.json({
          events: [row("b"), row("c"), row("d")],
          next_page_token: null,
        }),
      );
    vi.stubGlobal("fetch", fetch);
    const scope = {
      from: "2026-01-01T00:00:00Z",
      to: "2026-01-08T00:00:00Z",
      model: "test/model",
      code: "E42",
    };
    const manifest = await preview(scope, new AbortController().signal);
    expect(manifest.ids).toEqual(["a", "b", "c", "d"]);
    expect(manifest.samples.map((s) => s.id)).toEqual(["a", "b", "c"]);
    const params = new URL(fetch.mock.calls[1][0], "http://localhost").searchParams;
    expect(Object.fromEntries(params)).toMatchObject({
      from: scope.from,
      to: scope.to,
      llm_model: scope.model,
      event_type: "response",
      offset: "2",
      fields: "list",
    });
    expect(params.has("locate")).toBe(false);
  });

  it("keeps unavailable events separate from retryable service errors", async () => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(Response.json({ error: "gone" }, { status: 404 }))
      .mockResolvedValueOnce(Response.json({ error: "offline" }, { status: 503 }));
    vi.stubGlobal("fetch", fetch);
    const signal = new AbortController().signal;
    expect(await readText("id", signal)).toEqual([]);
    await expect(readText("id", signal)).rejects.toThrow("offline");
  });

  it("resumes the same totals after a saved checkpoint", () => {
    const start = { run: "r", checked: 0, matched: 0, skipped: 0 };
    const paused = advance(advance(start, "matched"), "clear");
    const resumed = advance(advance(advance(paused, "skipped"), "matched"), "clear");
    expect(paused.checked).toBe(2);
    expect(resumed).toEqual({ run: "r", checked: 5, matched: 2, skipped: 1 });
  });
});
