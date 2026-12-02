import { fetchJson } from "./http";

const endpoint = "/api/v1/agent-usage/eval-examples";

export interface ExampleFields {
  dataset: string;
  input: string;
  expected: string;
  source_event: string;
}

export interface SourceCapture {
  completeness: string | null;
  omitted: string[];
}

export interface ExampleDraft extends SourceCapture {
  input: string;
}

export interface SavedExample extends ExampleFields, SourceCapture {
  session_pk: string;
  position: number;
}

/** Load only the new user text blocks and the capture status for the source event. */
export function readDraft(event: string) {
  return fetchJson<ExampleDraft>(endpoint + "/source/" + encodeURIComponent(event));
}

export function saveExample(submission: string, fields: ExampleFields) {
  return fetchJson<null>(endpoint + "/" + encodeURIComponent(submission), {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(fields),
  });
}

export function listExamples(params: URLSearchParams, signal: AbortSignal) {
  return fetchJson<{ items: SavedExample[]; next_before: number | null }>(
    endpoint + "?" + params.toString(),
    { signal },
  );
}
