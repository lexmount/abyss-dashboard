# Standalone usage dashboard — estimating Agent runtime

A session can stay open overnight. A user wants to know how long their Agents
worked in the selected range. The difference between the first and last event
can mostly be time spent waiting for the next prompt.

## What the number measures

The personal dashboard requests `include_runtime=true` on its full usage
summary. The optional top-level `estimated_runtime_ms` covers **all** matching
events before grouping or limiting rows. Both sides must pass the same owner,
time (inclusive start, exclusive end), session, Agent, operating system, provider and model
filters. A single-side filter cannot supply a pair.

Within one stored session, match one request and one later response by
nonblank `response_id`. Bridge gaps of at most five seconds between model
calls for dispatch. Longer gaps require separate evidence of tool use.

Match a response's `tool_call` to the first new `tool_result` in a subsequent
request by nonblank `call_id`, session, subagent and turn (including absent
IDs). Require complete conversations. Ignore ambiguous calls, replayed
history before the last model output, requests with new user text, missing
sides and reversed times. Rank results before filtering so hiding the first
result cannot make a replay count. Both endpoints must match the filters.

For Codex, use the leading `Wall time: N seconds` line when present (optionally
after a chunk ID). Count backwards from the result within the observed span.
Otherwise, use the call-to-result window only if it is at most ten minutes.
This heuristic can include dispatch or short approval waits. It skips longer
unmeasured waits entirely, even for genuine work. Tools without captured
results, ongoing calls and exchanges crossing the selected range can be missed.

Merge model and tool spans using the furthest end seen so far. Parallel tools
and nested model calls count once in a session. Independent sessions add even
when concurrent. Sum before rounding to milliseconds. For example, 8 s and
12 s of work an idle hour apart add 20 s. Without a measurable interval the
field is omitted. No new collector, payload or permission is required.

## Dashboard

Show **Agent runtime** alongside the existing metrics. Keep the live badge
and duration, without explanatory text below the number. An unavailable
estimate has a dash and the missing-pair message. Preserve loading and
failure states. Personal metrics and the runtime chart opt in to timing.

## Runtime by Agent

On the personal `/comparison` page, one vertical bar per Agent shows the
cumulative duration in the selected range. The horizontal axis lists Agents
in descending order of runtime. Bar heights use the same linear scale from
zero. Labels show elapsed time, and the legend shows each share of measured
work. Omit missing and zero durations. Distinguish an empty result from
events without a timed pair. Cap each bar at 40 CSS pixels even when
filters leave a single Agent. Reserve at least 96 pixels per category for
the Agent name and elapsed time, scrolling horizontally on narrow screens.

Reuse the personal filters for time, Agent, OS, provider, model and session.
Apply and reset affect only this chart. A single-side event selector would
make every interval invalid, so omit it. The existing token chart, heatmap
and administrator view are independent.

Request the full time window once with `include_runtime=true&group_by=agent`.
A session belongs to one Agent. The summary groups merged session intervals
by Agent in microseconds before projecting an optional `estimated_runtime_ms`
on each matching row. Round the pre-limit total separately from the rows.
Other groupings omit row timing to avoid repeating time across dimensions.
Keeping the range intact preserves pairs spanning midnight. The chart uses
the summary limit of 100,000 Agents, well above the expected cardinality.
No new endpoint, shared UI package version or migration is needed for this
chart. Update the API first. An old API lacks the row projections.

## Operating system filter

Add the platform dimension to the existing choice query. It supplies the
actual OS values without requesting host names or OS versions. Choices
follow the time range and selected Agents, retaining any previous selection.
Apply sends repeated `platform` parameters to the summary, daily series,
recent events and session list. Reset clears them. Sessions can change
devices. With an OS selected, the picker verifies each page of supplemental
search suggestions with one scoped session list request using their
`session_pk` values. The latest session device alone cannot tell which
systems were active in a past window. The search index and page size are
unchanged. No shared UI
package change is needed.

## Delivery and evidence

Deploy each API before its dashboard. Exercise overlapping calls, the exact
gap boundary, long idle time, missing sides and filter isolation. Verify
the HTTP result and desktop and mobile rendering on both review stacks.
Compare two separately timed tasks in the same live Agent session with their
combined estimate. [Validation evidence](https://github.com/lexmount/abyss-dashboard/pull/43) includes the
real-session comparison. Both deployments estimated 8.068 s over two turns
timed at 9.409 s in total, excluding 102.005 s between tasks.

A second Codex session ran two commands timed independently at 6.880 s
and 6.891 s. The captured events carried matching tool IDs without elapsed
times. Adding the two observed windows (14.250 s) raised the estimate from
8.011 s to **22.261 s** against 23.309 s measured across both turns. Neither
deployment counted the 102.006 s idle between them. The review handoff
includes the local HTML report and screenshots.

- [Standalone usage API design](https://github.com/lexmount/abyss-backend/blob/task/estimate-agent-runtime/docs/estimate-agent-runtime.md) · [PR](https://github.com/lexmount/abyss-backend/pull/39)
- [Agent Data API design](https://github.com/lexmount/abyss-services/blob/task/estimate-agent-runtime/docs/estimate-agent-runtime.md) · [PR](https://github.com/lexmount/abyss-services/pull/59)
- [Personal usage dashboard design](https://github.com/lexmount/abyss-frontend/blob/task/estimate-agent-runtime/docs/estimate-agent-runtime.md) · [PR](https://github.com/lexmount/abyss-frontend/pull/118)
