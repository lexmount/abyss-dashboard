# Standalone usage dashboard — estimating Agent runtime

A session can stay open overnight. A user wants to know how long their Agents
worked in the selected range. The difference between the first and last event
can mostly be time spent waiting for the next prompt.

## What the number measures

The personal dashboard requests `include_runtime=true` on its full usage
summary. The optional top-level `estimated_runtime_ms` covers **all** matching
events before grouping or limiting rows. Both sides must pass the same owner,
time (inclusive start, exclusive end), session, Agent, provider and model
filters. A single-side filter cannot supply a pair.

Within one stored session, one request and one later response with the same
nonblank `response_id` give one observed interval. Ignore missing, ambiguous
and nonpositive pairs. Merge overlaps in start order using the furthest end
seen so far, including nested calls. Bridge gaps of at most five seconds to
allow for short tool calls and dispatch. A longer gap contributes **nothing**.
For example, 8 s and 12 s of work one hour apart add 20 s. Independent
sessions add even when concurrent. Sum before rounding to milliseconds.

This estimates observed work. Local-only tools, long waits between calls,
ongoing calls and exchanges crossing a range boundary can be missed. Short
human pauses may count. No usable pair means the estimate is unavailable.
There is no new collector, payload or permission requirement.

## Dashboard

Show the duration and its estimation rule alongside the existing metrics.
The table summary already follows the applied filters and refresh lifecycle.
Only that request opts in, leaving daily series, filter choices and event
pagination alone. A missing field (including from an older API) renders as a
dash. Preserve loading and failure states. No shared UI package change is
needed.

## Delivery and evidence

Deploy each API before its dashboard. Exercise overlapping calls, the exact
gap boundary, long idle time, missing sides and filter isolation. Verify
the HTTP result and desktop and mobile rendering on both review stacks.
Compare two separately timed tasks in the same live Agent session with their
combined estimate. The linked pull requests carry the validation results and
the review handoff includes the local HTML report.

- [Standalone usage API design](https://github.com/lexmount/abyss-backend/blob/task/estimate-agent-runtime/docs/estimate-agent-runtime.md) · [PR](https://github.com/lexmount/abyss-backend/pulls?q=is%3Apr+head%3Atask%2Festimate-agent-runtime)
- [Agent Data API design](https://github.com/lexmount/abyss-services/blob/task/estimate-agent-runtime/docs/estimate-agent-runtime.md) · [PR](https://github.com/lexmount/abyss-services/pulls?q=is%3Apr+head%3Atask%2Festimate-agent-runtime)
- [Personal usage dashboard design](https://github.com/lexmount/abyss-frontend/blob/task/estimate-agent-runtime/docs/estimate-agent-runtime.md) · [PR](https://github.com/lexmount/abyss-frontend/pulls?q=is%3Apr+head%3Atask%2Festimate-agent-runtime)
