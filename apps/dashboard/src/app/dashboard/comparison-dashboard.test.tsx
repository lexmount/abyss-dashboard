import userEvent from "@testing-library/user-event";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ComponentProps } from "react";
import { afterEach, expect, it, vi } from "vitest";
import type {
  UsageComparisonChart,
  UsageActivityHeatmap,
  UsageComparisonData,
} from "@lexmount.com/abyss-ui";
import { fetchJson } from "@/api/http";
import { I18nProvider } from "@/contexts/i18n-context";
import { ComparisonDashboard } from "./comparison-dashboard";

vi.mock("@/api/http", () => ({ fetchJson: vi.fn() }));
vi.mock("@lexmount.com/abyss-ui", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@lexmount.com/abyss-ui")>()),
  UsageComparisonChart: (props: ComponentProps<typeof UsageComparisonChart>) => (
    <div data-testid="comparison" aria-busy={props.status.updating}>
      <output data-testid="comparison-data">
        {JSON.stringify({ buckets: props.buckets, data: props.data })}
      </output>
      <button onClick={() => props.onChange({ ...props.selection, range: "24h" })}>
        Change range
      </button>
    </div>
  ),
  UsageActivityHeatmap: (props: ComponentProps<typeof UsageActivityHeatmap>) => (
    <div data-testid="activity" aria-busy={props.status.updating}>
      <output data-testid="activity-data">
        {JSON.stringify({ buckets: props.buckets, data: props.data })}
      </output>
      <button onClick={() => props.onChange({ ...props.filters, platform: ["linux"] })}>
        Change platform
      </button>
    </div>
  ),
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

function response(tokens: number): UsageComparisonData {
  return {
    rows: [{ bucket: 0, value: "codex", total_tokens: tokens, requests: 1 }],
    options: [],
  };
}

it("keeps rows paired with their previous time axis and retains heatmap data while fetching", async () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  vi.mocked(fetchJson).mockResolvedValue(response(100));
  render(
    <QueryClientProvider client={client}>
      <I18nProvider>
        <ComparisonDashboard />
      </I18nProvider>
    </QueryClientProvider>,
  );
  await waitFor(() =>
    expect(screen.getByTestId("comparison")).toHaveAttribute("aria-busy", "false"),
  );
  await waitFor(() =>
    expect(screen.getByTestId("activity")).toHaveAttribute("aria-busy", "false"),
  );
  const previousChart = screen.getByTestId("comparison-data").textContent;
  const previousActivity = screen.getByTestId("activity-data").textContent;
  let complete: (value: UsageComparisonData) => void = () => {};
  vi.mocked(fetchJson).mockImplementation(
    () =>
      new Promise((resolve) => {
        complete = resolve;
      }),
  );

  fireEvent.click(screen.getByRole("button", { name: "Change range" }));
  await waitFor(() =>
    expect(screen.getByTestId("comparison")).toHaveAttribute("aria-busy", "true"),
  );
  expect(screen.getByTestId("comparison-data").textContent).toBe(previousChart);
  expect(screen.getByTestId("activity-data").textContent).toBe(previousActivity);
  complete(response(200));
  await waitFor(() =>
    expect(screen.getByTestId("comparison")).toHaveAttribute("aria-busy", "false"),
  );
  const updated = JSON.parse(screen.getByTestId("comparison-data").textContent!);
  expect(updated.buckets).toHaveLength(24);
  expect(updated.data.rows[0].total_tokens).toBe(200);

  fireEvent.click(screen.getByRole("button", { name: "Change platform" }));
  await waitFor(() =>
    expect(screen.getByTestId("activity")).toHaveAttribute("aria-busy", "true"),
  );
  expect(screen.getByTestId("activity-data").textContent).toBe(previousActivity);
  complete(response(300));
  await waitFor(() =>
    expect(screen.getByTestId("activity")).toHaveAttribute("aria-busy", "false"),
  );
  expect(screen.getByTestId("activity-data")).toHaveTextContent('"total_tokens":300');
  client.clear();
});

