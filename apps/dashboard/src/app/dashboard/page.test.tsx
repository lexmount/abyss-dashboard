import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { I18nProvider } from "@/contexts/i18n-context";
import { agentChoices, modelChoices, rowsOfAgents } from "@/lib/usage-choices";
import {
  type DailyTokenUsageRow,
  type UsageEventListItem,
  type SummaryRow,
} from "@/api/usage";
import {
  chartRowsByDay,
  RawEventsTable,
  tokenChartDateWindow,
  UsageDashboard,
} from "./page";

const {
  fetchDailyActivityMock,
  fetchDailyTokenUsageMock,
  fetchRawEventsMock,
  fetchUsageSummaryMock,
} = vi.hoisted(() => ({
  fetchDailyActivityMock: vi.fn(),
  fetchDailyTokenUsageMock: vi.fn(),
  fetchRawEventsMock: vi.fn(),
  fetchUsageSummaryMock: vi.fn(),
}));

vi.mock("@/api/usage", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/api/usage")>();
  return {
    ...actual,
    fetchDailyActivity: fetchDailyActivityMock,
    fetchDailyTokenUsage: fetchDailyTokenUsageMock,
    fetchRawEvents: fetchRawEventsMock,
    fetchUsageSummary: fetchUsageSummaryMock,
  };
});

vi.mock("@/components/layouts/base-layout", () => ({
  BaseLayout: ({
    children,
    headerAction,
  }: {
    children: ReactNode;
    headerAction?: ReactNode;
  }) => (
    <>
      {headerAction}
      {children}
    </>
  ),
}));

