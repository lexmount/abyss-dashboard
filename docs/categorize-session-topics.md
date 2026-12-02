# Classifying selected sessions by user intent

The session index links to a local classification trial. A reviewer sets a time range,
selects owned sessions across result pages, inspects the input fields and phrase rules,
and runs the analysis. Each selected session contributes to exactly one count.

Use the existing session index to list candidates and the authorized turns endpoint to
find the first labeled user turn starting within the applied half-open time range.
Read only that label's original conversation entry by event ID and index. This avoids
mistaking repeated history, tool output, or an assistant response for a new user request.
Classify the full user text in browser memory. Match action phrases, ignoring case. Sessions with zero or competing topic matches stay unclassified. A session without an eligible
user entry also stays unclassified. A failed API call fails the trial and permits retry.
Every result carries its session and available original event and text. Source links
open in a separate tab so reviewers can inspect several records from the same trial.

This is an explicit rule-based trial for the opening intent in the selected period.
There is no external model, write endpoint, schema migration, or package release.
Existing capture permissions and source navigation remain authoritative. The
[companion design](https://github.com/lexmount/abyss-frontend/blob/task/categorize-session-topics/docs/categorize-session-topics.md)
and [companion PR](https://github.com/lexmount/abyss-frontend/pull/112) describe the parallel application. The applications can deploy independently.

Verify missing text, time boundaries, phrase conflicts, and evidence retrieval
with unit tests. Exercise both real deployments using seeded testing, documentation,
troubleshooting, and metadata-only sessions. See the [local trial report](http://127.0.0.1:48739/report.html) for observed counts and source checks.
