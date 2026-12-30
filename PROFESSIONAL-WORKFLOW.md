# Professional workflow — Siliguri / West Bengal

The RCC frame/isolated-footing, route-sizing, interiors and signed-review additions are documented in [ENGINEERING-INTERIORS-SUBMISSION.md](ENGINEERING-INTERIORS-SUBMISSION.md). The original single-beam worksheet remains available.

The workspace now separates **My plan**, **Item-wise costs**, **Engineer checks** and **Approval documents**. Advanced engineering inputs are collapsed; preparation progress, unknown rates and missing evidence are visible in plain language. Every saved input or evidence reference goes through the existing proposal/revision workflow.

## What is implemented

### Measured item-wise bill

A supplied wall height, thickness and opening-height schedule drives a geometric wall takeoff. Rectangular wall footprints are unioned so intersections and duplicate centreline coverage are counted once. Openings are deducted by intersected volume using elevation slices. Level floor finish excludes modelled stair flights. Doors and windows have explicit count allowances. Each item uses its own supplied rate; unknown rates stay null/unpriced. The geometric measurement convention is explicit and is not presented as certified IS 1200 measurement.

Additional work can be recorded from engineering drawings and schedules in metres, square metres, cubic metres, kilograms or counts. Quantities retain count, dimensions/mass, deductions, specification and drawing/rate source. For example, concrete can be measured from actual member dimensions; reinforcement mass must come from measured mass or a bar-bending schedule. No concrete sections, excavation depths or steel percentages are invented. The user must avoid overlapping scope between automatic and additional items. Subtotals are not represented as a full contract/project price.

Saved additional items can be edited or remeasured. A drawing/site fingerprint flags old items after relevant changes; stale item amounts are excluded from the additional priced subtotal until reassessed through a new accepted input revision. Workbook exports retain the inputs, formulas/basis, quantities, rates, amounts, scope and stale status. The PDF estimate appends the geometric measured items when settings exist; additional measurements and detailed beam schedules are in Excel.

### Structural calculation worksheet

The current calculation is an individual simply supported, prismatic beam under a uniform distributed load. Inputs include span, rectangular section, elastic modulus, unit weight, additional dead/live line loads, supplied load factors and an input source. Self weight is added separately. Output includes factored UDL, reactions, shear, moment, second moment of area, unfactored elastic service deflection and elastic extreme-fibre stress, with units and formulas. Saved cases can be edited and exported.

This is not a reinforced-concrete member design, nonlinear/cracked-section model or building analysis. It does not determine a building load path, seismic/wind response, reinforcement, shear capacity, connections, foundations, stability or code compliance. No capacity/pass verdict is produced. Dimensions and factors must be established by the responsible engineer.

### Document preparation

The checklist is an evidence-preparation aid for site survey, ownership, soil/applicability, architecture, structural work, services, professional review and reported authority decisions. It is not an exhaustive jurisdictional requirements engine. Applicability must be confirmed by the engaged professional and authority.

Evidence references must point to assets attached to the same project. File IDs are checked on proposal preparation and revision insertion. Recorded title, category, issuer/reference, recorder and drawing fingerprint persist in Supabase snapshots and professional projection records. Geometry/site changes flag references for reassessment. An uploaded file or an entered authority reference never sets verified approval or construction readiness.

JSON backups contain evidence references rather than attachment binaries. A new imported project preserves the original file-reference provenance but detaches its unavailable evidence links. Those files must be reattached and recorded against the new project. Detached references do not count toward current evidence progress.

## Engineering and approval work still required

Construction-ready output requires a complete architectural/structural/services model and specifications, supported site and soil inputs, applicable load cases/combinations and design checks, detailing, drawing coordination and professional review. The current app still lacks a whole-building structural solver, member/reinforcement/foundation detailing, complete elevations/sections, and a validated municipality-specific DWG/scrutiny export. Actual sanction is an authority decision, not a software-generated status. Existing PDF/DXF exports remain concept deliverables.

The measured bill can be extended with supplied additional items; its completeness and rates still need quantity-surveyor/engineer review. Authority-specific measurement deductions, taxation, contractor preliminaries and full tender specifications are not automatically supplied.

## Official workflow references

- [SMC notice on online applications through SWS-OBPAS, posted 19 May 2025](https://www.siligurismc.in/news/public-notification-regarding-mandatory-online-application-for-construction-permit-and-occupancy-certificate-through-sws-obpas).
- [West Bengal building-plan checklist](https://obpsudma.wb.gov.in/help/Building%20Plan%20Checklist.pdf), including authenticated architectural DWG, structural drawings/calculation files and services-document guidance. The published checklist is reference material; confirm its current applicability and any updates with the authority.
- [SMC building department](https://www.siligurismc.in/building-department.php).

Checked during implementation on 29 December 2026. No parcel-specific numerical building rules have been inferred from these references.

## Verification

Analytical tests check wall unions and deductions, an independently calculated beam case, numerical/input validation, JSONB-order-independent fingerprints, stale quantities/evidence, backup detachment and workbook contents. Isolated Chrome exercises the real guided navigation and measurement, additional-item, beam and evidence forms. An independent openpyxl reader verifies numeric quantities/costs and beam results in the exported workbook. The live Supabase fixture checks acceptance/reopening of professional inputs and same-project evidence ownership, then removes its temporary project. These checks do not constitute professional engineering validation or municipal acceptance.

Latest validation: 217 automated tests passed; the regular command skipped its gated live-database test. The separate live Supabase integration passed professional input/evidence acceptance and reopening and removed the fixture. Build, 452 workspace render states, 224 intelligence combinations, 64 homepage diagrams, isolated Chrome guided-form/input-editing checks, mobile overflow checking, and all six browser export actions passed. The independent Excel reader verified measured-item amounts and an analytical beam case. No full-building structural validation or municipal acceptance was performed.
