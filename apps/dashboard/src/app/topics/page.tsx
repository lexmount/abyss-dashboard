import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import {
  Button,
  Card,
  CardHeader,
  CardTitle,
  CardContent,
  Input,
} from "@lexmount.com/abyss-ui";
import { listSessions } from "@/api/usage";
import { BaseLayout } from "@/components/layouts/base-layout";
import { QueryErrorCard } from "@/components/query-error";
import { TimeRangeField } from "@/components/time-range-field";
import { useI18n } from "@/hooks/use-i18n";
import {
  createTimeRange,
  resolveTimeRange,
  type ResolvedTimeRange,
} from "@/lib/time-range";
import { entryLabelText } from "@/lib/entry-label";
import {
  defaultRules,
  inspectSession,
  topics,
  type Bucket,
  type Candidate,
  type Evidence,
} from "./model";

export default function TopicsPage() {
  const { t } = useI18n();
  const [time, setTime] = useState(() => createTimeRange("any"));
  const [range, setRange] = useState<ResolvedTimeRange>({});
  const invalid = !!range.from && !!range.to && range.from >= range.to;
  return (
    <BaseLayout title={t("topics.title")}>
      <div className="mx-auto grid w-full max-w-5xl gap-5 px-4 pb-8 lg:px-6">
        <div className="grid gap-4 sm:grid-cols-3">
          <TimeRangeField
            value={time}
            onChange={(next) => {
              setTime(next);
              setRange(resolveTimeRange(next));
            }}
          />
        </div>
        {invalid ? (
          <p role="alert">{t("topics.invalid")}</p>
        ) : (
          <Trial key={JSON.stringify(range)} range={range} />
        )}
      </div>
    </BaseLayout>
  );
}

function Trial({ range }: { range: ResolvedTimeRange }) {
  const { t, formatDateTime } = useI18n();
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<Candidate[]>([]);
  const [rules, setRules] = useState(defaultRules);
  const [rows, setRows] = useState<Evidence[]>();
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<Error>();
  const active = useRef<AbortController | null>(null);
  useEffect(() => () => active.current?.abort(), []);
  const list = useQuery({
    queryKey: ["topic-candidates", range, page],
    queryFn: () => listSessions({ ...range, page, pageSize: 20 }),
  });
  const reset = () => {
    setRows(undefined);
    setError(undefined);
  };
  async function run() {
    if (active.current) return;
    const controller = new AbortController();
    active.current = controller;
    reset();
    setRunning(true);
    try {
      const results = [];
      for (const session of selected)
        results.push(await inspectSession(session, range, rules, controller.signal));
      setRows(results);
    } catch (e) {
      if (!controller.signal.aborted)
        setError(e instanceof Error ? e : new Error(String(e)));
    } finally {
      active.current = null;
      if (!controller.signal.aborted) setRunning(false);
    }
  }
  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>{t("topics.choose")}</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3">
          {list.isError ? (
            <QueryErrorCard error={list.error} onRetry={() => void list.refetch()} />
          ) : null}
          {list.isLoading && <p>{t("sessions.list.loading")}</p>}
          {list.data?.items.length === 0 && <p>{t("sessions.list.empty")}</p>}
          <div className="divide-border divide-y">
            {list.data?.items.map((session) => {
              const checked = selected.some(
                (item) => item.session_pk === session.session_pk,
              );
              return (
                <label
                  key={session.session_pk}
                  className="flex cursor-pointer items-center gap-3 py-2 text-sm"
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    disabled={running}
                    onChange={() => {
                      reset();
                      setSelected((previous) =>
                        checked
                          ? previous.filter(
                              (item) => item.session_pk !== session.session_pk,
                            )
                          : [
                              ...previous,
                              {
                                session_pk: session.session_pk,
                                session_id: session.session_id,
                              },
                            ],
                      );
                    }}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">
                      {entryLabelText(session.title) || session.session_id}
                    </span>
                    {session.title && (
                      <span className="text-muted-foreground block truncate text-xs">
                        {session.session_id}
                      </span>
                    )}
                  </span>
                  <time className="text-muted-foreground text-xs">
                    {formatDateTime(session.last_activity_at)}
                  </time>
                </label>
              );
            })}
          </div>
          {(page > 1 || list.data?.has_more) && (
            <div className="flex justify-end gap-2">
              <Button
                variant="outline"
                disabled={page === 1 || running}
                onClick={() => setPage(page - 1)}
              >
                {t("sessions.list.previous")}
              </Button>
              <Button
                variant="outline"
                disabled={!list.data?.has_more || running}
                onClick={() => setPage(page + 1)}
              >
                {t("sessions.list.next")}
              </Button>
            </div>
          )}
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>{t("topics.rules")}</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4">
          <p className="text-muted-foreground text-sm">{t("topics.method")}</p>
          {topics.map((topic) => (
            <label className="grid gap-1.5 text-sm font-medium" key={topic}>
              {t(`topics.${topic}`)}
              <Input
                value={rules[topic]}
                disabled={running}
                onChange={(e) => {
                  reset();
                  setRules({ ...rules, [topic]: e.target.value });
                }}
              />
            </label>
          ))}
          <Button
            className="justify-self-start"
            disabled={!selected.length || running}
            onClick={() => void run()}
          >
            {running
              ? t("topics.running")
              : t("topics.run", { count: selected.length })}
          </Button>
        </CardContent>
      </Card>
      {error && <QueryErrorCard error={error} onRetry={() => void run()} />}
      {rows && (
        <Card>
          <CardHeader>
            <CardTitle>{t("topics.results")}</CardTitle>
          </CardHeader>
          <CardContent>
            {([...topics, "unclassified"] as Bucket[]).map((topic) => {
              const members = rows.filter((row) => row.bucket === topic);
              return (
                <details key={topic} className="border-b py-3 last:border-0">
                  <summary className="cursor-pointer font-medium">
                    {t(`topics.${topic}`)} · {members.length}
                  </summary>
                  <ul className="mt-2 grid gap-3">
                    {members.map(({ session, text, event }) => (
                      <li
                        key={session.session_pk}
                        className="bg-muted/40 grid gap-2 rounded-md p-3 text-sm"
                      >
                        <p className="max-h-52 overflow-auto whitespace-pre-wrap wrap-anywhere">
                          {text ?? t("topics.noBody")}
                        </p>
                        <Link
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-primary w-fit break-all underline"
                          to={`/sessions/${encodeURIComponent(session.session_pk)}${event ? "?event=" + encodeURIComponent(event) : ""}`}
                        >
                          {session.session_id}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </details>
              );
            })}
          </CardContent>
        </Card>
      )}
    </>
  );
}
