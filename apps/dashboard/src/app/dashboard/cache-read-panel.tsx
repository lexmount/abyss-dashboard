import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Card,
  CardHeader,
  CardTitle,
  CardContent,
  Button,
  type UsageBucket,
  type UsageFiltersValue,
} from "@lexmount.com/abyss-ui";
import { fetchJson } from "@/api/http";
import { useI18n } from "@/hooks/use-i18n";
import { groupCacheRows, type CacheReadRow } from "./cache-read-model";

/** Time bounds and filters come from the comparison controls above the table. */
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
  const { t, locale, formatNumber } = useI18n();
  const [chosen, setChosen] = useState("");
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
  const groups = useMemo(
    () => groupCacheRows(query.data?.cache_rows ?? []),
    [query.data],
  );
  const model = groups.find((group) => group.key === chosen) ?? groups[0];
  const percent = new Intl.NumberFormat(locale, {
    style: "percent",
    maximumFractionDigits: 1,
  });
  const rate = (read: number, input: number) =>
    input > 0 ? percent.format(read / input) : t("common.unknown");
  const dates = new Intl.DateTimeFormat(locale, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZoneName: "shortOffset",
  });
  return (
    <Card id="cache-read">
      <CardHeader>
        <CardTitle>{t("cache.title")}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {query.isError ? (
          <div role="alert">
            {t("comparison.error")}{" "}
            <Button variant="outline" onClick={() => void query.refetch()}>
              {t("comparison.retry")}
            </Button>
          </div>
        ) : !buckets.length ? (
          t("comparison.invalidRange")
        ) : query.isPending ? (
          t("comparison.loading")
        ) : !model ? (
          t("comparison.empty")
        ) : (
          <>
            <label className="flex flex-wrap items-center gap-3 text-sm">
              {t("common.model")}
              <select
                className="bg-background max-w-full rounded-md border px-2 py-1.5"
                value={model.key}
                onChange={(event) => setChosen(event.target.value)}
              >
                {groups.map((group) => (
                  <option key={group.key} value={group.key}>
                    {group.provider} / {group.model}
                  </option>
                ))}
              </select>
            </label>
            <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              {[
                [t("cache.rate"), rate(model.read, model.input)],
                [t("cache.read"), formatNumber(model.read)],
                [t("cache.input"), formatNumber(model.input)],
                [t("cache.unknown"), formatNumber(model.unknown)],
              ].map(([label, value]) => (
                <div key={label}>
                  <dt className="text-muted-foreground text-xs">{label}</dt>
                  <dd className="text-xl font-semibold tabular-nums">{value}</dd>
                </div>
              ))}
            </dl>
            <div className="max-h-72 overflow-auto">
              <table className="w-full text-sm tabular-nums">
                <caption className="text-left font-medium">{t("cache.trend")}</caption>
                <thead>
                  <tr>
                    {[
                      t("common.from"),
                      t("cache.rate"),
                      t("cache.read"),
                      t("cache.input"),
                      t("cache.unknown"),
                    ].map((label, i) => (
                      <th
                        key={label}
                        scope="col"
                        className={i === 0 ? "text-left" : "text-right"}
                      >
                        {label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {buckets.map((bucket) => {
                    const row = model.buckets.get(Date.parse(bucket.start));
                    return (
                      <tr key={bucket.start} className="border-t">
                        <th scope="row" className="py-1 text-left font-normal">
                          {dates.format(new Date(bucket.start))}
                        </th>
                        <td className="text-right">
                          {row && row.comparable_input_tokens > 0 && (
                            <meter
                              aria-hidden="true"
                              className="mr-2 hidden w-16 align-middle sm:inline"
                              min={0}
                              max={row.comparable_input_tokens}
                              value={row.cache_read_tokens}
                            />
                          )}
                          {row
                            ? rate(row.cache_read_tokens, row.comparable_input_tokens)
                            : "—"}
                        </td>
                        {[
                          row?.cache_read_tokens,
                          row?.comparable_input_tokens,
                          row?.unknown_events,
                        ].map((count, i) => (
                          <td key={i} className="text-right">
                            {count === undefined ? "—" : formatNumber(count)}
                          </td>
                        ))}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
        <details className="text-muted-foreground text-sm">
          <summary className="cursor-pointer">{t("cache.basis")}</summary>
          <p>{t("cache.note")}</p>
        </details>
      </CardContent>
    </Card>
  );
}
