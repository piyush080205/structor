# Structor

**A clearer start to building.**

Structor is a local web application for exploring building concepts in Siliguri. It connects editable floor plans, 3D previews, engineering worksheets, service routes, costs and document preparation through one versioned project model.

The public homepage includes an interactive product tour and sample designs. The signed-in workspace stores projects and revision history in PostgreSQL through Supabase.

## What you can do

- Explore parameterized layouts for houses, apartments, offices, shops and restaurants on supported rectangular plots, with up to three total floors.
- Work with independent floors, rooms, walls, doors and windows in a 2D plan, 3D cutaway, finished exterior or furnished interior view.
- Inspect modelled circulation, stair alignment and room window coverage. Preview access and window improvements before accepting them.
- Describe a change in plain language or use structured controls. Review the proposed geometry, quantities and affected systems before saving a new revision.
- Prepare area-based estimates and measured item-wise bills, with supplied rates, additional measurements and visible unpriced items.
- Enter structural and MEP inputs for frame, member, foundation and route-sizing calculations. Keep calculation results tied to their source revision.
- Track planning facts, document references and professional-review evidence through the Siliguri rulebook and submission checklist.
- Export floor drawings and estimates as PDF, PNG, DXF, Excel or JSON, with additional submission-preparation packages.

These are concept and professional-review tools. Outputs do not establish code compliance, structural safety, construction readiness or authority approval. Engineering inputs, site facts and applicable requirements need verification by the responsible professionals.

## Export a complete A3 drawing set

Open a saved design in **My plan** and select **Generate All Drawings (PDF)** for one A3 landscape page per drawing or schedule. Under **More exports**, choose **Individual A3 sheets (ZIP)** for separate, numbered PDFs or **Floor plans (PDF)** for the original plan export. Print at 100% to preserve marked scales.

The A3 issue set starts with a numbered register. Each detailed plan uses millimetre dimension chains, room sizes in metres, proposed door swings, window symbols and opening marks that correspond to the schedule and DXF. The set includes a roof outline and two referenced cuts. Longer schedules and multiple storeys add pages automatically. Saved service layouts produce coordinated and discipline sheets. Current structural calculations add footing and reinforcement studies.

Paper dimensions are 420 × 297 mm. Vector PDF output preserves selectable text for supported fonts. Sheets with unsupported characters use a browser-rendered image to preserve the original script. Wall thickness uses the submission control or an illustrative 150 mm default. Verify handing, drainage, survey data, member sizes, section levels and professional sign-off independently.

The frame sheet uses the current saved grid when available. Otherwise it shows an automatic concept using 300 mm square trial columns, or explains why no grid could be generated. Stale calculations are excluded. Check placement conflicts, engineering assumptions and site information before professional review.

## Run locally

### Requirements

- Node.js 24 and npm.
- A PostgreSQL connection for the workspace; the current setup uses a Supabase session-pooler connection.
- A Groq API key for AI suggestions and rulebook questions. The homepage and non-AI tools do not require that key.

From the repository root, run the following in PowerShell:

```powershell
npm.cmd install
if (!(Test-Path .env)) { Copy-Item .env.example .env }
```

Edit `.env` using the settings below, then start the app:

```powershell
npm.cmd run dev
```

| Service | Local address |
| --- | --- |
| Homepage and product tour | http://127.0.0.1:5173/ |
| Project workspace | http://127.0.0.1:5173/#/workspace |
| API health | http://127.0.0.1:3001/api/health |

The development command starts Vite and the API together. The API watches its source files. Press **Ctrl+C** to stop both processes. Restart after changing environment variables.

On macOS or Linux, use `npm` instead of `npm.cmd` and copy `.env.example` with your shell's file-copy command. Preserve any existing `.env`.

### Environment variables

Use [.env.example](.env.example) as the template. Keep real credentials in your local `.env`, which is ignored by Git.

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | Server-only PostgreSQL connection URI. For Supabase, use the session-pooler URI and URL-encode special characters in its password. |
| `OWNER_PASSWORD` | Separate workspace sign-in password. First-owner creation requires at least 16 characters. |
| `GROQ_API_KEY` | Server-only key for AI requests. |
| `GROQ_MODEL` | Model identifier; defaults to `openai/gpt-oss-120b`. |
| `API_PORT` | API port; defaults to `3001`. |
| `VITE_API_BASE_URL` | Browser-visible API address; use `http://127.0.0.1:3001` locally. |

Never put passwords, database credentials or API keys in a `VITE_` variable. No Supabase service-role key is required.

The API applies database migrations and creates the first owner on startup. Its database role needs permission to create or update the private `structor` schema. You can check connectivity or apply migrations separately:

```powershell
npm.cmd run db:check
npm.cmd run db:migrate
```

See [SUPABASE.md](SUPABASE.md) for storage, ownership and revision details.

### Sign-in and password changes

Sign in with the password stored for the workspace owner. `OWNER_PASSWORD` initializes the first owner; changing it in `.env` later does **not** update an existing account. Pulling the repository also does not sync local credentials between computers.

To compare the configured password with the stored owner without displaying credentials or changing data:

```powershell
node --env-file-if-exists=.env scripts/reset-owner-password.ts
```

To intentionally reset the existing owner, set a new `OWNER_PASSWORD` of at least 16 characters in `.env`, then run:

```powershell
node --env-file-if-exists=.env scripts/reset-owner-password.ts --apply
```

The reset preserves owner identity, projects and history, and signs out existing sessions on every device using that database.

## Project workflow

