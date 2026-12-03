import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, cleanup, fireEvent, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";
import { ApiError, fetchJson } from "@/api/http";
import { I18nProvider } from "@/contexts/i18n-context";
import { FileAccessTable } from "./file-access-table";

vi.mock("@/api/http", async (original) => ({
  ...(await original<typeof import("@/api/http")>()),
  fetchJson: vi.fn(),
}));
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  window.localStorage.removeItem("abyss-ui-language");
  vi.clearAllMocks();
});

it("continues through an empty scan page and links the requested operation to its source turn", async () => {
  const next = { before: "2026-12-01T01:02:03Z", before_id: "event-2" };
  vi.mocked(fetchJson)
    .mockResolvedValueOnce({ events: [], next })
    .mockResolvedValueOnce({
      events: [
        {
          event_pk: "event-1",
          session_pk: "session-1",
          session_id: "audit-test",
          turn: 3,
          observed_at: "2026-12-01T01:02:00Z",
          agent: "codex",
          platform: "linux",
          requests: [
            { tool: "exec_command", path: "tools/check  one.py", operation: "execute" },
          ],
        },
      ],
      next: null,
    });
  window.localStorage.setItem("abyss-ui-language", "en");
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  renderTable(client);
  const path = await screen.findByText("tools/check one.py");
  expect(path.textContent).toBe("tools/check  one.py");
  expect(path).toHaveClass("whitespace-pre-wrap");
  expect(screen.getByRole("cell", { name: "linux" })).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Turn 3" })).toHaveAttribute(
    "href",
    "/sessions/session-1?event=event-1",
  );
  expect(screen.getByRole("link", { name: "Turn 3" })).toHaveTextContent("3");
  expect(screen.getByRole("time")).toHaveAttribute("datetime", "2026-12-01T01:02:00Z");
  expect(vi.mocked(fetchJson).mock.calls[1][0]).toContain(
    new URLSearchParams(next).toString(),
  );
  expect(screen.getByRole("combobox", { name: "Rows per page" })).toHaveTextContent(
    "10",
  );
  fireEvent.keyDown(screen.getByRole("combobox", { name: "Rows per page" }), {
    key: "Enter",
  });
  expect(screen.getAllByRole("option").map((option) => option.textContent)).toEqual([
    "5",
    "10",
  ]);
  fireEvent.keyDown(screen.getByRole("listbox"), { key: "Escape" });
  expect(screen.getByRole("button", { name: "Go to next page" })).toBeDisabled();
  expect(screen.getByTitle("audit-test")).toHaveAttribute(
    "href",
    "/sessions/session-1",
  );
  expect(screen.getByText("Total requests · 1")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Filters" })).toHaveAttribute(
    "aria-expanded",
    "false",
  );
  client.clear();
});

function renderTable(client: QueryClient) {
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <I18nProvider>
          <FileAccessTable />
        </I18nProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

it("refreshes the applied rolling window while preserving the unsubmitted search", async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-03T10:00:00Z"));
  Element.prototype.scrollIntoView = vi.fn();
  window.localStorage.setItem("abyss-ui-language", "en");
  const api = vi.mocked(fetchJson).mockResolvedValue({ events: [], next: null });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  renderTable(client);
  await userEvent.click(screen.getByRole("button", { name: "Filters" }));
  fireEvent.keyDown(screen.getByRole("combobox", { name: "Time range" }), {
    key: "Enter",
  });
  await userEvent.click(screen.getByRole("option", { name: "Last 24 hours" }));
  await userEvent.click(screen.getByRole("button", { name: "Search" }));
  const lastQuery = () =>
    new URL(String(api.mock.calls.at(-1)?.[0]), "http://localhost").searchParams;
  await waitFor(() => expect(lastQuery().get("to")).toBe("2026-12-03T10:00:00.000Z"));
  fireEvent.change(screen.getByRole("searchbox"), { target: { value: "draft" } });
  vi.setSystemTime(new Date("2026-12-03T10:10:00Z"));
  await userEvent.click(screen.getByRole("button", { name: "Refresh" }));
  await waitFor(() => expect(lastQuery().get("to")).toBe("2026-12-03T10:10:00.000Z"));
  expect(lastQuery().get("from")).toBe("2026-12-02T10:10:00.000Z");
  expect(lastQuery().has("q")).toBe(false);
  client.clear();
});

it("shows refreshed results after remounting and requests new data on every refresh", async () => {
  window.localStorage.setItem("abyss-ui-language", "en");
  let reads = 0;
  const api = vi.mocked(fetchJson).mockImplementation(async () => ({
    events: [
      {
        event_pk: "source",
        session_pk: "s",
        session_id: "session",
        turn: 1,
        observed_at: "2026-12-03T10:00:00Z",
        agent: "codex",
        platform: "linux",
        requests: [{ path: "row-" + ++reads, tool: "exec_command", operation: "read" }],
      },
    ],
    next: null,
  }));
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const firstVisit = renderTable(client);
  expect(await screen.findByText("row-1")).toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: "Refresh" }));
  expect(await screen.findByText("row-2")).toBeInTheDocument();
  firstVisit.unmount();
  renderTable(client);
  expect(await screen.findByText("row-2")).toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: "Refresh" }));
  expect(await screen.findByText("row-3")).toBeInTheDocument();
  expect(api).toHaveBeenCalledTimes(3);
  client.clear();
});

