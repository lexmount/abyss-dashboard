import { useInfiniteQuery } from "@tanstack/react-query";
import {
  Button,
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
import { fetchJson } from "@/api/http";
import { useI18n } from "@/hooks/use-i18n";

type Cursor = { before: string; before_id: string };
type Operation = "read" | "write" | "execute";

interface FileAccessPage {
  events: {
    event_pk: string;
    session_pk: string;
    session_id: string;
    turn: number | null;
    observed_at: string;
    agent: string;
    platform: string;
    requests: { path: string; tool: string; operation: Operation }[];
  }[];
  next: Cursor | null;
}

/** File paths are owner-scoped like the session links that open their source events. */
export function FileAccessTable() {
  const { t, locale } = useI18n();
  const query = useInfiniteQuery({
    queryKey: ["owner-file-accesses"],
    initialPageParam: null as Cursor | null,
    queryFn: ({ pageParam, signal }) =>
      fetchJson<FileAccessPage>(
        "/api/v1/agent-usage/file-accesses" +
          (pageParam ? "?" + new URLSearchParams(pageParam) : ""),
        { signal },
      ),
    getNextPageParam: (page) => page.next ?? undefined,
  });
  const events = query.data?.pages.flatMap((page) => page.events) ?? [];
  return (
    <Card className="shadow-none">
      <CardHeader>
        <CardTitle>{t("files.title")}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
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
        {query.isLoading && <p role="status">{t("comparison.loading")}</p>}
        {query.isSuccess && events.length === 0 && <p>{t("files.empty")}</p>}
        {query.isError && (
          <p role="alert">
            {t("comparison.error")}{" "}
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                void (query.isFetchNextPageError
                  ? query.fetchNextPage()
                  : query.refetch())
              }
            >
              {t("comparison.retry")}
            </Button>
          </p>
        )}
        {query.hasNextPage && !query.isFetchNextPageError && (
          <Button
            variant="outline"
            size="sm"
            disabled={query.isFetching}
            onClick={() => void query.fetchNextPage()}
          >
            {t("files.older")}
          </Button>
        )}
      </CardContent>
    </Card>
  );
}
