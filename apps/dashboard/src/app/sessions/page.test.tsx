import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { I18nProvider } from "@/contexts/i18n-context";
import type { SessionSearchResponse, SummaryRow } from "@/api/usage";
import SessionsPage, { filtersFromParams, paramsFromFilters } from "./page";

const { fetchUsageSummaryMock, listSessionsMock, searchSessionsMock } = vi.hoisted(
  () => ({
    fetchUsageSummaryMock: vi.fn(),
    listSessionsMock: vi.fn(),
    searchSessionsMock: vi.fn(),
  }),
);

vi.mock("@/api/usage", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/api/usage")>();
  return {
    ...actual,
    fetchUsageSummary: fetchUsageSummaryMock,
    listSessions: listSessionsMock,
    searchSessions: searchSessionsMock,
  };
});

vi.mock("@/components/layouts/base-layout", () => ({
  BaseLayout: ({ children }: { children: ReactNode }) => <>{children}</>,
}));

describe("SessionsPage", () => {
  beforeEach(() => {
    window.localStorage.setItem("abyss-ui-language", "en");
    searchSessionsMock.mockResolvedValue(searchResponse());
    listSessionsMock.mockResolvedValue(listResponse());
    fetchUsageSummaryMock.mockResolvedValue(choicesResponse());
  });

  afterEach(() => {
    cleanup();
    searchSessionsMock.mockReset();
    listSessionsMock.mockReset();
    fetchUsageSummaryMock.mockReset();
  });

  it("lists every session until the user searches for a keyword", async () => {
    renderPage("/sessions");

    const link = await screen.findByRole("link", { name: "019fcfff" });
    expect(link).toHaveAttribute(
      "href",
      "/sessions/019fcfff-ba46-7340-bd15-600791fe583f",
    );
    expect(link).toHaveAttribute("title", "019fcfff-ba46-7340-bd15-600791fe583f");
    const table = within(screen.getByRole("table"));
    expect(table.getByText("Codex")).toBeInTheDocument();
    expect(table.getByText("alice-mbp")).toBeInTheDocument();
    expect(table.getByText("Draw a pelican")).toBeInTheDocument();
    expect(table.getByText("Title generation")).toBeInTheDocument();
    expect(listSessionsMock).toHaveBeenCalledWith(
      expect.objectContaining({ page: 1, pageSize: 20 }),
    );
    expect(searchSessionsMock).not.toHaveBeenCalled();
    // Provider and model narrow the list too; the event filter is gone.
    expect(screen.getByRole("combobox", { name: "Provider" })).toBeEnabled();
    expect(screen.getByRole("combobox", { name: "Model" })).toBeEnabled();
    expect(screen.queryByRole("combobox", { name: "Event" })).not.toBeInTheDocument();
    expect(screen.getByTestId("session-search-filter-grid")).toHaveClass(
      "session-search-filter-grid",
    );
  });

  it("lists only sessions that used the chosen provider and model", async () => {
    renderPage("/sessions?llm_provider=openai&llm_model=gpt-5");

    await screen.findByRole("link", { name: "019fcfff" });
    expect(listSessionsMock).toHaveBeenCalledWith(
      expect.objectContaining({ provider: ["openai"], model: ["gpt-5"] }),
    );
    expect(searchSessionsMock).not.toHaveBeenCalled();
  });

  it("searches and lists with every chosen value from the URL", async () => {
    renderPage(
      "/sessions?q=timeout&agent_name=codex&agent_name=claude-code&llm_model=gpt-5&llm_model=o3",
    );

    expect(await screen.findByText("timeout")).toBeInTheDocument();
    expect(searchSessionsMock).toHaveBeenCalledWith(
      expect.objectContaining({
        q: "timeout",
        agentName: ["codex", "claude-code"],
        provider: [],
        model: ["gpt-5", "o3"],
      }),
    );
    expect(screen.getByRole("combobox", { name: "Agent" })).toHaveTextContent(
      "Codex+1",
    );
  });

  it("applies several agents chosen in the form", async () => {
    Element.prototype.scrollIntoView = vi.fn();
    renderPage("/sessions");
    const user = userEvent.setup();
    await screen.findByRole("link", { name: "019fcfff" });

    await user.click(screen.getByRole("combobox", { name: "Agent" }));
    await user.click(screen.getByRole("option", { name: "Claude Code" }));
    await user.click(screen.getByRole("option", { name: "Codex" }));
    await user.keyboard("{Escape}");
    await user.click(screen.getByRole("button", { name: "Search" }));

    expect(listSessionsMock).toHaveBeenLastCalledWith(
      expect.objectContaining({ agentName: ["claude-code", "codex"], page: 1 }),
    );
  });

  it("renders safe highlights and opens the session with the search carried over", async () => {
    renderPage("/sessions?q=timeout");

    expect(await screen.findByText("timeout")).toBeInTheDocument();
    const link = screen.getByRole("link", { name: /session-provider-id/ });
    expect(link).toHaveAttribute(
      "href",
      "/sessions/019fcfff-ba46-7340-bd15-600791fe583f?q=timeout",
    );
    // A hit opens the session at its own event.
    const [hit] = eventLinks();
    expect(hit).toHaveAttribute(
      "href",
      "/sessions/019fcfff-ba46-7340-bd15-600791fe583f?event=event-1&q=timeout",
    );
    expect(screen.getByText("timeout").tagName).toBe("MARK");
    expect(screen.getByText("1 matching event(s), 1 new")).toBeInTheDocument();
    // A hit in what its event added has no marker.
    expect(hit).not.toHaveTextContent("Context");
    expect(searchSessionsMock).toHaveBeenCalledWith(
      expect.objectContaining({ q: "timeout", page: 1, pageSize: 20 }),
    );
  });

  it("marks a hit that is only in the context its event carried over", async () => {
    const response = searchResponse();
    const [item] = response.items;
    searchSessionsMock.mockResolvedValue({
      ...response,
      items: [
        {
          ...item,
          match_count: 3,
          new_match_count: 1,
          matches: [
            item.matches[0],
            {
              ...item.matches[0],
              event_pk: "event-2",
              event_type: "request",
              new: false,
            },
          ],
        },
      ],
    } satisfies SessionSearchResponse);
    renderPage("/sessions?q=timeout");

    expect(await screen.findByText("3 matching event(s), 1 new")).toBeInTheDocument();
    const hits = eventLinks();
    expect(hits.map((hit) => hit.getAttribute("href"))).toEqual([
      "/sessions/019fcfff-ba46-7340-bd15-600791fe583f?event=event-1&q=timeout",
      "/sessions/019fcfff-ba46-7340-bd15-600791fe583f?event=event-2&q=timeout",
    ]);
    expect(within(hits[0]).queryByText("Context")).toBeNull();
    expect(within(hits[1]).getByText("Context")).toBeInTheDocument();
  });

  it("preserves server recency order across pages, including resumed sessions", async () => {
    const fixture = searchResponse();
    const result = (id: string, startedAt: string) => ({
      ...fixture.items[0],
      session_pk: id,
      session_id: id,
      started_at: startedAt,
      matches: [],
    });
    const firstPage = {
      ...fixture,
      total_sessions: 3,
      has_more: true,
      items: [
        result("resumed-session", "2026-01-01T00:00:00Z"),
        result("recent-session", "2026-08-05T00:00:00Z"),
      ],
    };
    searchSessionsMock.mockImplementation(({ page }: { page: number }) =>
      Promise.resolve(
        page === 1
          ? firstPage
          : {
              ...fixture,
              total_sessions: 3,
              page: 2,
              items: [result("older-session", "2026-07-01T00:00:00Z")],
            },
      ),
    );
    vi.spyOn(window, "scrollTo").mockImplementation(() => {});
    const user = userEvent.setup();
    const orderedLinks = () =>
      screen
        .getAllByRole("link", { name: /-session/ })
        .map((link) => link.getAttribute("href"));

    renderPage("/sessions?q=timeout");
    await screen.findByText("resumed-session");
    expect(orderedLinks()).toEqual([
      "/sessions/resumed-session?q=timeout",
      "/sessions/recent-session?q=timeout",
    ]);
    await user.click(screen.getByRole("button", { name: "Go to next page" }));
    await screen.findByText("older-session");
    expect(orderedLinks()).toEqual(["/sessions/older-session?q=timeout"]);
    expect(searchSessionsMock).toHaveBeenCalledWith(
      expect.objectContaining({ q: "timeout", page: 2, pageSize: 20 }),
    );
    await user.click(screen.getByRole("button", { name: "Go to previous page" }));
    await screen.findByText("resumed-session");
    expect(orderedLinks()[0]).toBe("/sessions/resumed-session?q=timeout");
    vi.mocked(window.scrollTo).mockRestore();
  });

  it("submits the search form through the existing sessions route", async () => {
    renderPage("/sessions");
    const user = userEvent.setup();

    await user.type(
      screen.getByRole("textbox", { name: "Search keywords" }),
      "timeout",
    );
    await user.click(screen.getByRole("button", { name: "Search" }));

    expect(await screen.findByText("timeout")).toBeInTheDocument();
    expect(searchSessionsMock).toHaveBeenCalledWith(
      expect.objectContaining({ q: "timeout" }),
    );
  });
});

