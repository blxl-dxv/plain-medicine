# Plain Medicine

**Open it on this PC:** double-click `start.bat` (needs Python, which is installed). Keep its window open while you use the app.

**Add a concept:** add an object to `concepts` in `content.json`, copying the shape of the first one. Then run `node tools/check.mjs`. It checks the shape, source links and the 120-word limit.

- Diagram types: `stages` (bars that change), `body` (points to tap), `gate` (insulin and a cell).
- `"checked": true` means every fact was checked against its source. Until then the app shows a warning.

**Files:** `app.js` screens, `diagrams.js` diagrams, `schema.js` content rules, `schedule.js` review dates, `sw.js` offline use.
