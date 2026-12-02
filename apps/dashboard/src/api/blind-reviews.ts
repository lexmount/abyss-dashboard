import { fetchJson } from "@/api/http";

export type Choice = "a" | "b" | "tie";
export interface BlindReview {
  id: string;
  question: string;
  answers: [string, string];
}
interface Source {
  event_pk: string;
  session_pk: string;
  model: string;
  provider: string;
}
export interface Decision {
  choice: Choice;
  sources: [Source, Source];
}

const endpoint = "/api/v1/agent-usage/blind-reviews";

function post<T>(path: string, body: unknown) {
  return fetchJson<T>(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export function startReview(first: string, second: string) {
  return post<BlindReview>(endpoint, { responses: [first, second] });
}

export function vote(id: string, choice: Choice) {
  return post<Decision>(`${endpoint}/${encodeURIComponent(id)}/vote`, { choice });
}

/** Extract only the event key. Pasted links are never fetched. */
export function responseKey(input: string): string | undefined {
  const value = input.trim();
  const url = URL.canParse(value, window.location.origin)
    ? new URL(value, window.location.origin)
    : undefined;
  const key =
    url?.searchParams.get("inspect") ?? url?.searchParams.get("event") ?? value;
  return /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i.test(key)
    ? key.toLowerCase()
    : undefined;
}
