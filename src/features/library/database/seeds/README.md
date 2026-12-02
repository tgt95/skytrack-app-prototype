# Local database seeds

These JSON files provide initial records for the browser-local Library stores. They are bundled at build time and used when a store has no usable saved state. Once the browser has persisted changes to `localStorage`, editing a seed does not overwrite that saved state; clear the relevant local storage key to load the seeds again.

- `projects.json` contains the initial projects and their mission card records.
- `missions/` contains full mission snapshots referenced by seeded missions.
- `map-data/` contains normalized building, tree, landmark, and terrain layers attached to the Bitexco, Santorini, and Thanh An sample missions.
- `templates.json` contains the initial mission templates.
- `drones.json` contains the initial drone records shown in the Drones route and used by the Mission Studio create-mission flow.
- `ai-models.json` contains the initial workspace AI model records.
- `worlds.json` contains the initial bundled World record metadata. GLB and preview URLs are resolved from the bundled assets in TypeScript.
- `shared-projects.json` contains the initial Shared with me examples.
- `notifications.json` contains the initial Notifications list.

Seed adapters normalize records and attach runtime asset references. Missing bundled records are added to existing browser storage without replacing saved records.
