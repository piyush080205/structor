# Logic audit — 29 December 2026

Fixed the following defects in the current prototype.

| Defect | Result after the fix |
|---|---|
| Every AI brief edit regenerated all layouts, discarding customization and switching to Essential | Budget, rate, project name, road width and floor count preserve layouts and selection. Plot dimensions, setbacks and use regenerate templates, with an explicit warning in the confirmation preview. |
| Room names were resolved during validation but the unresolved targets were used during application | Validation, preview and application use the same resolved room IDs. |
| Groq could omit one of several explicit room-area edits | Explicit `room … to value area-unit` clauses are independently checked. Missing targets trigger the corrective attempt. This is a bounded check, not a complete natural-language parser. |
| One room could borrow the evidence/value from a different room | The evidence must itself identify the affected room. Room IDs require complete-token matches. |
| Area fitting tested only three shapes and could report a false conflict | The search also considers envelope and neighbouring-room boundaries. A search-limit failure is distinguished from a verified conflict. |
| A 1 cm tolerance admitted real overlaps and envelope excursions | Geometry checks use a small floating-point tolerance. Templates share exact edges for fractional plot dimensions. |
| Coordinates, dimensions or selected proposal indices could pass incomplete checks | Geometry schemas reject nonfinite values; selected indices must exist; restores and imports share geometry validation. |
| Stored project restoration could overwrite early edits or invalid stored data | Editing waits for restoration. Failed restoration pauses automatic saving and displays recovery guidance. |
| Concurrent saves could complete in the wrong order | IndexedDB writes are queued and capture immutable snapshots. |
| Multi-floor totals multiplied a previously rounded floor area | Total area is rounded after multiplication from raw room geometry. |
| Duplicate edits and non-proposed plans could reach application | Duplicate target/field commands and contradictory status fields are rejected; only proposed plans can be applied. |
| Undo/redo could leave the selected floor outside the restored floor count | These actions reset the floor selection. |
| Add Wall clicks inside existing room zones were swallowed | Add Room/Wall events reach the canvas handler, with geometry validation still required. |
| Groq's `json_validate_failed` response was labelled as a model configuration error | It receives one corrective attempt, then a structured-output failure if needed. |
| Returned result objects could mutate the validated cache | Stored and returned cache entries use separate copies. |
| Invalid input geometry could consume provider calls | It is rejected before inference. |
| Indian-grouped rupees and superscript square-foot units were misread | Evidence checks handle these representations and retain unit conversion checks. |
| Vite could silently select a port excluded by the API origin policy | Development and preview use their configured ports strictly, showing a port error if occupied. |

## Verification

`npm.cmd test`: 111 passing tests, including 19 added audit regressions. Geometry coverage includes 24 fractional plot/envelope combinations, plus the existing use/floor and plot-size cases. Provider tests use mocked responses.

`npm.cmd run build`: TypeScript and production build pass.

No browser preview, development server or live Groq call was started during this audit. The pointer-event and restore UI changes were reviewed in source and compiled; they were not exercised in a browser.

## Remaining product limits

Rooms and explicit walls remain independent schematic geometry. Valid room-zone edits do not establish a coordinated wall layout. The envelope check uses user-supplied setback assumptions. Upper floors repeat one plan. Arbitrary prompt-to-building design, structural analysis, MEP routing, fire design and verified local planning rules remain outside the implemented scope. Live Groq quality still needs evaluation from the user's network-enabled runtime.

## Building Intelligence follow-up

Replaced fixed panel content and plot-wide reference overlays with proposal-specific intelligence derived from the same project. All seven tabs expose a three-design comparison and selected-revision label. Structure references follow room bounds; MEP references follow wet zones and circulation; Fire reports an explicit ground-floor door graph, disconnected rooms and unmatched doors. Cost includes budget comparison; Schedule and Planning use the selected model. The 2D and 3D reference layers share these derived coordinates. Reports and professional exports use the selected record.

Verification: 122 automated tests pass, including 11 coordination regressions. `npm.cmd run test:panels` passes 21 real React static render combinations without warnings. TypeScript and the production build pass. No browser or server was started. PostgreSQL was found installed and left unchanged.

## Design library follow-up

Added eight original parameterized layout families with per-use filtering and minimum envelope dimensions. Default briefs produce eight proposals, comprising three classic variants plus five eligible new families. The new templates generate split shared walls, internal doors and an exterior entry. Courts and garden voids are excluded from room-zone quantities. Project persistence supports up to twelve alternatives; existing projects can append missing library families without discarding customization.

Saved five web-researched reference records with observed licences and source URLs. A collector for original images records failures and integrity hashes; its live attempt failed with EACCES. Generated 32 original JSON examples and 32 SVG previews plus an offline gallery in references/designs. These samples are not scraped source geometry.

Verification: 133 tests, 224 static React panel/design/use render checks, and the production build passed. No browser or development server was started.

## Homepage follow-up

Added a responsive product homepage at the root and moved the existing editor behind /#/workspace. Home previews use separate sample state and do not replace saved projects. Implemented original template-based plan/axonometric diagrams, 2D/3D toggles, building-use controls, four design previews per use, seven discipline descriptions, workflow, FAQs and workspace calls to action. The workspace module loads on navigation; section anchors remain on the homepage. The editor brand returns home. Product copy distinguishes preliminary concepts and explains local saving and optional Groq data flow.

Verification: 136 automated tests and TypeScript/production build pass. The additional homepage check passes structure, anchor and workspace-link checks plus 64 layout/view diagram renderings. Browser previews and servers remained stopped; visual layout and click interactions were not tested in a browser.

## Product copy follow-up

Removed provider names, model identifiers, API badges, setup instructions and validation traces from the visible homepage/workspace interface. Suggestion requests and confirmations use plain action labels. Planning checks present specific follow-up actions with To review while preserving their underlying statuses and source records. Concept-stage wording and concrete layout conflicts remain clear. Provider failures are mapped to readable next steps; technical service messages remain available through the existing API. The workspace no longer performs a setup-status request on mount just to populate a technical badge.

Verification: 140 automated tests, homepage and 64 diagram render checks, 224 panel renders plus idle/busy suggestion-panel copy checks, and the production build pass. No browser or development server was started.
