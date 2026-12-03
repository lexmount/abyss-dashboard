import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, cleanup } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { fetchJson } from "@/api/http";
import { I18nProvider } from "@/contexts/i18n-context";
import { FileAccessTable } from "./file-access-table";

vi.mock("@/api/http", () => ({ fetchJson: vi.fn() }));
afterEach(() => {
  cleanup();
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
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <I18nProvider>
          <FileAccessTable />
        </I18nProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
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
    "25",
  );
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
