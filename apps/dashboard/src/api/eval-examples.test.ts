import { afterEach, expect, it, vi } from "vitest";
import { readDraft } from "./eval-examples";

afterEach(() => vi.unstubAllGlobals());

it("selects the complete labeled user entry and preserves capture omission", async () => {
  const fetch = vi
    .fn()
    .mockResolvedValue(
      Response.json({
        chunks: [{ from: 3, entries: [{ role: "user", text: "correct this" }] }],
        source_incomplete: true,
        completeness: "complete",
      }),
    );
  vi.stubGlobal("fetch", fetch);
  expect(await readDraft("source", 3)).toEqual({
    input: "correct this",
    incomplete: true,
  });
  expect(fetch.mock.calls[0][0]).toBe(
    "/api/v1/agent-usage/events/source/conversation?entries=3",
  );
});

it("leaves a missing label or tool entry for manual input", async () => {
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockImplementation(() =>
        Promise.resolve(
          Response.json({
            chunks: [
              { from: 0, entries: [{ role: "tool_result", text: "unrelated" }] },
            ],
            completeness: null,
          }),
        ),
      ),
  );
  expect(await readDraft("source", undefined)).toEqual({ input: "", incomplete: true });
  expect(await readDraft("source", 0)).toEqual({ input: "", incomplete: true });
});
