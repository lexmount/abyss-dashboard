import { afterEach, expect, it, vi } from "vitest";
import { readDraft, saveExample, listExamples } from "./eval-examples";

afterEach(() => vi.unstubAllGlobals());
it("loads a source projection and retains its independent capture markers", async () => {
  const draft = {
    input: "First block\nSecond block",
    completeness: "partial",
    omitted: ["images"],
  };
  const fetch = vi.fn().mockResolvedValue(Response.json(draft));
  vi.stubGlobal("fetch", fetch);
  expect(await readDraft("key")).toEqual(draft);
  expect(fetch.mock.calls[0][0]).toBe("/api/v1/agent-usage/eval-examples/source/key");
});
it("writes only confirmed fields and follows the server's dataset cursor", async () => {
  const format = {
    dataset: "time",
    source_event: "source",
    input: "edited",
    expected: "corrected",
  };
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(Response.json(null))
    .mockResolvedValueOnce(Response.json({ items: [], next_before: null }));
  vi.stubGlobal("fetch", fetch);
  await saveExample("submission", format);
  expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual(format);
  const params = new URLSearchParams({ dataset: "time", before: "13" });
  expect(await listExamples(params, new AbortController().signal)).toEqual({
    items: [],
    next_before: null,
  });
  expect(fetch.mock.calls[1][0]).toBe(
    "/api/v1/agent-usage/eval-examples?dataset=time&before=13",
  );
});
