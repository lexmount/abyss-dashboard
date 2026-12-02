import {
  fetchEventConversation,
  fetchSessionTurns,
  type SessionListItem,
} from "@/api/usage";
import type { ResolvedTimeRange } from "@/lib/time-range";

export const topics = ["testing", "documentation", "troubleshooting"] as const;
export type Topic = (typeof topics)[number];
export type Bucket = Topic | "unclassified";
export type Rules = Record<Topic, string>;
export type Candidate = Pick<SessionListItem, "session_id" | "session_pk">;

export const defaultRules: Rules = {
  testing:
    "write tests, add tests, write a test, add a test, add regression tests, write unit tests",
  documentation:
    "write documentation, update the docs, document the, update the README, write a guide",
  troubleshooting:
    "debug, diagnose, troubleshoot, fix the test environment, fix the failing",
};

function normalize(text: string) {
  return text.normalize("NFKC").toLowerCase().replace(/\s+/gu, " ").trim();
}

/** Match whole Latin words while also allowing phrases in unsegmented scripts. */
function matchesPhrase(text: string, phrase: string) {
  const escaped = phrase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const start = /^[\p{Script=Latin}\d]/u.test(phrase)
    ? "(?<![\\p{Script=Latin}\\d_])"
    : "";
  const end = /[\p{Script=Latin}\d]$/u.test(phrase)
    ? "(?![\\p{Script=Latin}\\d_])"
    : "";
  return new RegExp(start + escaped + end, "u").test(text);
}

/** A session gets one vote. Ambiguous and unmatched text remain inspectable. */
export function classify(text: string, rules: Rules): Bucket {
  const input = normalize(text);
  const matches = topics.filter((topic) =>
    normalize(rules[topic])
      .split(",")
      .map((phrase) => phrase.trim())
      .some((phrase) => phrase && matchesPhrase(input, phrase)),
  );
  return matches.length === 1 ? matches[0] : "unclassified";
}

export interface Evidence {
  session: Candidate;
  bucket: Bucket;
  text?: string;
  event?: string;
}

/** Use the earliest labeled turn in the interval, reading its original user entry only. */
export async function inspectSession(
  session: Candidate,
  range: ResolvedTimeRange,
  rules: Rules,
  signal: AbortSignal,
): Promise<Evidence> {
  const { turns } = await fetchSessionTurns(session.session_pk, signal);
  const from = range.from ? Date.parse(range.from) : -Infinity;
  const to = range.to ? Date.parse(range.to) : Infinity;
  const label = turns.find(
    (turn) =>
      turn.turn !== null &&
      turn.label &&
      Date.parse(turn.start) >= from &&
      Date.parse(turn.start) < to,
  )?.label;
  if (!label) return { session, bucket: "unclassified" };

  const conversation = await fetchEventConversation(
    label.event_pk,
    { entries: String(label.entry_index) },
    signal,
  );
  const entry = conversation.chunks.find((chunk) => chunk.from === label.entry_index)
    ?.entries[0];
  const text = entry?.role === "user" && entry.text?.trim() ? entry.text : undefined;
  return {
    session,
    event: label.event_pk,
    text,
    bucket: text ? classify(text, rules) : "unclassified",
  };
}
