# Capture regression examples from a session turn

Agent developers can preserve an observed failure and its corrected result in a named dataset. The example should be reproducible without copying other turns, tool results, or attachments.

The session timeline opens an editable example for the selected turn. Its label identifies a single user entry to request at full length. When no label exists the user can supply input manually. The expected result starts blank. The saved examples view reads from the authenticated API and links back using the stable event key. Product shared snapshots have no editor.

## Integration and verification

Deploy the matching service API before the web client. Both deployments use the same contract. Verify with a two-turn session by editing the second input, supplying the correction, saving it, reopening the dataset and following its source. Check incomplete capture, field boundaries and ownership.

Companion designs: [abyss-backend](https://github.com/lexmount/abyss-backend/blob/task/capture-eval-examples/docs/capture-eval-examples.md), [abyss-services](https://github.com/lexmount/abyss-services/blob/task/capture-eval-examples/docs/capture-eval-examples.md), [abyss-frontend](https://github.com/lexmount/abyss-frontend/blob/task/capture-eval-examples/docs/capture-eval-examples.md). The PR links the validation report and retained preview.
