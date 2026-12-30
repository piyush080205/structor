# Structor

A local prototype for exploring residential and commercial building concepts in Siliguri. Architecture, indicative structural/MEP/fire concepts, area-based estimates and a construction sequence share an editable project model.

**Current workspace:** [Supabase setup and revision workflow](SUPABASE.md) supersedes the legacy browser-only storage, repeated-floor and authentication instructions below.

## Run locally

Requires Node.js 24 and npm. Dependencies are installed in this workspace.

```powershell
npm.cmd install
npm.cmd run dev
```

Open http://127.0.0.1:5173 for the homepage. Click **Open workspace** or visit http://127.0.0.1:5173/#/workspace for the editor. The API listens on loopback port 3001. Both processes stop with Ctrl+C.

Put the Groq key in a local `.env`, following `.env.example`. Existing `.env` files are preserved. Restart the API after changing environment variables.

```dotenv
GROQ_API_KEY=your_key_here
GROQ_MODEL=openai/gpt-oss-120b
API_PORT=3001
VITE_API_BASE_URL=http://127.0.0.1:3001
```

The default model is a capable reasoning option. Free-tier availability, limits and which model performs best depend on the account and task. The key is never sent to the browser or included in project exports. Connection setup remains in the developer documentation rather than the product interface.

## Homepage

The homepage now includes a real WebGL 3D building that assembles and orbits, with lit wall/window/stair geometry, mouse/touch drag and keyboard camera controls, and a stacked/separated-floor toggle. A labelled illustration fallback is shown when WebGL is unavailable. Headline motion and scroll reveals accompany the scene. The preview has a pause/resume control; reduced-motion preferences disable movement and keep all content visible. Hero animations pause off-screen. `npm run test:home:browser` checks interactions, live motion-preference changes and narrow layouts in isolated Chrome; set `CHROME_BINARY` if needed. Homepage copy reflects account-based project storage.

The root opens a responsive cream-and-sage homepage with a live template-based concept illustration, 2D/3D preview toggle, building-use filters, design previews, seven discipline descriptions, a three-step workflow and native FAQ disclosures. The previews use separate sample data and do not read or replace the saved workspace project. All workspace CTAs use `/#/workspace`; the editor brand links back home. Hash routing supports direct links, refresh, and browser history without server rewrite configuration. The workspace code and API checks load when entering the workspace.

No account or database connection is required for the homepage. The project is saved in the browser by the workspace; configured AI edit requests send the brief, selected proposal and prompt to Groq. The page describes preliminary prototype capabilities without invented customers, certifications or approval claims.

## Working features

- House, apartments, shops and office briefs with alternatives screened for shared circulation and modelled stair access.
- SVG editor for room zones, wall segments, doors and windows, with numerical editing and undo/redo.
- Native WebGL 3D geometry with orbit, zoom, repeated floors and opening cutouts.
- Indicative structure, MEP, fire, cost and schedule panels.
- Owner/professional views, IndexedDB saving, JSON import/export, SVG export and printable report.
- Supported-request radio carousel with budget, floor-count and room-width sliders, plus room-label and building-use selections.
- Bounded Groq intent interpreter with proposed changes requiring explicit confirmation.

Select objects in the 2D plan to expose the inspector. Add a door or window by selecting its tool and clicking a wall. Drag rooms to move them. Room zones and walls are independent schematic elements, so wall/room coordination is explicitly unresolved.

Text in the brief does not independently synthesize arbitrary layouts. Structured fields drive parameterized templates. Under the plan, select a Groq suggestion type using the horizontal radio carousel, adjust its slider or dropdown, and click **Preview change**. A readable request summary is shown before sending. Review the returned edit, then click **Apply changes**.

The guided interface offers budget, total floor count, room width, room label and building use. Invalid geometry, unchanged values and unsupported choices are blocked before an API call. The server constructs the prompt, sends it through the Groq interpreter and requires the result to match the selected change exactly. The frontend independently checks the result. Model refusals and connection failures are displayed without manufacturing a replacement suggestion. Options are supported by the application harness, and do not guarantee provider acceptance or availability.

Below the radio controls, **Or describe your change** accepts up to 3,000 characters. Click **Preview my change** to send it with the current project to Groq through `/api/intent`. This request is independent of the selected radio option. Supported edits are displayed for confirmation. Missing details produce a clarification message, and unsupported requests explain the available capabilities. Custom prompts retain evidence, schema and geometry checks. They do not enable unrestricted building design or compliance certification. Typing a new prompt clears any pending suggestion to prevent applying an outdated instruction.

