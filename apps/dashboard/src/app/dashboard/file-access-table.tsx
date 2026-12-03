import { useState } from "react";
import {
  Badge,
  Button,
  Card,
  CardAction,
  CardContent,
  CardHeader,
  CardTitle,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@lexmount.com/abyss-ui";
import { apiErrorKind } from "@/api/http";
import { RefreshControl } from "@/components/refresh-control";
import { useI18n } from "@/hooks/use-i18n";
import { agentDisplayName } from "@/lib/agents";
import { emptyFileFilters, fileFilterQuery } from "./file-access-filter-model";
import { FileAccessFilters } from "./file-access-filters";
import { EventSourceCells } from "./event-source-cells";
import { TablePagination } from "./table-pagination";
import { useFileAccessPages } from "./use-file-access-pages";

const filePageSizes = [5, 10] as const;

export function FileAccessTable() {
  const { t, formatNumber, formatDateTime } = useI18n();
  const [applied, setApplied] = useState(emptyFileFilters);
  const [now, setNow] = useState(() => new Date());
  const filters = fileFilterQuery(applied, now);
  const [size, setSize] = useState(10);
  const {
    query,
    displayed,
    navigating,
    goToPage,
    goToLast,
    reset,
    refresh,
    cancelSeek,
  } = useFileAccessPages("standalone", filters, size);
  const { page, index = 0, total, updatedAt = 0 } = displayed ?? {};
  const first = index * size + 1;
  const showPage =
    page && !(query.isError && apiErrorKind(query.error) === "unauthorized");
  const errorNotice = query.isError && (
    <span role="alert">
      {t("comparison.error")}{" "}
      <Button variant="outline" size="sm" onClick={() => void query.refetch()}>
        {t("comparison.retry")}
      </Button>
    </span>
  );
  return (
    <Card className="min-w-0">
      <CardHeader className="flex flex-wrap items-center justify-between gap-3">
        <CardTitle>{t("files.title")}</CardTitle>
        <CardAction className="flex flex-wrap items-center gap-2">
          {cancelSeek && (query.isPending || query.isError) && (
            <Button variant="outline" size="sm" onClick={cancelSeek}>
              {t("files.cancelJump")}
            </Button>
          )}
          {showPage && errorNotice}
          <RefreshControl
            refreshing={query.isFetching}
            updatedAt={updatedAt}
            onRefresh={() => {
              const updatedAt = new Date();
              setNow(updatedAt);
              refresh(fileFilterQuery(applied, updatedAt));
            }}
          />
        </CardAction>
      </CardHeader>
      <CardContent className="min-w-0 space-y-4">
        <FileAccessFilters
          applied={filters}
          onApply={(value) => {
            setApplied(value);
            setNow(new Date());
            reset();
          }}
        />
        <Table
          className="w-full min-w-[1000px] table-fixed"
          aria-busy={query.isFetching}
        >
          <colgroup>
            <col className="w-[17%]" />
            <col className="w-[10%]" />
            <col className="w-[10%]" />
            <col className="w-[13%]" />
            <col className="w-[10%]" />
            <col className="w-[16%]" />
            <col className="w-[24%]" />
          </colgroup>
          <TableHeader>
            <TableRow>
              <TableHead>{t("table.observed")}</TableHead>
              <TableHead>{t("common.session")}</TableHead>
              <TableHead>{t("sessions.event.turn")}</TableHead>
              <TableHead>{t("common.agent")}</TableHead>
              <TableHead>{t("comparison.platform")}</TableHead>
              <TableHead>{t("files.operation")}</TableHead>
              <TableHead>{t("files.path")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {query.isError && !showPage ? (
              <TableRow>
                <TableCell colSpan={7} className="h-24 text-center">
                  {errorNotice}
                </TableCell>
              </TableRow>
            ) : !page?.events.length ? (
              <TableRow>
                <TableCell
                  colSpan={7}
                  className="text-muted-foreground h-24 text-center"
                >
                  <span role="status">
                    {t(
                      query.isPending
                        ? "files.loading"
                        : filters
                          ? "files.noMatches"
                          : "files.empty",
                    )}
                  </span>
                </TableCell>
              </TableRow>
            ) : (
              page.events.flatMap((event) =>
                event.requests.map((request, n) => (
                  <TableRow key={event.event_pk + "/" + n}>
                    <TableCell className="overflow-hidden">
                      <time
                        className="block truncate"
                        dateTime={event.observed_at}
                        title={event.observed_at}
                      >
                        {formatDateTime(event.observed_at)}
                      </time>
                    </TableCell>
                    <EventSourceCells
                      sessionPk={event.session_pk}
                      sessionId={event.session_id}
                      eventId={event.event_pk}
                      turn={event.turn}
                    />
                    <TableCell className="truncate font-medium" title={event.agent}>
                      {agentDisplayName(event.agent)}
                    </TableCell>
                    <TableCell className="truncate" title={event.platform}>
                      {event.platform}
                    </TableCell>
                    <TableCell>
                      <Badge variant="secondary">
                        {t(`files.${request.operation}`)}
                      </Badge>
                    </TableCell>
                    <TableCell className="whitespace-pre-wrap break-all font-mono text-xs">
                      {request.path}
                    </TableCell>
                  </TableRow>
                )),
              )
            )}
          </TableBody>
        </Table>
      </CardContent>
      {page && showPage && (
        <TablePagination
          navigationBusy={navigating}
          sizes={filePageSizes}
          onLastPage={goToLast}
          summary={
            total !== undefined
              ? t("files.total", { count: formatNumber(total) })
              : t("files.range", {
                  first: formatNumber(first),
                  last: formatNumber(first + page.count - 1),
                })
          }
          pagination={{
            pageIndex: index,
            pageSize: size,
            pageCount:
              total === undefined ? undefined : Math.max(1, Math.ceil(total / size)),
            totalRows: page.count,
            hasNext: !!page.next,
            setPageIndex: goToPage,
            setPageSize: (newSize) => {
              setSize(newSize);
              reset();
            },
          }}
        />
      )}
    </Card>
  );
}
