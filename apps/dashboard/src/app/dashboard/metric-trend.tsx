import { Area, AreaChart, XAxis } from "recharts";
import {
  type ChartConfig,
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from "@lexmount.com/abyss-ui";
import type { SummaryRow } from "@/api/usage";
import { cn } from "@/lib/utils";

/** One local day of the range: its sessions, requests and Agents. */
export interface ActivityDay {
  day: string;
  sessions: number;
  requests: number;
  agents: number;
}

export type ActivityKey = Exclude<keyof ActivityDay, "day">;

/**
 * The range's days, oldest first, with what each had; days without events
 * are zero. Rows come one per day and Agent: a session never spans two
 * Agents, so a day's sessions add up across its rows.
 */
export function activityByDay(
  rows: readonly SummaryRow[],
  range: { from?: string; to?: string },
  now: Date = new Date(),
): ActivityDay[] {
  const byDay = new Map<string, ActivityDay>();
  for (const row of rows) {
    if (!row.day) {
      continue;
    }
    const day = byDay.get(row.day) ?? {
      day: row.day,
      sessions: 0,
      requests: 0,
      agents: 0,
    };
    day.sessions += row.sessions;
    day.requests += row.requests;
    day.agents += row.agent_name ? 1 : 0;
    byDay.set(row.day, day);
  }
  // An open range starts at its first day with events.
  const firstDay = range.from
    ? localDay(new Date(range.from))
    : [...byDay.keys()].sort()[0];
  if (!firstDay) {
    return [];
  }
  // `to` is exclusive; its last day is the one its moment before falls on.
  const lastDay = localDay(range.to ? new Date(Date.parse(range.to) - 1) : now);
  const days: ActivityDay[] = [];
  const [year, month, date] = firstDay.split("-").map(Number);
  for (let index = 0; ; index += 1) {
    const day = localDay(new Date(year, month - 1, date + index));
    if (day > lastDay) {
      break;
    }
    days.push(byDay.get(day) ?? { day, sessions: 0, requests: 0, agents: 0 });
  }
  return days;
}

/** A card's count per day, as a small area under its number, drawn like the
 * token chart: a thin line over a fill that fades downward. */
export function MetricTrend({
  days,
  metric,
  label,
  className,
}: {
  /** Kept by reference while unchanged, so the chart only animates on new data. */
  days: ActivityDay[];
  metric: ActivityKey;
  label: string;
  className?: string;
}) {
  const config = {
    [metric]: { label, color: "var(--chart-1)" },
  } satisfies ChartConfig;
  return (
    <ChartContainer config={config} className={cn("aspect-auto", className)}>
      <AreaChart data={days} margin={{ top: 2, right: 0, bottom: 0, left: 0 }}>
        <defs>
          <linearGradient id={`trend-fill-${metric}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="5%" stopColor={`var(--color-${metric})`} stopOpacity={0.8} />
            <stop offset="95%" stopColor={`var(--color-${metric})`} stopOpacity={0.1} />
          </linearGradient>
        </defs>
        <XAxis dataKey="day" hide />
        <ChartTooltip
          cursor={false}
          content={<ChartTooltipContent indicator="line" />}
        />
        <Area
          dataKey={metric}
          type="monotone"
          fill={`url(#trend-fill-${metric})`}
          stroke={`var(--color-${metric})`}
          strokeWidth={0.75}
        />
      </AreaChart>
    </ChartContainer>
  );
}

function localDay(date: Date): string {
  const pad = (value: number): string => value.toString().padStart(2, "0");
  return [date.getFullYear(), pad(date.getMonth() + 1), pad(date.getDate())].join("-");
}
