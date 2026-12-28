import type { UsageQuery } from "@/api/usage";
import { createTimeRange, type TimeRange } from "@/lib/time-range";

/** Each list matches any of its values; an empty list matches everything. */
export interface FilterDraft {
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

export function nonTimeScope(filters: FilterDraft): Omit<UsageQuery, "from" | "to"> {
  return {
    agentName: filters.agentNames,
    platform: filters.platforms,
    sessionId: filters.sessionIds,
    provider: filters.providers,
    model: filters.models,
    eventType: filters.eventType === "all" ? "" : filters.eventType,
  };
}

export function createDefaultFilters(): FilterDraft {
  return {
    time: createTimeRange("7d"),
    ...defaultNonDateFilters,
  };
}
