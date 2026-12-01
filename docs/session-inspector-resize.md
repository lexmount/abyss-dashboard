# Session inspector resizing

In the session detail page, dragging the raw event separator one pixel to the left should widen the panel by one pixel until the layout reaches its limit. At a 2089 px viewport, dragging left by 80 px instead reduced a 520 px panel to 320 px in both applications.

The stream view places the inspector inside a sticky flex item. That item is only as wide as the inspector. Mark the flex row shared with the exchange cards as the resize container. The separator measures that row for its upper bound and reads the panel's rendered width at the start of a drag or an arrow-key step. This lets a panel already narrowed by flex layout track the pointer on the first move. An inspector mounted outside the stream view uses its enclosing layout as before. Flexbox still protects the cards' minimum width, and the existing panel limits and double-click reset apply.

Only the shared presentation package changes behavior. The standalone dashboard builds it in the workspace. The [product integration](https://github.com/lexmount/abyss-frontend/blob/e69ece2e36dbf23bef96d47636a9875dfdbb65e7/docs/session-inspector-resize.md) pins a packed prerelease built from this source.

## Verification

Exercise the sticky slot and the panel as a direct child in component tests. In Chrome, open a response from a seeded session through each application's real API. Compare drag distances before and after the fix and check the width limits, keyboard input, reset, constrained desktop layout and mobile handle visibility. The [shared source PR](https://github.com/lexmount/abyss-dashboard/pull/30) and [product integration PR](https://github.com/lexmount/abyss-frontend/pull/100) record the measured browser widths and local suite results under Browser verification. Their Checks tabs track CI on the submitted revisions.
