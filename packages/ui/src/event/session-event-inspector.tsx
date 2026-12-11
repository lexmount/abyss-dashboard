import { X } from "lucide-react";
import type { ResponseAnnotationControls } from "./annotated-response";
import * as React from "react";
import { Badge } from "../components/badge";
import { Button } from "../components/button";
import type { EventMatches, StreamOccurrence } from "../streams/search";
import { cn } from "../utils";
import { ConversationPanel, CopyButton } from "./conversation-panel";
import { conversationOf } from "./event-content";

export interface SessionImageAttachment {
  id: string;
  position: number;
  media_type: "image/png" | "image/jpeg" | "image/webp" | "image/gif";
  byte_size: number;
  sha256: string;
  content_available: boolean;
}

const INSPECTOR_DEFAULT_WIDTH_PX = 520;
const INSPECTOR_MIN_WIDTH_PX = 320;
const INSPECTOR_MAX_WIDTH_PX = 900;
const CONTENT_MIN_WIDTH_PX = 280;
const INSPECTOR_RESIZE_STEP_PX = 16;

/**
 * One HTTP header as the collector recorded it: `value` when the bytes were
 * UTF-8, otherwise `value_base64`.
 */
export type SessionEventHeader =
  { name: string; value: string } | { name: string; value_base64: string };

/** The token counters reported for one side of a call. */
export interface SessionEventTokenUsage {
  input_tokens: number;
  output_tokens: number;
  cache_read_tokens: number;
  cache_write_tokens: number;
  reasoning_tokens: number;
  total_tokens: number;
}

/** One raw request or response event, grouped as the collector reported it. */
export interface SessionEventDetail {
  id: string;
  event_id: string;
  event_type: string;
  observed_at: string;
  agent: { name: string; version: string | null };
  device: {
    host_name: string | null;
    platform: string | null;
    os_version: string | null;
  };
  llm: { provider: string; model: string };
  purpose: string | null;
  declared: {
    subagent_id: string | null;
    parent_subagent_id: string | null;
    turn_id: string | null;
  };
  response_id: string | null;
  previous_response_id: string | null;
  http: { path: string | null; headers: SessionEventHeader[] };
  token_usage: SessionEventTokenUsage;
  omitted: string[];
  conversation?: unknown;
  attachments: SessionImageAttachment[];
}

export type SessionEventDetailState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; event: SessionEventDetail };

export interface SessionEventInspectorLabels {
  title: string;
  request: string;
  response: string;
  close: string;
  resize: string;
  loading: string;
  error: (message: string) => string;
  copy: string;
  noText: string;
  tabContent: string;
  tabAttachments: string;
  tabRequestHeaders: string;
  tabResponseHeaders: string;
  tabProperties: string;
  toolCall: string;
  toolResult: string;
  callId: string;
  imageContentHidden: string;
  imageLabel: (index: number) => string;
  openImage: (label: string) => string;
  /** Marks a header value shown as base64 because it was not UTF-8. */
  base64: string;
  /** Switches the headers to their raw text, as recorded. */
  raw: string;
  roleSystem: string;
  roleDeveloper: string;
  roleUser: string;
  roleAssistant: string;
  roleReasoning: string;
  roleUnknown: string;
  /** The system and developer entries a conversation starts with. */
  systemPrompt: string;
  /** Expands a collapsed entry; `count` is its formatted length in characters. */
  showMore: (count: string) => string;
  showLess: string;
  /** Notes a conversation the collector could not decode completely. */
  incomplete: (completeness: string) => string;
  sectionCall: string;
  sectionUsage: string;
  sectionIdentity: string;
  sectionHttp: string;
  sectionDevice: string;
  agent: string;
  provider: string;
  model: string;
  purpose: string;
  omitted: string;
  inputTokens: string;
  cacheReadTokens: string;
  cacheWriteTokens: string;
  outputTokens: string;
  reasoningTokens: string;
  path: string;
  hostName: string;
  platform: string;
  osVersion: string;
}

