# Approved-plan implementation status

The original local-database choice was replaced by Supabase at the owner's request. The linked `structor` project is configured with a private schema, a dedicated runtime role and certificate-verified server connections. Existing local AI settings were preserved.

## Implemented workflow

- Owner sign-in, persisted sessions, origin protection and project ownership checks.
- Versioned project snapshots, stable design/floor/element identities, transactional projections and audit entries.
- Explicit browser/file import, preservation of browser originals, revision history, export and restoration as a new revision.
- Independent floor geometry, shared 2D/3D selection, multiple selection, protected elements and numerical inspector controls.
- Revision-aware instruction context, typed and evidence-checked intents, clarifications, preserved conditions and read-only revision/element endpoints.
- Controlled room names, dimensions and areas, supported shared partition changes, hosted openings, site/use/brief changes and requirement/constraint management.
- Before/after drawings, quantities and record comparisons, explicit acceptance/rejection, saved proposals and another-option requests.
- Base-revision conflicts, duplicate-acceptance idempotency, atomic job/proposal completion, cancellation and explicit retry without silent rebasing.
- Actual-floor quantities, versioned discipline inputs, field-level freshness propagation and separate result scope/maturity.
- Private attachment downloads, staged writes, checksum verification and abandoned-file recovery.

## Verification and limits

Run `npm.cmd test`, `npm.cmd run build`, `npm.cmd run test:database`, `npm.cmd run test:home` and `npm.cmd run test:panels`. The live database test uses disposable fixtures in the configured Supabase database and cleans up only its own records/files. Provider failure and cancellation tests use an injected interpreter, so they remain deterministic and spend no model quota.

The optional `npm.cmd run test:project-intent` sends synthetic geometry to the configured model without writing a project. Live-model verification did not pass during this work; a follow-up diagnostic encountered the provider usage limit. Browser automation was unavailable, so the latest pointer/WebGL changes still need an interactive browser acceptance pass. Build and static rendering checks do not verify pointer selection or visual layout.

Unsupported or ambiguous partition geometry is blocked. Floor-count changes require a new alternative. Engineering diagrams and allowances remain conceptual; the fire record covers only the ground-floor door graph. No calculation creates engineering approval. Typed structure/service records are supported by the model, but full specialist object authoring and solver-backed discipline models are not implemented.

## Next delivery gate

Complete the interactive demo acceptance pass and live-model evaluation once quota is available, including restart/reopen, selection in both views, coordinated edits and restoration. Then implement a small licensed reference-ingestion/retrieval set with separate evaluation fixtures. Real structural, MEP and fire adapters follow that evaluation stage; deployment and customer testing follow the specialist integrations. These later stages have not been claimed as delivered.
