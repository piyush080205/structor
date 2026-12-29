# Supabase project storage

The workspace uses the linked **structor** Supabase PostgreSQL project, server-side owner sessions and immutable project revisions. The homepage opens without signing in. **Import saved browser project** imports the old IndexedDB copy and preserves it. Database failures never trigger browser-only saving.

The local `.env` is configured privately with `DATABASE_URL` for a dedicated `structor_runtime` login and a separate generated `OWNER_PASSWORD`. Read `OWNER_PASSWORD` in your editor and use it on the workspace sign-in screen. Keep both server-only; neither belongs in a `VITE_` variable. Existing AI settings are preserved. No Supabase service-role key is needed. Changing `OWNER_PASSWORD` after first initialization does not reset the existing owner's stored hash.

```powershell
npm.cmd run db:check
npm.cmd run db:migrate
npm.cmd run dev
```

Open http://127.0.0.1:5173/#/workspace. Create a project or import your browser project, choose a design and floor, and select elements in 2D or 3D. Shift-click supports multiple selection. Floors have separate identities and geometry. The inspector prepares room-name, room-size, internal-partition, opening and lock proposals. Brief edits and required-room constraints also go through review. Review before/after drawings, quantities, checks and issues, then accept or reject. Restoring history creates another revision. Attachments are authenticated local downloads under `data/assets`; drawing geometry is not parsed.

Concurrent proposals receive a conflict if their base revision is obsolete. Duplicate acceptance returns the existing revision. Quantities sum actual floor geometry. Discipline records preserve their originating revision and maturity and show **Reassessment needed** after relevant edits. Recalculated indicative allowances never establish engineering approval. Door connectivity remains a ground-floor concept check.

Suggestion jobs persist progress, cancellation and failures. Interrupted work can be explicitly retried against the same revision; older requests require a new instruction instead of silently rebasing. Free text uses a revision-aware structured interpreter for room names, dimensions, areas, internal partitions, doors/windows, protected elements, required rooms and supported brief values. It loads selected elements, adjacent geometry, requirements, locks, calculation dependencies, issues and bounded conversation history. Current text authorizes changes; conversation and stored geometry cannot supply missing user decisions. Read-only revision and element endpoints expose exact saved geometry to authenticated callers.

Instructions capture the active floor and selected IDs. A missing or ambiguous “this room/door” target prompts one focused clarification. Clarifications can be reopened from saved jobs after a refresh. Explicit preserved conditions become validated operations and are checked again on acceptance. Room dimensions and target areas use supported shared partitions so adjacent rooms and hosted openings stay coordinated. Ambiguous or partial shared boundaries are blocked. Site and building-use edits preserve customized geometry and must pass the same containment checks. Changing the floor count still requires a new design alternative.

Preparing the proposal, completing the job and saving the assistant message happen in one transaction. Cancellation aborts an active provider request and prevents late output from publishing a proposal. Failed jobs show readable actions while technical categories remain in server logs. The database tests use an injected interpreter to make clarification, cancellation and failure cases deterministic; they do not measure live-model accuracy.

The brief editor separates site/access, building/floors, budget/preferences, required rooms and protection notes. Requirements and constraints can be updated or removed through proposals, with before/after record values shown in review. Protection must be removed in a separate accepted revision before its elements can change. New project values submitted by the user are recorded as supplied; unknown values remain explicit. Imported legacy origins remain assumed.

Indicative engine v2 records the actual fields and memberships consumed by each discipline, plus its engine version and calculation scope. Budget/rate edits, renaming and locks do not stale unrelated numerical results. A ground-floor opening affects the door graph; an upper-floor room edit does not change the scope of the ground-floor-only fire record. Older engine results remain preserved and require reassessment or recalculation. Reviewed maturity requires a recorded purpose and is never assigned by these indicative calculators.

Attachments are checksum-verified on download. Failed uploads retain files when the metadata commit outcome is uncertain, and startup cleanup removes abandoned files only after 24 hours; final files are removed only after a database query proves they have no metadata reference. The 3D view uses a separate picking framebuffer to avoid blending element IDs at geometry edges and retains the camera when selection changes.

Tables live in the private `structor` schema, outside Supabase's exposed `public` schema. The backend uses parameterized SQL and migrations under `server/migrations`. The session-pooler connection verifies its certificate and hostname using the bundled public Supabase CA. Bootstrap used the authenticated CLI to create the schema and a dedicated login without resetting an existing password. `scripts/connect-supabase.mjs` is a one-time bootstrap, not a startup command.

```powershell
npm.cmd test
npm.cmd run build
npm.cmd run test:database
# Optional live provider test, using synthetic geometry and no database writes:
npm.cmd run test:project-intent
```

The database test creates and removes its own isolated fixture. It checks concurrent/duplicate acceptance, ownership, projections, locks, restoration, clarification, cancellation, provider-failure presentation, attachment integrity, failed imports and transaction rollback. Regular tests require no database credentials. Real engineering solvers and evaluated retrieval remain future work. These instructions supersede the README's earlier browser-only saving, repeated-floor and authentication notes.

## Workspace interface checks

The workspace now has scoped layout styles, a compact project sidebar, explicit 2D/3D controls, a bounded scrolling inspector and a brief dialog. Inputs display clean dimensions while preserving untouched model precision. Read-only comparisons remain non-interactive, and plan targets support keyboard selection. Connection errors offer recovery without discarding the accepted drawing; slower responses from previously selected projects cannot replace the current view.

`npm.cmd run test:workspace` renders 452 plan/inspector/brief states with the real components. `node scripts/render-workspace-preview.mjs` creates an offline visual fixture under ignored `data/ui-preview`, with synthetic template geometry and no credentials or saved customer project. Isolated headless screenshots can verify that fixture's layout; this does not replace interactive checks of the running application.
