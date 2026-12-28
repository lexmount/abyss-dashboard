"use client";

import { EventSourceCells } from "./event-source-cells";
import { TablePagination, pageSizeOptions } from "./table-pagination";
import * as React from "react";
import { formatRuntime } from "./runtime";
import {
  keepPreviousData,
  type Query,
  replaceEqualDeep,
  useIsFetching,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { RotateCcw, Search } from "lucide-react";
import {
  type ActiveDotProps,
  Area,
  AreaChart,
  CartesianGrid,
  Dot,
  XAxis,
  YAxis,
} from "recharts";
import {
  fetchDailyActivity,
  fetchDailyTokenUsage,
  fetchRawEvents,
  fetchUsageSummary,
  type DailyTokenUsageRow,
  type SummaryRow,
  type UsageEventListItem,
  type UsageQuery,
  viewerTimeZone,
} from "@/api/usage";
import { BaseLayout } from "@/components/layouts/base-layout";
import { Badge } from "@lexmount.com/abyss-ui";
import { Button } from "@lexmount.com/abyss-ui";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@lexmount.com/abyss-ui";
import {
  type ChartConfig,
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from "@lexmount.com/abyss-ui";
import { Label } from "@lexmount.com/abyss-ui";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@lexmount.com/abyss-ui";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@lexmount.com/abyss-ui";
import { ToggleGroup, ToggleGroupItem } from "@lexmount.com/abyss-ui";
import { Tooltip, TooltipContent, TooltipTrigger } from "@lexmount.com/abyss-ui";
import { asFilterOptions, MultiSelectFilter } from "@/components/multi-select-filter";
import { QueryErrorBanner } from "@/components/query-error";
import { LiveControl } from "@/components/live-control";
import { SessionPicker } from "@/components/session-picker";
import { TimeRangeField } from "@/components/time-range-field";
import { useI18n } from "@/hooks/use-i18n";
import { cn } from "@/lib/utils";
import {
  agentChoices,
  modelChoices,
  providerChoices,
  platformChoices,
  rowsOfAgents,
} from "@/lib/usage-choices";
import { createTimeRange, resolveTimeRange, type TimeRange } from "@/lib/time-range";
import { agentDisplayName, agentFilterOptions } from "@/lib/agents";
import { type ActivityDay, activityByDay, MetricTrend } from "./metric-trend";

/** Each list matches any of its values; an empty list matches everything. */
interface FilterDraft {
  time: TimeRange;
  agentNames: string[];
  platforms: string[];
  sessionIds: string[];
  providers: string[];
  models: string[];
  eventType: string;
}

const defaultNonDateFilters = {
  agentNames: [],
  platforms: [],
  sessionIds: [],
  providers: [],
  models: [],
  eventType: "all",
} satisfies Omit<FilterDraft, "time">;

const tokenChartRangeOptions = [
  { value: "7d", days: 7, labelKey: "dashboard.tokenChart.range7Days" },
  { value: "30d", days: 30, labelKey: "dashboard.tokenChart.range30Days" },
  { value: "90d", days: 90, labelKey: "dashboard.tokenChart.range90Days" },
] as const;
export type TokenChartRange = (typeof tokenChartRangeOptions)[number]["value"];

export default function DashboardPage() {
  return <UsageDashboard />;
}

export function UsageDashboard() {
  const { t } = useI18n();
  const [draft, setDraft] = React.useState<FilterDraft>(() => createDefaultFilters());
  const [filters, setFilters] = React.useState<FilterDraft>(() =>
    createDefaultFilters(),
  );
  const [tokenChartRange, setTokenChartRange] = React.useState<TokenChartRange>("7d");
  // Relative ranges end at this moment; applying filters or refreshing moves it.
  const [now, setNow] = React.useState(() => new Date());
  const queryClient = useQueryClient();
  const query = React.useMemo<UsageQuery>(
    () => ({
      // Usage counts today as a day: "last 7 days" starts at midnight six
      // days ago rather than exactly 168 hours back.
      ...resolveTimeRange(filters.time, now, "calendar"),
      ...nonTimeScope(filters),
    }),
    [filters, now],
  );
  const tokenChartWindow = React.useMemo(
    () => tokenChartDateWindow(tokenChartRange, now),
    [tokenChartRange, now],
  );
  // The chart has its own days, so only the non-time filters scope it.
  const chartScope = React.useMemo(() => nonTimeScope(filters), [filters]);

  // Sessions and turns are counted within each row, so the cards add rows of
  // one Agent each: a session never spans two Agents, while it can span
  // several providers and models and would be counted once for each.
  const summaryQuery = useQuery({
    queryKey: ["usage-summary", "table", query],
    queryFn: () =>
      fetchUsageSummary(query, { groupBy: ["agent"], includeRuntime: true }),
    // A refresh moves the range's end, which is a new query; keep the shown
    // numbers until it lands rather than blanking the cards.
    placeholderData: keepPreviousData,
  });
  const tokenChartQuery = useQuery({
    // Today is still filling, so the key leaves out the moving end and each
    // fetch reads up to that moment.
    queryKey: [tokenChartQueryRoot, chartScope, tokenChartWindow.from, viewerTimeZone],
    queryFn: () =>
      fetchDailyTokenUsage(
        { ...chartScope, from: tokenChartWindow.from, to: new Date().toISOString() },
        viewerTimeZone,
      ),
  });
  // The cards' days follow the filtered range, as their numbers do.
  const activityQuery = useQuery({
    queryKey: [activityQueryRoot, query, viewerTimeZone],
    queryFn: () => fetchDailyActivity(query, viewerTimeZone),
    placeholderData: keepPreviousData,
  });
  // Recent events page through the backend, so every matching event is
  // reachable rather than only the newest hundred.
  const [eventsPage, setEventsPage] = React.useState(0);
  const [eventsPageSize, setEventsPageSize] = React.useState<number>(
    pageSizeOptions[0],
  );
  const eventsQuery = useQuery({
    queryKey: ["usage-events", query, eventsPage, eventsPageSize],
    queryFn: () =>
      fetchRawEvents(query, {
        limit: eventsPageSize,
        offset: eventsPage * eventsPageSize,
      }),
    placeholderData: keepPreviousData,
  });

  const rows = React.useMemo(
    () => summaryQuery.data?.rows ?? [],
    [summaryQuery.data?.rows],
  );
  const events = React.useMemo(
    () => eventsQuery.data?.events ?? [],
    [eventsQuery.data?.events],
  );
  const totals = React.useMemo(() => summarizeRows(rows), [rows]);
  const agentCount = React.useMemo(() => countAgents(rows), [rows]);
  const activityDays = React.useMemo(
    () => activityByDay(activityQuery.data?.rows ?? [], query),
    [activityQuery.data?.rows, query],
  );

  // The chart redraws only once its range has arrived, and only when the
  // numbers changed, so a refresh or a new range does not blank it.
  const loadedDayRows = tokenChartQuery.data?.rows ?? null;
  const [chartRows, setChartRows] = React.useState<ChartRow[] | null>(null);
  if (loadedDayRows !== null) {
    const nextChartRows = replaceEqualDeep(
      chartRows,
      chartRowsByDay(loadedDayRows, tokenChartWindow.days),
    );
    if (nextChartRows !== chartRows) {
      setChartRows(nextChartRows);
    }
  }
  const chartError = tokenChartQuery.error;

  const refreshing = useIsFetching({ predicate: isUsageQuery }) > 0;
  const usageError =
    summaryQuery.error ?? chartError ?? activityQuery.error ?? eventsQuery.error;
  const updatedAt = Math.max(
    summaryQuery.dataUpdatedAt,
    activityQuery.dataUpdatedAt,
    eventsQuery.dataUpdatedAt,
    tokenChartQuery.dataUpdatedAt,
  );

  // Queries whose key moved with `now` start on their own; the rest (open
  // ranges, the chart up to now, and, unless left out, filter choices)
  // refetch here. Requests already under way are reused rather than sent
  // twice.
  const [refreshRequest, setRefreshRequest] = React.useState({
    count: 0,
    choices: true,
  });
  React.useEffect(() => {
    if (refreshRequest.count > 0) {
      void queryClient.invalidateQueries(
        { predicate: refreshRequest.choices ? isUsageQuery : isShownUsageQuery },
        { cancelRefetch: false },
      );
    }
  }, [queryClient, refreshRequest]);
  const refresh = React.useCallback((choices = true) => {
    setNow(new Date());
    setRefreshRequest((current) => ({ count: current.count + 1, choices }));
  }, []);
  const applyFilters = (nextFilters: FilterDraft): void => {
    setFilters(nextFilters);
    setEventsPage(0);
    refresh();
  };

  // Live: once the reader turns it on, while the page is in view and nothing
  // failed, the same refresh runs on a timer, without the filter choices. It
  // keeps the events page and leaves unapplied filters alone; a failure pauses
  // it until the reader retries.
  const [autoRefresh, setAutoRefresh] = React.useState(false);
  const pageVisible = usePageVisible();
  const live = autoRefresh && pageVisible && usageError === null;
  const latestUpdate = React.useRef(updatedAt);
  React.useEffect(() => {
    latestUpdate.current = updatedAt;
  }, [updatedAt]);
  React.useEffect(() => {
    if (!live) {
      return;
    }
    // Coming back to the page catches up at once when the data is stale.
    if (
      latestUpdate.current > 0 &&
      Date.now() - latestUpdate.current >= autoRefreshIntervalMs
    ) {
      refresh(false);
    }
    const timer = window.setInterval(() => refresh(false), autoRefreshIntervalMs);
    return () => window.clearInterval(timer);
  }, [live, refresh]);

  return (
    <BaseLayout
      title={t("dashboard.title")}
      description={t("dashboard.description")}
      headerAction={
        <LiveControl
          enabled={autoRefresh}
          refreshing={refreshing}
          updatedAt={updatedAt}
          onEnabledChange={(enabled) => {
            setAutoRefresh(enabled);
            if (enabled) {
              refresh();
            }
          }}
        />
      }
    >
      <div className="@container/main space-y-6 px-4 lg:px-6">
        <UsageFilters
          draft={draft}
          onDraftChange={setDraft}
          onApply={() => applyFilters(draft)}
          onReset={() => {
            const nextFilters = createDefaultFilters();
            setDraft(nextFilters);
            applyFilters(nextFilters);
          }}
        />

        {/* One explanation for the page; failed sections below only say
            they have nothing to show, rather than repeating the error. */}
        {usageError ? (
          <QueryErrorBanner
            error={usageError}
            retrying={refreshing}
            onRetry={() => {
              void queryClient.invalidateQueries({ predicate: isUsageQuery });
            }}
          />
        ) : null}
        <MetricCards
          totals={totals}
          agentCount={agentCount}
          runtimeMs={summaryQuery.data?.estimated_runtime_ms}
          activity={activityDays}
          live={live}
          loading={summaryQuery.isLoading}
          unavailable={summaryQuery.isError}
        />

        <TokenChart
          rows={chartRows ?? emptyChartRows}
          loading={chartRows === null && chartError === null}
          unavailable={chartRows === null && chartError !== null}
          updating={chartRows !== null && loadedDayRows === null}
          range={tokenChartRange}
          onRangeChange={setTokenChartRange}
        />

        <RawEventsTable
          events={events}
          loading={eventsQuery.isLoading}
          error={eventsQuery.error}
          pagination={{
            pageIndex: eventsPage,
            pageSize: eventsPageSize,
            // Every event is a request or a response in the same filter scope.
            total: summaryQuery.data ? totals.requests + totals.responses : undefined,
            hasNext: eventsQuery.data?.next_page_token != null,
            onPageChange: setEventsPage,
            onPageSizeChange: (pageSize) => {
              setEventsPageSize(pageSize);
              setEventsPage(0);
            },
          }}
        />
      </div>
    </BaseLayout>
  );
}

const autoRefreshIntervalMs = 10_000;

function subscribeToVisibility(onChange: () => void): () => void {
  document.addEventListener("visibilitychange", onChange);
  return () => document.removeEventListener("visibilitychange", onChange);
}

/** Whether the page is in view, so background tabs stop polling. */
function usePageVisible(): boolean {
  return React.useSyncExternalStore(
    subscribeToVisibility,
    () => document.visibilityState === "visible",
    () => true,
  );
}

const tokenChartQueryRoot = "usage-token-days";
const activityQueryRoot = "usage-activity-days";
const emptyChartRows: ChartRow[] = [];

const usageQueryRoots = new Set([
  "usage-summary",
  "usage-events",
  "usage-models",
  "session-options",
  tokenChartQueryRoot,
  activityQueryRoot,
]);

function isUsageQuery(query: Query): boolean {
  return usageQueryRoots.has(String(query.queryKey[0]));
}

// Filter choices only fill the filters' lists, so the live timer leaves them.
const choiceQueryRoots = new Set(["usage-models", "session-options"]);

function isShownUsageQuery(query: Query): boolean {
  return isUsageQuery(query) && !choiceQueryRoots.has(String(query.queryKey[0]));
}

function nonTimeScope(filters: FilterDraft): Omit<UsageQuery, "from" | "to"> {
  return {
    agentName: filters.agentNames,
    platform: filters.platforms,
    sessionId: filters.sessionIds,
    provider: filters.providers,
    model: filters.models,
    eventType: filters.eventType === "all" ? "" : filters.eventType,
  };
}

interface UsageFiltersProps {
  draft: FilterDraft;
  onDraftChange: (draft: FilterDraft) => void;
  onApply: () => void;
  onReset: () => void;
}

function UsageFilters({ draft, onDraftChange, onApply, onReset }: UsageFiltersProps) {
  const { t } = useI18n();
  const update = <Field extends keyof FilterDraft>(
    field: Field,
    value: FilterDraft[Field],
  ): void => {
    onDraftChange({ ...draft, [field]: value });
  };
  const timeScope = React.useMemo(
    () => resolveTimeRange(draft.time, undefined, "calendar"),
    [draft.time],
  );
  const sessionScope = React.useMemo(
    () => ({ ...timeScope, agentName: draft.agentNames, platform: draft.platforms }),
    [timeScope, draft.agentNames, draft.platforms],
  );
  // Session choices also follow the providers and models, so only sessions
  // that used one of them are offered.
  const pickerScope = React.useMemo(
    () => ({ ...sessionScope, provider: draft.providers, model: draft.models }),
    [sessionScope, draft.providers, draft.models],
  );
  // Agent, OS, provider, and model choices come from the data in the time scope,
  // so every Agent the backend reports and custom gateways are listed. Picking
  // Agents narrows the providers and models, and picking providers narrows the
  // models to the ones they served. No choice hides its own alternatives.
  const choicesQuery = useQuery({
    queryKey: ["usage-models", "dashboard-filters", timeScope],
    queryFn: () =>
      fetchUsageSummary(timeScope, {
        groupBy: ["provider", "model", "agent", "platform"],
        limit: 100_000,
      }),
    staleTime: 60_000,
  });
  const choiceRows = React.useMemo(
    () => choicesQuery.data?.rows ?? [],
    [choicesQuery.data?.rows],
  );
  const agentOptions = React.useMemo(
    () => agentFilterOptions(agentChoices(choiceRows, draft.agentNames)),
    [choiceRows, draft.agentNames],
  );
  const agentRows = React.useMemo(
    () => rowsOfAgents(choiceRows, draft.agentNames),
    [choiceRows, draft.agentNames],
  );
  const platformRows = React.useMemo(
    () =>
      draft.platforms.length > 0
        ? agentRows.filter((row) => draft.platforms.includes(row.platform ?? ""))
        : agentRows,
    [agentRows, draft.platforms],
  );
  const providerOptions = React.useMemo(
    () => asFilterOptions(providerChoices(platformRows, draft.providers)),
    [platformRows, draft.providers],
  );
  const modelOptions = React.useMemo(
    () =>
      asFilterOptions(
        modelChoices(
          draft.providers.length > 0
            ? platformRows.filter(
                (row) =>
                  row.llm_provider !== undefined &&
                  draft.providers.includes(row.llm_provider),
              )
            : platformRows,
          draft.models,
        ),
      ),
    [platformRows, draft.providers, draft.models],
  );
  return (
    <Card>
      <CardHeader className="flex items-center justify-between">
        <CardTitle>{t("dashboard.filters.title")}</CardTitle>
        <CardAction className="flex gap-2">
          <Button variant="outline" size="sm" onClick={onReset}>
            <RotateCcw className="size-4" />
            {t("common.reset")}
          </Button>
          <Button size="sm" onClick={onApply}>
            <Search className="size-4" />
            {t("common.apply")}
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent
        className="dashboard-filter-grid grid gap-4 xl:grid-cols-7! xl:data-[time-range=custom]:grid-cols-3! 2xl:data-[time-range=custom]:grid-cols-[minmax(0,1fr)_12rem_12rem_repeat(6,minmax(0,1fr))]!"
        data-testid="usage-filters-grid"
        data-time-range={draft.time.preset}
      >
        <TimeRangeField value={draft.time} onChange={(time) => update("time", time)} />
        <Field label={t("common.agent")}>
          <MultiSelectFilter
            label={t("common.agent")}
            options={agentOptions}
            value={draft.agentNames}
            onChange={(agentNames) => update("agentNames", agentNames)}
          />
        </Field>
        <Field label={t("dashboard.filters.platform")}>
          <MultiSelectFilter
            label={t("dashboard.filters.platform")}
            options={asFilterOptions(platformChoices(agentRows, draft.platforms))}
            value={draft.platforms}
            onChange={(value) => update("platforms", value)}
          />
        </Field>
        <Field label={t("common.provider")}>
          <MultiSelectFilter
            label={t("common.provider")}
            options={providerOptions}
            value={draft.providers}
            onChange={(providers) => update("providers", providers)}
          />
        </Field>
        <Field label={t("common.model")}>
          <MultiSelectFilter
            label={t("common.model")}
            options={modelOptions}
            value={draft.models}
            mono
            onChange={(models) => update("models", models)}
          />
        </Field>
        <Field label={t("common.session")}>
          <SessionPicker
            value={draft.sessionIds}
            scope={pickerScope}
            onChange={(sessionIds) => update("sessionIds", sessionIds)}
          />
        </Field>
        <Field label={t("common.event")}>
          <Select
            value={draft.eventType}
            onValueChange={(value) => update("eventType", value)}
          >
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t("common.all")}</SelectItem>
              <SelectItem value="request">{t("common.request")}</SelectItem>
              <SelectItem value="response">{t("common.response")}</SelectItem>
            </SelectContent>
          </Select>
        </Field>
      </CardContent>
    </Card>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid min-w-0 gap-2">
      <Label>{label}</Label>
      {children}
    </div>
  );
}

// Legend rows: input / output, then cache read / cache write, so cache reads
// sit under input and cache writes under output.
const usageShares = [
  { key: "input", dataKey: "input_tokens", color: "var(--usage-input)" },
  { key: "output", dataKey: "output_tokens", color: "var(--usage-output)" },
  { key: "cacheRead", dataKey: "cache_read_tokens", color: "var(--usage-cache-read)" },
  {
    key: "cacheWrite",
    dataKey: "cache_write_tokens",
    color: "var(--usage-cache-write)",
  },
] as const;

type UsageShareKey = (typeof usageShares)[number]["key"];

/** Bar order follows the legend, reading input, output, cache read, cache write. */
const tooltipOrder = [
  "input_tokens",
  "output_tokens",
  "cache_read_tokens",
  "cache_write_tokens",
];

const usageBarOrder: UsageShareKey[] = ["input", "output", "cacheRead", "cacheWrite"];

/**
 * recharts' hover dot, except where the layer is 0 that day: the layer has
 * no area there, and its dot would sit on the edge of the layer below.
 */
function tokenActiveDot(props: ActiveDotProps): React.ReactNode {
  const { dataKey, payload } = props;
  if (typeof dataKey === "string" && payload?.[dataKey] === 0) {
    return null;
  }
  // recharts fills the dot with the line's paint, which is a gradient.
  return <Dot {...props} fill={`var(--color-${String(dataKey)})`} />;
}

/** The chart's token layers, from the bottom of the stack up. */
const tokenStack = [
  "output_tokens",
  "input_tokens",
  "cache_write_tokens",
  "cache_read_tokens",
] as const;

type TokenLayerKey = (typeof tokenStack)[number];

/**
 * Stops of a gradient across a layer's line that hides it between two days
 * the layer is 0 on both while a layer below is not: it has no area there,
 * and its line would lie on that layer's. Where the whole stack up to it is
 * 0, the lines all lie on 0 and the top one shows. The line runs from the
 * first day to the last, so day i is at i / (days - 1) of its width.
 */
function tokenLineStops(rows: readonly ChartRow[], key: TokenLayerKey) {
  const below = tokenStack.slice(0, tokenStack.indexOf(key));
  return rows.slice(1).flatMap((row, index) => {
    const ends = [rows[index]!, row];
    const hidden =
      ends.every((end) => end[key] === 0) &&
      ends.some((end) => below.some((layer) => end[layer] !== 0));
    const opacity = hidden ? 0 : 1;
    return [
      { offset: index / (rows.length - 1), opacity },
      { offset: (index + 1) / (rows.length - 1), opacity },
    ];
  });
}

const shareFormats = new Map<string, Intl.NumberFormat>();

function formatShare(value: number, total: number, locale: string): string {
  let format = shareFormats.get(locale);
  if (format === undefined) {
    format = new Intl.NumberFormat(locale, {
      style: "percent",
      maximumFractionDigits: 1,
    });
    shareFormats.set(locale, format);
  }
  return format.format(total > 0 ? value / total : 0);
}

/**
 * Token composition for the total card: a proportional bar whose colors match
 * the daily chart, and a legend with input / output above cache read / cache
 * write. Hovering a segment or entry shows its exact count and share.
 */
function TokenBreakdown({ totals }: { totals: UsageTotals }) {
  const { t, locale, formatNumber } = useI18n();
  const compactNumber = React.useMemo(
    () =>
      new Intl.NumberFormat(locale, {
        notation: "compact",
        maximumSignificantDigits: 3,
      }),
    [locale],
  );
  const values: Record<UsageShareKey, number> = {
    input: totals.inputTokens,
    output: totals.outputTokens,
    cacheWrite: totals.cacheWriteTokens,
    cacheRead: totals.cacheReadTokens,
  };
  const labels: Record<UsageShareKey, string> = {
    input: t("dashboard.metric.input"),
    output: t("dashboard.metric.output"),
    cacheWrite: t("dashboard.metric.cacheWrite"),
    cacheRead: t("dashboard.metric.cacheRead"),
  };
  const total = Object.values(values).reduce((sum, value) => sum + value, 0);
  const shareText = (key: UsageShareKey): string =>
    t("dashboard.metric.share", {
      label: labels[key],
      value: formatNumber(values[key]),
      percent: formatShare(values[key], total, locale),
    });
  const colorOf = (key: UsageShareKey): string =>
    usageShares.find((share) => share.key === key)?.color ?? "";

  return (
    <div className="grid gap-2.5">
      <div className="bg-muted flex h-1.5 gap-0.5 rounded-full">
        {total > 0
          ? usageBarOrder
              .filter((key) => values[key] > 0)
              .map((key) => (
                <Tooltip key={key}>
                  <TooltipTrigger asChild>
                    <span
                      aria-label={shareText(key)}
                      className="relative min-w-0.5 first:rounded-l-full last:rounded-r-full before:absolute before:-inset-y-1.5 before:inset-x-0"
                      style={{ flexGrow: values[key], background: colorOf(key) }}
                    />
                  </TooltipTrigger>
                  <TooltipContent>{shareText(key)}</TooltipContent>
                </Tooltip>
              ))
          : null}
      </div>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs">
        {usageShares.map(({ key, color }) => (
          <Tooltip key={key}>
            <TooltipTrigger asChild>
              <div className="flex min-w-0 cursor-default items-center gap-1.5">
                <span
                  className="size-1.5 shrink-0 rounded-full"
                  style={{ background: color }}
                  aria-hidden="true"
                />
                <dt className="truncate">{labels[key]}</dt>
                <dd className="text-foreground ml-auto font-medium tabular-nums">
                  {compactNumber.format(values[key])}
                </dd>
              </div>
            </TooltipTrigger>
            <TooltipContent>{shareText(key)}</TooltipContent>
          </Tooltip>
        ))}
      </dl>
    </div>
  );
}

function TokenTooltipRow({
  label,
  color,
  value,
  total,
}: {
  label: React.ReactNode;
  color: string | undefined;
  value: number;
  total: number;
}) {
  const { locale, formatNumber } = useI18n();
  return (
    <div className="flex w-full items-center gap-2">
      <span
        className="size-2.5 shrink-0 rounded-[2px]"
        style={{ background: color }}
        aria-hidden="true"
      />
      <span className="text-muted-foreground">{label}</span>
      <span className="text-foreground ml-auto font-mono font-medium tabular-nums">
        {formatNumber(value)}
      </span>
      <span className="text-muted-foreground w-11 text-right tabular-nums">
        {formatShare(value, total, locale)}
      </span>
    </div>
  );
}

function MetricCards({
  totals,
  runtimeMs,
  agentCount,
  activity,
  live,
  loading,
  unavailable,
}: {
  totals: UsageTotals;
  runtimeMs?: number;
  agentCount: number;
  /** The range's days, for the small cards' trends. */
  activity: ActivityDay[];
  /** Whether the numbers are updating on their own right now. */
  live: boolean;
  loading: boolean;
  /** The summary failed, so there are no numbers to show. */
  unavailable: boolean;
}) {
  const { t, formatNumber, locale } = useI18n();
  const cards: {
    label: string;
    value: number | string;
    detail?: React.ReactNode;
    trend?: "sessions" | "requests" | "agents";
    wide?: boolean;
  }[] = [
    {
      label: t("dashboard.metric.totalTokens"),
      value: totals.totalTokens,
      detail: <TokenBreakdown totals={totals} />,
      // Room for the breakdown's labels.
      wide: true,
    },
    {
      label: t("dashboard.metric.runtime"),
      value: runtimeMs === undefined ? "—" : formatRuntime(runtimeMs, locale),
      detail:
        !loading && runtimeMs === undefined
          ? t("dashboard.metric.runtimeMissing")
          : null,
    },
    {
      label: t("dashboard.metric.sessions"),
      value: totals.sessions,
      trend: "sessions",
    },
    {
      label: t("dashboard.metric.requests"),
      value: totals.requests,
      trend: "requests",
    },
    {
      label: t("dashboard.metric.agents"),
      value: agentCount,
      trend: "agents",
    },
  ];

  return (
    <div className="*:data-[slot=card]:from-ring/5 *:data-[slot=card]:to-card dark:*:data-[slot=card]:bg-card *:data-[slot=card]:bg-gradient-to-t *:data-[slot=card]:shadow-xs grid gap-4 sm:grid-cols-2 xl:grid-cols-[1.9fr_1.35fr_repeat(3,minmax(0,1fr))]">
      {cards.map((card) => (
        <Card
          key={card.label}
          className={cn("@container/card", card.wide && "sm:col-span-2 xl:col-span-1")}
        >
          <CardHeader className="px-4 @[220px]/card:px-6">
            <CardDescription>{card.label}</CardDescription>
            <CardTitle className="col-span-full text-2xl font-semibold tabular-nums @[300px]/card:text-3xl">
              {unavailable
                ? "—"
                : loading
                  ? "..."
                  : typeof card.value === "number"
                    ? formatNumber(card.value)
                    : card.value}
            </CardTitle>
            <CardAction className="row-span-1 row-start-1">
              <Badge
                variant="outline"
                data-live={live}
                // Text and dot switch at once, as the switch's background does.
                className={cn("transition-none", !live && "text-muted-foreground")}
              >
                <span className="relative flex size-1.5">
                  {live ? (
                    <span className="bg-chart-1 absolute inset-0 animate-ping rounded-full opacity-75 motion-reduce:animate-none" />
                  ) : null}
                  <span
                    className={cn(
                      "relative size-1.5 rounded-full",
                      live ? "bg-chart-1" : "bg-muted-foreground/40",
                    )}
                  />
                </span>
                {t("common.live")}
              </Badge>
            </CardAction>
          </CardHeader>
          <CardContent className="text-muted-foreground flex flex-1 flex-col gap-3 px-4 text-sm @[220px]/card:px-6">
            {unavailable ? t("dashboard.sectionUnavailable") : card.detail}
            {!unavailable && card.trend && activity.length > 1 ? (
              <div className="relative min-h-10 flex-1">
                <MetricTrend
                  days={activity}
                  metric={card.trend}
                  label={card.label}
                  className="absolute inset-0"
                />
              </div>
            ) : null}
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

const TokenChart = React.memo(function TokenChart({
  rows,
  loading,
  unavailable,
  updating,
  range,
  onRangeChange,
}: {
  rows: ChartRow[];
  loading: boolean;
  unavailable: boolean;
  /** Days of a new range or filter are still loading over the shown chart. */
  updating: boolean;
  range: TokenChartRange;
  onRangeChange: (range: TokenChartRange) => void;
}) {
  const { t, locale } = useI18n();
  // Daily totals reach the billions once cached input is counted.
  const compactNumber = React.useMemo(
    () =>
      new Intl.NumberFormat(locale, { notation: "compact", maximumFractionDigits: 1 }),
    [locale],
  );
  const hasUsage = React.useMemo(
    () => rows.some((row) => row.total_tokens > 0),
    [rows],
  );
  const chartConfig = React.useMemo(
    () =>
      ({
        cache_read_tokens: {
          label: t("dashboard.tokenChart.cacheReadTokens"),
          color: "var(--usage-cache-read)",
        },
        cache_write_tokens: {
          label: t("dashboard.tokenChart.cacheWriteTokens"),
          color: "var(--usage-cache-write)",
        },
        input_tokens: {
          label: t("dashboard.tokenChart.inputTokens"),
          color: "var(--usage-input)",
        },
        output_tokens: {
          label: t("dashboard.tokenChart.outputTokens"),
          color: "var(--usage-output)",
        },
      }) satisfies ChartConfig,
    [t],
  );

  return (
    <Card className="@container/card">
      <CardHeader className="gap-3">
        <CardTitle>{t("dashboard.tokenChart.title")}</CardTitle>
        <CardAction className="row-start-3 col-start-1 mt-2 justify-self-start @lg/card-header:row-span-2 @lg/card-header:row-start-1 @lg/card-header:col-start-2 @lg/card-header:mt-0 @lg/card-header:justify-self-end">
          <ToggleGroup
            type="single"
            value={range}
            onValueChange={(value) => {
              if (isTokenChartRange(value)) {
                onRangeChange(value);
              }
            }}
            variant="outline"
            size="sm"
            aria-label={t("dashboard.tokenChart.rangeLabel")}
            className="grid w-full grid-cols-3 sm:w-auto"
          >
            {tokenChartRangeOptions.map((option) => (
              <ToggleGroupItem
                key={option.value}
                value={option.value}
                className="min-w-16 px-3 text-xs"
              >
                {t(option.labelKey)}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </CardAction>
      </CardHeader>
      <CardContent className="px-2 pt-4 sm:px-6 sm:pt-6">
        {unavailable ? (
          <div className="text-muted-foreground flex h-[250px] items-center justify-center text-sm">
            {t("dashboard.sectionUnavailable")}
          </div>
        ) : loading ? (
          <div className="text-muted-foreground flex h-[250px] items-center justify-center text-sm">
            {t("dashboard.tokenChart.loading")}
          </div>
        ) : !hasUsage ? (
          <div className="text-muted-foreground flex h-[250px] items-center justify-center text-sm">
            {t("dashboard.tokenChart.empty")}
          </div>
        ) : (
          <ChartContainer
            config={chartConfig}
            aria-busy={updating}
            className={cn(
              "aspect-auto h-[250px] w-full transition-opacity",
              updating && "opacity-60",
            )}
          >
            <AreaChart data={rows} margin={{ top: 8, right: 12, bottom: 0, left: 8 }}>
              <defs>
                {/* Every layer fades downward the same way. */}
                {tokenStack.map((key) => (
                  <React.Fragment key={key}>
                    <linearGradient
                      id={`token-fill-${key}`}
                      x1="0"
                      y1="0"
                      x2="0"
                      y2="1"
                    >
                      <stop
                        offset="5%"
                        stopColor={`var(--color-${key})`}
                        stopOpacity={0.8}
                      />
                      <stop
                        offset="95%"
                        stopColor={`var(--color-${key})`}
                        stopOpacity={0.1}
                      />
                    </linearGradient>
                    <linearGradient
                      id={`token-line-${key}`}
                      x1="0"
                      y1="0"
                      x2="1"
                      y2="0"
                    >
                      {tokenLineStops(rows, key).map((stop, index) => (
                        <stop
                          key={index}
                          offset={stop.offset}
                          stopColor={`var(--color-${key})`}
                          stopOpacity={stop.opacity}
                        />
                      ))}
                    </linearGradient>
                  </React.Fragment>
                ))}
              </defs>
              <CartesianGrid vertical={false} />
              <XAxis
                dataKey="day"
                tickLine={false}
                axisLine={false}
                tickMargin={8}
                minTickGap={28}
              />
              <YAxis
                tickLine={false}
                axisLine={false}
                width={56}
                tickMargin={8}
                allowDecimals={false}
                domain={[0, "auto"]}
                tickFormatter={(value) => compactNumber.format(Number(value))}
              />
              <ChartTooltip
                cursor={false}
                content={({ active, payload, label }) => (
                  <ChartTooltipContent
                    active={active}
                    label={label}
                    // List series in the legend's order rather than stack order.
                    payload={[...(payload ?? [])].sort(
                      (left, right) =>
                        tooltipOrder.indexOf(String(left.dataKey)) -
                        tooltipOrder.indexOf(String(right.dataKey)),
                    )}
                    className="min-w-[13rem]"
                    formatter={(value, name, item) => (
                      <TokenTooltipRow
                        label={chartConfig[name as keyof typeof chartConfig]?.label}
                        color={chartConfig[name as keyof typeof chartConfig]?.color}
                        value={Number(value)}
                        total={Number(
                          (item.payload as ChartRow | undefined)?.total_tokens ?? 0,
                        )}
                      />
                    )}
                  />
                )}
              />
              {/* Disjoint series stack to the daily total, each layer painting
                  over the one below. A layer's line is hidden where it is 0
                  on a layer below. */}
              {tokenStack.map((key) => (
                <Area
                  key={key}
                  dataKey={key}
                  type="monotone"
                  fill={`url(#token-fill-${key})`}
                  stroke={`url(#token-line-${key})`}
                  stackId="tokens"
                  activeDot={tokenActiveDot}
                />
              ))}
            </AreaChart>
          </ChartContainer>
        )}
      </CardContent>
    </Card>
  );
});

/** Page state for a table whose rows are paged by the backend. */
export interface ServerPagination {
  pageIndex: number;
  pageSize: number;
  /** Matching rows across all pages, when known. */
  total: number | undefined;
  hasNext: boolean;
  onPageChange: (pageIndex: number) => void;
  onPageSizeChange: (pageSize: number) => void;
}

export function RawEventsTable({
  events,
  loading,
  error,
  pagination: serverPagination,
}: {
  events: UsageEventListItem[];
  loading: boolean;
  error: Error | null;
  /** Backend paging; without it the given events are paged locally. */
  pagination?: ServerPagination;
}) {
  const { t, locale, formatNumber, formatDateTime } = useI18n();
  const localPagination = useTablePagination(events);
  const pagination = serverPagination
    ? serverTablePagination(events, serverPagination)
    : localPagination;
  const compactNumber = React.useMemo(
    () =>
      new Intl.NumberFormat(locale, {
        notation: "compact",
        maximumSignificantDigits: 3,
      }),
    [locale],
  );
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("dashboard.recent.title")}</CardTitle>
      </CardHeader>
      <CardContent>
        {error ? (
          <div className="text-muted-foreground py-10 text-center text-sm">
            {t("dashboard.sectionUnavailable")}
          </div>
        ) : loading ? (
          <div className="text-muted-foreground py-10 text-center text-sm">
            {t("dashboard.recent.loading")}
          </div>
        ) : (
          <Table className="w-full min-w-[1100px] table-fixed">
            {/* Session and segment navigation sit together; the segment link
                resolves the stable event anchor when it opens. */}
            <colgroup>
              <col className="w-[15%]" />
              <col className="w-[10%]" />
              <col className="w-[13%]" />
              <col className="w-[15%]" />
              <col className="w-[12%]" />
              <col className="w-[11%]" />
              <col className="w-[8%]" />
              <col className="w-[16%]" />
            </colgroup>
            <TableHeader>
              <TableRow>
                <TableHead>{t("table.observed")}</TableHead>
                <TableHead>{t("common.session")}</TableHead>
                <TableHead>{t("sessions.event.turn")}</TableHead>
                <TableHead>{t("common.model")}</TableHead>
                <TableHead>{t("common.agent")}</TableHead>
                <TableHead className="leading-tight">
                  <div>{t("common.tokens")}</div>
                  <div className="text-muted-foreground text-xs font-normal">
                    {t("dashboard.recent.tokenBreakdown")}
                  </div>
                </TableHead>
                <TableHead>{t("common.event")}</TableHead>
                <TableHead>{t("dashboard.recent.platformHost")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {events.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={8}
                    className="text-muted-foreground h-24 text-center"
                  >
                    {t("dashboard.recent.empty")}
                  </TableCell>
                </TableRow>
              ) : (
                pagination.pageRows.map((event) => {
                  return (
                    <TableRow key={event.id}>
                      <TableCell className="overflow-hidden">
                        <span className="block truncate">
                          {formatDateTime(event.observed_at)}
                        </span>
                      </TableCell>
                      <EventSourceCells
                        sessionPk={event.session_pk}
                        sessionId={event.session_id}
                        eventId={event.id}
                        turn={event.location?.turn}
                      />
                      <TableCell className="overflow-hidden">
                        <span className="block truncate">{event.llm.model}</span>
                      </TableCell>
                      <TableCell className="overflow-hidden">
                        <div className="min-w-0">
                          <div className="truncate font-medium">
                            {agentDisplayName(event.agent.name)}
                          </div>
                          {event.agent.version ? (
                            <div className="text-muted-foreground truncate text-xs">
                              {event.agent.version}
                            </div>
                          ) : null}
                        </div>
                      </TableCell>
                      <TableCell className="tabular-nums">
                        <div className="font-medium">
                          {formatNumber(event.token_usage.total_tokens)}
                        </div>
                        {event.event_type === "request" ? (
                          <div
                            className="text-muted-foreground truncate text-xs"
                            title={t("dashboard.recent.tokenBreakdownTitle", {
                              input: formatNumber(event.token_usage.input_tokens),
                              cached: formatNumber(event.token_usage.cache_read_tokens),
                            })}
                          >
                            {compactNumber.format(event.token_usage.input_tokens)} /{" "}
                            {compactNumber.format(event.token_usage.cache_read_tokens)}
                          </div>
                        ) : null}
                      </TableCell>
                      <TableCell className="overflow-hidden">
                        <Badge
                          variant={
                            event.event_type === "request" ? "default" : "secondary"
                          }
                        >
                          {event.event_type === "request"
                            ? t("common.request")
                            : t("common.response")}
                        </Badge>
                      </TableCell>
                      <TableCell className="overflow-hidden">
                        <div className="min-w-0">
                          <div className="truncate">{event.device.platform ?? "-"}</div>
                          <div className="text-muted-foreground truncate font-mono text-xs">
                            {event.device.host_name || t("common.unknown")}
                          </div>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        )}
      </CardContent>
      {!loading && error === null ? (
        <TablePagination
          pagination={pagination}
          summary={
            serverPagination?.total !== undefined
              ? t("pagination.totalEvents", {
                  count: formatNumber(serverPagination.total),
                })
              : undefined
          }
        />
      ) : null}
    </Card>
  );
}

interface TablePaginationState<T> {
  pageRows: T[];
  pageIndex: number;
  pageSize: number;
  pageCount: number;
  totalRows: number;
  setPageIndex: (pageIndex: number) => void;
  setPageSize: (pageSize: number) => void;
}

function serverTablePagination<T>(
  rows: T[],
  pagination: ServerPagination,
): TablePaginationState<T> {
  const pageCount =
    pagination.total !== undefined
      ? Math.max(1, Math.ceil(pagination.total / pagination.pageSize))
      : pagination.pageIndex + (pagination.hasNext ? 2 : 1);
  return {
    pageRows: rows,
    pageIndex: pagination.pageIndex,
    pageSize: pagination.pageSize,
    pageCount,
    totalRows: pagination.total ?? rows.length,
    setPageIndex: pagination.onPageChange,
    setPageSize: pagination.onPageSizeChange,
  };
}

function useTablePagination<T>(rows: T[]): TablePaginationState<T> {
  const [pageIndex, setPageIndex] = React.useState(0);
  const [pageSize, setPageSizeState] = React.useState(10);
  const pageCount = Math.max(1, Math.ceil(rows.length / pageSize));

  React.useEffect(() => {
    setPageIndex(0);
  }, [rows]);

  React.useEffect(() => {
    setPageIndex((current) => Math.min(current, pageCount - 1));
  }, [pageCount]);

  const pageRows = React.useMemo(() => {
    const start = pageIndex * pageSize;
    return rows.slice(start, start + pageSize);
  }, [pageIndex, pageSize, rows]);

  const setPageSize = (nextPageSize: number): void => {
    setPageSizeState(nextPageSize);
    setPageIndex(0);
  };

  return {
    pageRows,
    pageIndex,
    pageSize,
    pageCount,
    totalRows: rows.length,
    setPageIndex,
    setPageSize,
  };
}

interface UsageTotals {
  sessions: number;
  requests: number;
  responses: number;
  /** Input that was neither read from nor written to a cache. */
  inputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
  outputTokens: number;
  totalTokens: number;
}

interface ChartRow {
  day: string;
  input_tokens: number;
  cache_read_tokens: number;
  cache_write_tokens: number;
  output_tokens: number;
  total_tokens: number;
}

interface TokenChartWindow {
  /** Start of the window's first local day. */
  from: string;
  /** Each local day in the window as YYYY-MM-DD, oldest first. */
  days: string[];
}

function summarizeRows(rows: SummaryRow[]): UsageTotals {
  return rows.reduce<UsageTotals>(
    (totals, row) => ({
      sessions: totals.sessions + row.sessions,
      requests: totals.requests + row.requests,
      responses: totals.responses + row.responses,
      inputTokens: totals.inputTokens + row.input_tokens,
      cacheReadTokens: totals.cacheReadTokens + row.cache_read_tokens,
      cacheWriteTokens: totals.cacheWriteTokens + row.cache_write_tokens,
      outputTokens: totals.outputTokens + row.output_tokens,
      totalTokens: totals.totalTokens + row.total_tokens,
    }),
    {
      sessions: 0,
      requests: 0,
      responses: 0,
      inputTokens: 0,
      cacheReadTokens: 0,
      cacheWriteTokens: 0,
      outputTokens: 0,
      totalTokens: 0,
    },
  );
}

/** The backend's day rows laid onto the window, with days without usage at zero. */
export function chartRowsByDay(
  rows: readonly DailyTokenUsageRow[],
  days: readonly string[],
): ChartRow[] {
  const byDay = new Map(rows.map((row) => [row.day, row]));
  return days.map((day) => {
    const row = byDay.get(day);
    return {
      day,
      input_tokens: row?.input_tokens ?? 0,
      cache_read_tokens: row?.cache_read_tokens ?? 0,
      cache_write_tokens: row?.cache_write_tokens ?? 0,
      output_tokens: row?.output_tokens ?? 0,
      total_tokens: row?.total_tokens ?? 0,
    };
  });
}

export function tokenChartDateWindow(
  range: TokenChartRange,
  now: Date = new Date(),
): TokenChartWindow {
  const count = tokenChartRangeDays(range);
  // Days follow the viewer's time zone; constructing each midnight from its
  // calendar date keeps daylight-saving days at their real length.
  const first = new Date(now.getFullYear(), now.getMonth(), now.getDate() - count + 1);
  const days = Array.from({ length: count }, (_, index) =>
    formatLocalDay(
      new Date(first.getFullYear(), first.getMonth(), first.getDate() + index),
    ),
  );
  return { from: first.toISOString(), days };
}

function tokenChartRangeDays(range: TokenChartRange): number {
  return (
    tokenChartRangeOptions.find((option) => option.value === range)?.days ??
    tokenChartRangeOptions[0].days
  );
}

function isTokenChartRange(value: string): value is TokenChartRange {
  return tokenChartRangeOptions.some((option) => option.value === value);
}

function formatLocalDay(date: Date): string {
  return [date.getFullYear(), pad2(date.getMonth() + 1), pad2(date.getDate())].join(
    "-",
  );
}

function countAgents(rows: SummaryRow[]): number {
  return new Set(
    rows
      .map((row) => row.agent_name)
      .filter((agentName): agentName is string => Boolean(agentName)),
  ).size;
}

function createDefaultFilters(): FilterDraft {
  return {
    time: createTimeRange("7d"),
    ...defaultNonDateFilters,
  };
}

function pad2(value: number): string {
  return value.toString().padStart(2, "0");
}
