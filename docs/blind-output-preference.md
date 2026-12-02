# Blind output preference

A reviewer opens Blind review from Sessions and supplies two response links or event keys. The client sends both keys to the owner-scoped create endpoint, then renders the returned question and ordered answers as plain text. It sends A, B, or a tie to the vote endpoint before displaying models and links back to the original events. The review API owns the ordering, validation and decision. Review data stays in component state for this visit.

The standalone and product stacks use the same review contract. Deploy the API migration and service before the corresponding web client. Verification uses two marked responses to the same question, a different-question pair, owner isolation, retries, and event navigation after selecting B. See the linked validation report in the pull request.
