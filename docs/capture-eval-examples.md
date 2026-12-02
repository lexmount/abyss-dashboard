# Capture regression examples from a session turn

Agent developers can preserve an observed failure and its corrected result in a named dataset. The example should be reproducible without copying other turns, tool results, or attachments.

The session timeline opens an editable example for the selected turn. The label identifies the initiating event. Its draft endpoint reads every new user text block in order and preserves capture completeness and omitted categories. An unlabeled source starts with an empty editable input. The expected result starts blank. The saved examples view uses the next cursor provided by the authenticated API and links back using the stable event key. Product shared snapshots have no editor.

The open editor retains its source and confirmed edits during timeline revalidation. The form scrolls inside short viewports so its save action remains reachable.

## Integration and verification

Deploy the matching service API before the web client. Both deployments use the same contract. Verify with a two-turn session by editing the second input, supplying the correction, saving it, reopening the dataset and following its source. Check incomplete capture, field boundaries and ownership.

Companion designs: [abyss-backend](https://github.com/lexmount/abyss-backend/blob/task/capture-eval-examples/docs/capture-eval-examples.md), [abyss-services](https://github.com/lexmount/abyss-services/blob/task/capture-eval-examples/docs/capture-eval-examples.md), [abyss-frontend](https://github.com/lexmount/abyss-frontend/blob/task/capture-eval-examples/docs/capture-eval-examples.md). The PR links the validation report and retained preview.
