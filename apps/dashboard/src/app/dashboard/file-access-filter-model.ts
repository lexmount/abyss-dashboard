import { createTimeRange, resolveTimeRange } from "@/lib/time-range";

export const emptyFileFilters = () => ({
  q: "",
  agent: "",
  platform: "",
  customPlatform: false,
  operation: "",
  time: createTimeRange("any"),
});

export type FileFilterDraft = ReturnType<typeof emptyFileFilters>;

/** Freeze relative bounds when a search is applied or explicitly refreshed. */
export function fileFilterQuery(draft: FileFilterDraft, now: Date) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries({
    q: draft.q,
    agent: draft.agent,
    platform: draft.platform,
    operation: draft.operation,
    ...resolveTimeRange(draft.time, now),
  })) {
    if (value?.trim()) params.set(key, value.trim());
  }
  return params.toString();
}
