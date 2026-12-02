# Model cache-read efficiency

The usage analysis page shows cache-read efficiency for each provider and model over the selected comparison window and filters. It requests the cache_read measure from the existing same-origin comparison endpoint. The table exposes exact counts, a weighted rate, and a chronological breakdown for each model. A zero denominator has no percentage.

Abyss records disjoint ordinary input, cache reads and cache writes. OpenAI-style counters are partitioned during capture. Native Anthropic Messages reports cache counters separately. The denominator sums all three input counters. Output and reasoning never contribute. Policy-omitted events and requests with no recorded input have unknown coverage. Claude Web can estimate usage from visible text without recording its origin, so web completion traffic without cache evidence is also excluded. Pathless historical Claude Desktop / Anthropic input without cache evidence can also contain estimates. Unknown token volume cannot be reconstructed.

Before disjoint normalization, a pathless request with cache details used its raw input as its total. For that legacy shape, first-party OpenAI input already includes cache, whereas first-party Anthropic input excludes it. Custom gateways could report either convention. Ambiguous legacy gateway rows and inconsistent OpenAI cache details are counted as unknown.

The service and standalone backend deploy before their web clients. Tests vary output from 10 to 100 while holding ordinary input at 60 and cache reads at 40. Both windows must show 40/100. Verification also covers cache writes, missing input, known misses, and scope. See the task PR for the review environment and validation evidence.

The presentation component and weighted aggregation live in the shared UI package. Each application supplies its own translated labels, networking and query lifecycle. The product pins the tested package archive using its existing vendor mechanism.

## Companion designs

- [abyss-backend](https://github.com/lexmount/abyss-backend/blob/task/cache-read-efficiency/docs/cache-read-efficiency.md)
- [abyss-services](https://github.com/lexmount/abyss-services/blob/task/cache-read-efficiency/docs/cache-read-efficiency.md)
- [abyss-frontend](https://github.com/lexmount/abyss-frontend/blob/task/cache-read-efficiency/docs/cache-read-efficiency.md)
