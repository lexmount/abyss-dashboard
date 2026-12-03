import { fetchJson } from "./http";

export type FileCursor = { before: string; before_id: string; offset?: number };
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
  next: FileCursor | null;
}

/** Assemble one display page across bounded backend scans, including sparse history. */
export async function readFilePage(
  filters: string,
  start: FileCursor | null,
  size: number,
  signal: AbortSignal,
) {
  const events: FileAccessPage["events"] = [];
  let count = 0;
  let cursor = start;
  do {
    const params = new URLSearchParams(filters);
    if (cursor) {
      params.set("before", cursor.before);
      params.set("before_id", cursor.before_id);
      if (cursor.offset !== undefined) params.set("offset", String(cursor.offset));
    }
    params.set("limit", String(Math.max(1, size - count)));
    const chunk: FileAccessPage = await fetchJson(
      "/api/v1/agent-usage/file-accesses?" + params,
      { signal },
    );
    if (count === size && chunk.events.length) return { events, count, next: cursor };
    events.push(...chunk.events);
    count += chunk.events.reduce((total, event) => total + event.requests.length, 0);
    cursor = chunk.next;
    // An offset points directly at the first unreturned match inside this event.
    if (count === size && cursor?.offset !== undefined) break;
  } while (cursor);
  return { events, count, next: cursor };
}
