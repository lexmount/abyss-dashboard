import { Copy } from "lucide-react";
import * as React from "react";
import { Badge } from "../components/badge";
import { Button } from "../components/button";
import { cn } from "../utils";
import {
  AnnotatedResponse,
  type ResponseAnnotationControls,
} from "./annotated-response";
import {
  leadingInstructionCount,
  type Conversation,
  type ConversationEntry,
} from "./event-content";
import type { SessionEventInspectorLabels } from "./session-event-inspector";

/** Characters and lines an entry shows before "show more". */
const ENTRY_PREVIEW_CHARS = 1000;
const ENTRY_PREVIEW_LINES = 20;

/** The start of a long text, or null when the whole text is short enough. */
function entryPreview(text: string): string | null {
  let end = Math.min(text.length, ENTRY_PREVIEW_CHARS);
  let lines = 1;
  for (let index = 0; index < end; index += 1) {
    if (text.charCodeAt(index) === 10 && ++lines > ENTRY_PREVIEW_LINES) {
      end = index;
      break;
    }
  }
  if (end === text.length) return null;
  // Every selectable preview must end at a valid boundary in the source.
  if ((text.codePointAt(end - 1) ?? 0) > 0xffff) end -= 1;
  return text.slice(0, end);
}

/** The conversation's entries in recorded order, one per protocol block. */
export function ConversationPanel({
  annotations,
  conversation,
  focusEntry,
  formatNumber,
  labels,
}: {
  annotations?: ResponseAnnotationControls;
  conversation: Conversation;
  focusEntry: { index: number; request: number } | null;
  formatNumber: (value: number) => string;
  labels: SessionEventInspectorLabels;
}) {
  const { entries, completeness } = conversation;
  const instructions = leadingInstructionCount(entries);
  const copyText = entries.map((entry) => entry.text).join("\n\n");
  return (
    <div className="relative">
      {copyText.trim() ? (
        <CopyButton text={copyText} label={labels.copy} />
      ) : null}
      {completeness !== null && completeness !== "complete" ? (
        <div className="text-muted-foreground px-3 pt-3 pr-12 text-xs">
          {labels.incomplete(completeness)}
        </div>
      ) : null}
      {entries.length === 0 ? (
        <div className="text-muted-foreground p-4 text-sm italic">
          {labels.noText}
        </div>
      ) : (
        <ol className="divide-y">
          {entries.map((entry, index) => (
            <ConversationEntryItem
              key={index}
              index={index}
              annotations={entry.role === "assistant" ? annotations : undefined}
              entry={entry}
              instruction={index < instructions}
              focusRequest={
                focusEntry?.index === index ? focusEntry.request : null
              }
              formatNumber={formatNumber}
              labels={labels}
            />
          ))}
        </ol>
      )}
    </div>
  );
}

function ConversationEntryItem({
  index,
  annotations,
  entry,
  instruction,
  focusRequest,
  formatNumber,
  labels,
}: {
  index: number;
  annotations?: ResponseAnnotationControls;
  entry: ConversationEntry;
  /** Part of the system prompt the conversation starts with. */
  instruction: boolean;
  /** The reader's latest choice of this entry, or null when not chosen. */
  focusRequest: number | null;
  formatNumber: (value: number) => string;
  labels: SessionEventInspectorLabels;
}) {
  const [expanded, setExpanded] = React.useState(focusRequest !== null);
  const preview = React.useMemo(() => entryPreview(entry.text), [entry.text]);
  const notes = React.useMemo(
    () => annotations?.notes.filter((note) => note.entry_index === index) ?? [],
    [annotations?.notes, index],
  );
  const clipped = preview !== null && !expanded && notes.length === 0;
  const tool = entry.role === "tool_call" || entry.role === "tool_result";
  const ref = React.useRef<HTMLLIElement>(null);
  // A chosen entry opens whole and comes to the top of the tab, which
  // scrolls on its own; the page stays where it is.
  React.useLayoutEffect(() => {
    const item = ref.current;
    if (focusRequest === null || !item) {
      return;
    }
    setExpanded(true);
    const panel = item.closest<HTMLElement>("[role=tabpanel]");
    if (panel) {
      panel.scrollTop +=
        item.getBoundingClientRect().top - panel.getBoundingClientRect().top;
    }
  }, [focusRequest]);
  return (
    <li
      ref={ref}
      data-focused={focusRequest !== null || undefined}
      className={cn(
        "px-3 py-2",
        focusRequest !== null &&
          "bg-ring/5 shadow-[inset_3px_0_0_var(--color-ring)]",
      )}
    >
      <div className="flex flex-wrap items-center gap-2 pr-10 text-xs">
        <Badge variant={instruction ? "secondary" : "outline"}>
          {entryLabel(entry.role, instruction, labels)}
        </Badge>
        {entry.name !== null ? (
          <span className="font-medium">{entry.name}</span>
        ) : null}
        {entry.callId !== null ? (
          <span className="text-muted-foreground font-mono">
            {labels.callId}: {entry.callId}
          </span>
        ) : null}
      </div>
      {entry.text ? (
        <>
          {annotations ? (
            <AnnotatedResponse
              index={index}
              text={clipped ? preview : entry.text}
              notes={notes}
              controls={annotations}
              clipped={clipped}
            />
          ) : (
            <pre
              className={cn(
                "mt-1.5 font-mono text-xs leading-relaxed break-all whitespace-pre-wrap",
                tool && "bg-muted/30 rounded-md border p-2",
              )}
            >
              {preview !== null && !expanded ? `${preview}…` : entry.text}
            </pre>
          )}
          {preview !== null && notes.length === 0 ? (
            <button
              type="button"
              className="text-ring mt-1 text-xs underline-offset-4 hover:underline"
              onClick={() => setExpanded((current) => !current)}
            >
              {expanded
                ? labels.showLess
                : labels.showMore(formatNumber(entry.text.length))}
            </button>
          ) : null}
        </>
      ) : (
        <div className="text-muted-foreground mt-1 text-xs italic">
          {labels.noText}
        </div>
      )}
    </li>
  );
}

function entryLabel(
  role: string,
  instruction: boolean,
  labels: SessionEventInspectorLabels,
): string {
  if (instruction) {
    return role === "developer"
      ? `${labels.systemPrompt} · ${labels.roleDeveloper}`
      : labels.systemPrompt;
  }
  switch (role) {
    case "system":
      return labels.roleSystem;
    case "developer":
      return labels.roleDeveloper;
    case "user":
      return labels.roleUser;
    case "assistant":
      return labels.roleAssistant;
    case "reasoning":
      return labels.roleReasoning;
    case "tool_call":
      return labels.toolCall;
    case "tool_result":
      return labels.toolResult;
    case "unknown":
      return labels.roleUnknown;
    default:
      return role;
  }
}

export function CopyButton({
  text,
  label,
  className,
}: {
  text: string;
  label: string;
  className?: string;
}) {
  return (
    <Button
      variant="outline"
      size="icon"
      className={cn("bg-background absolute top-2 right-2 size-7", className)}
      aria-label={label}
      title={label}
      onClick={() => {
        void navigator.clipboard?.writeText(text);
      }}
    >
      <Copy className="size-3.5" />
    </Button>
  );
}
