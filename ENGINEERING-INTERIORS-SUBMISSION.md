# Engineering, interiors and Siliguri submission preparation

This release adds a low-rise RCC-frame / isolated-footing workflow, room-based interiors, and a traceable submission preparation package. It does **not** establish complete code compliance, construction readiness, professional licence validity or authority approval.

## Where to use it

- **My plan → Interiors**: selected-floor cutaway, furnished room view from a clear doorway approach, ceilings, room-by-room floor/wall finishes and lighting.
- **Engineer checks → RCC frame & foundations**: review the automatic grid on each floor, then enter material properties, section sizes, effective-length assessment, loads, combinations, soil investigation and resistance criteria. Calculate and preview the change; acceptance saves the inputs and drawing basis.
- **Engineer checks → MEP sizing**: first accept a current MEP route layout. Enter actual device/fixture loads, thermal criteria, utility head/capacity and manufacturer/installation catalogues. Accepted current sizing appears in 2D labels and 3D pipe/duct thicknesses.
- **Approval documents**: enter an evidence-backed parcel control schedule, map each required document, link signed professional reviews and download a ZIP.

No synthetic test values are inserted into an existing user's engineering design. Real soil, load, envelope, utility and control data are required.

## Structural calculation scope

`src/engineering/frame.ts` implements a six-degree-of-freedom 3D Euler–Bernoulli frame using direct stiffness assembly and a Cholesky solver. It includes axial, biaxial flexural and torsional stiffness; uniform member loads; nodal forces; fixed-base reactions; end forces; displacement recovery and an equilibrium residual check. Instability/ill-conditioning causes failure rather than a fabricated solution. The low-rise builder supports at most 60 free frame joints; the first MEP sizing workflow supports at most 500 nodes and 1000 routes.

New designs start with the highest-ranked grid. Select an alternative or edit whole X/Y lines under Advanced. Auto recalculates as section dimensions change, using 300 mm for each blank preview dimension. Saved grids stay fixed until you choose a replacement. `placement.ts` searches a bounded set of wall-aligned and evenly spaced lines across all floors. It weighs column count, wall junctions, a 4 m spacing preference and conflicts with footprints, openings and stairs. A proposal may still have conflicts. Check circulation, irregular footprints, spans and structural adequacy independently. Empty grid bays contribute no frame elements. The solver uses the union of occupied bays across storeys and distributes lateral loads over the active joints. A second search pass moves interior grid lines beyond opening and stair edges using the column half-dimension plus 50 mm of geometric clearance. Partial bays and transfer structures need explicit engineering review. Earlier frame calculations require recalculation with the revised engine.

`structure.ts` constructs a rigid-joint orthogonal frame from the selected grid and actual floor footprints. Slab self weight, supplied area loads and uniform additional beam/wall line loads feed one-way tributary beam loading. Actual stair/irregular panels, columns outside footprints, opening collisions and overlapping/out-of-plot isolated pads are reported. User-supplied lateral storey forces and service/ultimate combinations are analysed explicitly. No wind or seismic force is inferred from a city name.

Frame engine version 3 requires a positive live-load factor in at least one service and one ultimate combination whenever the supplied live area load is positive. Reports show the minimum and maximum ultimate axial forces across both member ends, with compression positive. Each trial column section must satisfy the interaction check for every ultimate combination. Tension requires separate engineering design and prevents automatic column reinforcement selection.

After an engine upgrade or relevant design change, recalculate and accept the structural frame first, then service sizing. The submission package omits stale calculations, schedules and reinforcement drawings and records the omissions in its report. Elevation views shade recessed walls and show only visible openings. Section A-A fits the selected cut to the drawing space. If the cut misses the building, adjust the section position under approval controls.

`concrete.ts` provides singly reinforced rectangular-beam flexural steel selection, bar-fit checks, shear links and development-length requirements. Short columns use fibre-section pure-bending intercepts with a conservative linear axial/biaxial interaction check, supplied effective length and shear/tie checks. Foundations check gross service bearing including pad/overburden weight, full-contact eccentric corner pressure, net ultimate bending, one-way shear and concentric punching. Two orthogonal reinforcement layers use conservative depth allowances.

### Structural work still requiring specialist design

- Slab flexure/cracking/deflection and irregular-panel load transfer.
- Geometric nonlinearity, cracked stiffness, second-order effects, stability, dynamic/modal analysis and current seismic/wind-code applicability.
- Beam axial/biaxial/torsional interaction, beam-column hierarchy, joint shear, confinement, splice/curtailment/hook details and complete ductile detailing.
- Unbalanced punching moment transfer, soil settlements, soil–structure interaction, uplift/partial contact and combined/raft/pile foundations.

Calculated bar details and schedules are **review details**, not fabrication drawings. The exported report carries these limitations and failed checks. A successful frame solve is not engineering approval.

## MEP calculation scope

`services.ts` derives downstream electrical/water demands and upstream waste discharge from the saved directed route graph. Looped or ambiguous supplies are not silently treated as trees. Missing device/fixture entries remain unresolved. Diversified water demand cannot fall below the largest downstream fixture peak.