Restart the locally running backend after this update to load `POST /api/suggestions`. The `/api/intent` endpoint serves custom prompts and remains available for existing integrations.

## Building Intelligence coordination

Each tab derives its data from the current proposal and brief. The selected design and revision appear above the panel. A comparison in every tab lets you switch among all eligible proposals using that tab's metrics. Edits recompute the affected design, and shared brief changes recompute all three.

- Overview shows live zone areas, discipline quantities and unresolved connections.
- Structure uses the selected layout's room bounds for its reference grid and dimensions. These markers are not a column design.
- MEP shows per-room allowances and references between the actual wet-zone centres and the circulation zone.
- Fire builds a ground-floor connection graph from explicitly modelled doors on room boundaries. It highlights disconnected zones and draws only recognized connections. Generated internal doors open onto shared circulation. Fire paths do not use bedrooms, kitchens or bathrooms as through-passages. Upper-floor escape remains unverified.
- Cost shows the selected model's estimate, budget balance and current quantities.
- Schedule uses that proposal's modelled area and repeated floors. Nearby sizes can yield the same rounded duration.
- Planning shows that proposal's coverage, FAR, geometry results and unresolved legal requirements.

Structure, MEP and Fire references use the same derived geometry in 2D and 3D. Exports include the selected proposal's intelligence record. Room/wall coordination remains a separate unresolved design task.

PostgreSQL is installed locally but was not configured or changed. Proposal coordination is derived in memory from the same project that is saved to IndexedDB. This change adds no database or credential requirement.

## Expanded design library

The generator retains the three central-spine variants and adds eligible side-corridor, front-living, courtyard, L-wing, twin-unit, open-office, cellular-office or retail-frontage layouts. New alternatives must provide shared-circulation access without private rooms acting as passages. The current default offers four residential alternatives and three commercial alternatives; other catalog candidates are withheld until their corridor geometry is resolved. Type, envelope size and circulation checks determine eligibility. Actual plan thumbnails let users compare organization rather than only area. Existing saved projects can use **Add layouts** to append missing families without replacing customized proposals. The project schema accepts up to twelve alternatives and restores their selected index.

[references/designs/README.md](references/designs/README.md) documents five web-researched public-domain/CC0 source records, the original parameterized catalogue, and 32 generated JSON examples with SVG previews and an offline gallery. Source plans were not traced or converted. Direct image downloads failed with EACCES here; `npm.cmd run designs:download` downloads their originals from a network-enabled local terminal and records availability and integrity hashes. `npm.cmd run designs:export` refreshes the example gallery.

## Interface copy

The homepage and workspace use product language instead of provider names, API configuration badges, model IDs or validation traces. Suggestion actions read Preview change, Preview my change and Apply changes. Planning follow-ups appear as To review with concrete next steps, while the design-stage badge reads Concept. Error messages explain what to do without exposing provider diagnostics. Internal statuses, geometry validation and technical exports retain their original meaning; plans are not presented as approved for construction.

## AI harness

The server requests strict JSON output from Groq, validates it again with Zod, and permits only five edit operations. Commands require exact excerpts of the user request. Numeric values are checked against those excerpts, including budget conversion from lakh/crore. Room targets must be explicitly named.

Custom prompts support target room areas through `set_room_area`. For example, `Reduce Kitchen to 33.32 sqm and increase circulation reserve from 27.08 sqm to 28.08 sqm`. The application computes dimensions using the existing geometry. It tries preserving depth, width and aspect ratio, then additional candidates constrained by neighbouring rooms and the assumed envelope, while keeping positions and untargeted room sizes unchanged. Multiple targets are solved together. Infeasible changes return an area conflict and leave the project untouched. The area preview shows the before/after areas and proposed dimensions. Wall segments remain independently editable and do not automatically follow room-zone area edits. Restart the local API after updating the harness so the model receives these instructions.

Schema validation, permitted-field checks and geometric checks run before offering a plan and again before applying it. A project snapshot prevents applying an edit to a changed proposal. Malformed responses get one repair attempt. Provider errors, timeouts, truncation and rate limits leave the project unchanged. Successful results have a bounded in-memory cache.

The repair attempt receives a categorized validation explanation. Unique room names and the circulation-reserve alias resolve to existing IDs. Evidence comparison normalizes typography, whitespace and equivalent square-metre notation, while retaining checks on values and targets. A rejected result includes a safe diagnostic category instead of a generic error. Valid suggestions show before/after edits and derived model area, illustrative cost and schedule effects before confirmation.

