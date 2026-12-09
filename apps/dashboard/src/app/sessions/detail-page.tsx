import { fetchAnnotations, saveAnnotation } from "@/api/response-annotations";
import { useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  EventPropertySection,
  exchangePreviewWindow,
  landingOccurrence,
  matchesBySegment,
  SessionEventInspector,
  sessionMatches,
  SessionStreamsView,
  shownSegments,
  StreamSearchBox,
  streamOccurrences,
  turnHead,
  turnSegmentOrder,
  type SessionTurn,
  type ShownSegment,
  type SessionEventDetailState,
  type SessionEventSearch,
  type SessionSearchView,
  type StreamOccurrence,
} from "@lexmount.com/abyss-ui";
import { ArrowLeft, Check, Copy } from "lucide-react";
import * as React from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import {
  fetchEventConversation,
  fetchEventLocation,
  fetchSessionHeader,
  fetchSessionSegment,
  fetchSessionStreams,
  fetchSessionTurns,
  fetchUsageEvent,
  searchWithinSession,
  usageAttachmentUrl,
  type EventStreamLocation,
  type SessionHeaderResponse,
  type SessionStreamsResponse,
} from "@/api/usage";
import { apiErrorKind } from "@/api/http";
import { BaseLayout } from "@/components/layouts/base-layout";
import { QueryErrorCard } from "@/components/query-error";
import {
  Card,
  CardContent,
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@lexmount.com/abyss-ui";
import { useI18n } from "@/hooks/use-i18n";
import { agentDisplayName } from "@/lib/agents";
import { eventInspectorLabels } from "@/lib/inspector-labels";
import { entryLabelText } from "@/lib/entry-label";
import {
  sessionStreamsLabels,
  streamSearchBoxLabels,
  turnName,
} from "@/lib/stream-labels";
import { cn } from "@/lib/utils";

/** Stable anchor, resolved to its current segment when the page opens. */
const eventSearchParam = "event";
const inspectSearchParam = "inspect";
/** Head of the open segment. */
const segmentSearchParam = "segment";
/** Search text, carried over from a session search and kept as it changes. */
const querySearchParam = "q";
const searchDebounceMs = 150;
/**
 * How long a conversation a card loaded in full stays cached. Request bodies
 * run to hundreds of kilobytes, so a session read end to end must not keep
 * all of them in memory.
 */
const conversationCacheMs = 60_000;

export default function SessionDetailPage() {
  const { t, locale, formatDateTime, formatNumber } = useI18n();
  const { sessionPk = "" } = useParams<{ sessionPk: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const anchoredEventId = searchParams.get(eventSearchParam);
  const inspectedEventId = searchParams.get(inspectSearchParam);
  const segment = searchParams.get(segmentSearchParam);
  // The entry the reader chose last, which the inspector opens at.
  const [focusedEntry, setFocusedEntry] = React.useState<{
    eventPk: string;
    index: number;
    request: number;
  } | null>(null);

  const headerQuery = useQuery({
    queryKey: ["session-header", sessionPk],
    queryFn: () => fetchSessionHeader(sessionPk),
    enabled: sessionPk !== "",
  });
  const streamsQuery = useQuery({
    queryKey: ["session-streams", sessionPk],
    queryFn: () => fetchSessionStreams(sessionPk),
    enabled: sessionPk !== "",
  });
  const turnsQuery = useQuery({
    // The turns are cut from the same structure as the streams.
    queryKey: ["session-turns", sessionPk, streamsQuery.dataUpdatedAt],
    queryFn: () => fetchSessionTurns(sessionPk),
    enabled: streamsQuery.data !== undefined,
  });
  const turns = turnsQuery.data?.turns;
  const locationQuery = useQuery({
    // A refreshed stream structure can move an event into a new segment.
    queryKey: [
      "event-location",
      sessionPk,
      anchoredEventId,
      streamsQuery.dataUpdatedAt,
    ],
    queryFn: () => fetchEventLocation(anchoredEventId ?? ""),
    enabled: anchoredEventId !== null && streamsQuery.data !== undefined,
  });
  const eventLocation =
    locationQuery.data?.session_pk === sessionPk ? locationQuery.data : undefined;
  const locatingEvent =
    anchoredEventId !== null &&
    streamsQuery.data !== undefined &&
    locationQuery.isPending;
  const header = headerQuery.data;
  const eventQuery = useQuery({
    queryKey: ["usage-event", inspectedEventId],
    queryFn: () => fetchUsageEvent(inspectedEventId ?? ""),
    enabled: inspectedEventId !== null,
    // Persisted events never change, so a loaded event stays valid.
    staleTime: Infinity,
  });

  // Navigations land in a later render, so a change made before the last one
  // has landed builds on that one rather than on the shown URL: the search's
  // text and the segment of the hit it shows can be written one right after
  // the other.
  const pendingParams = React.useRef<URLSearchParams | null>(null);
  React.useEffect(() => {
    pendingParams.current = null;
  }, [searchParams]);
  const updateParams = React.useCallback(
    (values: Record<string, string | null>, { replace = false } = {}) => {
      setSearchParams(
        (current) => {
          const next = new URLSearchParams(pendingParams.current ?? current);
          for (const [name, value] of Object.entries(values)) {
            if (value === null) {
              next.delete(name);
            } else {
              next.set(name, value);
            }
          }
          pendingParams.current = next;
          return next;
        },
        { replace },
      );
    },
    [setSearchParams],
  );
  const shownSegment =
    eventLocation?.segment ??
    segment ??
    (turns?.[0] === undefined ? undefined : turnHead(turns[0])) ??
    streamsQuery.data?.segments[0]?.head ??
    null;
  // An executor's whole main line, or the one side request chosen.
  const shownHeads = React.useMemo(
    () =>
      shownSegment === null
        ? []
        : turns === undefined
          ? [shownSegment]
          : shownSegments(turns, shownSegment),
    [turns, shownSegment],
  );
  const segmentQueries = useQueries({
    queries: shownHeads.map((head) => ({
      queryKey: ["session-segment", sessionPk, head],
      queryFn: () => fetchSessionSegment(sessionPk, head, exchangePreviewWindow),
      enabled: streamsQuery.data !== undefined && !locatingEvent,
    })),
  });
  const shownExchanges: ShownSegment[] = shownHeads.map((head, index) => {
    const query = segmentQueries[index];
    return {
      head,
      state: query?.isError
        ? { status: "error", message: query.error.message }
        : query?.data
          ? {
              status: "ready",
              segment: query.data.segment,
              exchanges: query.data.exchanges,
            }
          : { status: "loading" },
    };
  });
  const queryClient = useQueryClient();
  const annotationEvent =
    eventQuery.data?.event_type === "response" ? eventQuery.data.id : null;
  const annotationKey = ["response-annotations", annotationEvent];
  const annotations = useQuery({
    queryKey: annotationKey,
    queryFn: ({ signal }) => fetchAnnotations(annotationEvent!, signal),
    enabled: annotationEvent !== null,
  });
  const loadConversation = React.useCallback(
    (eventPk: string) =>
      queryClient.fetchQuery({
        queryKey: ["event-conversation", eventPk],
        queryFn: () => fetchEventConversation(eventPk),
        // Persisted events never change.
        staleTime: Infinity,
        gcTime: conversationCacheMs,
      }),
    [queryClient],
  );
  const streamsLabels = React.useMemo(() => sessionStreamsLabels(t), [t]);
  const selectSegment = (head: string) =>
    updateParams({
      [segmentSearchParam]: head,
      [eventSearchParam]: null,
      [inspectSearchParam]: null,
    });
  const searchLabels = React.useMemo(() => streamSearchBoxLabels(t), [t]);
  const search = useStreamSearch({
    sessionPk,
    streams: streamsQuery.data,
    turns,
    initialQuery: searchParams.get(querySearchParam) ?? "",
    landingEventPk: anchoredEventId,
    onQueryChange: (query) =>
      updateParams({ [querySearchParam]: query || null }, { replace: true }),
    // Stepping or starting a new search is an explicit navigation. An open
    // inspector follows to the occurrence's event, opened at its entry.
    onReveal: (occurrence) => {
      const following = inspectedEventId !== null;
      if (following) {
        setFocusedEntry((last) => ({
          eventPk: occurrence.eventPk,
          index: occurrence.entryIndex,
          request: (last?.request ?? 0) + 1,
        }));
      }
      updateParams(
        {
          [segmentSearchParam]: occurrence.segment,
          [eventSearchParam]: null,
          [inspectSearchParam]: following ? occurrence.eventPk : null,
        },
        { replace: true },
      );
    },
  });

  // Below the summary the reader is in the exchanges, which get the room: the
  // sidebar folds to its icon rail, so the navigation stays at hand.
  const summaryRef = React.useRef<HTMLDivElement>(null);

  // Every segment and card shows a time, so the formatter is built once.
  const formatTime = React.useMemo(() => {
    const format = new Intl.DateTimeFormat(locale, { timeStyle: "medium" });
    return (value: string) => format.format(new Date(value));
  }, [locale]);

  // The inspector receives recorded fields; derived location is rendered by the host.
  const inspectedEvent = eventQuery.data ? { ...eventQuery.data } : null;
  if (inspectedEvent) delete inspectedEvent.location;
  const detail: SessionEventDetailState = eventQuery.isError
    ? { status: "error", message: t(`error.${apiErrorKind(eventQuery.error)}.title`) }
    : inspectedEvent
      ? { status: "ready", event: inspectedEvent }
      : { status: "loading" };
  const failed = headerQuery.isError
    ? headerQuery
    : streamsQuery.isError
      ? streamsQuery
      : turnsQuery.isError
        ? turnsQuery
        : locationQuery.isError
          ? locationQuery
          : null;

  return (
    <BaseLayout sidebar={{ collapsible: "icon" }} foldSidebarWhileAway={summaryRef}>
      <div className="space-y-5 px-4 lg:px-6">
        <div ref={summaryRef} className="grid gap-4">
          <Link
            to="/dashboard"
            className="text-muted-foreground hover:text-foreground inline-flex w-fit items-center gap-1.5 text-sm transition-colors"
          >
            <ArrowLeft className="size-3.5" />
            {t("sessions.back")}
          </Link>
          <SessionIdentity header={header} />
          {header ? (
            <SessionStats header={header} formatDateTime={formatDateTime} />
          ) : null}
        </div>

        {failed ? (
          <QueryErrorCard
            error={failed.error}
            title={
              failed !== locationQuery && apiErrorKind(failed.error) === "notFound"
                ? t("sessions.detail.notFound")
                : undefined
            }
            retrying={failed.isFetching}
            onRetry={() => void failed.refetch()}
          />
        ) : null}

        {streamsQuery.isLoading || turnsQuery.isLoading || locatingEvent ? (
          <Card>
            <CardContent className="text-muted-foreground py-10 text-center text-sm">
              {t("sessions.detail.loading")}
            </CardContent>
          </Card>
        ) : null}

        {streamsQuery.data && turns && !locatingEvent ? (
          <div>
            {/* The search spans the whole session, so it sits above the
                timeline and the cards, and stays in view as the page scrolls. */}
            <div className="bg-background sticky top-0 z-20 pb-3">
              <StreamSearchBox
                query={search.query}
                onQueryChange={search.setQuery}
                status={search.status}
                position={search.position}
                total={search.total}
                truncated={search.truncated}
                onStep={search.step}
                onJump={search.jump}
                formatNumber={formatNumber}
                labels={searchLabels}
              />
            </div>
            <SessionStreamsView
              segments={streamsQuery.data.segments}
              turns={turns}
              segment={shownSegment}
              exchanges={shownExchanges}
              anchoredEventId={eventLocation?.event_pk ?? null}
              anchoredExchangeId={eventLocation?.exchange ?? null}
              selectedEventId={inspectedEventId}
              selectedEntryIndex={
                focusedEntry?.eventPk === inspectedEventId ? focusedEntry.index : null
              }
              onSelectSegment={selectSegment}
              onOpenEvent={(eventPk, entryIndex) => {
                setFocusedEntry((last) =>
                  entryIndex === undefined
                    ? null
                    : {
                        eventPk,
                        index: entryIndex,
                        request: (last?.request ?? 0) + 1,
                      },
                );
                updateParams({ [inspectSearchParam]: eventPk }, { replace: true });
              }}
              loadConversation={loadConversation}
              formatTime={formatTime}
              formatDateTime={formatDateTime}
              formatNumber={formatNumber}
              labels={streamsLabels}
              search={search.view}
              inspector={
                inspectedEventId === null ? null : (
                  <SessionEventInspector
                    key={inspectedEventId}
                    annotationStatus={
                      annotationEvent && annotations.isError ? (
                        <button
                          type="button"
                          className="text-destructive p-2 text-xs"
                          onClick={() => void annotations.refetch()}
                        >
                          {t("sessions.event.annotationRetry")}
                        </button>
                      ) : undefined
                    }
                    annotations={
                      annotationEvent && annotations.data
                        ? {
                            notes: annotations.data,
                            labels: {
                              add: t("sessions.event.annotationAdd"),
                              note: t("sessions.event.annotationNote"),
                              save: t("sessions.event.annotationSave"),
                              cancel: t("sessions.event.annotationCancel"),
                            },
                            save: async (note) => {
                              await saveAnnotation(annotationEvent, note);
                              await queryClient.invalidateQueries({
                                queryKey: annotationKey,
                                exact: true,
                              });
                            },
                          }
                        : undefined
                    }
                    detail={detail}
                    focusEntry={
                      focusedEntry?.eventPk === inspectedEventId ? focusedEntry : null
                    }
                    search={inspectedSearch(search.view, inspectedEventId)}
                    properties={
                      <EventLocationProperties
                        location={eventQuery.data?.location}
                        sessionPk={sessionPk}
                        eventPk={inspectedEventId}
                      />
                    }
                    onClose={() =>
                      updateParams({ [inspectSearchParam]: null }, { replace: true })
                    }
                    attachmentUrl={usageAttachmentUrl}
                    formatDateTime={formatDateTime}
                    formatNumber={formatNumber}
                    labels={eventInspectorLabels(t)}
                  />
                )
              }
            />
          </div>
        ) : null}
      </div>
    </BaseLayout>
  );
}

/** Derived location is supplied by the event response, without another lookup. */
function EventLocationProperties({
  location,
  sessionPk,
  eventPk,
}: {
  location: EventStreamLocation | null | undefined;
  sessionPk: string;
  eventPk: string;
}) {
  const { t, formatNumber } = useI18n();
  return (
    <EventPropertySection
      title={t("sessions.event.sectionLocation")}
      rows={[
        {
          label: t("sessions.event.turn"),
          value: (
            <Link
              to={`/sessions/${encodeURIComponent(sessionPk)}?event=${encodeURIComponent(eventPk)}`}
              className="text-ring underline-offset-4 hover:underline"
            >
              {location
                ? turnName(t, formatNumber, location.turn)
                : t("sessions.event.locate")}
            </Link>
          ),
        },
      ]}
    />
  );
}

/** The session's search as far as it found the query in the inspected event. */
function inspectedSearch(
  view: SessionSearchView,
  eventPk: string,
): SessionEventSearch | null {
  const matches = view.matches?.get(eventPk);
  return matches
    ? { matches, active: view.active?.eventPk === eventPk ? view.active : null }
    : null;
}

/**
 * The search within a session: the text typed, where the backend finds it
 * once it has settled, and the occurrence being viewed. Stepping reveals an
 * occurrence; a new search starts at its first one, and the search the page
 * opened with on an event starts in that event, when it has a hit: at its
 * first hit in what the event added, or else its first in the context.
 */
function useStreamSearch({
  sessionPk,
  streams,
  turns,
  initialQuery,
  landingEventPk,
  onQueryChange,
  onReveal,
}: {
  sessionPk: string;
  streams: SessionStreamsResponse | undefined;
  /** The session's turns, which order the segments. */
  turns: readonly SessionTurn[] | undefined;
  initialQuery: string;
  /** The event the page opened on with its search, or null. */
  landingEventPk: string | null;
  /** Reports the settled search text, so the page can keep it in its URL. */
  onQueryChange: (query: string) => void;
  /** Shows the segment an occurrence is in. */
  onReveal: (occurrence: StreamOccurrence) => void;
}) {
  const { t } = useI18n();
  const [query, setQuery] = React.useState(initialQuery);
  const searchQuery = useDebounced(query.trim(), searchDebounceMs);
  const searching = searchQuery.length > 0;

  // The settled text is reported only when it changes, not for the text the
  // page opened with.
  const callbacks = React.useRef({ onQueryChange, onReveal });
  React.useEffect(() => {
    callbacks.current = { onQueryChange, onReveal };
  });
  const reportedQuery = React.useRef(searchQuery);
  React.useEffect(() => {
    if (reportedQuery.current !== searchQuery) {
      reportedQuery.current = searchQuery;
      callbacks.current.onQueryChange(searchQuery);
    }
  }, [searchQuery]);

  // New exchanges search again.
  const exchangeCount = streams?.segments.reduce(
    (sum, segment) => sum + segment.exchange_count,
    0,
  );
  const resultQuery = useQuery({
    queryKey: ["session-search", sessionPk, searchQuery, exchangeCount],
    queryFn: ({ signal }) => searchWithinSession(sessionPk, searchQuery, { signal }),
    enabled: searching && streams !== undefined,
    staleTime: Infinity,
  });
  const result = searching ? resultQuery.data : undefined;
  const matches = React.useMemo(
    () => (result ? sessionMatches(result) : null),
    [result],
  );
  // Occurrences step through the segments as the timeline lists them.
  const segments = React.useMemo(
    () => turnSegmentOrder(turns ?? [], streams?.segments ?? []),
    [turns, streams],
  );
  const occurrences = React.useMemo(
    () => (result ? streamOccurrences(segments, result) : []),
    [result, segments],
  );
  const segmentMatches = React.useMemo(
    () => (result ? matchesBySegment(occurrences) : null),
    [result, occurrences],
  );

  const [activeIndex, setActiveIndex] = React.useState(-1);
  const [revealRequest, setRevealRequest] = React.useState(0);
  const show = React.useCallback((occurrence: StreamOccurrence) => {
    callbacks.current.onReveal(occurrence);
    setRevealRequest((current) => current + 1);
  }, []);

  // Where a search starts, once its occurrences are known.
  const opening = React.useRef({ query: initialQuery.trim(), eventPk: landingEventPk });
  const started = React.useRef<string | null>(null);
  const ready = result !== undefined;
  React.useEffect(() => {
    if (!searching) {
      started.current = null;
      setActiveIndex(-1);
      return;
    }
    if (!ready || started.current === searchQuery) {
      return;
    }
    started.current = searchQuery;
    const { query: openedWith, eventPk } = opening.current;
    opening.current = { query: "", eventPk: null };
    if (openedWith === searchQuery && eventPk !== null) {
      // Without a match in the event, the view stays until the reader steps.
      const first = landingOccurrence(occurrences, eventPk);
      setActiveIndex(first);
      if (first !== -1) {
        setRevealRequest((current) => current + 1);
      }
      return;
    }
    setActiveIndex(occurrences.length > 0 ? 0 : -1);
    if (occurrences.length > 0) {
      show(occurrences[0]);
    }
  }, [searching, ready, searchQuery, occurrences, show]);

  const total = occurrences.length;
  const active = occurrences[activeIndex] ?? null;
  const step = (delta: number) => {
    if (total === 0) {
      return;
    }
    const next =
      active === null
        ? delta > 0
          ? 0
          : total - 1
        : (activeIndex + delta + total) % total;
    setActiveIndex(next);
    show(occurrences[next]);
  };
  const jump = (position: number) => {
    const next = position - 1;
    if (next < 0 || next >= total) {
      return;
    }
    setActiveIndex(next);
    show(occurrences[next]);
  };

  const status = !searching
    ? null
    : resultQuery.isError
      ? t(`error.${apiErrorKind(resultQuery.error)}.title`)
      : !ready
        ? t("sessions.streams.searchLoading")
        : null;
  const view = React.useMemo(
    (): SessionSearchView => ({
      query: result ? searchQuery : "",
      matches,
      segmentMatches,
      active,
      revealRequest,
    }),
    [result, searchQuery, matches, segmentMatches, active, revealRequest],
  );
  return {
    query,
    setQuery,
    status,
    position: active === null ? 0 : activeIndex + 1,
    total,
    truncated: result?.truncated ?? false,
    step,
    jump,
    view,
  };
}

/** The value once it has stopped changing for `delayMs`. */
function useDebounced<T>(value: T, delayMs: number): T {
  const [debounced, setDebounced] = React.useState(value);
  React.useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delayMs);
    return () => window.clearTimeout(timer);
  }, [value, delayMs]);
  return debounced;
}

