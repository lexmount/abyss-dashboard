# Local deployment with Agent runtime metrics

Prepare the standalone dashboard package at 0.5.0. The previous public
package, 0.4.1, predates the personal runtime card, OS filter and comparison
bars. Install this package with the backend v3.0.0 API. The dashboard still
proxies requests to the locally configured backend.

Change the application manifest, its workspace lock entry and the install
examples. The shared UI package and dependency graph remain unchanged.
The dashboard release workflow checks that the tag is dashboard-v0.5.0.

Run the workspace checks, container build, package contract and npm pack
checks. Confirm the installed executable reports 0.5.0 and serves a runtime
comparison backed by a real local API. Publish the package before updating
the CLI.

## Verification and integration

The [validation record](https://github.com/lexmount/abyss-dashboard/pull/44) covers the package checks and the
upgrade trial. The local report is in
`task-artifacts/agent-runtime-versions/report.html` in the review workspace.
Eight events recorded on v2.0.2 produced 20 seconds for Codex and 6 seconds
for Claude Code after upgrading a copy of the database. The Codex total
includes an eight-second tool call and excludes an idle hour. Upgrade the
backend before the dashboard to provide the session structure API.

- [abyss-backend design](https://github.com/lexmount/abyss-backend/blob/task/agent-runtime-versions/docs/agent-runtime-versions.md) · [PR #40](https://github.com/lexmount/abyss-backend/pull/40)
- [abyss-rs design](https://github.com/lexmount/abyss-rs/blob/task/agent-runtime-versions/docs/agent-runtime-versions.md) · [PR #172](https://github.com/lexmount/abyss-rs/pull/172)
