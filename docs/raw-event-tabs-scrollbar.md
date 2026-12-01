# Raw event inspector tab overflow

The session viewer renders one tab strip for both the side panel and embedded event cards. In Chrome its buttons extended one CSS pixel below the strip's scrollport. With horizontal overflow set to auto, the browser also provided vertical scrolling. A classic scrollbar could therefore appear beside three short labels even when they fit across the panel.

Keep each button's two-pixel selection border inside the tab row by removing its negative bottom margin. Keep the row at its natural height when the side panel has limited space. Long labels can still scroll horizontally, and each event body retains its own vertical scrollport. Both dashboard placements use this layout. The [product viewer](https://github.com/lexmount/abyss-frontend/blob/main/docs/raw-event-tabs-scrollbar.md) consumes the same component from its pinned package.

## Verification

The component test checks the sizing rules for the tab row and the separate content scrollport. Browser verification opens seeded requests through both applications, compares client and scroll heights across all available tabs, reaches the end of long content, and exercises a narrow tab strip. Measurements and deployment details are recorded in the task PRs.