/**
 * A tab the host adds after the content tab, such as what it worked out about
 * the event from the rest of the session.
 */
export interface SessionEventInspectorTab {
  id: string;
  label: string;
  content: React.ReactNode;
}

/** The session's search, as far as it found the query in this event. */
export interface SessionEventSearch {
  /** Where the query is in the event's entries. */
  matches: EventMatches;
  /** The occurrence being viewed, when it is in this event. */
  active: Pick<StreamOccurrence, "entryIndex" | "field" | "occurrence"> | null;
}

export interface SessionEventInspectorProps {
  annotations?: ResponseAnnotationControls;
  annotationStatus?: React.ReactNode;
  detail: SessionEventDetailState;
  /** The panel's heading; `labels.title` when absent. */
  heading?: string;
  /** Tabs shown right after the content tab. */
  extraTabs?: readonly SessionEventInspectorTab[];
  /**
   * Host-provided properties, such as where the event stands in the session,
   * shown after the recorded ones; `EventPropertySection` matches their look.
   */
  properties?: React.ReactNode;
  /**
   * An entry of the event's conversation the reader chose, by its index: the
   * content tab opens scrolled to it, whole and marked. `request` is new each
   * time the reader chooses, so choosing the same entry again goes back to it.
   */
  focusEntry?: { index: number; request: number } | null;
  /**
   * While the session is searched: the content tab marks the query, and an
   * entry opened goes to its occurrence being viewed, else to its first. The
   * event opened with no entry chosen opens at the entry of the occurrence
   * being viewed, else at its first entry with the query.
   */
  search?: SessionEventSearch | null;
  /**
   * `panel` (default) is a resizable side panel with its own header and close
   * button. `embedded` shows only the tabs, for a host that already shows the
   * event's side, model, and time, such as a card in a list.
   */
  variant?: "panel" | "embedded";
  /** Shows a close button in the panel header. */
  onClose?: () => void;
  attachmentUrl: (attachmentId: string) => string;
  formatDateTime: (value: string) => string;
  formatNumber: (value: number) => string;
  labels: SessionEventInspectorLabels;
  className?: string;
}