const cursor = { before: "2026-12-01T01:02:03Z", before_id: "event-1", offset: 10 };
function batch(name: string, count: number, next: typeof cursor | null) {
  return {
    events: [
      {
        event_pk: name,
        session_pk: name,
        session_id: name,
        turn: 1,
        observed_at: cursor.before,
        agent: "codex",
        platform: "linux",
        requests: Array.from({ length: count }, (_, i) => ({
          path: name + "/" + i,
          tool: "read",
          operation: "read",
        })),
      },
    ],
    next,
  };
}

it("keeps the current rows, footer and keyboard focus until the requested page is ready", async () => {
  window.localStorage.setItem("abyss-ui-language", "en");
  let finish!: (value: ReturnType<typeof batch>) => void;
  const pending = new Promise<ReturnType<typeof batch>>((resolve) => {
    finish = resolve;
  });
  const api = vi
    .mocked(fetchJson)
    .mockResolvedValueOnce(batch("first", 10, cursor))
    .mockReturnValueOnce(pending);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  renderTable(client);
  const range = await screen.findByText("Requests 1–10");
  const next = screen.getByRole("button", { name: "Go to next page" });
  await userEvent.click(next);
  expect(screen.getByRole("table")).toHaveAttribute("aria-busy", "true");
  expect(range).toBeInTheDocument();
  expect(screen.getByText("first/9")).toBeInTheDocument();
  expect(screen.getByText("Page 1")).toBeInTheDocument();
  expect(next).toHaveFocus();
  expect(next).toHaveAttribute("aria-disabled", "true");
  fireEvent.click(next);
  expect(api).toHaveBeenCalledTimes(2);
  finish(batch("second", 2, null));
  expect(await screen.findByText("second/1")).toBeInTheDocument();
  expect(screen.getByText("Page 2 of 2")).toBeInTheDocument();
  expect(screen.queryByText("first/9")).not.toBeInTheDocument();
  expect(next).toHaveFocus();
  expect(next).toHaveAttribute("aria-disabled", "true");
  const first = screen.getByRole("button", { name: "Go to first page" });
  first.focus();
  await userEvent.keyboard("{Enter}");
  await screen.findByText("first/9");
  expect(first).toHaveFocus();
  expect(first).toHaveAttribute("aria-disabled", "true");
  client.clear();
});

it("releases the previous page when a new search interrupts navigation", async () => {
  window.localStorage.setItem("abyss-ui-language", "en");
  const api = vi
    .mocked(fetchJson)
    .mockResolvedValueOnce(batch("old", 10, cursor))
    .mockReturnValue(new Promise(() => {}));
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  renderTable(client);
  await screen.findByText("old/0");
  await userEvent.click(screen.getByRole("button", { name: "Go to next page" }));
  expect(screen.getByText("old/0")).toBeInTheDocument();
  fireEvent.change(screen.getByRole("searchbox"), { target: { value: "different" } });
  await userEvent.click(screen.getByRole("button", { name: "Search" }));
  await waitFor(() => expect(api.mock.calls.at(-1)?.[0]).toContain("q=different"));
  expect(screen.queryByText("old/0")).not.toBeInTheDocument();
  expect(api.mock.calls[1][1]?.signal?.aborted).toBe(true);
  client.clear();
});

it("keeps the source page available when a page fails and retries the same cursor", async () => {
  window.localStorage.setItem("abyss-ui-language", "en");
  const api = vi
    .mocked(fetchJson)
    .mockResolvedValueOnce(batch("first", 10, cursor))
    .mockRejectedValueOnce(new Error("unavailable"))
    .mockResolvedValueOnce(batch("retry", 1, null));
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  renderTable(client);
  await screen.findByText("first/0");
  await userEvent.click(screen.getByRole("button", { name: "Go to next page" }));
  const error = await screen.findByRole("alert");
  expect(error).toBeInTheDocument();
  expect(screen.getByText("first/0")).toBeInTheDocument();
  expect(screen.getByText("Requests 1–10")).toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: "Retry" }));
  await screen.findByText("retry/0");
  expect(api.mock.calls[1][0]).toEqual(api.mock.calls[2][0]);
  client.clear();
});

it.each([401, 403])(
  "discards previously visible rows and cached pages on HTTP %i, including during retry",
  async (status) => {
    window.localStorage.setItem("abyss-ui-language", "en");
    let finish!: (value: ReturnType<typeof batch>) => void;
    const pending = new Promise<ReturnType<typeof batch>>((resolve) => {
      finish = resolve;
    });
    const api = vi
      .mocked(fetchJson)
      .mockResolvedValueOnce(batch("private", 10, cursor))
      .mockRejectedValueOnce(new ApiError("denied", status))
      .mockReturnValueOnce(pending);
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    renderTable(client);
    await screen.findByText("private/0");
    const firstKey = client.getQueryCache().getAll()[0].queryKey;
    await userEvent.click(screen.getByRole("button", { name: "Go to last page" }));
    await screen.findByRole("alert");
    expect(client.getQueryData(firstKey)).toBeUndefined();
    expect(screen.queryByText("private/0")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Cancel jump" }),
    ).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(api).toHaveBeenCalledTimes(3);
    expect(screen.getByRole("table")).toHaveAttribute("aria-busy", "true");
    expect(screen.queryByText("private/0")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Cancel jump" }),
    ).not.toBeInTheDocument();
    finish(batch("authorized", 1, null));
    await screen.findByText("authorized/0");
    expect(screen.queryByText("private/0")).not.toBeInTheDocument();
    client.clear();
  },
);
