import { fetchJson } from "./http";
import { fetchEventConversation } from "./usage";
const endpoint = "/api/v1/agent-usage/eval-examples";

export interface ExampleFields {
  dataset: string;
  input: string;
  expected: string;
  source_event: string;
}

export interface SavedExample extends ExampleFields {
  session_pk: string;
  position: number;
  source_incomplete: boolean;
}

/** The label points into the new user input. Other entries are outside the preview window. */
export async function readDraft(event: string, index: number | undefined) {
  const preview = await fetchEventConversation(
    event,
    index === undefined ? { entries: "0", textPreview: 0 } : { entries: String(index) },
  );
  const chunk = preview.chunks.find((item) => item.from === index);
  const entry = chunk?.entries[0];
  return {
    input: entry?.role === "user" ? (entry.text ?? "") : "",
    incomplete: preview.source_incomplete ?? preview.completeness !== "complete",
  };
}

export function saveExample(submission: string, fields: ExampleFields) {
  return fetchJson<null>(endpoint + "/" + encodeURIComponent(submission), {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(fields),
  });
}

export function listExamples(params: URLSearchParams, signal: AbortSignal) {
  return fetchJson<SavedExample[]>(endpoint + "?" + params.toString(), { signal });
}