The backend started by `npm.cmd run dev` now watches its imported files and reloads after changes. Restart an older running development command once to enable watch mode. To evaluate the actual two-room request using your local Groq connection, run `npm.cmd run test:groq -- --area`. This uses synthetic project data and reports the validated result or a diagnostic without displaying the key.

The model cannot set compliance, engineering calculations or cited rules. The UI renders calculated results and fixed evidence-status messages. Harness traces record validation outcomes and contain no model chain of thought.

These controls reduce unsupported outputs. They do not establish zero hallucinations, semantic correctness or engineering reliability. User confirmation remains necessary.

The logic audit is recorded in [AUDIT.md](AUDIT.md). Budget, rate, project name, road width and floor-count edits preserve customized layouts. Plot/envelope and building-use edits regenerate templates and display a replacement warning before confirmation. Saved projects and imports share geometry checks; failed restore pauses saving to preserve the original stored data.

## Engineering and planning limits

The current release uses rectangular plots and orthogonal, repeated-floor concepts up to three total floors. It does not model a complete staircase or validate room connectivity, parking, accessibility, structural stability or fire escape.

No verified numerical Siliguri planning rules are encoded. Setbacks are user assumptions. Coordinates do not establish parcel identity, jurisdiction, land use or legal rights. Planning and engineering conditions remain marked as requiring verification.

Costs use an editable, unverified base rate per square metre with explicit discipline allocations and contingency. Geometry quantities are informational, and are not added again to the area-based estimate. Land, taxes, fees, financing and exceptional ground works are excluded. Mechanical and electrical allowances are illustrative, with their methods displayed.

Official starting references are [SMC building guidance](https://www.siligurismc.in/building-department.php), [SJDA land-use compatibility](https://www.sjda.org/Lucc), and [SJDA regulations](https://www.sjda.org/Regulation). These links are reference material, not evidence that each proposal complies.

## Verification

```powershell
npm.cmd test
npm.cmd run build
npm.cmd run test:panels
npm.cmd run test:home
npm.cmd run test:groq
```

The first two commands run 140 automated tests and build the frontend. Tests cover the twelve use/floor combinations, small and large plots, invalid geometry, quantities, import schemas, fabricated AI values, unsupported fields, missing credentials, caching, provider failures and repair limits. Provider tests use mocked responses. They are not a live-model accuracy evaluation. `test:panels` statically renders 224 tab/design/use combinations using the real React components, comparisons and SVG overlays, without a browser or listening server. It does not exercise pointer events or WebGL rendering. `test:home` verifies homepage markup, anchor and workspace links, and 64 actual layout/view diagrams using static React rendering; it does not inspect visual layout or click interactions in a browser. The separate `test:groq` command sends one synthetic request to the configured provider and requires a valid proposed budget edit.

The environment blocks outbound connections from command processes. The live Groq smoke test returned `NETWORK_BLOCKED` with `EACCES`, so successful provider inference remains unverified here. During earlier verification the browser successfully loaded the 2D workspace, rendered the procedural 3D model and recognized the locally configured API key. Dependencies were installed from cached official npm packages using the optional `scripts/prepare-offline-cache.cjs` recovery script. Core UI functions work without external calls. Google Fonts is optional and has system-font fallbacks.

## Resolving a Groq connection failure

The earlier generic 502 concealed several different causes. The API now returns specific errors and sanitized diagnostics.

| Error | Meaning | Action |
|---|---|---|
| `NETWORK_BLOCKED` with `EACCES` or `EPERM` | The process cannot open the outbound connection | Launch the API from a normal local terminal with network access |
| `DNS_ERROR` | The server cannot resolve api.groq.com | Check the server's DNS/network configuration |
| `UPSTREAM_TIMEOUT` | No response within the connection deadline | Retry after checking connectivity |
| `AUTH` | Groq returned HTTP 401 | Check the key and restart the API |
| `MODEL_PERMISSION` | Groq returned HTTP 403 | Check project/model permissions |
| `PROVIDER_CONFIGURATION` | Groq rejected the model request | Check the configured model and the diagnostic parameter |
| `RATE_LIMIT` | Groq returned HTTP 429 | Wait for quota recovery |

For the observed restricted-runtime failure, open your regular PowerShell and run the following after stopping the restricted instance.

```powershell
Set-Location D:\Desktop\Structor
npm.cmd run dev
```

In a second regular terminal, `npm.cmd run test:groq` verifies a real model response. The environment's network restriction cannot be removed by editing `.env` or changing an HTTP status code.

The application is a local demo. Public deployment needs authentication, deployment-specific origins, persistent project ownership and stronger abuse controls.




#   s t r u c t o r 
 
 #   s t r u c t o r 
 
 