# Local database seeds

These JSON files provide bundled starter records for the browser-local Library stores. Most are loaded when a store has no usable saved state. Mission templates are imported directly by the Library UI from `templates.json`; they are not part of the persisted projects database, so changing this file does not require clearing browser storage. Template thumbnails are bundled assets referenced by each record's `thumbnail` key. Records can include optional `details` data for long summaries, highlights, mission parameters, and notes used in the preview dialog.

- `projects.json` contains the initial projects and their mission card records.
- `missions/` contains full mission snapshots referenced by seeded missions.
- `map-data/` contains normalized building, tree, landmark, and terrain layers attached to the Bitexco, Santorini, and Thanh An sample missions.
- `templates.json` is the source for Mission template card and preview content.
- `drones.json` contains the initial drone records shown in the Drones route and used by the Mission Studio create-mission flow.
- `ai-models.json` contains the initial workspace AI model records.
- `worlds.json` contains the initial bundled World record metadata. GLB and preview URLs are resolved from the bundled assets in TypeScript.
- `shared-projects.json` contains the initial Shared with me examples.
- `notifications.json` contains the initial Notifications list.

Seed adapters normalize records and attach runtime asset references. Missing bundled records are added to existing browser storage without replacing saved records.
