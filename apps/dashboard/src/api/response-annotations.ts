import type { ResponseAnnotation } from "@lexmount.com/abyss-ui";
import { fetchJson } from "./http";

function url(event: string) {
  return `/api/v1/agent-usage/events/${encodeURIComponent(event)}/annotations`;
}

export function fetchAnnotations(event: string, signal: AbortSignal) {
  return fetchJson<ResponseAnnotation[]>(url(event), { signal });
}

export function saveAnnotation(event: string, note: ResponseAnnotation) {
  return fetchJson<null>(url(event), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(note),
  });
}
