# Response text annotations

The dashboard supplies reads and saves to the shared event inspector. The inspector measures a DOM Range relative to the beginning of a single retained assistant entry, counting UTF-16 code units across existing highlight nodes. It sends the event ID, original entry index, start, exclusive end and note to the owner-scoped API. Reopening the event loads notes from storage. Overlapping selections preserve the original sequence of characters. Long entries with saved notes open in full so every saved selection is visible.

Selecting an existing note scrolls its highlight into view. Selecting the original text again opens its note for editing. Changing or clearing the document selection clears the previous selection action.

The host owns routing, credentials and query lifetimes. The shared UI receives typed ranges, labels and a save callback. Existing read-only and shared inspectors keep their existing behavior. Deploy the matching event API first. The product consumes a pinned package built from the companion dashboard revision.

The review scenario selects the second of two identical sentences, saves a note, reopens the event, and checks the exact highlight and original response. The PR links the runnable preview and test evidence.
