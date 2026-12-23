# Custom status panels and state-output protocol

The player and present-character cards remain the built-in actor status UI. Each save may additionally contain up to 20 independent custom status panels. A save-level appendAllToStory switch moves all built-in player and present-character cards and every enabled custom panel to the end of each matching assistant floor, using that floor's replayed state. When off, actor cards remain in the sidebar and custom panels follow their individual sidebar/floor switches. Panel grouping is presentation metadata: values remain under the save's existing world variables and are replayed with the selected story branch.

## State-output contract

The state-output manifest publishes customStatusPanels with panel ID, name, field ID, path, label, kind, and optional update guidance. The customVariableSchema remains the authority for permitted writes. The model updates panel values only with customUpdates operations on those registered paths; it never writes a second copy in prose or invents a path. The server validates and applies the transaction atomically. Initial field values are created when the save configuration is committed, and missing values use the existing initialization rules.

For targeted state repair, every configured field path is included regardless of which panel owns it. Old saves with one root-level custom status config remain readable; the UI presents it as the original 自定义状态 panel. Panel field paths must be unique and must not overlap as parent and child paths.

## AI-assisted panel draft

In **Manage status panels → AI assist**, the user describes the purpose, desired variables and styling. The configured story API returns one validated panel draft. The client adds it to the manager and opens the existing editor so the user can inspect or adjust fields, paths, guidance, visibility and skin. Existing panels also have **AI conversation edit**: each turn sends the current draft and a bounded recent conversation, validates a complete replacement config, and updates only the manager's unsaved draft. Unmentioned fields and settings are instructed to remain unchanged. The user can continue chatting, edit manually, or cancel. Nothing reaches the save until the user saves the manager. Invalid model output is rejected without changing existing panels.

The request accepts at most 6,000 characters. The response is checked against the same custom-status config schema as manual edits. The assistant chooses among native, terminal, glass, archive or isolated HTML presentation, and follows an explicit request to append the panel to story prose. HTML stays in the existing opaque-origin sandbox and is subject to the existing content and asset limits.

## Regex presentation boundary

Regex rules currently transform chat or theater display text. They do not supply authoritative status values and should not parse variable numbers from prose. A future regex skin can be deterministic by serializing the panel's already-replayed MVU fields into a canonical, read-only input, applying a panel-scoped display regex in the existing regex worker, and rendering any HTML only through the existing sandbox. Regex output must remain presentation-only: it cannot write variables, change backups, or alter the model request. This renderer is a separate extension; the current release exposes the existing native skins and sandbox HTML skin.

## Change record

- Commit 508f026 added independent panels, legacy single-panel compatibility, panel-aware state manifest and update prompt, initialization/replay, and sidebar/floor rendering.
- The follow-up adds the panel-grouped manifest, an AI draft endpoint and dialog, this protocol note, and the release announcement. No stable-instance deployment is implied by this note.
- The body-tail option stores on each panel and renders after the corresponding story floor from that floor's state snapshot; it never copies a second status value into story text.

Custom panels start collapsed in both the sidebar and story floors. Each title toggles its own panel. The open state is local to the rendered element.
