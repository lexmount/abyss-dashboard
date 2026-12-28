import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ResponsiveContainer, Treemap } from "recharts";
import { UsageChartState, type UsageComparisonLabels } from "@lexmount.com/abyss-ui";
import { fetchUsageSummary, type SummaryRow } from "@/api/usage";
import { useI18n } from "@/hooks/use-i18n";
import { agentDisplayName } from "@/lib/agents";
import { resolveTimeRange } from "@/lib/time-range";
import { formatRuntime } from "./runtime";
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
          <RuntimeTreemap rows={summary.data?.rows ?? []} />
        </UsageChartState>
      }
    />
  );
}

function RuntimeTreemap({ rows }: { rows: SummaryRow[] }) {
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
  const tiles = measured.map((item, index) => ({
    ...item,
    duration: formatRuntime(item.value, locale),
    share: percent.format(item.value / sum),
    color: "color-mix(in srgb, var(--chart-" + ((index % 5) + 1) + ") 76%, #17132e)",
  }));

  return (
    <div className="grid min-w-0 items-center gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(15rem,28%)]">
      <div
        aria-hidden="true"
        className="h-60 min-w-0 sm:h-72"
        onMouseLeave={() => setHighlight(undefined)}
      >
        <ResponsiveContainer width="100%" height="100%" minWidth={0}>
          <Treemap
            data={tiles}
            dataKey="value"
            nameKey="name"
            isAnimationActive={false}
            content={({ depth, index, x, y, width, height }) => {
              const tile = tiles[index];
              if (depth !== 1 || !tile) return <g />;
              return (
                <g
                  opacity={!highlight || highlight === tile.agent ? 1 : 0.55}
                  onMouseEnter={() => setHighlight(tile.agent)}
                >
                  <title>
                    {tile.name} · {tile.duration} · {tile.share}
                  </title>
                  <rect
                    x={x}
                    y={y}
                    width={width}
                    height={height}
                    rx={8}
                    fill={tile.color}
                    stroke="var(--card)"
                    strokeWidth={3}
                  />
                  {width >= 74 && height >= 56 && (
                    <foreignObject
                      x={x}
                      y={y}
                      width={width}
                      height={height}
                      pointerEvents="none"
                    >
                      <div className="flex h-full flex-col items-center justify-center px-1 text-center text-white">
                        <span
                          className="w-full truncate font-medium"
                          style={{ fontSize: width < 120 ? 12 : 14 }}
                        >
                          {tile.name}
                        </span>
                        <span className="w-full truncate text-lg font-semibold tabular-nums">
                          {tile.duration}
                        </span>
                      </div>
                    </foreignObject>
                  )}
                </g>
              );
            }}
          />
        </ResponsiveContainer>
      </div>
      {/* Keep every measurement readable, even for sub-pixel tiles. */}
      <ul
        className="max-h-72 min-w-0 divide-y overflow-auto text-sm"
        aria-label={t("dashboard.metric.runtime")}
        onMouseLeave={() => setHighlight(undefined)}
      >
        {tiles.map((tile) => (
          <li
            key={tile.agent}
            className="flex items-center gap-2 py-3"
            onMouseEnter={() => setHighlight(tile.agent)}
          >
            <span
              aria-hidden="true"
              className="size-2.5 shrink-0 rounded-sm"
              style={{ background: tile.color }}
            />
            <span className="min-w-0 flex-1 break-all">{tile.name}</span>
            <span className="font-medium tabular-nums">{tile.duration}</span>
            <span className="text-muted-foreground w-14 text-right text-xs tabular-nums">
              {tile.share}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
