# Structor: Siliguri construction rulebook

Version: `siliguri-2026-12-30.1` · Sources reviewed: 30 December 2026.

This is the first selected-source rulebook for projects reported to be within Siliguri Municipal Corporation (SMC). It supports preparation and professional review. It is not a consolidated edition of legislation, a structural design standard, or an authority decision. SMC and the wider Siliguri–Jalpaiguri planning area have different boundaries and responsibilities. A postal address or map pin does not resolve jurisdiction.

Open **Approval documents → Siliguri construction rulebook** in the workspace. Each entry has a stable ID, source, provision locator, applicability inputs and review status. Search the entries or ask the rulebook AI a question.

## Start with the parcel

Record the local authority, ward/mouza/plot or holding reference, planning zone if established, surveyed roadside frontage, actual access width, and the survey/record reference. Blank measurements remain unknown. The drawing's assumed rectangle and brief's default road width are never substituted for measured facts.

Use the site's records to resolve title and erection rights, mutation, dues, land use, drainage, approved site information and any special restrictions. Confirm the current process before assuming that a historic document list or a separate conversion route still applies.

## Rule register

The executable register is [src/siliguriRules.ts](src/siliguriRules.ts); it is shared by the interface, assessment engine, exports, AI context and saved assessment records.

| Topic | Entry IDs | Application behavior |
| --- | --- | --- |
| Authority and land | SMC-JURISDICTION, SMC-LAND | Require parcel confirmation and professional review. |
| Surveyed dimensions | SMC-FRONTAGE, SMC-ACCESS | Compare supplied measurements with published baselines, only for reported SMC jurisdiction. |
| Land-use and permission | SJDA-USE, SMC-SANCTION, SMC-ONLINE | Show requirements and official references; do not treat linked files as verified decisions. |
| Building envelope | SJDA-ENVELOPE, WB-COVERAGE, WB-SETBACKS | Require an applicable current control schedule; do not adopt default setbacks or a universal FAR. |
| Access and services | SJDA-PARKING, WB-STAIRS, WB-EV | Require occupancy-specific review, technical drawings and appropriate design inputs. |
| Drawings and rooftop use | SMC-DRAWINGS, WB-ROOFTOP | Show document and review requirements. |
| Amendments and standards | WB-2024-AMENDMENT, WB-2026-STANDARDS, WB-2026-LAND-PROCESS | Flag current-instrument and applicability checks. |
| Proposals for rule changes | WB-DRAFT, SJDA-DRAFT | Show as drafts; never use as operative numerical controls. |

Only the frontage and access entries currently execute numeric comparisons. Their result is **within/below a published baseline**, not a legal compliance verdict. Other entries stay under review even when documents have been attached. Coverage, FAR, height, setbacks, parking and structural design require more than floor count and room area.

## Official source library

- [SMC Building Department](https://www.siligurismc.in/building-department.php): municipal site and submission guidance. Undated guidance requires checking against amendments.
- [SMC online-processing notice](https://www.siligurismc.in/userfiles/file/87-SMC-BLDG-2024-2025.pdf): 19 May 2025 notice and appended state notification.
- [SJDA land-use permission guidance](https://www.sjda.org/Lucc) and [development regulation](https://www.sjda.org/Regulation): planning-area and land-use sources.
- [Original 2007 building rules](https://obpsudma.wb.gov.in/help/The%20WB%20Municipal%20_Building_%20Rules%2C%202007.pdf): selected indexed coverage provisions reviewed; the complete PDF was unavailable through the research tool. No original numerical table has been activated from it.
- [UDMA FAQ](https://udma.wb.gov.in/page/cms/faq_general_4001ec): open-space provision references.
- [2024 Gazette amendment](https://obpswbiidc.wb.gov.in/help/89-UDMA-Gazette%20notification%20Building%20Rules%20amendment.pdf), [EV-charging amendment](https://udma.wb.gov.in/public/uploads/circular_pdf/159-MA-Gazettee.pdf), and [rooftop memorandum](https://udma.wb.gov.in/public/uploads/circular_pdf/1757668750_687orderma2526.pdf).
- [UDMA circular register](https://udma.wb.gov.in/circular): recent orders and draft notices. Register-only entries are discovery alerts; their complete instruments and technical annexures have not been encoded.
- [SJDA Schedule V proposal](https://www.sjda.org/pdf/1861971470Draft_amendment_%281%29.pdf): retained explicitly as a draft.

## How the AI uses it

Both edit interpreters receive the versioned rulebook as application context. Saved-project instructions also receive the current accepted site facts, deterministic assessment and missing inputs. User text, project labels, references and reported facts remain untrusted data.

The separate **Ask rulebook AI** action uses the configured Groq model to select up to five existing rule IDs. The server rejects invented IDs, duplicate IDs, added prose, commands and inconsistent responses. The application supplies the displayed explanations and citations from its curated register. This is semantic retrieval, not model training or unrestricted legal advice.

The edit AI still needs explicit user authorization and grounded values for changes. A request to obtain approval or make a building compliant does not authorize guessed dimensions. No output marks a building approved or construction-ready.

## Persistence and maintenance

Accepted site facts are saved in the model snapshot and the `professional` projection in Supabase's `structor.records`. Every new revision also stores a `planning` assessment with its rulebook version. Older revisions and existing projects are not rewritten. Correcting planning facts invalidates prior drawing-basis signatures for reassessment.

The workbook includes **Siliguri rulebook** and **Planning site facts** sheets. JSON backup preserves model facts; the readable source register stays versioned in the application.

This release does not automatically fetch legal updates. Before activating another numerical rule, obtain the operative instrument and amendments, resolve local applicability and exceptions, define authoritative model inputs, independently check boundary cases, and obtain domain review. Record source date, locator, review date and a new rulebook version. Keep drafts disabled until final notification is established. Do not substitute Kolkata, Salt Lake or hill-municipality rules merely because they appear in the same search results.

## Verification for this release

- Production build and unit suite passed, including exact boundary values, missing inputs, jurisdiction, record ownership, immutable geometry, revision signatures, draft handling, AI output validation and workbook references.
- Isolated Chrome exercised the real site-facts form, saved-state rendering, search, AI-answer rendering with a mocked response, baseline concerns, draft labels, all six exports and mobile overflow checks.
- Live Supabase integration saved, accepted and reopened synthetic planning facts and versioned assessments, then cleaned up the fixture project.
- Live configured-AI searches returned the expected frontage and setback references. The third draft-zoning question encountered a provider usage limit, so that live case did not complete. No model or provider was substituted. Local tests verify draft labels and rate-limit recovery.