it("does not carry the previous owner's snapshot into a different authorization scope", async () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  vi.mocked(fetchJson).mockResolvedValue(response(12345));
  const view = (scope: "mine" | "global") => (
    <QueryClientProvider client={client}>
      <I18nProvider>
        <ComparisonDashboard scope={scope} />
      </I18nProvider>
    </QueryClientProvider>
  );
  const { rerender } = render(view("mine"));
  await waitFor(() =>
    expect(screen.getByTestId("comparison-data")).toHaveTextContent(
      '"total_tokens":12345',
    ),
  );
  vi.mocked(fetchJson).mockImplementation(() => new Promise(() => {}));
  rerender(view("global"));
  await waitFor(() =>
    expect(screen.getByTestId("comparison")).toHaveAttribute("aria-busy", "true"),
  );
  expect(screen.getByTestId("comparison-data")).not.toHaveTextContent(
    '"total_tokens":12345',
  );
  expect(screen.getByTestId("activity-data")).not.toHaveTextContent(
    '"total_tokens":12345',
  );
  client.clear();
});

it("compares whole-range runtime by Agent and filters independently of the token chart", async () => {
  Element.prototype.scrollIntoView = vi.fn();
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const user = userEvent.setup();
  const calls: URLSearchParams[] = [];
  vi.mocked(fetchJson).mockImplementation(async (input) => {
    const url = new URL(String(input), "http://test");
    if (!url.pathname.endsWith("/summary")) return response(20);
    const rows = [
      {
        agent_name: "claude-code",
        platform: "linux",
        estimated_runtime_ms: 10000,
        total_tokens: 300,
      },
      {
        agent_name: "codex",
        platform: "macos",
        estimated_runtime_ms: 30000,
        total_tokens: 1,
      },
      { agent_name: "incomplete", platform: "linux", total_tokens: 100 },
    ];
    if (url.searchParams.has("include_runtime")) {
      calls.push(url.searchParams);
      const platform = url.searchParams.get("platform");
      return { rows: rows.filter((row) => !platform || row.platform === platform) };
    }
    return { rows };
  });
  render(
    <QueryClientProvider client={client}>
      <I18nProvider>
        <ComparisonDashboard />
      </I18nProvider>
    </QueryClientProvider>,
  );
  const legend = await screen.findByRole("list", { name: "Agent runtime" });
  expect(legend).toHaveTextContent("Codex30s75%Claude Code10s25%");
  expect(calls).toHaveLength(1);
  expect(calls[0].get("group_by")).toBe("agent");
  expect(calls[0].get("include_runtime")).toBe("true");
  expect(calls[0].has("from")).toBe(true);
  expect(calls[0].has("to")).toBe(true);
  const tokens = screen.getByTestId("comparison-data").textContent;
  await user.click(screen.getByRole("combobox", { name: "OS" }));
  await user.click(screen.getByRole("option", { name: "linux" }));
  await user.keyboard("{Escape}");
  expect(calls).toHaveLength(1);
  await user.click(screen.getByRole("button", { name: "Apply" }));
  expect(await screen.findByRole("list", { name: "Agent runtime" })).toHaveTextContent(
    "Claude Code10s100%",
  );
  expect(calls.at(-1)?.getAll("platform")).toEqual(["linux"]);
  expect(screen.getByTestId("comparison-data").textContent).toBe(tokens);
  await user.click(screen.getByRole("button", { name: "Reset" }));
  expect(await screen.findByRole("list", { name: "Agent runtime" })).toHaveTextContent(
    "Codex30s75%",
  );
  client.clear();
});

it("leaves the personal runtime chart out of global analytics", async () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  vi.mocked(fetchJson).mockResolvedValue(response(100));
  render(
    <QueryClientProvider client={client}>
      <I18nProvider>
        <ComparisonDashboard scope="global" />
      </I18nProvider>
    </QueryClientProvider>,
  );
  await waitFor(() =>
    expect(screen.getByTestId("comparison-data")).toHaveTextContent("codex"),
  );
  expect(screen.queryByRole("region", { name: "Agent runtime" })).toBeNull();
  expect(
    vi
      .mocked(fetchJson)
      .mock.calls.every(([input]) => String(input).includes("scope=global")),
  ).toBe(true);
  client.clear();
});