/** One raw event with every recorded field, as a side panel or embedded. */
export function SessionEventInspector({
  annotations,
  annotationStatus,
  detail,
  heading,
  extraTabs = [],
  properties,
  focusEntry: chosenEntry = null,
  search = null,
  variant = "panel",
  onClose,
  attachmentUrl,
  formatDateTime,
  formatNumber,
  labels,
  className,
}: SessionEventInspectorProps) {
  const [width, setWidth] = React.useState(INSPECTOR_DEFAULT_WIDTH_PX);
  // Where the search would open the event, as it stood when the event opened.
  const [searchEntry] = React.useState(() => {
    if (chosenEntry !== null || search === null) {
      return null;
    }
    const index =
      search.active?.entryIndex ?? Math.min(...search.matches.keys());
    return Number.isFinite(index) ? { index, request: 0 } : null;
  });
  const focusEntry = chosenEntry ?? searchEntry;
  // The tab chosen last stays as the panel shows other events.
  const [chosenTab, setTab] = React.useState("content");
  // Choosing an entry shows it, in the content tab.
  const focusRequest = focusEntry?.request;
  React.useEffect(() => {
    if (focusRequest !== undefined) {
      setTab("content");
    }
  }, [focusRequest]);
  const event = detail.status === "ready" ? detail.event : null;
  const headers = event?.http.headers ?? [];
  const conversation = React.useMemo(
    () => (event ? conversationOf(event.conversation) : null),
    [event],
  );
  const request = event?.event_type === "request";
  const tabs: { id: string; label: string }[] = [
    { id: "content", label: labels.tabContent },
    ...extraTabs.map(({ id, label }) => ({ id: extraTabId(id), label })),
    ...(event && event.attachments.length > 0
      ? [
          {
            id: "attachments" as const,
            label: `${labels.tabAttachments} (${formatNumber(event.attachments.length)})`,
          },
        ]
      : []),
    ...(headers.length > 0
      ? [
          {
            id: "headers" as const,
            label: `${request ? labels.tabRequestHeaders : labels.tabResponseHeaders} (${formatNumber(headers.length)})`,
          },
        ]
      : []),
    { id: "properties", label: labels.tabProperties },
  ];
  // A tab the shown event does not have, such as attachments chosen on an
  // earlier event, shows the content instead.
  const tab = tabs.some((item) => item.id === chosenTab)
    ? chosenTab
    : "content";
  const extraTab = extraTabs.find(({ id }) => extraTabId(id) === tab);

  const embedded = variant === "embedded";
  const tabList = (
    <div
      role="tablist"
      className="flex shrink-0 gap-1 overflow-x-auto border-b px-2"
    >
      {tabs.map((item) => (
        <button
          key={item.id}
          type="button"
          role="tab"
          aria-selected={tab === item.id}
          onClick={() => setTab(item.id)}
          className={cn(
            "shrink-0 border-b-2 px-2.5 py-2 text-xs",
            tab === item.id
              ? "border-primary font-medium"
              : "text-muted-foreground hover:text-foreground border-transparent",
          )}
        >
          {item.label}
        </button>
      ))}
    </div>
  );
  const tabPanel = (
    <div
      // Another event starts at the top of its tab.
      key={event?.id}
      role="tabpanel"
      // Embedded, a long body scrolls inside its own box so a list of events
      // keeps a bounded height per event.
      className={cn(
        "overflow-auto",
        embedded ? "max-h-[70vh]" : "min-h-0 flex-1",
      )}
    >
      {extraTab ? (
        extraTab.content
      ) : detail.status === "loading" ? (
        <div className="text-muted-foreground p-4 text-sm">
          {labels.loading}
        </div>
      ) : detail.status === "error" ? (
        <div className="text-destructive p-4 text-sm">
          {labels.error(detail.message)}
        </div>
      ) : tab === "content" ? (
        conversation ? (
          <>
            {annotationStatus}
            <ConversationPanel
              annotations={
                event?.event_type === "response" ? annotations : undefined
              }
              conversation={conversation}
              focusEntry={focusEntry}
              search={search}
              formatNumber={formatNumber}
              labels={labels}
            />
          </>
        ) : (
          <div className="text-muted-foreground p-4 text-sm italic">
            {labels.noText}
          </div>
        )
      ) : tab === "attachments" ? (
        <AttachmentsPanel
          attachments={detail.event.attachments}
          attachmentUrl={attachmentUrl}
          formatNumber={formatNumber}
          labels={labels}
        />
      ) : tab === "headers" ? (
        <HeadersPanel headers={headers} labels={labels} />
      ) : (
        <>
          <PropertiesPanel
            event={detail.event}
            formatNumber={formatNumber}
            labels={labels}
          />
          {properties}
        </>
      )}
    </div>
  );

  if (embedded) {
    return (
      <div className={cn("flex min-w-0 flex-col", className)}>
        {tabList}
        {tabPanel}
      </div>
    );
  }

  return (
    <aside
      aria-label={labels.title}
      className={cn(
        "bg-background flex min-w-0 flex-col max-lg:absolute max-lg:inset-0 max-lg:z-10 lg:relative lg:w-(--event-inspector-width) lg:shrink lg:border-l",
        className,
      )}
      style={{ "--event-inspector-width": `${width}px` } as React.CSSProperties}
    >
      <ResizeHandle label={labels.resize} width={width} onResize={setWidth} />
      <div className="flex items-center gap-2 border-b px-3 py-2">
        {event ? (
          <Badge variant={request ? "default" : "secondary"}>
            {request ? labels.request : labels.response}
          </Badge>
        ) : null}
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-medium">
            {heading ?? labels.title}
          </div>
          {event ? (
            <div className="text-muted-foreground truncate text-xs">
              {event.llm.model} · {formatDateTime(event.observed_at)}
            </div>
          ) : null}
        </div>
        {onClose ? (
          <Button
            variant="ghost"
            size="icon"
            className="size-8"
            aria-label={labels.close}
            onClick={onClose}
          >
            <X className="size-4" />
          </Button>
        ) : null}
      </div>
      {tabList}
      {tabPanel}
    </aside>
  );
}