describe("RawEventsTable", () => {
  beforeEach(() => {
    window.localStorage.setItem("abyss-ui-language", "en");
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("links each event to its session and shows the turn column", () => {
    renderRawEventsTable([
      {
        ...baseUsageEvent,
        session_pk: "session-response-pk",
      },
    ]);

    expect(screen.getByRole("columnheader", { name: "Turn" })).toBeInTheDocument();
    expect(screen.queryByText(/Turn 7/)).toBeNull();
    expect(
      screen
        .getAllByRole("link")
        .some(
          (link) =>
            link.getAttribute("href") ===
            "/sessions/session-response-pk?event=event-request",
        ),
    ).toBe(true);
  });

  it("names each located event's turn by its number, or as in no turn", () => {
    const location = { segment: "a", segment_kind: "root", exchange: "a" } as const;
    renderRawEventsTable([
      { ...baseUsageEvent, location: { ...location, turn: 7 } },
      { ...baseUsageEvent, id: "event-other", location: { ...location, turn: null } },
    ]);

    expect(screen.getByRole("link", { name: /Turn 7/ })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /No turn/ })).toBeInTheDocument();
  });

  it("renders agent and device context columns without crowding the session cell", () => {
    renderRawEventsTable([
      {
        ...baseUsageEvent,
        agent: { name: "codex", version: "0.8.1" },
        device: { host_name: "alice-mbp", platform: "macos", os_version: null },
      },
    ]);

    expect(screen.getByRole("columnheader", { name: "Agent" })).toBeInTheDocument();
    expect(
      screen.getByRole("columnheader", { name: "Platform / Host" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Codex")).toBeInTheDocument();
    expect(screen.getByText("0.8.1")).toBeInTheDocument();
    expect(screen.getByText("macos")).toBeInTheDocument();
    expect(screen.getByText("alice-mbp")).toBeInTheDocument();
  });

  it("renders Claude Desktop events under their own Agent name", () => {
    renderRawEventsTable([
      {
        ...baseUsageEvent,
        agent: { name: "claude-desktop", version: "Desktop/0.14.7" },
      },
    ]);

    expect(screen.getByText("Claude Desktop")).toBeInTheDocument();
    expect(screen.queryByText("Claude Code")).not.toBeInTheDocument();
    expect(screen.getByText("Desktop/0.14.7")).toBeInTheDocument();
  });

  it("shows unknown when the event host name is unavailable", () => {
    renderRawEventsTable([
      {
        ...baseUsageEvent,
        device: { ...baseUsageEvent.device, host_name: null },
      },
    ]);

    expect(screen.getByText("unknown")).toBeInTheDocument();
  });
});

describe("token chart rows", () => {
  it("fills missing days across the selected range", () => {
    const dateWindow = tokenChartDateWindow("7d", new Date(2026, 6, 1, 9, 18));
    const rows = chartRowsByDay(
      [
        {
          ...baseDailyTokenUsageRow,
          day: "2026-07-01",
          input_tokens: 687,
          output_tokens: 170,
          cache_read_tokens: 190_000,
          cache_write_tokens: 2_000,
          total_tokens: 192_857,
        },
      ],
      dateWindow.days,
    );

    expect(rows).toHaveLength(7);
    expect(rows[0]).toEqual({
      day: "2026-06-25",
      input_tokens: 0,
      cache_read_tokens: 0,
      cache_write_tokens: 0,
      output_tokens: 0,
      total_tokens: 0,
    });
    expect(rows[6]).toEqual({
      day: "2026-07-01",
      input_tokens: 687,
      cache_read_tokens: 190_000,
      cache_write_tokens: 2_000,
      output_tokens: 170,
      total_tokens: 192_857,
    });
  });
});

describe("tokenChartDateWindow", () => {
  it("lists the range's local days, starting at the first day's midnight", () => {
    const now = new Date(2026, 6, 1, 9, 18);
    const { days, from } = tokenChartDateWindow("7d", now);

    expect(days).toEqual([
      "2026-06-25",
      "2026-06-26",
      "2026-06-27",
      "2026-06-28",
      "2026-06-29",
      "2026-06-30",
      "2026-07-01",
    ]);
    expect(from).toBe(new Date(2026, 5, 25).toISOString());
  });
});

describe("UsageDashboard", () => {
  beforeEach(() => {
    window.localStorage.setItem("abyss-ui-language", "en");
    fetchUsageSummaryMock.mockResolvedValue({
      from: null,
      to: null,
      group_by: [],
      rows: [],
      next_page_token: null,
    });
    fetchDailyTokenUsageMock.mockResolvedValue({
      from: null,
      to: null,
      group_by: ["day"],
      rows: [baseDailyTokenUsageRow],
      next_page_token: null,
    });
    fetchRawEventsMock.mockResolvedValue({ events: [], next_page_token: null });
    fetchDailyActivityMock.mockResolvedValue({
      from: null,
      to: null,
      group_by: ["day", "agent"],
      rows: [],
      next_page_token: null,
    });
  });

  afterEach(() => {
    cleanup();
    fetchDailyActivityMock.mockReset();
    fetchUsageSummaryMock.mockReset();
    fetchDailyTokenUsageMock.mockReset();
    fetchRawEventsMock.mockReset();
  });

  it("pages recent events through the backend", async () => {
    fetchUsageSummaryMock.mockResolvedValue({
      from: null,
      to: null,
      group_by: [],
      rows: [{ ...baseSummaryRow, requests: 13, responses: 12 }],
      next_page_token: null,
    });
    fetchRawEventsMock.mockImplementation(
      (_query: unknown, page: { limit: number; offset: number }) =>
        Promise.resolve({
          events: [{ ...baseUsageEvent, id: `event-${page.offset}` }],
          next_page_token: String(page.offset + page.limit),
        }),
    );
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <I18nProvider>
            <UsageDashboard />
          </I18nProvider>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    // 13 requests and 12 responses make 25 events, three pages of ten.
    expect(await screen.findByText("25 events in total.")).toBeInTheDocument();
    expect(screen.getByText("Page 1 of 3")).toBeInTheDocument();
    expect(fetchRawEventsMock).toHaveBeenLastCalledWith(expect.any(Object), {
      limit: 10,
      offset: 0,
    });

    await userEvent
      .setup()
      .click(screen.getByRole("button", { name: "Go to next page" }));

    expect(await screen.findByText("Page 2 of 3")).toBeInTheDocument();
    expect(fetchRawEventsMock).toHaveBeenLastCalledWith(expect.any(Object), {
      limit: 10,
      offset: 10,
    });
  });

  it("asks for the chart's days at once and keeps the chart in place on refresh", async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <I18nProvider>
            <UsageDashboard />
          </I18nProvider>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    // The week's days arrive in one request, bucketed in the viewer's zone.
    await waitFor(() => expect(fetchDailyTokenUsageMock).toHaveBeenCalledTimes(1));
    const { from } = tokenChartDateWindow("7d");
    expect(fetchDailyTokenUsageMock).toHaveBeenLastCalledWith(
      expect.objectContaining({ from }),
      Intl.DateTimeFormat().resolvedOptions().timeZone,
    );
    await waitFor(() =>
      expect(screen.queryByText("Loading usage chart...")).toBeNull(),
    );
    const summaryCalls = cardSummaryCalls();

    await userEvent
      .setup()
      .click(screen.getByRole("button", { name: "Turn on auto refresh" }));

    await waitFor(() => expect(cardSummaryCalls()).toBe(summaryCalls + 1));
    await waitFor(() => expect(fetchDailyTokenUsageMock).toHaveBeenCalledTimes(2));
    expect(screen.queryByText("Loading usage chart...")).toBeNull();
  });

  it("updates on its own every 10 seconds while in view, keeping the events page", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      fetchUsageSummaryMock.mockResolvedValue({
        from: null,
        to: null,
        group_by: [],
        rows: [{ ...baseSummaryRow, requests: 13, responses: 12 }],
        next_page_token: null,
      });
      fetchRawEventsMock.mockImplementation(
        (_query: unknown, page: { limit: number; offset: number }) =>
          Promise.resolve({
            events: [{ ...baseUsageEvent, id: `event-${page.offset}` }],
            next_page_token: String(page.offset + page.limit),
          }),
      );
      const queryClient = new QueryClient({
        defaultOptions: { queries: { retry: false } },
      });
      render(
        <QueryClientProvider client={queryClient}>
          <MemoryRouter>
            <I18nProvider>
              <UsageDashboard />
            </I18nProvider>
          </MemoryRouter>
        </QueryClientProvider>,
      );
      await screen.findByText("Page 1 of 3");
      await waitFor(() => expect(fetchDailyTokenUsageMock).toHaveBeenCalledTimes(1));
      // Off until the reader turns it on, which loads at once.
      const badges = screen.getAllByText("Live");
      expect(badges).toHaveLength(5);
      expect(badges[0]).toHaveAttribute("data-live", "false");
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
      await user.click(screen.getByRole("button", { name: "Turn on auto refresh" }));
      expect(screen.getAllByText("Live")[0]).toHaveAttribute("data-live", "true");
      await waitFor(() => expect(fetchDailyTokenUsageMock).toHaveBeenCalledTimes(2));
      await user.click(screen.getByRole("button", { name: "Go to next page" }));
      await screen.findByText("Page 2 of 3");
      const summaryCalls = cardSummaryCalls();

      await vi.advanceTimersByTimeAsync(10_000);

      await waitFor(() => expect(cardSummaryCalls()).toBe(summaryCalls + 1));
      // The chart reloads up to now, and the reader stays on page 2.
      await waitFor(() => expect(fetchDailyTokenUsageMock).toHaveBeenCalledTimes(3));
      expect(screen.getByText("Page 2 of 3")).toBeInTheDocument();
      expect(fetchRawEventsMock).toHaveBeenLastCalledWith(expect.any(Object), {
        limit: 10,
        offset: 10,
      });

      // A hidden page stops polling and says so.
      const visibility = vi
        .spyOn(document, "visibilityState", "get")
        .mockReturnValue("hidden");
      document.dispatchEvent(new Event("visibilitychange"));
      await waitFor(() =>
        expect(screen.getAllByText("Live")[0]).toHaveAttribute("data-live", "false"),
      );
      await vi.advanceTimersByTimeAsync(90_000);
      expect(cardSummaryCalls()).toBe(summaryCalls + 1);
      visibility.mockRestore();
    } finally {
      vi.useRealTimers();
    }
  });

  it("uses the compact filter grid without distribution or summary sections", async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <I18nProvider>
            <UsageDashboard />
          </I18nProvider>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(screen.getByTestId("usage-filters-grid")).toHaveClass(
      "dashboard-filter-grid",
    );
    expect(await screen.findByText("Token Usage")).toBeInTheDocument();
    expect(await screen.findByText(/No timed request/)).toBeInTheDocument();
    expect(screen.queryByText("Agent Distribution")).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Summary" })).not.toBeInTheDocument();
    // One summary for the metric cards and one for filter choices.
    await waitFor(() => expect(fetchUsageSummaryMock).toHaveBeenCalledTimes(2));
    expect(fetchUsageSummaryMock).toHaveBeenCalledWith(expect.any(Object), {
      groupBy: ["agent"],
      includeRuntime: true,
    });
    expect(fetchUsageSummaryMock).toHaveBeenCalledWith(expect.any(Object), {
      groupBy: ["provider", "model", "agent", "platform"],
      limit: 100_000,
    });
  });

  it("counts each session once by adding up rows of one Agent each", async () => {
    fetchUsageSummaryMock.mockImplementation(
      (_query: unknown, options?: { groupBy?: string[] }) =>
        Promise.resolve({
          from: null,
          to: null,
          group_by: options?.groupBy ?? [],
          estimated_runtime_ms: 62000,
          rows:
            options?.groupBy?.[0] === "agent"
              ? [
                  { ...baseSummaryRow, agent_name: "codex", sessions: 3, turns: 7 },
                  {
                    ...baseSummaryRow,
                    agent_name: "claude-code",
                    sessions: 2,
                    turns: 4,
                  },
                ]
              : [],
          next_page_token: null,
        }),
    );
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <I18nProvider>
            <UsageDashboard />
          </I18nProvider>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    const sessions = await screen.findByText("Sessions");
    const card = sessions.closest("[data-slot=card]");
    expect(card).toHaveTextContent("5");
    expect(await screen.findByText("1m 2s")).toBeInTheDocument();
    expect(screen.getByText("Agent runtime")).toBeInTheDocument();
    expect(screen.queryByText(/Gaps over 5s/)).not.toBeInTheDocument();
  });

  it("combines OS, model and Agent choices", async () => {
    Element.prototype.scrollIntoView = vi.fn();
    fetchUsageSummaryMock.mockImplementation(
      (_query: unknown, options?: { groupBy?: string[] }) =>
        Promise.resolve({
          from: null,
          to: null,
          group_by: options?.groupBy ?? [],
          rows: [
            {
              ...baseSummaryRow,
              agent_name: "codex",
              llm_model: "gpt-5",
              platform: "macos",
              total_tokens: 30,
            },
            {
              ...baseSummaryRow,
              agent_name: "claude-desktop",
              llm_model: "gpt-5-mini",
              platform: "linux",
              total_tokens: 20,
            },
            {
              ...baseSummaryRow,
              agent_name: "claude-code",
              llm_model: "o3",
              platform: "windows",
              total_tokens: 10,
            },
          ],
          next_page_token: null,
        }),
    );
    const user = userEvent.setup();
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <I18nProvider>
            <UsageDashboard />
          </I18nProvider>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    await user.click(screen.getByRole("combobox", { name: "Model" }));
    await user.click(await screen.findByRole("option", { name: "gpt-5" }));
    await user.click(screen.getByRole("option", { name: "o3" }));
    await user.keyboard("{Escape}");
    await user.click(screen.getByRole("combobox", { name: "Agent" }));
    // The Agents come from the data, each under its own name.
    expect(screen.getAllByRole("option").map((option) => option.textContent)).toEqual([
      "All",
      "Codex",
      "Claude Desktop",
      "Claude Code",
    ]);
    await user.click(screen.getByRole("option", { name: "Claude Code" }));
    await user.click(screen.getByRole("option", { name: "Codex" }));
    await user.keyboard("{Escape}");
    await user.click(screen.getByRole("combobox", { name: "OS" }));
    expect(screen.queryByRole("option", { name: "linux" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("option", { name: "macos" }));
    await user.click(screen.getByRole("option", { name: "windows" }));
    await user.keyboard("{Escape}");
    await user.click(screen.getByRole("button", { name: "Apply" }));

    await waitFor(() =>
      expect(fetchRawEventsMock).toHaveBeenLastCalledWith(
        expect.objectContaining({
          model: ["gpt-5", "o3"],
          platform: ["macos", "windows"],
          agentName: ["claude-code", "codex"],
          provider: [],
          sessionId: [],
        }),
        expect.any(Object),
      ),
    );
  });

  it("shows cache reads and writes apart from input and output", async () => {
    fetchUsageSummaryMock.mockResolvedValue({
      from: null,
      to: null,
      group_by: [],
      rows: [
        {
          sessions: 1,
          turns: 2,
          requests: 2,
          responses: 2,
          input_tokens: 687,
          output_tokens: 170,
          cache_read_tokens: 190_000,
          cache_write_tokens: 2_000,
          reasoning_tokens: 40,
          total_tokens: 192_857,
        },
      ],
      next_page_token: null,
    });
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <I18nProvider>
            <UsageDashboard />
          </I18nProvider>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(await screen.findByText("192,857")).toBeInTheDocument();
    expect(screen.getByText("Input").parentElement).toHaveTextContent("Input687");
    expect(screen.getByText("Output").parentElement).toHaveTextContent("Output170");
    expect(screen.getByText("Cache write").parentElement).toHaveTextContent(
      "Cache write2K",
    );
    expect(screen.getByText("Cache read").parentElement).toHaveTextContent(
      "Cache read190K",
    );
    expect(
      screen.getByLabelText("Cache read 190,000 · 98.5% of total"),
    ).toBeInTheDocument();
  });
});

function renderRawEventsTable(events: UsageEventListItem[]) {
  render(
    <MemoryRouter>
      <I18nProvider>
        <RawEventsTable events={events} loading={false} error={null} />
      </I18nProvider>
    </MemoryRouter>,
  );
}

const baseUsageEvent: UsageEventListItem = {
  id: "event-request",
  event_id: "event-request",
  session_pk: "session-pk",
  session_id: "session-id",
  observed_at: "2026-07-01T00:00:00.000Z",
  event_type: "request",
  agent: { name: "codex", version: null },
  device: { host_name: "alice-mbp", platform: "macos", os_version: null },
  llm: { provider: "openai", model: "gpt-5" },
  token_usage: {
    input_tokens: 1,
    output_tokens: 2,
    cache_read_tokens: 0,
    cache_write_tokens: 0,
    reasoning_tokens: 0,
    total_tokens: 3,
  },
};

const baseDailyTokenUsageRow: DailyTokenUsageRow = {
  day: "2026-07-01",
  input_tokens: 0,
  output_tokens: 0,
  cache_read_tokens: 0,
  cache_write_tokens: 0,
  total_tokens: 0,
};

describe("modelChoices", () => {
  it("lists models by token volume and keeps an unseen selection first", () => {
    const rows = [
      { ...baseSummaryRow, llm_model: "small", total_tokens: 10 },
      { ...baseSummaryRow, llm_model: "large", total_tokens: 500 },
      { ...baseSummaryRow, llm_model: "small", total_tokens: 20 },
    ];

    expect(modelChoices(rows, "")).toEqual(["large", "small"]);
    expect(modelChoices(rows, "retired")).toEqual(["retired", "large", "small"]);
  });
});

describe("agentChoices", () => {
  const rows: SummaryRow[] = [
    { ...baseSummaryRow, agent_name: "claude-code", total_tokens: 10 },
    { ...baseSummaryRow, agent_name: "claude-desktop", total_tokens: 40 },
    { ...baseSummaryRow, agent_name: "codex", total_tokens: 20 },
    { ...baseSummaryRow, agent_name: "claude-code", total_tokens: 15 },
  ];

  it("lists every reported Agent apart, busiest first", () => {
    expect(agentChoices(rows, [])).toEqual(["claude-desktop", "claude-code", "codex"]);
    expect(agentChoices(rows, ["retired"])).toEqual([
      "retired",
      "claude-desktop",
      "claude-code",
      "codex",
    ]);
  });

  it("narrows rows to the chosen Agents only", () => {
    expect(rowsOfAgents(rows, ["claude-code"]).map((row) => row.total_tokens)).toEqual([
      10, 15,
    ]);
    expect(rowsOfAgents(rows, [])).toHaveLength(4);
  });
});

/** Summaries behind the metric cards, apart from the filters' choices. */
function cardSummaryCalls(): number {
  return fetchUsageSummaryMock.mock.calls.filter(
    ([, options]) =>
      (options as { groupBy?: string[] } | undefined)?.groupBy?.[0] === "agent",
  ).length;
}

const baseSummaryRow: SummaryRow = {
  sessions: 1,
  turns: 1,
  requests: 1,
  responses: 1,
  input_tokens: 0,
  output_tokens: 0,
  cache_read_tokens: 0,
  cache_write_tokens: 0,
  reasoning_tokens: 0,
  total_tokens: 0,
};
