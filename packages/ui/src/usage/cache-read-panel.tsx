import { useMemo, useState } from "react";
import { Card, CardHeader, CardTitle, CardContent } from "../components/card";
import { Button } from "../components/button";
import type { UsageBucket } from "./comparison-model";
import { groupCacheRows, type CacheReadRow } from "./cache-read-model";

export interface CacheReadLabels {
  title: string;
  error: string;
  retry: string;
  invalidRange: string;
  loading: string;
  empty: string;
  model: string;
  unknown: string;
  rate: string;
  read: string;
  input: string;
  unknownEvents: string;
  trend: string;
  from: string;
  basis: string;
  note: string;
}

/** Presents one model at a time. Bounds, authorization and loading belong to the caller. */
export function CacheReadTable({
  buckets,
  rows,
  locale,
  labels,
  loading,
  error,
  onRetry,
}: {
  buckets: UsageBucket[];
  rows: CacheReadRow[];
  locale: string;
  labels: CacheReadLabels;
  loading: boolean;
  error: boolean;
  onRetry: () => void;
}) {
  const [chosen, setChosen] = useState("");
  const groups = useMemo(() => groupCacheRows(rows), [rows]);
  const model = groups.find((group) => group.key === chosen) ?? groups[0];
  const formatNumber = new Intl.NumberFormat(locale).format;
  const percent = new Intl.NumberFormat(locale, {
    style: "percent",
    maximumFractionDigits: 1,
  });
  const rate = (read: number, input: number) =>
    input > 0 ? percent.format(read / input) : labels.unknown;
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
        <CardTitle>{labels.title}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {error ? (
          <div role="alert">
            {labels.error}{" "}
            <Button variant="outline" onClick={onRetry}>
              {labels.retry}
            </Button>
          </div>
        ) : !buckets.length ? (
          labels.invalidRange
        ) : loading ? (
          labels.loading
        ) : !model ? (
          labels.empty
        ) : (
          <>
            <label className="flex flex-wrap items-center gap-3 text-sm">
              {labels.model}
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
                [labels.rate, rate(model.read, model.input)],
                [labels.read, formatNumber(model.read)],
                [labels.input, formatNumber(model.input)],
                [labels.unknownEvents, formatNumber(model.unknown)],
              ].map(([label, value]) => (
                <div key={label}>
                  <dt className="text-muted-foreground text-xs">{label}</dt>
                  <dd className="text-xl font-semibold tabular-nums">
                    {value}
                  </dd>
                </div>
              ))}
            </dl>
            <div className="max-h-72 overflow-auto">
              <table className="w-full text-sm tabular-nums">
                <caption className="text-left font-medium">
                  {labels.trend}
                </caption>
                <thead>
                  <tr>
                    {[
                      labels.from,
                      labels.rate,
                      labels.read,
                      labels.input,
                      labels.unknownEvents,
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
                            ? rate(
                                row.cache_read_tokens,
                                row.comparable_input_tokens,
                              )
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
          <summary className="cursor-pointer">{labels.basis}</summary>
          <p>{labels.note}</p>
        </details>
      </CardContent>
    </Card>
  );
}
