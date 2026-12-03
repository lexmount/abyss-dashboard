import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, cleanup, fireEvent, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";
import { fetchJson } from "@/api/http";
import { I18nProvider } from "@/contexts/i18n-context";
import { FileAccessTable } from "./file-access-table";

vi.mock("@/api/http", () => ({ fetchJson: vi.fn() }));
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