1. Open the workspace and sign in. Create a project from a brief, import a JSON backup, or use **Import saved browser project** to bring in a legacy IndexedDB project.
2. Choose a design and floor. Select elements in the plan or 3D view; use Shift-click for multiple selection.
3. Prepare a change through the inspector, brief editor or assistant. Review the before/after drawing, quantities, checks and affected systems.
4. Accept the proposal to save a new revision, or reject it to keep the accepted design. Restoring history also creates a new revision.
5. Continue through **My plan**, **Item-wise costs**, **Engineer checks** and **Approval documents**, then export the material needed for review.

The accepted database revision is the source of truth. A connection failure does not switch project saving to browser-only storage. Relevant drawing or input changes can mark calculation results, measurements and evidence as needing reassessment.

Attachments are stored locally under `data/assets`, with ownership and metadata in the database. Back up that directory alongside the database when preserving attachments.

### AI-assisted changes

The server sends bounded project context and the requested change to Groq. Supported operations are validated against the current revision, geometry, locks and preserved conditions. Ambiguous requests can ask for clarification; unsupported or infeasible changes leave the accepted model intact.

AI output becomes a proposal for review. It cannot assign engineering approval or authority acceptance. Generation starts from parameterized layout families; free text does not provide unrestricted building synthesis.

## Development and verification

The frontend uses React, TypeScript and Vite. The Node.js API uses `pg` for PostgreSQL and Zod for validation. Rendering combines SVG, WebGL and Three.js; exports use `pdf-lib` and `fflate`.

Homepage and workspace code load by route. The finished renderer and PDF library load on demand. The product tour reuses its plan between animation frames, and the finished-building preview shares its computed geometry.

### Core checks

```powershell
npm.cmd test
npm.cmd run build
npm.cmd run test:home
npm.cmd run test:workspace
npm.cmd run test:panels
```

The default test suite covers geometry, circulation, revisions, validation, calculations and exports. Database integration and live-provider checks are separate. The static UI checks render real components but do not exercise browser interactions.

### Browser checks

Browser checks use an isolated Chrome profile. Set `CHROME_BINARY` if the script cannot find your installation. For example, in PowerShell:

```powershell
$env:CHROME_BINARY = 'C:\Program Files\Google\Chrome\Application\chrome.exe'
npm.cmd run test:home:browser
npm.cmd run test:demo:browser
npm.cmd run test:finished:browser
npm.cmd run test:exports
npm.cmd run test:delivery:browser
```

The production route check requires a current build:

```powershell
npm.cmd run build
npm.cmd run test:routes:browser
```

It verifies that direct workspace visits skip homepage assets and that section links work across lazy-loaded navigation.

### Connected checks

```powershell
npm.cmd run test:database
npm.cmd run test:project-intent
npm.cmd run test:siliguri:ai
```

The database check creates and removes an isolated fixture in the configured database. The AI smoke checks send synthetic project data to the configured provider and require network access and a valid key.

### Preview a production build

```powershell
npm.cmd run build
npm.cmd run preview
```

The frontend preview runs at http://127.0.0.1:4173/. Run `npm.cmd run dev:api` separately if you need the workspace API. Previewing the build does not deploy the application.

## Repository guide

| Location | Contents |
| --- | --- |
| `src/Root.tsx`, `src/HomePage.tsx` | Hash routing, homepage and sample previews. |
| `src/workspace/` | Persistent workspace, plan editor, inspectors and delivery panels. |
| `src/buildingModel.ts`, `src/projectEdits.ts` | Versioned building model and project edits. |
| `src/engineering/` | Structural and service calculation modules and input schemas. |
| `src/exports/` | Drawing sheets, estimates and downloadable formats. |
| `server/` | API, owner sessions, persistence, proposal processing and AI integration. |
| `server/migrations/` | Database schema migrations. |
| `scripts/`, `tests/` | Development tools, smoke checks and automated tests. |
| `references/designs/` | Design library, generated examples and research notes. |
| `public/` | Static assets, including the Structor logo. |

## Feature documentation

- [Storage, sessions and revisions](SUPABASE.md)
- [Building programs and layout logic](TYPOLOGY-DESIGNS.md)
- [Room window placement and repair](WINDOW-LOGIC.md)
- [Finished exterior preview](FINISHED-BUILDING.md)
- [MEP coordination](MEP-COORDINATION.md)
- [Measured costs and professional workflow](PROFESSIONAL-WORKFLOW.md)
- [Engineering, interiors and submission preparation](ENGINEERING-INTERIORS-SUBMISSION.md)
- [Siliguri rulebook scope and evidence](SILIGURI-RULEBOOK.md)

## Troubleshooting

| Symptom | Check |
| --- | --- |
| Homepage works, but the workspace cannot connect | Check `/api/health`, API startup output and `DATABASE_URL`; restart after correcting settings. |
| A password works on one computer but fails on another | Confirm both APIs point to the intended database. Local `.env` files are independent; use the password check above before resetting anything. |
| AI requests fail | Check the API key, model access, provider quota and outbound connectivity from the API process. |
| Connection errors after switching between `localhost` and `127.0.0.1` | Use the documented `127.0.0.1` URLs consistently and sign in again. |
| A browser check cannot start | Set `CHROME_BINARY` to an installed Chrome executable. |
| Port 5173 or 4173 is already occupied | Stop the earlier development or preview process; these ports are configured to fail rather than silently change. |

The app currently runs on loopback addresses with a single-owner session model and local attachment storage. Public hosting requires deployment-specific origins, HTTPS, operational backups and a review of authentication and abuse controls.