describe("session search URL parameters", () => {
  it("keeps only active filters and omits the first page", () => {
    const params = paramsFromFilters(
      {
        q: " timeout ",
        time: { preset: "any", from: "2026-09-01T08:30", to: "2026-09-07T18:00" },
        agentNames: ["codex", "claude-code"],
        providers: [],
        models: ["gpt-5", " "],
      },
      1,
    );

    expect(params.toString()).toBe(
      "q=timeout&agent_name=codex&agent_name=claude-code&llm_model=gpt-5",
    );
    expect(filtersFromParams(params)).toMatchObject({
      agentNames: ["codex", "claude-code"],
      providers: [],
      models: ["gpt-5"],
    });
  });

  it("writes custom date-time bounds only for the custom time range", () => {
    const base = {
      q: "timeout",
      agentNames: [],
      providers: [],
      models: [],
    };
    const dates = { from: "2026-09-01T08:30", to: "2026-09-07T18:00" };

    expect(
      paramsFromFilters({ ...base, time: { preset: "7d", ...dates } }, 1).toString(),
    ).toBe("q=timeout&range=7d");
    expect(
      paramsFromFilters(
        { ...base, time: { preset: "custom", ...dates } },
        1,
      ).toString(),
    ).toBe("q=timeout&range=custom&from=2026-09-01T08%3A30&to=2026-09-07T18%3A00");
  });

  it("reads legacy date-time links as a custom range", () => {
    const filters = filtersFromParams(
      new URLSearchParams("q=x&from=2026-09-01T08:30&to=2026-09-07T18:00"),
    );

    expect(filters.time).toEqual({
      preset: "custom",
      from: "2026-09-01T08:30",
      to: "2026-09-07T18:00",
    });
  });
});