/** A host's tab id, apart from the built-in ones. */
function extraTabId(id: string): string {
  return `extra:${id}`;
}

function ResizeHandle({
  label,
  width,
  onResize,
}: {
  label: string;
  width: number;
  onResize: (width: number) => void;
}) {
  const drag = React.useRef<{
    pointerId: number;
    startX: number;
    startWidth: number;
    maxWidth: number;
  } | null>(null);
  const clamp = (value: number, maxWidth: number) =>
    Math.round(Math.min(maxWidth, Math.max(INSPECTOR_MIN_WIDTH_PX, value)));
  function panelGeometry(handle: HTMLElement) {
    const panel = handle.parentElement!;
    // In the stream view the sticky slot is only as wide as the panel.
    const layout =
      panel.closest("[data-event-inspector-layout]") ?? panel.parentElement!;
    const available =
      layout.getBoundingClientRect().width - CONTENT_MIN_WIDTH_PX;
    return {
      width: panel.getBoundingClientRect().width,
      maxWidth: Math.min(
        INSPECTOR_MAX_WIDTH_PX,
        Math.max(INSPECTOR_MIN_WIDTH_PX, available),
      ),
    };
  }

  return (
    <div
      role="separator"
      aria-label={label}
      aria-orientation="vertical"
      aria-valuenow={width}
      tabIndex={0}
      className="hover:bg-primary/30 focus-visible:bg-primary/30 absolute inset-y-0 -left-1 z-20 w-2 cursor-col-resize touch-none max-lg:hidden"
      onPointerDown={(event) => {
        if (event.button !== 0) {
          return;
        }
        const geometry = panelGeometry(event.currentTarget);
        drag.current = {
          pointerId: event.pointerId,
          startX: event.clientX,
          startWidth: geometry.width,
          maxWidth: geometry.maxWidth,
        };
        event.currentTarget.setPointerCapture(event.pointerId);
        event.preventDefault();
      }}
      onPointerMove={(event) => {
        const current = drag.current;
        if (current?.pointerId !== event.pointerId) {
          return;
        }
        onResize(
          clamp(
            current.startWidth + current.startX - event.clientX,
            current.maxWidth,
          ),
        );
      }}
      onPointerUp={(event) => {
        if (drag.current?.pointerId === event.pointerId) {
          drag.current = null;
          event.currentTarget.releasePointerCapture(event.pointerId);
        }
      }}
      onPointerCancel={() => {
        drag.current = null;
      }}
      onDoubleClick={(event) =>
        onResize(
          clamp(
            INSPECTOR_DEFAULT_WIDTH_PX,
            panelGeometry(event.currentTarget).maxWidth,
          ),
        )
      }
      onKeyDown={(event) => {
        if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") {
          return;
        }
        const direction = event.key === "ArrowLeft" ? 1 : -1;
        const geometry = panelGeometry(event.currentTarget);
        onResize(
          clamp(
            geometry.width + direction * INSPECTOR_RESIZE_STEP_PX,
            geometry.maxWidth,
          ),
        );
        event.preventDefault();
      }}
    />
  );
}