function SessionIdentity({ header }: { header: SessionHeaderResponse | undefined }) {
  const { t } = useI18n();
  const named = entryLabelText(header?.title);
  // The title and the session's ID on one line; without a title the session
  // goes by its ID, which is then not repeated.
  const title = named ?? header?.session_id;
  return (
    <div className="flex min-w-0 items-center gap-3">
      <h1 className="truncate text-xl font-semibold tracking-tight" title={title}>
        {title ?? t("sessions.detail.title")}
      </h1>
      {header ? (
        <div className="text-muted-foreground flex min-w-0 items-center gap-3 text-xs">
          {named !== null ? (
            <span className="truncate font-mono">{header.session_id}</span>
          ) : null}
          <CopyButton
            value={header.session_id}
            label={t("sessions.detail.copyId")}
            className="-ml-2"
          />
        </div>
      ) : null}
    </div>
  );
}

function CopyButton({
  value,
  label,
  className,
}: {
  value: string;
  label: string;
  className?: string;
}) {
  const { t } = useI18n();
  const [copied, setCopied] = React.useState(false);
  React.useEffect(() => {
    if (!copied) {
      return;
    }
    const timer = window.setTimeout(() => setCopied(false), 1500);
    return () => window.clearTimeout(timer);
  }, [copied]);
  return (
    <button
      type="button"
      aria-label={copied ? t("sessions.detail.copied") : label}
      title={copied ? t("sessions.detail.copied") : label}
      className={cn(
        "hover:text-foreground hover:bg-accent shrink-0 rounded p-1 transition-colors",
        className,
      )}
      onClick={() => {
        void navigator.clipboard?.writeText(value).then(() => setCopied(true));
      }}
    >
      {copied ? (
        <Check className="text-ring size-3.5" />
      ) : (
        <Copy className="size-3.5" />
      )}
    </button>
  );
}