/** The result links that open a session at one of its events. */
function eventLinks() {
  return screen
    .getAllByRole("link")
    .filter((link) => link.getAttribute("href")?.includes("event="));
}

function renderPage(initialEntry: string) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <I18nProvider>
        <MemoryRouter initialEntries={[initialEntry]}>
          <Routes>
            <Route path="/sessions" element={<SessionsPage />} />
          </Routes>
        </MemoryRouter>
      </I18nProvider>
    </QueryClientProvider>,
  );
}

function searchResponse(): SessionSearchResponse {
  return {
    query: "timeout",
    total_sessions: 1,
    page: 1,
    page_size: 20,
    has_more: false,
    items: [
      {
        session_pk: "019fcfff-ba46-7340-bd15-600791fe583f",
        session_id: "session-provider-id",
        title: null,
        agent_name: "codex",
        agent_version: "0.12.0",
        host_name: "alice-mbp",
        platform: "macos",
        started_at: "2026-08-05T10:00:00Z",
        ended_at: "2026-08-05T10:10:00Z",
        providers: ["openai"],
        models: ["gpt-5"],
        match_count: 1,
        new_match_count: 1,
        matches: [
          {
            event_pk: "event-1",
            event_type: "response",
            llm_provider: "openai",
            llm_model: "gpt-5",
            observed_at: "2026-08-05T10:05:00Z",
            new: true,
            fragments: [
              {
                segments: [
                  { text: "Fix ", highlighted: false },
                  { text: "timeout", highlighted: true },
                  { text: " handling", highlighted: false },
                ],
              },
            ],
          },
        ],
      },
    ],
  };
}

function listResponse() {
  return {
    total_sessions: 1,
    page: 1,
    page_size: 20,
    has_more: false,
    items: [
      {
        session_pk: "019fcfff-ba46-7340-bd15-600791fe583f",
        session_id: "019fcfff-ba46-7340-bd15-600791fe583f",
        agent_name: "codex",
        agent_version: "0.8.1",
        host_name: "alice-mbp",
        platform: "macos",
        started_at: "2026-09-01T00:00:00Z",
        ended_at: null,
        last_activity_at: "2026-09-02T00:00:00Z",
        turns: 3,
        events: 12,
        total_tokens: 45000,
        title: {
          event_pk: "request-1",
          entry_index: 0,
          text: "Draw a pelican",
          length: "Draw a pelican".length,
        },
        purpose: "title_generation",
      },
    ],
  };
}

/** Summary behind the filter choices: one row per Agent, provider, and model. */
function choicesResponse() {
  const row = (
    agent_name: string,
    llm_model: string,
    total_tokens: number,
  ): SummaryRow => ({
    agent_name,
    llm_provider: "openai",
    llm_model,
    sessions: 1,
    requests: 1,
    responses: 1,
    input_tokens: 0,
    output_tokens: 0,
    cache_read_tokens: 0,
    cache_write_tokens: 0,
    reasoning_tokens: 0,
    total_tokens,
  });
  return {
    from: null,
    to: null,
    group_by: ["provider", "model", "agent"],
    rows: [row("claude-code", "o3", 20), row("codex", "gpt-5", 10)],
    next_page_token: null,
  };
}
