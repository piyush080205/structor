# Saved MEP coordination layouts

A separate engineer-input sizing layer now consumes this coordination model. Current selections appear in 2D/3D and exports; the original routed layout remains unchanged. See [ENGINEERING-INTERIORS-SUBMISSION.md](ENGINEERING-INTERIORS-SUBMISSION.md) for sizing scope and limitations.

Structor now stores a per-design MEP layer in `BuildingModelV2.mepLayouts`. Its equipment/connection nodes, routed 3D polylines, system roles, settings, geometry basis and penetration review records are authoritative. The workspace, selected-floor 2D overlay, 3D scene, drawing sheets, DXF and Excel use those same records. Renderers do not invent pipe routes from room centres.

## Supported coordination logic

- **Electrical:** floor boards at an aligned, clear common location; separate private-unit boards; lighting via switches; separate dry-room socket branches; electrical connections for exhaust and AC indoor/outdoor equipment. Routes follow actual doors and circulation/public spaces, avoid stair flights and do not traverse another private unit. Risers have aligned coordinates and explicit slab review points.
- **Cold water:** an assumed site inlet feeds underground mains and external risers, with branches to sink, basin and WC supply connection points. The router searches common clear facade coordinates across actual floors rather than assuming repeated wet-room geometry.
- **Soil/waste:** wet fixture outlets connect to external stacks and an assumed site sewer outfall. Saved route elevations incorporate the selected fall. If the assumed outfall depth cannot accommodate it, the connection is withheld and reported. Utility rooms are not assigned WCs by default.
- **Vent:** external soil-stack continuations reach above the assumed roof. Terminal heights, separation and vent sizing remain unverified.
- **Cooling:** split-AC indoor/outdoor connection points, refrigerant-pair centreline routes and electrical interfaces; alternatively ceiling-fan connection points. Cooling capacity, outdoor mounting and equipment selection are not calculated.
- **Condensate:** separate gravity routes to labelled external discharge points; no automatic connection to a sanitary fixture. The drainage/disposal arrangement still requires project-specific review.
- **Exhaust:** local wet-room/kitchen extract connections to external terminals, with electrical interfaces. Commercial grease ducts, make-up air and fire protection are outside this generator.

Service locations, underground utility positions and fixture programs are assumptions. Defaults are editable coordination inputs: overhead height 2.75 m above the assumed finished floor, water branches 0.65 m, waste outlets 0.25 m, waste fall 1%, and water-main burial depth 0.6 m. Finished-floor offset is the existing 0.12 m slab model; storeys remain the existing 3.2 m model. These are not statutory requirements. Split AC does not itself supply fresh outdoor air.

## Checks and preservation

The `route_mep` operation is previewed and accepted as a revision. It replaces only the selected design's service layer and preserves every architectural element. Geometry/settings form a deterministic proposal. Snapshots and `structor.records` rows with `kind='mep'` retain the layer; no destructive database migration is required.

Fresh layouts validate node ownership, room/floor/unit references, route endpoint agreement, gravity direction/fall, rectilinear electrical branches, actual room-space containment, stair avoidance, private-unit boundaries and correspondence of wall/slab penetration records. Door/window opening crossings are rejected. Missing shafts, clear equipment patches, external clearance or outfall depth produce explicit issues instead of fabricated connections. External service risers crossing an occupied lower floor are withheld.

The geometric clash check compares inter-system centreline segments at an assumed 80 mm tolerance. Intended equipment interconnects and the local soil-stack/vent interface are recognized. Same-system routing can share a conceptual raceway/pipe corridor. No physical service sizes, fittings, supports, equipment volumes, beams, foundations, reinforcement or furniture are available for a complete clash check. Orange markers identify penetration **review locations**; Structor does not cut approved structural openings.

Architecture changes retain the old layer in the revision but mark it stale. Stale layers are hidden in drawings until regenerated. Excel retains their coordinates with an explicit stale label. Project-specific engineering review remains necessary even when the displayed graph is fully connected and no centreline conflicts are detected.

## Use and exports

Open **MEP layers** in the workspace. Choose cooling and routing assumptions, then **Preview MEP layout** and review the changes. System checkboxes filter the same saved layer in 2D and 3D. Three-dimensional cutaway view shows the external/underground connections as well as overhead routes. Pipe glyph widths are visual symbols, not designed diameters.

PDF drawing sets append one MEP coordination sheet per floor. DXF includes separate MEP system layers. PNG follows the MEP layer toggle for the selected floor. Excel adds connection points, routed lengths, full 3D vertices, penetration reviews and assumptions. Route lengths are unsized centreline quantities, not a priced material BOQ. JSON preserves the complete layer.

The old allowance-based Structure/MEP/Fire results remain indicative. This work does not provide circuit protection/cable sizing, earthing, short-circuit calculations, water pressure/pump sizing, pipe/duct sizing, traps/grease interception, rainfall/hot-water/fire-service design, equipment loads, ventilation rates or construction/municipal approval.

## Verified result

The saved `Siliguri G+1 — Browser Demo` Essential design was previewed and accepted through the actual local browser. Revision `b7b468f1-9eb9-4db4-962e-a314ca75b61a` contains 134 equipment/connection points and 109 routed connections across both floors, using the user's selected split-AC and kitchen/bath exhaust scheme. A separate Supabase read verified that the `kind='mep'` record matches the accepted snapshot, every original architectural element is unchanged, the saved layer is current, and no points are disconnected or below the assumed inter-system centreline clearance tolerance. There are 41 penetration review records, not approved structural holes.

Verification passed: 344 ordinary tests, the separate live Supabase integration test, production build without CSS warnings, 247 static workspace states, 119 intelligence combinations, all six existing browser export formats and four additional saved-MEP export branches. The browser parsed a four-page MEP-inclusive PDF and a high-resolution MEP PNG. Actual WebGL readback contained all seven system colours with no GL error. Layer filtering reduced/restored the 2D segment count, and the project was reloaded to verify persistence. A CSS syntax check now fails verification on malformed workspace stylesheets; the recovered stylesheet preserves all earlier professional, rulebook and typology UI styles.

Local screenshots, pre-change snapshot and independent database verification are in the ignored `data/browser-demo/mep/` directory. Live external AI generation was not used.
