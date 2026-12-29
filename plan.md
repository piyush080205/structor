# Structor MVP

## Objective

Demonstrate integrated building automation for residential buildings, shops and offices in Siliguri. A solo technical founder has two weeks and a ₹0 budget. The first product should support fundraising with a working demo, measured technical behavior and eventual pilot feedback.

Users enter plot dimensions, coordinates, building use, floors, budget and a prompt. Structor produces three alternatives with editable plans, a 3D preview, indicative structural/MEP/fire concepts, cost and construction sequence.

## Implementation decisions

- React and TypeScript frontend with one versioned project model.
- Native SVG editor and native WebGL preview reduce dependencies and support offline demonstration.
- Node.js local API keeps Groq credentials server-side.
- Default model `openai/gpt-oss-120b`, configurable after task-specific evaluation and account availability checks.
- AI interprets explicit user intentions. Deterministic code generates geometry and calculates outputs.
- Strict schema, request evidence, allowed operations, bounds checking, one repair attempt and user-confirmed changes form the initial harness.
- IndexedDB project storage and JSON/SVG/report exports.
- First geometry scope is rectangular plots, orthogonal room zones and wall segments, with up to three repeated floors.
- All disciplines remain present at preliminary concept depth.

## Current implementation

- [x] Project setup and synthetic residential/commercial examples.
- [x] Three template-generated alternatives.
- [x] Room, wall, door and window editing with undo/redo.
- [x] Procedural 3D geometry with opening cutouts.
- [x] Indicative structural, MEP and fire views.
- [x] Quantity summaries, area-based costs and schedule.
- [x] Groq integration and bounded intent harness.
- [x] Supported-request radio carousel, parameter sliders and server-validated Groq suggestions requiring explicit confirmation.
- [x] Custom prompt entry after guided requests, with independent Groq calls, clarification responses and validated edit review.
- [x] Target-area room edits with joint geometric fitting, circulation-name matching and proposed-dimension preview.
- [x] Categorized validation feedback for Groq repair, normalized source excerpts and before/after impact summaries.
- [x] Proposal-specific Building Intelligence across seven tabs, three-design comparisons, shared 2D/3D reference overlays and explicit ground-floor door connections.
- [x] Owner/professional views, save/import/export and print report.
- [x] Expanded design library: distinct parametric typologies, plot-size/use filtering, append without losing edits, source records and an offline example gallery.
- [x] Product homepage with template-based 2D/3D previews, use filters, design library, capability sections and hash navigation into the saved workspace.
- [x] Automated calculation, geometry and mocked-provider tests.
- [x] Logic audit: preserve customized layouts, normalize apply targets, reject partial area edits, improve geometric fitting and safeguard restore/save flows. See AUDIT.md.
- [ ] Successful live Groq generation verified in an unrestricted runtime.
- [ ] Verified and versioned Siliguri numerical planning rules.
- [ ] Parcel/jurisdiction verification and authoritative spatial data.
- [ ] Room/wall topology coordination and connected circulation.
- [ ] Real structural analysis, MEP routing and fire design.
- [ ] Engineering-reviewed project cases and real pilot users.

## Remaining delivery sequence

1. Run task-specific evaluations against the selected Groq model and record validation failures, latency and quota usage.
2. Review applicable SMC/SJDA documents and amendments with local professionals. Encode only supported numerical rules with sources, applicability and dates.
3. Improve room requirements, connected circulation, doors and stairs using a validated building model.
4. Validate discipline assumptions and costs against real projects used with permission.
5. Recruit owners and professionals to test the complete proposal workflow.
6. Record an investor demonstration and prepare the pitch narrative and development budget.

## Acceptance and evidence

- Supported geometry remains schema-valid, within the assumed envelope and free of detected room/opening overlaps.
- Edits update the same proposal revision across drawings, quantities, costs and exports.
- AI failures and stale responses never silently mutate a project.
- Unsupported legal and engineering conclusions remain unresolved.
- Demonstrate one residential project and one commercial project from brief to edited export.
- Report actual task success, error types, correction effort, latency and operating cost.
- Record independent review scope and findings when reviewers become available.

The current implementation demonstrates coordinated preliminary concepts. Engineering safety, legal compliance, market demand and willingness to pay are not established by synthetic cases or mocked-model tests.
