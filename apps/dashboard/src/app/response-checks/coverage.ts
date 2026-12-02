import { fetchRawEvents, fetchUsageEvent, type UsageEvent } from "@/api/usage";
import { ApiError } from "@/api/http";

export interface CheckScope {
  from: string;
  to: string;
  model: string;
  code: string;
}

export interface Manifest {
  scope: CheckScope;
  ids: string[];
  samples: { id: string; session: string; label: string }[];
}

export type Outcome = "matched" | "clear" | "skipped";

interface AssistantEntry {
  role?: string;
  text?: unknown;
}

/** Only complete, captured assistant output can establish a negative result. */
export function assistantText(
  event: Pick<UsageEvent, "conversation" | "omitted">,
): string[] {
  const conversation = event.conversation as
    { entries?: AssistantEntry[]; completeness?: string } | undefined;
  if (
    event.omitted.includes("conversation_text") ||
    conversation?.completeness !== "complete" ||
    !Array.isArray(conversation.entries)
  )
    return [];
  return conversation.entries.flatMap((entry) =>
    entry?.role === "assistant" && typeof entry.text === "string" && entry.text.trim()
      ? [entry.text]
      : [],
  );
}

export function classify(text: readonly string[], code: string): Outcome {
  if (text.length === 0) return "skipped";
  return text.some((part) => part.includes(code)) ? "matched" : "clear";
}

/** Freeze membership before checking. The PK identifies the original stored event across pages. */
export async function preview(
  scope: CheckScope,
  signal: AbortSignal,
): Promise<Manifest> {
  const ids = new Set<string>();
  const samples: Manifest["samples"] = [];
  let offset = 0;
  for (;;) {
    const page = await fetchRawEvents(
      { from: scope.from, to: scope.to, model: scope.model, eventType: "response" },
      { limit: 250, offset },
      { locate: false, signal },
    );
    for (const event of page.events) {
      if (ids.has(event.id)) continue;
      ids.add(event.id);
      if (samples.length < 3)
        samples.push({
          id: event.id,
          session: event.session_pk,
          label: event.event_id,
        });
    }
    if (page.next_page_token === null) break;
    const next = Number(page.next_page_token);
    if (!Number.isSafeInteger(next) || next <= offset)
      throw new Error("Invalid event page cursor");
    offset = next;
  }
  return { scope, ids: [...ids], samples };
}

export async function readText(id: string, signal: AbortSignal) {
  try {
    return assistantText(await fetchUsageEvent(id, signal));
  } catch (error) {
    // The preview can outlive an event. Keep service and authentication errors retryable.
    if (error instanceof ApiError && error.status === 404) return [];
    throw error;
  }
}
