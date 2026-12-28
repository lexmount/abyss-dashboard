import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Bar, BarChart, CartesianGrid, LabelList, XAxis, YAxis } from "recharts";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  UsageChartState,
  type UsageComparisonLabels,
} from "@lexmount.com/abyss-ui";
import { fetchUsageSummary, type SummaryRow } from "@/api/usage";
import { useI18n } from "@/hooks/use-i18n";
import { agentDisplayName } from "@/lib/agents";
import { resolveTimeRange } from "@/lib/time-range";
import { formatRuntime, runtimeAxis } from "./runtime";
import {
  createDefaultFilters,
  nonTimeScope,
  type FilterDraft,
} from "./usage-dashboard-model";
import { UsageFilters } from "./usage-filters";

/** Compare the entire selected interval. Splitting at midnight can lose pairs. */
export function RuntimeComparison({ labels }: { labels: UsageComparisonLabels }) {
  const [draft, setDraft] = useState(createDefaultFilters);
  const [applied, setApplied] = useState(draft);
  const [now, setNow] = useState(() => new Date());
  const scope = {
    ...resolveTimeRange(applied.time, now, "calendar"),
    ...nonTimeScope(applied),
  };
  const summary = useQuery({
    queryKey: ["usage-runtime-by-agent", scope],
    queryFn: () =>
      fetchUsageSummary(scope, {
        groupBy: ["agent"],
        includeRuntime: true,
        limit: 100_000,
      }),
  });
  function apply(filters: FilterDraft) {
    setApplied(filters);
    setNow(new Date());
  }
  return (
    <UsageFilters
      draft={draft}
      now={now}
      onDraftChange={setDraft}
      onApply={() => apply(draft)}
      onReset={() => {
        const defaults = createDefaultFilters();
        setDraft(defaults);
        apply(defaults);
      }}
      runtimeChart={
        <UsageChartState
          labels={labels}
          status={{
            loading: summary.isLoading,
            updating: summary.isFetching,
            error: summary.isError,
            onRetry: () => void summary.refetch(),
          }}
        >
          <RuntimeBars rows={summary.data?.rows ?? []} />
        </UsageChartState>
      }
    />
  );
}

function RuntimeBars({ rows }: { rows: SummaryRow[] }) {
  const { locale, t } = useI18n();
  const [highlight, setHighlight] = useState<string>();
  const measured = rows
    .flatMap((row) =>
      row.agent_name &&
      row.estimated_runtime_ms !== undefined &&
      row.estimated_runtime_ms > 0
        ? [
            {
              agent: row.agent_name,
              name: agentDisplayName(row.agent_name),
              value: row.estimated_runtime_ms,
            },
          ]
        : [],
    )
    .sort(
      (left, right) =>
        right.value - left.value || left.agent.localeCompare(right.agent),
    );
  if (!measured.length) {
    return (
      <p className="text-muted-foreground flex h-48 items-center justify-center text-sm">
        {t(rows.length ? "dashboard.metric.runtimeMissing" : "comparison.empty")}
      </p>
    );
  }
  const sum = measured.reduce((total, item) => total + item.value, 0);
  const percent = new Intl.NumberFormat(locale, {
    style: "percent",
    maximumFractionDigits: 1,
  });
  const { divisor, formatTick } = runtimeAxis(measured[0].value, locale);
  const bars = measured.map((item, index) => ({
    ...item,
    elapsed: item.value / divisor,
    duration: formatRuntime(item.value, locale),
    share:
      item.value / sum < 0.0005
        ? "<" + percent.format(0.001)
        : percent.format(item.value / sum),
    fill: "var(--chart-" + ((index % 5) + 1) + ")",
    fillOpacity: !highlight || highlight === item.agent ? 1 : 0.45,
  }));

  return (
    <div className="grid min-w-0 items-center gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(15rem,28%)]">
      {/* Keep columns readable on small screens without widening the page. */}
      <div className="min-w-0 overflow-x-auto">
        <ChartContainer
          className="h-64 w-full aspect-auto sm:h-72"
          style={{ minWidth: 68 + bars.length * 110 }}
          config={{ elapsed: { label: t("dashboard.metric.runtime") } }}
        >
          <BarChart data={bars} margin={{ top: 36, right: 8, bottom: 4, left: 0 }}>
            <CartesianGrid vertical={false} strokeDasharray="3 3" />
            <XAxis
              dataKey="name"
              tick={{ fill: "var(--muted-foreground)" }}
              tickLine={false}
              axisLine={false}
              interval={0}
              tickMargin={10}
              tickFormatter={(name: string) => {
                const chars = Array.from(name);
                return chars.length > 14 ? chars.slice(0, 12).join("") + "…" : name;
              }}
            />
            <YAxis
              domain={[0, "auto"]}
              width="auto"
              tickMargin={8}
              tick={{ fill: "var(--muted-foreground)" }}
              tickLine={false}
              axisLine={false}
              tickFormatter={formatTick}
            />
            <ChartTooltip
              cursor={{ fillOpacity: 0.45 }}
              content={
                <ChartTooltipContent
                  labelClassName="max-w-48 break-all"
                  formatter={(_, __, item) => (
                    <span className="tabular-nums">
                      {String(item.payload?.duration)} · {String(item.payload?.share)}
                    </span>
                  )}
                />
              }
            />
            <Bar
              dataKey="elapsed"
              maxBarSize={88}
              radius={[6, 6, 0, 0]}
              isAnimationActive={false}
            >
              <LabelList
                dataKey="duration"
                position="top"
                offset={8}
                fill="var(--foreground)"
                fontWeight={600}
              />
            </Bar>
          </BarChart>
        </ChartContainer>
      </div>
      <ul
        className="max-h-72 min-w-0 divide-y overflow-auto text-sm"
        aria-label={t("dashboard.metric.runtime")}
        onMouseLeave={() => setHighlight(undefined)}
      >
        {bars.map((bar) => (
          <li
            key={bar.agent}
            className="flex items-center gap-2 py-3"
            onMouseEnter={() => setHighlight(bar.agent)}
          >
            <span
              aria-hidden="true"
              className="size-2.5 shrink-0 rounded-sm"
              style={{ background: bar.fill }}
            />
            <span className="min-w-0 flex-1 break-all">{bar.name}</span>
            <span className="font-medium tabular-nums">{bar.duration}</span>
            <span className="text-muted-foreground w-14 text-right text-xs tabular-nums">
              {bar.share}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