function AttachmentsPanel({
  attachments,
  attachmentUrl,
  formatNumber,
  labels,
}: {
  attachments: SessionImageAttachment[];
  attachmentUrl: (attachmentId: string) => string;
  formatNumber: (value: number) => string;
  labels: SessionEventInspectorLabels;
}) {
  return (
    <ol className="divide-y">
      {attachments.map((attachment) => {
        const imageLabel = labels.imageLabel(attachment.position + 1);
        const source = attachmentUrl(attachment.id);
        return (
          <li key={attachment.id} className="grid gap-2 p-3">
            <div className="text-muted-foreground flex gap-2 text-xs">
              <span>{imageLabel}</span>
              <span>{attachment.media_type}</span>
              <span>{formatNumber(attachment.byte_size)} B</span>
            </div>
            {attachment.content_available ? (
              <a
                className="w-fit max-w-full"
                href={source}
                target="_blank"
                rel="noreferrer"
                aria-label={labels.openImage(imageLabel)}
              >
                <img
                  className="max-h-80 max-w-full rounded-md border object-contain"
                  src={source}
                  alt={imageLabel}
                  loading="lazy"
                  decoding="async"
                  referrerPolicy="no-referrer"
                />
              </a>
            ) : (
              <div className="text-muted-foreground text-xs italic">
                {labels.imageContentHidden}
              </div>
            )}
          </li>
        );
      })}
    </ol>
  );
}

/**
 * Headers as the browser's developer tools show them: a name column and a
 * value column, sorted by name with duplicates kept in recorded order; or,
 * raw, one `name: value` line each exactly in recorded order.
 */
