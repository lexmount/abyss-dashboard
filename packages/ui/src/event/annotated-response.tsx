import * as React from "react";
import type { TextRange } from "../streams/types";
import { Highlighted } from "../streams/stream-search-box";

/** Offsets count UTF-16 code units from the beginning of the recorded entry. */
export interface ResponseAnnotation {
  entry_index: number;
  start_offset: number;
  end_offset: number;
  note: string;
}

export interface ResponseAnnotationControls {
  notes: readonly ResponseAnnotation[];
  save: (annotation: ResponseAnnotation) => Promise<void>;
  labels: { add: string; save: string; cancel: string; note: string };
}

/** A DOM range can span text nodes introduced by previous highlights. */
function selectionIn(element: HTMLElement) {
  const selection = element.ownerDocument.getSelection();
  if (!selection || selection.isCollapsed || selection.rangeCount !== 1)
    return null;
  const range = selection.getRangeAt(0);
  if (!element.contains(range.commonAncestorContainer)) return null;
  const prefix = range.cloneRange();
  prefix.selectNodeContents(element);
  prefix.setEnd(range.startContainer, range.startOffset);
  const start = prefix.toString().length;
  return { start_offset: start, end_offset: start + range.toString().length };
}

/** Split at note boundaries so overlapping ranges never duplicate recorded text. */
function markedText(
  text: string,
  notes: readonly ResponseAnnotation[],
  matches: readonly TextRange[],
  activeMatch: number | undefined,
) {
  const boundaries = new Map<number, number>([
    [0, 0],
    [text.length, 0],
  ]);
  for (const { start_offset: start, end_offset: end } of notes) {
    if (end > text.length) continue;
    boundaries.set(start, (boundaries.get(start) ?? 0) + 1);
    boundaries.set(end, (boundaries.get(end) ?? 0) - 1);
  }
  // The session's search hits split the text too, without opening a note.
  for (const [start, end] of matches) {
    if (end > text.length) continue;
    boundaries.set(start, boundaries.get(start) ?? 0);
    boundaries.set(end, boundaries.get(end) ?? 0);
  }
  let active = 0;
  const points = [...boundaries.keys()].sort((left, right) => left - right);
  return points.slice(0, -1).map((start, index) => {
    active += boundaries.get(start) ?? 0;
    const end = points[index + 1];
    const match = matches.findIndex(
      ([from, to]) => from <= start && end <= to && to <= text.length,
    );
    const part =
      match === -1 ? (
        text.slice(start, end)
      ) : (
        <Highlighted
          key={start}
          text={text.slice(start, end)}
          ranges={[[0, end - start]]}
          active={match === activeMatch ? 0 : undefined}
        />
      );
    return active > 0 ? (
      <mark
        key={start}
        data-offset={start}
        className="rounded-sm bg-amber-200 text-slate-950"
      >
        {part}
      </mark>
    ) : (
      part
    );
  });
}

const noMatches: readonly TextRange[] = [];

export function AnnotatedResponse({
  text,
  index,
  notes,
  controls,
  clipped,
  matches = noMatches,
  activeMatch,
}: {
  text: string;
  index: number;
  notes: readonly ResponseAnnotation[];
  controls: ResponseAnnotationControls;
  clipped: boolean;
  /** Where the session's search found the query in the text, if anywhere. */
  matches?: readonly TextRange[];
  /** Index of the match being viewed among `matches`, if any. */
  activeMatch?: number;
}) {
  const pre = React.useRef<HTMLPreElement>(null);
  const [range, setRange] = React.useState<Pick<
    ResponseAnnotation,
    "start_offset" | "end_offset"
  > | null>(null);
  const [draft, setDraft] = React.useState<ResponseAnnotation | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState("");
  React.useEffect(() => {
    const element = pre.current;
    if (!element) return;
    const doc = element.ownerDocument;
    const capture = () => setRange(selectionIn(element));
    doc.addEventListener("selectionchange", capture);
    return () => doc.removeEventListener("selectionchange", capture);
  }, []);
  const marked = React.useMemo(
    () => markedText(text, notes, matches, activeMatch),
    [text, notes, matches, activeMatch],
  );
  const open = (selection: NonNullable<typeof range>, note: string) => {
    setError("");
    setDraft({ entry_index: index, ...selection, note });
  };
  async function save() {
    if (!draft || busy) return;
    setBusy(true);
    try {
      await controls.save(draft);
      setDraft(null);
      setRange(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <pre
        ref={pre}
        tabIndex={0}
        className="mt-1.5 font-mono text-xs leading-relaxed break-all whitespace-pre-wrap"
      >
        {marked}
      </pre>
      {clipped && <span aria-hidden>…</span>}
      {range && !draft && (
        <button
          type="button"
          className="text-ring mt-1 text-xs underline"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => {
            const current = pre.current && selectionIn(pre.current);
            if (!current) return;
            open(
              current,
              notes.find(
                (note) =>
                  note.start_offset === current.start_offset &&
                  note.end_offset === current.end_offset,
              )?.note ?? "",
            );
          }}
        >
          {controls.labels.add}
        </button>
      )}
      {notes.length > 0 && (
        <ul className="mt-2 space-y-1 border-l-2 border-amber-400 pl-2 text-xs">
          {notes.map((note) => (
            <li key={note.start_offset + "-" + note.end_offset}>
              <button
                type="button"
                disabled={busy}
                className="text-left break-words hover:underline"
                onClick={() => {
                  pre.current
                    ?.querySelector(`[data-offset="${note.start_offset}"]`)
                    ?.scrollIntoView({ block: "nearest" });
                }}
              >
                {note.note}
              </button>
            </li>
          ))}
        </ul>
      )}
      {draft && (
        <form
          className="mt-2 space-y-1"
          onSubmit={(event) => {
            event.preventDefault();
            void save();
          }}
        >
          <label className="block text-xs">
            {controls.labels.note}
            <textarea
              autoFocus
              required
              disabled={busy}
              maxLength={4096}
              value={draft.note}
              className="block w-full rounded border bg-background p-2 text-sm"
              onChange={(event) =>
                setDraft({ ...draft, note: event.target.value })
              }
            />
          </label>
          <button
            type="submit"
            className="text-ring mr-3 text-xs font-medium"
            disabled={busy || !draft.note.trim()}
          >
            {controls.labels.save}
          </button>
          <button
            type="button"
            className="text-xs"
            disabled={busy}
            onClick={() => setDraft(null)}
          >
            {controls.labels.cancel}
          </button>
          {error && (
            <p role="alert" className="text-destructive text-xs">
              {error}
            </p>
          )}
        </form>
      )}
    </>
  );
}