- Water: SI Hazen–Williams loss, supplied internal bores, velocity, actual route elevations/lengths and fitting allowance. Supply paths are upsized to seek the residual-head criterion.
- Electrical: single-phase copper loads, derated catalogue ampacity, matching breaker ratings and cumulative feeder/branch resistive voltage drop. Paths are upsized where catalogue choices permit.
- Drainage: partial-depth circular Manning flow for horizontal sloping branches; engineer-supplied vertical-stack capacity catalogue and WC/other minimum bores.
- Cooling: explicit opaque/glazing/roof transmission, solar, occupants, appliances and sensible/latent ventilation gains. Manufacturer AC capacity, input power and refrigerant bores are checked against actual route length/lift.
- Exhaust: room-volume/ACH duty, supplied friction/terminal losses and catalogue fan selection. Condensate and vent bores use the supplied criteria; condensate flow/fall capacity is checked.
- Structural coordination: current entered beam/column/pad envelopes are checked against saved service segments, and ceilings above the idealized beam soffit are flagged. Beam tops are assumed at floor axes and foundation embedment is diagrammatic; rigid offsets and engineered penetrations require review. Structural-input changes invalidate MEP sizing.
- Sized-route geometric clashes include a stated 25 mm assumed separation. This uses internal bores; actual pipe walls, insulation, supports and required regulatory separation need detailed coordination.

Fault levels, disconnection times, RCD/earthing/selectivity, utility network verification, transient hydraulic behaviour, traps/outfall surcharge and detailed manufacturer duty corrections remain specialist work. The application reports these limits.

## Interiors

`interior.ts` uses actual saved floors/rooms/openings. Furnishing templates vary by room purpose. Candidate furniture is withheld when it cannot fit without crossing door approach zones, other furniture or the assumed 0.9 m circulation route. Stair/circulation cores remain unfurnished. Selected room views clip wall/opening geometry to that room and orient the camera inward from the modelled doorway approach.

Room finishes and ceiling height are saved per design. Existing MEP light positions are reused; absent fittings are explicitly illustrative. A ceiling below a saved MEP light produces a coordination warning. Furniture/fixtures remain illustrative rather than manufacturer-specific fit-out or coordinated shop drawings.

## Siliguri evidence and package

Official sources checked on **30 December 2026**:

- [SMC Building Department](https://www.siligurismc.in/building-department.php): published 6.0 m frontage / 2.4 m access baselines and document guidance.
- [SMC Building Section guidance](https://www.siligurismc.in/userfiles/file/building.pdf): legacy site/building documents, plans, elevations and sections. Legacy thresholds/fees are not treated as current exemptions or fee quotations.
- [SMC online-processing notice](https://www.siligurismc.in/userfiles/file/87-SMC-BLDG-2024-2025.pdf): construction-permit and occupancy processing through SWS-OBPAS.
- [SJDA regulations overview](https://www.sjda.org/Regulation): parcel zoning, open-space, height, coverage, parking and permission context.

This is not a consolidated statutory rule verification. Parcel-specific setback, FAR, coverage and height controls require attached evidence, a clause/table reference and an applicability reviewer. Checks say **within/outside supplied limits**, rather than code compliant. Survey/model area disagreement and excessive FAR exclusions remain unresolved.

Each checklist item must be mapped explicitly to an attached professional document. Broad document categories do not complete multiple missing items automatically. Signed review records retain scope, reported registration, outcome, date, notes, an owned-project attachment and the exact design/engineering/control basis. Later changes mark reviews stale. Identity, licence validity and the truth of an attached signature are not independently authenticated.

The ZIP includes A3 floor/site plans, elevations, a diagrammatic section, interior plans, reinforcement review details, an engineering report, CSV schedules, input backup, original supporting files and a revision manifest. Evidence comes through authenticated project endpoints, retains original names and is hashed. Export fails if a file cannot be retrieved; it does not claim success without evidence. It is not an OBPAS submission or sanction.

## Persistence and verification

Optional `engineering`, `interiors` and `submission` roots are backward compatible with older version-2 snapshots. All changes use the existing proposal/review/accept/revision transaction. New record projections use `structor.records` kinds `engineering`, `interior` and `submission`; no new database table is necessary. Foreign-project evidence is rejected. Importing a backup detaches survey/control/signed-review asset references.

Freshness serialization sorts object keys so Supabase JSONB key ordering cannot invalidate a current calculation. Engineering bases include engine version, architecture and interior assumptions; MEP sizing also consumes the exact routed layout. Signed reviews consume engineering and control changes.

Checks:

- Frame cantilever axial/biaxial/torsional and UDL cases against independent closed forms; equilibrium, orientation invariance and unstable models.
- RC capacity/bar-fit, foundation bearing/self weight/uplift, independent pipe hydraulic geometry and actual-route sizing/catalogue checks.
- Furnishing bounds, doors, collisions and stairs across all generated building types; saved light elevations and room geometry/camera checks.
- Submission evidence, stale reviews, JSONB order, imported attachment isolation, real PDF/CSV and drawing contents.
- Isolated Chrome: furnished room WebGL pixels, validated RCC/MEP/control forms, full 17-page synthetic drawing/detail package with supporting evidence, mobile layouts and no console errors.
- Live Supabase: inputs and review records accepted/reopened, architectural elements preserved, current bases retained and foreign evidence rejected; isolated fixture cleaned up.

Run `npm test`, `npm run build`, `npm run test:workspace`, `npm run test:delivery:browser`, `npm run test:finished:browser`, `npm run test:exports`, and `npm run test:database` as applicable. Browser tests require local Chrome; database tests require the configured Supabase connection.