function HeadersPanel({
  headers,
  labels,
}: {
  headers: SessionEventHeader[];
  labels: SessionEventInspectorLabels;
}) {
  const [raw, setRaw] = React.useState(false);
  // Header names cannot contain spaces or parentheses, so the copied marker
  // cannot be mistaken for part of a name.
  const text = headers
    .map((header) =>
      "value" in header
        ? `${header.name}: ${header.value}`
        : `${header.name} (base64): ${header.value_base64}`,
    )
    .join("\n");
  const sorted = React.useMemo(
    () =>
      headers
        .map((header, index) => ({ header, index }))
        .sort(
          (a, b) =>
            a.header.name.localeCompare(b.header.name) || a.index - b.index,
        ),
    [headers],
  );
  return (
    <div>
      <PanelToolbar raw={raw} onRaw={setRaw} copyText={text} labels={labels} />
      {raw ? (
        <pre className="p-3 font-mono text-xs leading-relaxed break-all whitespace-pre-wrap">
          {text}
        </pre>
      ) : (
        <dl className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] text-xs">
          {sorted.map(({ header, index }) => (
            <div
              key={index}
              className="hover:bg-muted/50 col-span-2 grid grid-cols-subgrid gap-x-4 px-3 py-1"
            >
              <dt className="text-muted-foreground font-medium break-all">
                {header.name}
              </dt>
              <dd className="font-mono break-all whitespace-pre-wrap">
                {"value" in header ? (
                  header.value === "<redacted>" ? (
                    <span className="text-muted-foreground italic">
                      {header.value}
                    </span>
                  ) : (
                    header.value
                  )
                ) : (
                  <>
                    {header.value_base64}{" "}
                    <Badge
                      variant="outline"
                      className="px-1 py-0 align-middle font-sans text-[10px]"
                    >
                      {labels.base64}
                    </Badge>
                  </>
                )}
              </dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}

/** A tab's bar: the raw switch and a copy of the raw text. */
function PanelToolbar({
  raw,
  onRaw,
  copyText,
  labels,
}: {
  raw: boolean;
  onRaw: (raw: boolean) => void;
  copyText: string;
  labels: SessionEventInspectorLabels;
}) {
  return (
    <div className="bg-background sticky top-0 z-10 flex items-center justify-end gap-3 border-b px-3 py-1.5">
      <label className="text-muted-foreground hover:text-foreground flex cursor-pointer items-center gap-1.5 text-xs select-none">
        <input
          type="checkbox"
          checked={raw}
          onChange={(event) => onRaw(event.target.checked)}
          className="accent-primary size-3.5"
        />
        {labels.raw}
      </label>
      <CopyButton text={copyText} label={labels.copy} className="static" />
    </div>
  );
}

/** One row of a properties section: a label and the value it names. */
export interface EventPropertyRow {
  label: string;
  value: React.ReactNode;
  /** Shows the value as an identifier, in a monospace face. */
  mono?: boolean;
}

/**
 * A titled group of properties, listing only the rows given; nothing when
 * there are none.
 */
export function EventPropertySection({
  title,
  rows,
}: {
  title: string;
  rows: readonly EventPropertyRow[];
}) {
  if (rows.length === 0) {
    return null;
  }
  return (
    <section className="border-b px-4 py-3 last:border-b-0">
      <h3 className="text-muted-foreground mb-1.5 text-[11px] font-medium">
        {title}
      </h3>
      <dl className="grid grid-cols-[max-content_minmax(0,1fr)] gap-x-6 gap-y-1.5 text-xs">
        {rows.map((row) => (
          <React.Fragment key={row.label}>
            <dt className="text-muted-foreground">{row.label}</dt>
            <dd
              className={cn(
                "min-w-0 break-all tabular-nums",
                row.mono && "font-mono",
              )}
            >
              {row.value}
            </dd>
          </React.Fragment>
        ))}
      </dl>
    </section>
  );
}

/** Counters a request carries; the others belong to its response. */
const requestCounters = new Set<keyof SessionEventTokenUsage>([
  "input_tokens",
  "cache_read_tokens",
  "cache_write_tokens",
]);
const responseCounters = new Set<keyof SessionEventTokenUsage>([
  "output_tokens",
  "reasoning_tokens",
]);

/**
 * What the collector reported about the call, in groups, what the page shows
 * nowhere else first; each group lists only what the event has. A side shows its own token counters, and a
 * counter of the other side only when it is not zero.
 */
function PropertiesPanel({
  event,
  formatNumber,
  labels,
}: {
  event: SessionEventDetail;
  formatNumber: (value: number) => string;
  labels: SessionEventInspectorLabels;
}) {
  const present = (rows: EventPropertyRow[]) =>
    rows.filter((row) => row.value !== null && row.value !== undefined);
  const own =
    event.event_type === "request" ? requestCounters : responseCounters;
  const counters: [keyof SessionEventTokenUsage, string][] = [
    ["input_tokens", labels.inputTokens],
    ["cache_read_tokens", labels.cacheReadTokens],
    ["cache_write_tokens", labels.cacheWriteTokens],
    ["output_tokens", labels.outputTokens],
    ["reasoning_tokens", labels.reasoningTokens],
  ];
  // The counters already add up to the event's total, and output includes
  // reasoning, so neither total is listed again.
  const usage: EventPropertyRow[] = counters
    .filter(([key]) => own.has(key) || event.token_usage[key] !== 0)
    .map(([key, label]) => ({
      label,
      value: formatNumber(event.token_usage[key]),
    }));
  const { agent, llm, device, declared } = event;
  return (
    <>
      <EventPropertySection
        title={labels.sectionHttp}
        rows={present([
          { label: labels.path, value: event.http.path, mono: true },
        ])}
      />
      <EventPropertySection
        title={labels.sectionCall}
        rows={present([
          { label: labels.purpose, value: event.purpose, mono: true },
          {
            label: labels.omitted,
            value: event.omitted.length > 0 ? event.omitted.join(", ") : null,
            mono: true,
          },
          { label: labels.provider, value: llm.provider },
          { label: labels.model, value: llm.model, mono: true },
          {
            label: labels.agent,
            value: agent.version
              ? `${agent.name} ${agent.version}`
              : agent.name,
          },
        ])}
      />
      <EventPropertySection title={labels.sectionUsage} rows={usage} />
      <EventPropertySection
        title={labels.sectionIdentity}
        rows={present(
          (
            [
              ["event_id", event.event_id],
              ["response_id", event.response_id],
              ["previous_response_id", event.previous_response_id],
              ["subagent_id", declared.subagent_id],
              ["parent_subagent_id", declared.parent_subagent_id],
              ["turn_id", declared.turn_id],
            ] as const
          ).map(([label, value]) => ({ label, value, mono: true })),
        )}
      />
      <EventPropertySection
        title={labels.sectionDevice}
        rows={present([
          { label: labels.hostName, value: device.host_name, mono: true },
          { label: labels.platform, value: device.platform },
          { label: labels.osVersion, value: device.os_version },
        ])}
      />
    </>
  );
}
