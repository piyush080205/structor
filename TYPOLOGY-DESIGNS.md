# Building programs and layout logic

Reviewed 30 December 2026. New generation uses distinct, original parameterized arrangements for each building use. Published architecture was studied for functional relationships; no published plan, image, dimensions or furniture layout was copied.

| Use | Programs on the default 15 × 24 m site | Main relationships |
|---|---|---|
| House | Three classic plans, courtyard, L-shaped garden, side gallery | Bedrooms are destinations off circulation; courts and gardens are unbuilt gaps. Garden and side-gallery upper floors have their own family programs. |
| Apartments | Paired one-bedroom units, two family flats, three-unit mix | Each unit has living, bedroom, kitchen, bath and private foyer space. Each has one shared entrance. No cross-unit door or direct bedroom-to-common-lobby door is generated. |
| Office | Open studio, cellular suite, courtyard collaboration | Reception, workspaces, meeting rooms, pantry and toilets have distinct circulation relationships. |
| Restaurant | Rear-kitchen dining, side-kitchen cafe/takeaway | Kitchen, prep and storage use staff circulation; dining, reception and guest toilets use guest circulation. Separate main/service entries exist at ground level. Upper levels have service pantries and dining rather than a copied main kitchen. |
| Shops | Independent shopfronts, showroom, courtyard gallery | Sales, display, stock and support have separate zones. Independent units retain unit boundaries. |

The subsequent [window logic correction](WINDOW-LOGIC.md) adds assessed open-air windows throughout these programs. Family apartments have an open court between units, and cafe guest rooms now reach the outside facade. Existing saved geometry is preserved and can use a window-only repair where exposed walls have space.

`src/typedLayouts.ts` constructs rooms, split shared walls and actual hosted doors. `src/generatedAccess.ts` uses only rooms touching each wall when locating a door; unrelated projected edges no longer fragment valid entrance segments. `src/circulation.ts` checks unit boundaries and staff/guest zoning. New opening proposals cannot cross these boundaries.

Every offered layout, including classic homes, is screened for modelled room access and required aligned stair links. A constrained plot with no supported arrangement returns a clear error. Template size gates are application assumptions, not legal minimum room sizes. No generic house layout is relabelled as an apartment or restaurant. Changing a saved project's building use requires a new project; existing custom geometry is preserved.

Per-floor programs, unit IDs, access zones, entry roles and design provenance survive model conversion and JSON round trips. Actual floor geometry drives quantities. Excel includes unit/access/entry fields and research links. The workspace explains the selected layout and shows source links; the bounded AI context receives the program constraints, while server validation remains authoritative. Project brief text is saved as preferences, not interpreted as an arbitrary generative architecture specification.

Research: [Courtyard House / Architecture Paradigm](https://www.archdaily.com/801083/courtyard-house-architecture-paradigm), [Plot 6 / HOH Architecten](https://www.archdaily.com/1022948/plot-6-social-housing-hoh-architecten), [Herald Square Office / Bromley Caldari](https://www.bromleycaldari.com/work/herald-square-office), [Ferrari Restaurant / Marco Visconti](https://www.archdaily.com/398355/ferrari-restaurant-marco-visconti). The source manifest documents the specific relationships studied.

These are concept programs. Door and room-centre connectivity does not establish safe escape, full wheelchair access, headroom, statutory daylight/ventilation, parking, food safety or municipal approval. Kitchens have no equipment layout or engineered exhaust, grease drainage, refrigeration or process loads. Restaurants use the existing generic commercial area allowance; specialist services design remains required. Commercial upper-floor service transport is not separately modelled. A shared access graph expresses zoning, not staff permissions, locks or a physical access-control system.

Verification includes every default program across one, two and three floors; fractional site dimensions; unsupported sites; unit entrance counts; guest/staff door rules; the projected-edge regression; malformed upper-floor imports; saved floor programs; editing guards; and workbook provenance. See `tests/typedLayouts.test.ts`. Browser example projects are separate from existing user projects.

Verification on 30 December 2026: 282 unit/integration tests passed, with the opt-in live database test skipped in the ordinary suite and passed separately against Supabase. Production build passed. Static checks covered 34 homepage diagrams, 243 workspace states and 119 intelligence combinations. Isolated Chrome checks covered six export formats, guided forms, actual WebGL animation and mobile homepage interactions. AI provider responses in automated edit tests were mocked; no live AI request was made for this task.

Four projects named `Typology demo — House`, `Typology demo — Apartments`, `Typology demo — Office` and `Typology demo — Restaurant` were created through the signed-in local browser. A separate database read confirmed 548, 549, 457 and 250 saved element records respectively, identical to their accepted snapshots. All alternatives had full modelled room connectivity, aligned G+1 stair links and no access issues. Local screenshots and the detailed database verification are under the ignored `data/browser-demo/typologies/` directory. Existing projects were preserved.