/** Headline facts about the session in one strip. */
function SessionStats({
  header,
  formatDateTime,
}: {
  header: SessionHeaderResponse;
  formatDateTime: (value: string) => string;
}) {
  const { t, formatNumber } = useI18n();
  const agents = header.agents.map(
    (agent) =>
      `${agentDisplayName(agent.name)}${agent.version ? ` v${agent.version}` : ""}`,
  );
  const stats = [
    { label: t("sessions.detail.startedAt"), value: formatDateTime(header.start) },
    {
      label: t("sessions.detail.duration"),
      value: formatDuration(header.start, header.end, t),
    },
    {
      label: t("sessions.detail.turnCount"),
      // The session's turns, as the session list counts them.
      value: formatNumber(header.turn_count),
    },
    {
      label: t("sessions.detail.exchangeCount"),
      value: formatNumber(header.exchange_count),
    },
    { label: t("common.tokens"), value: formatNumber(header.tokens.total) },
    {
      label: t("common.agent"),
      value: agents.join(", ") || "—",
      full: agents.join("\n"),
    },
    {
      label: t("sessions.detail.model"),
      value: header.models.join(", ") || "—",
      full: header.models.join("\n"),
      mono: true,
    },
  ];
  return (
    <dl className="bg-card grid grid-cols-2 overflow-hidden rounded-xl border shadow-xs md:grid-cols-7">
      {stats.map((stat, index) => (
        <div
          key={stat.label}
          className={cn("min-w-0 px-4 py-3", index > 0 && "md:border-l")}
        >
          <dt className="text-muted-foreground text-xs">{stat.label}</dt>
          <TruncatedValue
            value={stat.value}
            full={stat.full}
            className={cn(
              "mt-1 text-sm font-medium tabular-nums",
              stat.mono && "font-mono text-[13px]",
            )}
          />
        </div>
      ))}
    </dl>
  );
}

