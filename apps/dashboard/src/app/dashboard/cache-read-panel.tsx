import { useQuery } from "@tanstack/react-query";
import {
  CacheReadTable,
  type CacheReadRow,
  type UsageBucket,
  type UsageFiltersValue,
} from "@lexmount.com/abyss-ui";
import { fetchJson } from "@/api/http";
import { useI18n } from "@/hooks/use-i18n";

/** Share the comparison controls and send the current authorization scope with the request. */
export function CacheReadPanel({
  scope,
  buckets,
  filters,
  enabled,
}: {
  scope: "mine" | "global";
  buckets: UsageBucket[];
  filters: UsageFiltersValue;
  enabled: boolean;
}) {
  const { t, locale } = useI18n();
  const query = useQuery({
    queryKey: ["cache-read", scope, buckets, filters],
    queryFn: ({ signal }) =>
      fetchJson<{ cache_rows: CacheReadRow[] }>(
        "/api/v1/agent-usage/comparison" + (scope === "global" ? "?scope=global" : ""),
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal,
          body: JSON.stringify({
            measure: "cache_read",
            group_by: "model",
            buckets,
            filters,
          }),
        },
      ),
    enabled: enabled && buckets.length > 0,
  });
  return (
    <CacheReadTable
      buckets={buckets}
      rows={query.data?.cache_rows ?? []}
      locale={locale}
      loading={query.isPending}
      error={query.isError}
      onRetry={() => void query.refetch()}
      labels={{
        title: t("cache.title"),
        error: t("comparison.error"),
        retry: t("comparison.retry"),
        invalidRange: t("comparison.invalidRange"),
        loading: t("comparison.loading"),
        empty: t("comparison.empty"),
        model: t("common.model"),
        unknown: t("common.unknown"),
        rate: t("cache.rate"),
        read: t("cache.read"),
        input: t("cache.input"),
        unknownEvents: t("cache.unknown"),
        trend: t("cache.trend"),
        from: t("common.from"),
        basis: t("cache.basis"),
        note: t("cache.note"),
      }}
    />
  );
}
