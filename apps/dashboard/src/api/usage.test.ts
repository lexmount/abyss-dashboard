import { afterEach, describe, expect, it, vi } from "vitest";
import {
  fetchDailyActivity,
  fetchDailyTokenUsage,
  fetchRawEvents,
  fetchEventLocation,
  fetchSessionStructure,
  fetchUsageEvent,
  fetchUsageSummary,
  listSessions,
  searchSessions,
  searchWithinSession,
} from "@/api/usage";

describe("usage API", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("sends repeated OS choices to cards, charts, events and the session list", async () => {
    const fetchMock = vi.fn((input: RequestInfo | URL) => {
      void input;
      return Promise.resolve(jsonResponse({ rows: [], events: [], items: [] }));
    });
    vi.stubGlobal("fetch", fetchMock);
    const query = { agentName: ["codex"], platform: ["macos", "windows"] };
    await fetchUsageSummary(query, { includeRuntime: true });
    await fetchDailyTokenUsage(query, "UTC");
    await fetchDailyActivity(query, "UTC");
    await fetchRawEvents(query);
    await listSessions({ ...query, sessionPk: ["first", "second"] });
    expect(
      requestUrl(fetchMock.mock.calls.at(-1)?.[0]).searchParams.getAll("session_pk"),
    ).toEqual(["first", "second"]);
    for (const [input] of fetchMock.mock.calls) {
      const params = requestUrl(input).searchParams;
      expect(params.getAll("platform")).toEqual(query.platform);
      expect(params.getAll("agent_name")).toEqual(query.agentName);
    }
  });

  it("requests summary rows with the table group-by dimensions by default", async () => {
    const fetchMock = vi.fn((input: RequestInfo | URL) => {
      void input;
      return Promise.resolve(jsonResponse({ rows: [], next_page_token: null }));
    });
    vi.stubGlobal("fetch", fetchMock);

    await fetchUsageSummary({
      agentName: "codex",
      eventType: "request",
    });

    const url = requestUrl(fetchMock.mock.calls[0]?.[0]);
    expect(url.pathname).toBe("/api/v1/agent-usage/summary");
    expect(url.searchParams.has("scope")).toBe(false);
    expect(url.searchParams.get("agent_name")).toBe("codex");
    expect(url.searchParams.get("event_type")).toBe("request");
    expect(url.searchParams.get("group_by")).toBe("agent,provider,model");
    expect(url.searchParams.get("limit")).toBe("500");
    expect(url.searchParams.has("include_runtime")).toBe(false);
  });

  it("opts into timing only for the personal metrics", async () => {
    const fetchMock = vi.fn((input: RequestInfo | URL) => {
      void input;
      return Promise.resolve(jsonResponse({ rows: [], estimated_runtime_ms: 1234 }));
    });
    vi.stubGlobal("fetch", fetchMock);
    const summary = await fetchUsageSummary({}, { includeRuntime: true });
    expect(
      requestUrl(fetchMock.mock.calls[0]?.[0]).searchParams.get("include_runtime"),
    ).toBe("true");
    expect(summary.estimated_runtime_ms).toBe(1234);
  });

  it("allows callers to request chart-specific group-by dimensions", async () => {
    const fetchMock = vi.fn((input: RequestInfo | URL) => {
      void input;
      return Promise.resolve(jsonResponse({ rows: [], next_page_token: null }));
    });
    vi.stubGlobal("fetch", fetchMock);

    await fetchUsageSummary({}, { groupBy: ["day"] });

    const url = requestUrl(fetchMock.mock.calls[0]?.[0]);
    expect(url.pathname).toBe("/api/v1/agent-usage/summary");
    expect(url.searchParams.get("group_by")).toBe("day");
    expect(url.searchParams.get("limit")).toBe("500");
  });

  it("asks for token usage by day in the given time zone", async () => {
    const fetchMock = vi.fn((input: RequestInfo | URL) => {
      void input;
      return Promise.resolve(jsonResponse({ rows: [], next_page_token: null }));
    });
    vi.stubGlobal("fetch", fetchMock);

    await fetchDailyTokenUsage(
      { agentName: "codex", from: "2026-06-26T16:00:00Z", to: "2026-07-02T08:00:00Z" },
      "Asia/Shanghai",
    );

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const url = requestUrl(fetchMock.mock.calls[0]?.[0]);
    expect(url.pathname).toBe("/api/v1/agent-usage/summary");
    expect(url.searchParams.get("group_by")).toBe("day");
    expect(url.searchParams.get("tz")).toBe("Asia/Shanghai");
    expect(url.searchParams.get("fields")).toBe("token_usage");
    expect(url.searchParams.get("agent_name")).toBe("codex");
    expect(url.searchParams.get("from")).toBe("2026-06-26T16:00:00Z");
    expect(url.searchParams.get("to")).toBe("2026-07-02T08:00:00Z");
  });

  it("requests raw events without product scope parameters", async () => {
    const fetchMock = vi.fn((input: RequestInfo | URL) => {
      void input;
      return Promise.resolve(jsonResponse({ events: [], next_page_token: null }));
    });
    vi.stubGlobal("fetch", fetchMock);

    await fetchRawEvents({ sessionId: "session-1" });

    const url = requestUrl(fetchMock.mock.calls[0]?.[0]);
    expect(url.pathname).toBe("/api/v1/agent-usage/events");
    expect(url.searchParams.has("scope")).toBe(false);
    expect(url.searchParams.get("session_id")).toBe("session-1");
    expect(url.searchParams.get("limit")).toBe("100");
    // Lists ask for events without their request bodies.
    expect(url.searchParams.get("fields")).toBe("list");
  });

  it("repeats a filter key for each chosen value and skips blank ones", async () => {
    const fetchMock = vi.fn((input: RequestInfo | URL) => {
      void input;
      return Promise.resolve(jsonResponse({ events: [], next_page_token: null }));
    });
    vi.stubGlobal("fetch", fetchMock);

    await fetchRawEvents({
      agentName: ["claude-code", "codex"],
      sessionId: ["session-1", " "],
      provider: [],
      model: ["gpt-5", "claude-opus"],
    });

    const url = requestUrl(fetchMock.mock.calls[0]?.[0]);
    expect(url.searchParams.getAll("agent_name")).toEqual(["claude-code", "codex"]);
    expect(url.searchParams.getAll("session_id")).toEqual(["session-1"]);
    expect(url.searchParams.has("llm_provider")).toBe(false);
    expect(url.searchParams.getAll("llm_model")).toEqual(["gpt-5", "claude-opus"]);
  });

  it("fetches the header, segments, and turns through the session structure route", async () => {
    const response = { session_pk: "session/1", header: {}, segments: [], turns: [] };
    const fetchMock = vi.fn((input: RequestInfo | URL) => {
      void input;
      return Promise.resolve(jsonResponse(response));
    });
    vi.stubGlobal("fetch", fetchMock);

    await expect(fetchSessionStructure("session/1")).resolves.toEqual(response);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(requestUrl(fetchMock.mock.calls[0]?.[0]).pathname).toBe(
      "/api/v1/agent-usage/sessions/session%2F1/structure",
    );
  });

  it("resolves a stable event link and requests its raw event by primary key", async () => {
    const fetchMock = vi.fn((input: RequestInfo | URL) => {
      void input;
      return Promise.resolve(jsonResponse({}));
    });
    vi.stubGlobal("fetch", fetchMock);

    await fetchEventLocation("event/1");
    await fetchUsageEvent("event/1");

    expect(requestUrl(fetchMock.mock.calls[0]?.[0]).pathname).toBe(
      "/api/v1/agent-usage/events/event%2F1/location",
    );
    expect(requestUrl(fetchMock.mock.calls[1]?.[0]).pathname).toBe(
      "/api/v1/agent-usage/events/event%2F1",
    );
  });

  it("builds the session search request from traditional search filters", async () => {
    const fetchMock = vi.fn((input: RequestInfo | URL) => {
      void input;
      return Promise.resolve(
        jsonResponse({
          query: "timeout",
          total_sessions: 0,
          page: 2,
          page_size: 20,
          has_more: false,
          items: [],
        }),
      );
    });
    vi.stubGlobal("fetch", fetchMock);

    await searchSessions({
      q: " timeout ",
      from: "2026-08-01T00:00:00Z",
      agentName: "claude-code",
      provider: "anthropic",
      model: "claude-opus",
      eventType: "response",
      page: 2,
      pageSize: 20,
    });

    const url = requestUrl(fetchMock.mock.calls[0]?.[0]);
    expect(url.pathname).toBe("/api/v1/agent-usage/search");
    expect(url.searchParams.get("q")).toBe("timeout");
    expect(url.searchParams.get("from")).toBe("2026-08-01T00:00:00Z");
    expect(url.searchParams.get("agent_name")).toBe("claude-code");
    expect(url.searchParams.get("llm_provider")).toBe("anthropic");
    expect(url.searchParams.get("llm_model")).toBe("claude-opus");
    expect(url.searchParams.get("event_type")).toBe("response");
    expect(url.searchParams.get("page")).toBe("2");
    expect(url.searchParams.get("page_size")).toBe("20");
  });

  it("searches within one session by its primary key with the query alone", async () => {
    const fetchMock = vi.fn((input: RequestInfo | URL) => {
      void input;
      return Promise.resolve(
        jsonResponse({ query: "a b", texts: [], hits: [], truncated: false }),
      );
    });
    vi.stubGlobal("fetch", fetchMock);

    await searchWithinSession("session/1", "a b&c");

    const url = requestUrl(fetchMock.mock.calls[0]?.[0]);
    expect(url.pathname).toBe("/api/v1/agent-usage/sessions/session%2F1/search");
    expect([...url.searchParams]).toEqual([["q", "a b&c"]]);
  });
});

function requestUrl(input: unknown): URL {
  if (typeof input !== "string") {
    throw new Error("expected fetch URL string");
  }
  return new URL(input, "http://127.0.0.1");
}

function jsonResponse(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    headers: {
      "Content-Type": "application/json",
    },
  });
}
