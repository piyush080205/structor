# Finished building preview

For furnished cutaways, room views, ceilings and saved interior finishes, see [ENGINEERING-INTERIORS-SUBMISSION.md](ENGINEERING-INTERIORS-SUBMISSION.md).

Open a saved design and select **Finished building** beside **2D plan** and **3D view**. Orbit by dragging or with arrow keys, use camera presets (including a 1.65 m eye-level view), and zoom with the wheel or buttons. The view shows every saved floor together.

Choose cream/charcoal, brick/timber or white/grey finishes, daylight or illustrative evening light, and optional landscaping. **Preview appearance change** opens a before/after exterior comparison. **Accept change** saves it as a revision. **Download image** exports the current preview at 2400 px wide, with a caption identifying the illustration. Unsaved finish choices can also be downloaded.

## Geometry and assumptions

`src/finishedGeometry.ts` derives walls, door/window panels and frames from each floor's actual model. Roof caps use the rectangular footprint union minus the next floor's footprint: courts stay open, and stepped floors receive lower roof caps. Upper floor slabs retain stair openings. Landscaping avoids all room footprints and the entry approach. An unsupported upper exterior door produces a review message.

The model has fixed 3.2 m storeys. Full-height walls, slab thickness, flat roof caps, 0.8 m default parapets, frames, surface textures and planting are illustrative finishing assumptions. The preview does not create structural or municipality-approved drawings, engineer sizes, balconies or new facade openings. Evening glazing is decorative illumination rather than a lighting calculation. Inspect saved services in the MEP cutaway.

## Realistic renderer

The browser-only `src/finishedRenderer.ts` module loads on demand. It uses Three.js physical materials, ACES tone mapping, a locally generated HDR sky/reflection environment, filtered shadows, contact shading, world-scaled color/bump/roughness textures and bevelled trim. Glass uses transmission and tint; trees use individual instanced leaves. Illustrative grass is excluded from rooms and paths. No remote textures, images or project data requests are used by the renderer.

Window sills and door handles are decorative preview details derived from the existing openings. They do not change saved dimensions, quantities or MEP. Materials and lighting still illustrate a possible exterior rather than a photograph or site-specific lighting analysis.

The renderer requires WebGL 2 and reports a fallback if unavailable. The plan and cutaway remain accessible. Geometry is batched by material, foliage is instanced, comparison views use fewer leaves, and rendering occurs on interaction/resize rather than in a continuous animation loop. GPU geometry, textures and render targets are disposed when the view closes or changes.

## Persistence

Optional `appearances` records are scoped to design IDs and validated by the version 2 schema. Older projects remain valid. `set_appearance` uses the existing proposal/accept/revision workflow. Accepted settings are stored both in the immutable revision snapshot and `structor.records` with `kind='appearance'`. No new database table or migration is needed. Architecture, quantities and MEP basis are preserved.

## Verification

- `tests/finishedGeometry.test.ts`: independent courtyard/overlap/stepped area fixtures; every generated building type at 1–3 floors; opening identities and elevations; finite geometry; landscape clearance; schema and appearance change isolation.
- `tests/finishedMaterials.test.ts`: deterministic bounded maps, independently checked staggered brick joints, paving module and wood grain.
- `scripts/check-finished-browser.mjs`: actual WebGL 2 pixels, console-error checks, batched draw counts, eye-height camera, finish and lighting pixel changes, keyboard/touch orbit, save callback, PNG dimensions/type, 390/320 px layouts, lost/restored WebGL context and unavailable-WebGL fallback.
- `scripts/check-workspace-ui.mjs`: static controls and strict CSS parsing, in addition to existing workspace states.
- `tests/persistence.integration.test.ts`: isolated live Supabase proposal acceptance and appearance record readback, with architecture and MEP unchanged. Fixture is cleaned up.

Run `npm test`, `npm run build`, `npm run test:workspace`, `npm run test:finished:browser` (Chrome on macOS) and `npm run test:database` (configured Supabase).
