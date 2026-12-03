import { expect, it, vi } from "vitest";
import { readFilePage } from "./file-access";
import { fetchJson } from "./http";

vi.mock("./http", () => ({ fetchJson: vi.fn() }));

it("fills a display page, skips empty scans during lookahead and resumes before the next matching file", async () => {
  const cursor = (id: number) => ({
    before: "2026-12-01T01:02:03Z",
    before_id: String(id),
  });
  const events = (path: string) => [{ requests: [{ path }] }];
  const fetch = vi.mocked(fetchJson);
  fetch
    .mockResolvedValueOnce({ events: events("a"), next: cursor(1) })
    .mockResolvedValueOnce({ events: events("b"), next: cursor(2) })
    .mockResolvedValueOnce({ events: [], next: cursor(3) })
    .mockResolvedValueOnce({ events: events("c"), next: null })
    .mockResolvedValueOnce({ events: events("c"), next: null });
  const signal = new AbortController().signal;
  const first = await readFilePage("operation=write&q=hello", null, 2, signal);
  expect(first.events).toEqual([...events("a"), ...events("b")]);
  expect(first.next).toEqual(cursor(3));
  const second = await readFilePage("operation=write&q=hello", first.next, 2, signal);
  expect(second.events).toEqual(events("c"));
  expect(second.next).toBeNull();
  for (const [url, init] of fetch.mock.calls) {
    expect(String(url)).toContain("operation=write&q=hello");
    expect(init?.signal).toBe(signal);
  }
});
