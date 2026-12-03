import { useId, useState } from "react";
import { Search, ChevronLeft, ChevronRight } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import {
  Button,
  Input,
  Label,
  Card,
  CardHeader,
  CardContent,
  CardTitle,
  Table,
  TableBody,
  TableRow,
  TableCell,
  TableHead,
  TableHeader,
} from "@lexmount.com/abyss-ui";
import { readFilePage, type FileCursor } from "@/api/file-access";
import { TimeRangeField } from "@/components/time-range-field";
import { createTimeRange, resolveTimeRange } from "@/lib/time-range";
import { useI18n } from "@/hooks/use-i18n";

const defaults = () => ({
  q: "",
  agent: "",
  platform: "",
  operation: "",
  time: createTimeRange("any"),
});
const selectClass =
  "h-9 rounded-md border border-input bg-background px-2 text-sm text-foreground";

export function FileAccessTable() {
  const { t, locale } = useI18n();
  const id = useId();
  const [draft, setDraft] = useState(defaults);
  const [filters, setFilters] = useState("");
  const [size, setSize] = useState(25);
  const [starts, setStarts] = useState<(FileCursor | null)[]>([null]);
  const start = starts[starts.length - 1];
  const query = useQuery({
    queryKey: ["owner-file-accesses", filters, size, start],
    queryFn: ({ signal }) => readFilePage(filters, start, size, signal),
    staleTime: 60_000,
  });
  const events = query.data?.events ?? [];
  const range = resolveTimeRange(draft.time);
  const invalidRange = Boolean(range.from && range.to && range.from >= range.to);
  const apply = () => {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries({
      q: draft.q,
      agent: draft.agent,
      platform: draft.platform,
      operation: draft.operation,
      ...resolveTimeRange(draft.time),
    })) {
      if (value?.trim()) params.set(key, value.trim());
    }
    setFilters(params.toString());
    setStarts([null]);
  };
  const pageStart = (starts.length - 1) * size + 1;
  return (
    <Card className="shadow-none">
      <CardHeader>
        <CardTitle>{t("files.title")}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <form
          role="search"
          aria-label={t("files.title")}
          className="space-y-3 rounded-lg border bg-muted/20 p-3 sm:p-4"
          onSubmit={(event) => {
            event.preventDefault();
            if (!invalidRange) apply();
          }}
        >
          <div className="relative">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
            />
            <Input
              type="search"
              className="pl-9"
              aria-label={t("files.search")}
              placeholder={t("files.search")}
              value={draft.q}
              onChange={(e) => setDraft({ ...draft, q: e.target.value })}
            />
          </div>
          <div
            data-time-range={draft.time.preset}
            className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"
          >
            <div className="grid gap-2">
              <Label htmlFor={id + "agent"}>{t("common.agent")}</Label>
              <select
                id={id + "agent"}
                className={selectClass + " w-full"}
                value={draft.agent}
                onChange={(e) => setDraft({ ...draft, agent: e.target.value })}
              >
                <option value="">{t("common.all")}</option>
                {[
                  "claude-code",
                  "claude-cli",
                  "codex",
                  "deepseek-harness",
                  "hermes",
                ].map((agent) => (
                  <option key={agent}>{agent}</option>
                ))}
              </select>
            </div>
            <div className="grid gap-2">
              <Label htmlFor={id + "platform"}>{t("comparison.platform")}</Label>
              <Input
                id={id + "platform"}
                list={id + "platforms"}
                placeholder={t("common.all")}
                value={draft.platform}
                onChange={(e) => setDraft({ ...draft, platform: e.target.value })}
              />
              <datalist id={id + "platforms"}>
                {["linux", "macos", "windows", "darwin"].map((platform) => (
                  <option key={platform} value={platform} />
                ))}
              </datalist>
            </div>
            <div className="grid gap-2">
              <Label htmlFor={id + "op"}>{t("files.operation")}</Label>
              <select
                className={selectClass + " w-full"}
                id={id + "op"}
                value={draft.operation}
                onChange={(e) => setDraft({ ...draft, operation: e.target.value })}
              >
                <option value="">{t("common.all")}</option>
                {(["read", "write", "execute"] as const).map((op) => (
                  <option key={op} value={op}>
                    {t(`files.${op}`)}
                  </option>
                ))}
              </select>
            </div>
            <TimeRangeField
              value={draft.time}
              onChange={(time) => setDraft({ ...draft, time })}
            />
          </div>
          {invalidRange && <p role="alert">{t("files.invalidRange")}</p>}
          <div className="flex gap-2">
            <Button type="submit" size="sm" disabled={invalidRange}>
              {t("comparison.search")}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setDraft(defaults());
                setFilters("");
                setStarts([null]);
              }}
            >
              {t("common.reset")}
            </Button>
          </div>
        </form>
        <div className="flex flex-wrap items-center gap-3 border-b pb-3 text-sm">
          <span className="mr-auto text-muted-foreground" aria-live="polite">
            {query.data?.count
              ? t("files.range", {
                  first: pageStart,
                  last: pageStart + query.data.count - 1,
                })
              : null}
          </span>
          <div className="flex items-center gap-2 whitespace-nowrap">
            <label htmlFor={id + "page-size"}>{t("pagination.rowsPerPage")}</label>
            <select
              id={id + "page-size"}
              className={selectClass + " w-auto"}
              value={size}
              onChange={(e) => {
                setSize(Number(e.target.value));
                setStarts([null]);
              }}
            >
              {[10, 25, 50].map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
          </div>
          <Button
            variant="outline"
            size="sm"
            aria-label={t("sessions.list.previous")}
            disabled={starts.length === 1}
            onClick={() => setStarts(starts.slice(0, -1))}
          >
            <ChevronLeft aria-hidden="true" />
          </Button>
          <span>{t("sessions.search.page", { page: starts.length })}</span>
          <Button
            variant="outline"
            size="sm"
            aria-label={t("sessions.list.next")}
            disabled={!query.data?.next}
            onClick={() => {
              if (query.data?.next) setStarts([...starts, query.data.next]);
            }}
          >
            <ChevronRight aria-hidden="true" />
          </Button>
        </div>
        {events.length > 0 && (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("table.observed")}</TableHead>
                <TableHead>{t("common.agent")}</TableHead>
                <TableHead>{t("comparison.platform")}</TableHead>
                <TableHead>{t("files.operation")}</TableHead>
                <TableHead>{t("files.path")}</TableHead>
                <TableHead>{t("common.session")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {events.flatMap((event) =>
                event.requests.map((request, index) => (
                  <TableRow key={event.event_pk + "/" + index}>
                    <TableCell>
                      <time dateTime={event.observed_at}>
                        {new Date(event.observed_at).toLocaleString(locale)}
                      </time>
                    </TableCell>
                    <TableCell>{event.agent}</TableCell>
                    <TableCell>{event.platform}</TableCell>
                    <TableCell>{t(`files.${request.operation}`)}</TableCell>
                    <TableCell className="min-w-48 max-w-md whitespace-pre-wrap break-all font-mono">
                      {request.path}
                    </TableCell>
                    <TableCell>
                      <a
                        className="underline"
                        href={`/sessions/${encodeURIComponent(event.session_pk)}?event=${encodeURIComponent(event.event_pk)}`}
                      >
                        {event.session_id}
                        {event.turn !== null &&
                          " · " +
                            t("sessions.event.turnNumber", { number: event.turn })}
                      </a>
                    </TableCell>
                  </TableRow>
                )),
              )}
            </TableBody>
          </Table>
        )}

        {query.isLoading && <p role="status">{t("files.loading")}</p>}
        {query.isSuccess && events.length === 0 && (
          <p role="status">{t(filters ? "files.noMatches" : "files.empty")}</p>
        )}
        {query.isError && (
          <p role="alert">
            {t("comparison.error")}{" "}
            <Button variant="outline" size="sm" onClick={() => void query.refetch()}>
              {t("comparison.retry")}
            </Button>
          </p>
        )}
      </CardContent>
    </Card>
  );
}