/**
 * A value cut to one line, shown whole on hover while it does not fit, so
 * nothing it holds is lost to the cut.
 */
function TruncatedValue({
  value,
  full = value,
  className,
}: {
  value: string;
  /** The whole value for the hover, when it reads better than `value`. */
  full?: string;
  className: string;
}) {
  const [open, setOpen] = React.useState(false);
  const ref = React.useRef<HTMLElement>(null);
  return (
    <Tooltip
      open={open}
      onOpenChange={(next) => {
        const element = ref.current;
        setOpen(next && element !== null && element.scrollWidth > element.clientWidth);
      }}
    >
      <TooltipTrigger asChild>
        <dd ref={ref} className={cn("truncate", className)}>
          {value}
        </dd>
      </TooltipTrigger>
      <TooltipContent className="max-w-sm whitespace-pre-line break-all">
        {full}
      </TooltipContent>
    </Tooltip>
  );
}

function formatDuration(
  startedAt: string,
  endedAt: string,
  t: ReturnType<typeof useI18n>["t"],
): string {
  const minutes = Math.floor(
    (new Date(endedAt).getTime() - new Date(startedAt).getTime()) / 60_000,
  );
  if (minutes < 1) {
    return t("sessions.detail.durationUnderMinute");
  }
  const hours = Math.floor(minutes / 60);
  return hours > 0
    ? t("sessions.detail.durationHours", { hours, minutes: minutes % 60 })
    : t("sessions.detail.durationMinutes", { minutes });
}
