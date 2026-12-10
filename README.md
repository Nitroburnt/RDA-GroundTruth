# Ground Truth

Ground Truth is a locally hosted CSR workspace that connects donor funding offers, project delivery, verified field progress, and donor reporting.

## README overview

Start with [Project introduction](#project-introduction) for the purpose and scope. Use [Installation and setup](#installation-and-setup) to run the demo and the [User guide](#user-guide) to try the workflows by role. The architecture, directory map, and verification sections explain how the application is built and how to check it after changes.

## Table of contents

1. [Project introduction](#project-introduction)
2. [Key features](#key-features)
3. [System architecture](#system-architecture)
4. [Technical stack](#technical-stack)
5. [Directory structure](#directory-structure)
6. [Dashboards and reports](#dashboards-and-reports)
7. [Installation and setup](#installation-and-setup)
8. [User guide](#user-guide)
9. [Progressive Web App and mobile experience](#progressive-web-app-and-mobile-experience)
10. [Troubleshooting](#troubleshooting)
11. [Data and privacy](#data-and-privacy)
12. [Testing and verification](#testing-and-verification)
13. [Proposed future enhancements](#proposed-future-enhancements)

## Project introduction

Nirmaan Organization's CSR workflow spans donor commitments, site assessments, project plans, field evidence, and reporting deadlines. When those records live in separate spreadsheets and email threads, Partnerships and Operations have to reconcile updates before they can answer questions about funding, progress, or delays.

Ground Truth brings those steps into one local application. A donor's offer can fund a ready project or lead to a needs assessment. Once a project is active, approved field submissions determine verified progress. Partnerships publishes a point-in-time report, and the donor can also open a live progress summary. Receiver organizations use a separate portal to follow delivery and view actual spending and logged work time.

The demo uses synthetic users, organizations, projects, and evidence. The supplied workbook informs the workflow structure. The application records indicative commitments and operational actuals. Its reports are demonstration progress summaries.

## Key features

| Feature | What it does |
| --- | --- |
| Donor accounts and ownership | A Partnerships Manager assigns one executive per donor. An executive can manage several donors. The donor's offers, proposals, projects, and reports follow the account assignment. |
| Funding offers and matching | Records indicative INR budgets, sector preferences, and a place selected from the local catalog. Matches open offers to ready, unfunded projects by sector, location, and available budget. |
| Needs assessments and costs | Routes assessments through Operations and an assigned Team Lead. Operations can quote assessment expenses and the donor can allocate the quoted amount separately from project funding. |
| Proposals and activation | Donors accept or decline their proposals. Acceptance checks the remaining budget in a transaction, allocates the project to that donor, and activates it. Closing an offer withdraws pending proposals and preserves existing allocations. |
| Project planning and lead assignment | Operations registers draft or ready projects and assigns a lead to an active project. The first lead assignment on an assessment or project is saved and displayed by name. Operations and authorized Team Leads plan weighted milestones and assign tasks. |
| Field progress and evidence | Workers submit claimed completion, notes, blockers, and photos. An authorized reviewer approves or returns each submission. Approved updates drive project progress and reporting. |
| Receiver delivery records | Organization-scoped project views show verified milestones, planned dates, and dated logs of actual INR spent and work time. Operations can void incorrect entries with a reason. |
| Reporting and mobile access | Staff can schedule reports, preview drafts, and publish immutable snapshots. Donors can print published reports or current verified progress. The browser app includes a responsive layout, an installable manifest, and a public offline fallback. |

## System architecture

```mermaid
flowchart TD
    Browser["Desktop or mobile browser<br/>Role dashboards, forms, and print views"]
    Worker["Service worker<br/>Public offline page and app icons"]
    App["Local Next.js App Router<br/>Server-rendered pages and HTTP route handlers"]
    Auth["Better Auth and active role profiles<br/>Session and record authorization"]
    Workflows["Server workflows<br/>Funding, assessments, delivery, review, and reporting"]
    Database[("Local PostgreSQL<br/>Accounts, projects, approvals, audit events, and report snapshots")]
    Evidence[("Private local filesystem<br/>Evidence image files")]

    Browser -->|"Sign-in, page requests, and form submissions"| App
    Browser --> Worker
    App --> Auth
    Auth --> Database
    App --> Workflows
    Workflows -->|"Parameterized SQL and state transitions"| Database
    Workflows -->|"Validate and store photo uploads"| Evidence
    App -->|"Authorized evidence reads"| Evidence
```

Ground Truth runs as a single Next.js application. Role-specific pages check the current session and enforce record access on the server. Workflow requests go through HTTP route handlers and use PostgreSQL transactions for changes such as project activation, evidence review, and report publication. PostgreSQL stores evidence metadata and access flags. The original image files live outside the public directory and are served through an authenticated route.

The diagram renders in GitHub's Markdown view. [GitHub Mermaid documentation](https://docs.github.com/en/get-started/writing-on-github/working-with-advanced-formatting/creating-diagrams)

## Technical stack

Versions shown for the core packages come from this checkout's dependency lockfile. Use `npm ci` to install the locked versions.

| Technology | Purpose |
| --- | --- |
| Node.js and npm | Local runtime, dependency installation, and scripts. This workspace has been verified with Node.js 24. |
| Next.js 16.5.1, React 19.3.1, TypeScript 6.0.3 | App Router pages, server and client components, HTTP endpoints, and shared application types |
| PostgreSQL and `pg` | Relational records, views for verified progress, and parameterized SQL |
| Better Auth 1.7.30 | Local email/password authentication and sessions |
| Zod | Validation of workflow inputs and route parameters |
| CSS, CSS Modules, Lucide React, and Recharts | Responsive portal layout, icons, charts, and print styles |
| Sharp and the local filesystem | Image decoding and private evidence storage |
| GeoNames and `fflate` | Download and unpack the initial geographic catalog for local search |
| Web App Manifest and service worker | Home-screen app metadata and a public offline fallback |
| ESLint, Node.js test runner, and `tsx` | Static checks, unit tests, and integration and HTTP acceptance tests |

## Directory structure

```text
.
├── src/
│   ├── app/                 App Router pages, workflow actions, and API routes
│   │   ├── (protected)/     Donor, Partnerships, Operations, and Receiver portals
│   │   ├── api/             Authentication, evidence, locations, and workflow handlers
│   │   ├── reports/         Published reports and draft previews
│   │   └── summary/         Live donor progress summaries
│   ├── components/          Layout, forms, charts, and printable report components
│   ├── lib/                 Session, database, validation, and storage helpers
│   └── services/            Funding, project health, progress, receiving, and reporting
├── db/migrations/           PostgreSQL schema, views, and workflow migrations
├── scripts/                Setup, migrations, geographic import, seed, and workflow tests
├── public/                 App icons and service worker
├── storage/evidence/       Default private local photo directory
├── tests/                  Unit tests
├── docs/                   Implementation scope and verification status
├── .env.example            Environment variable template
└── package.json            Dependencies and runnable commands
```

See the [implementation specification](docs/IMPLEMENTATION_SPEC.md) for workflow rules and the [implementation and verification checklist](docs/IMPLEMENTATION_PLAN.md) for recorded checks.

## Dashboards and reports

### Role dashboards

| Portal | Views and dashboards |
| --- | --- |
| **Partnerships** | Budget utilization, projects by sector, proposal pipeline, and verified completion. Managers also see report deadlines and the Partnerships team view. Both roles have funding offers, matching, proposals, and reports within their access scope. |
| **Operations Manager** | Project pipeline, verified progress bars, portfolio health and action queue, assessment queue, receiver management, field review queue, and workload. |
| **Team Lead** | Assigned projects and assessments, verified progress, review queue, and workload for the team they supervise. |
| **Field Worker** | Assigned tasks, completion overview, update forms, and submission history with reviewer feedback. |
| **Donor** | Own funding offers, received proposals, funded projects, live progress summaries, and the published report library. |
| **Receiver** | Organization-scoped project counts, active and completed project details, verified milestones, and totals for dated spending and work entries. |

### How to read progress and health

- **Verified progress** uses the latest approved submission for each task. A milestone averages its tasks. Project progress uses the milestone weights. A pending or returned update remains visible in submission history.
- **Red** means unfinished work has a blocker or is overdue. **Amber** means unfinished work is due within seven days or a review has been pending for more than 48 hours. **Green** means the rules detected no risk. The dashboard also identifies projects with no execution plan and formally completed projects.
- **Portfolio health** gives the reason and suggested action. The **Project pipeline** on Operations shows lifecycle stages, such as Draft and Ready for funding, independently of those health flags. Deadline calculations use the Asia/Kolkata business date.

### Report views

| View | Who can use it | What it shows |
| --- | --- | --- |
| Scheduled report | Partnerships Manager or assigned Executive | A monthly, quarterly, or annual reporting period and due date for a funded project. The team can prepare a draft when ready. |
| Draft preview | Authorized Partnerships staff | A preview with project scope, allocation, verified milestone progress, and eligible evidence. |
| Published progress report | The assigned donor and authorized Partnerships staff | A snapshot of approved progress through the reporting period end, eligible donor-visible evidence in the reporting period, and any published explanation. It stays fixed after publication. |
| Current verified progress | The assigned donor | A live view of the funded project's current verified milestones and donor-visible evidence. |

Use **Print or save as PDF** on a published report or live summary, then select a printer or **Save as PDF** in the browser. Previously published reports retain the donor name and project details captured at publication.

## Installation and setup

The commands below use PowerShell on Windows. Run them from the repository root.

### 1. Install prerequisites and dependencies

- Install **Node.js 24** for the verified runtime. The installed Next.js package declares Node.js **20.9 or later** as its minimum. Check your installation with `node --version` and `npm --version`.
- Install and start a local PostgreSQL server with the `psql` client. The examples use PostgreSQL 17 and port `5432`. If `psql` is missing from your path, use its full path, for example `C:\Program Files\PostgreSQL\17\bin\psql.exe`. [PostgreSQL Windows installer](https://www.postgresql.org/download/windows/)
- Use Git to clone the repository, or open an existing checkout.

```powershell
git clone https://github.com/Nitroburnt/RDA-ImpactBridge.git
Set-Location RDA-ImpactBridge
npm ci
```

If you already have a checkout, open it and run only `npm ci` from the folder containing `package.json`.

### 2. Create the local database

Connect to PostgreSQL as its administrator. Enter the administrator password when prompted.

```powershell
psql -h 127.0.0.1 -p 5432 -U postgres -d postgres
```

At the `psql` prompt, create a dedicated login role and database. The `\password` command prompts for the application role's password.

```sql
CREATE ROLE impactbridge_app LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE;
\password impactbridge_app
CREATE DATABASE impactbridge OWNER impactbridge_app;
\q
```

For an existing installation, reuse the application's dedicated role and database. The role and database names above are examples.

### 3. Configure the environment

```powershell
if (!(Test-Path .env.local)) { Copy-Item .env.example .env.local }
notepad .env.local
```

| Variable | Local example or purpose |
| --- | --- |
| `DATABASE_URL` | `postgresql://impactbridge_app:YOUR_DATABASE_PASSWORD@127.0.0.1:5432/impactbridge` |
| `BETTER_AUTH_SECRET` | A unique random secret for this installation |
| `BETTER_AUTH_URL` | `http://localhost:3000`. Use the exact scheme, host, and port that users open in the browser. |
| `GROUNDTRUTH_DEMO_PASSWORD` | The password entered for newly seeded demo accounts. Use 8 to 128 characters. |
| `STORAGE_PROVIDER` | Leave at the template value of `local`. |
| `LOCAL_EVIDENCE_DIR` | `./storage/evidence` by default. Choose a writable path outside `public/`. |

Percent-encode reserved URL characters in the database password portion of `DATABASE_URL`. Generate a random authentication secret with the PowerShell command below and paste its output into the local file. Keep `.env.local` private.

```powershell
[Convert]::ToBase64String([Security.Cryptography.RandomNumberGenerator]::GetBytes(32))
```

### 4. Apply migrations and load synthetic data

```powershell
npm run auth:migrate
npm run db:migrate
npm run db:locations
npm run db:seed
```

The first two commands create the Better Auth and application schemas. The geographic import downloads the India extract, populated places from the worldwide `cities500` catalog, and international administrative areas. It requires network access at import time. Place searches run against the local database afterward. Use `npm run db:locations -- XX` with a supported two-letter country code to supplement the catalog. [GeoNames downloads](https://download.geonames.org/export/dump/), [GeoNames data license](https://creativecommons.org/licenses/by/4.0/)

The seed is repeatable and preserves workflow changes already in the database. A fresh seed includes 14 users, 4 donors, 2 receiver organizations, 18 projects, 6 funding offers, 3 needs assessments, 20 reports, and synthetic tasks, submissions, and images. To apply a new configured demo password to the existing local demo accounts, use `npm run db:seed -- --rotate-passwords`.

### 5. Start the app

```powershell
npm run dev -- --webpack
```

Open [http://localhost:3000](http://localhost:3000). Leave the terminal running while using the application. Press **Ctrl+C** to stop it.

For a production-mode local run, stop the development server and run:

```powershell
npm run build
npm start
```

For an existing checkout, pull or copy the updated files, run `npm ci` if dependencies changed, apply `npm run auth:migrate` and `npm run db:migrate`, then restart the app. Run the seed if the update calls for updated demo fixtures.

## User guide

### Sign in to a demo account

Demo logins use the pattern `<account>@groundtruth.local` and the password configured when the demo accounts were seeded or rotated. For example, the Partnerships Manager signs in as `manager@groundtruth.local`. The application redirects each account to its role portal.

| Account name | Role and starting page |
| --- | --- |
| `manager` | Partnerships Manager at `/partnerships` |
| `executive`, `executive2` | Executive 1 and Executive 2 at `/partnerships` |
| `operations` | Operations Manager at `/operations` |
| `lead`, `lead2` | Team Lead 1 and Team Lead 2 at `/operations` |
| `worker`, `worker2` | Field Workers at `/operations` |
| `donor`, `donor2`, `donor3`, `donor4` | AMD, Lloyds, DELL, and Oracle representatives at `/donor`, respectively |
| `receiver`, `receiver2` | Demo Community Clinic and Demo Learning Centre representatives at `/receiver`, respectively |

### Match and fund a project

1. **Donor or Partnerships:** Open **Funding offers** and record an indicative budget, preferred sector, and location. Choose a location from the suggestions. Partnerships users also select the donor account.
2. **Partnerships:** In **Project matching**, select an open offer and use **Find eligible projects**. For a fresh demo, try AMD's Education offer and the **Learning spaces initiative** project. Use **Send proposal** on an eligible project.
3. **Donor:** Open **Proposals**, review the proposal marked **Received**, and select **Accept** or **Decline**. After acceptance, the project appears in **Projects** and the offer displays the updated allocation and remaining budget.
4. **Operations:** Use **Projects → Register a project** to add inventory. Choose **Draft** while preparing it or **Ready for funding** once its scope and estimated cost are available for matching.

Demo records persist. If the example proposal has already been sent or accepted, use a different eligible offer and project or a fresh demo database.

### Run a needs assessment

1. **Donor:** On an open offer, open **Request a needs assessment** and enter a brief. Partnerships can also request an assessment from **Project matching**.
2. **Operations:** In **Assessments**, use **Request assessment cost** to record the expense amount and breakdown. Assign a Team Lead using **Assign assessment**.
3. **Donor:** In **Funding offers**, review the quote and select **Allocate assessment cost**. This records the assessment allocation separately from the project offer amount.
4. **Team Lead:** Submit the site details, proposed scope, dates, estimated project cost, and beneficiary target. Operations can return it with a reason. The same lead can revise and resubmit.
5. **Operations:** Select **Approve into ready project** once the assessment is ready. Partnerships can propose the resulting project to the assessment's donor.
6. **Donor or authorized Partnerships staff:** Use **Close offer** when appropriate. An offer with assessments requires all quoted assessment costs to be allocated and an explicit confirmation. An offer without assessments can be closed directly.

### Plan delivery and verify progress

1. **Operations:** Open the active project and select **Assign lead**. The project displays the saved lead after assignment.
2. **Operations or Team Lead:** Add weighted milestones with due dates and create tasks with an expected result. Assign each task to an eligible field worker.
3. **Field Worker:** In **My tasks**, open **Update progress**. Enter a claimed percentage, notes, and any blocker details. Add evidence via **Choose files** or **Take photo**, then **Submit for review**. A 100% claim requires a photo. The form accepts up to three JPEG, PNG, or WebP images, 5 MB each.
4. **Reviewer:** Open **Review queue** and approve the update or return it with a reason. Choose whether approved evidence can be shown to the donor. The worker sees the decision in **Submission history**.
5. **Operations:** When all milestones are fully verified, use **Complete project**. See the overview's health section and action queue for blockers, overdue work, and aging reviews.

### Publish a donor report

1. **Partnerships:** Open **Reports**. Choose the funded project, report type, period, and due date. Select **Schedule report** or **Create draft**.
2. **Partnerships:** Prepare and preview the draft. A Partnerships Manager can add an explanation for the donor and publish it.
3. **Donor:** Use **Reports → View printable report** to open the published snapshot. Use **Projects → Print current progress** for the latest verified view.

### Set up a receiver and log delivery

1. **Operations:** Create the organization under **Receivers**.
2. In **Projects**, open **Manage receiver and delivery** and assign the organization. A project can have one receiver. An existing assignment on an active or completed project is locked.
3. For an active or completed project, record a dated INR amount, work time in minutes, or both. If an entry is incorrect, void it with a reason and add a corrected entry. Totals use current entries.
4. A local administrator can provision a representative with the organization's exact name and an unused email:

```powershell
$receiverPassword = Read-Host 'Temporary receiver password (12–128 characters)' -AsSecureString
$env:IMPACTBRIDGE_RECEIVER_PASSWORD = [System.Net.NetworkCredential]::new('', $receiverPassword).Password
try {
    npm run receiver:account -- 'Example Institution' 'representative@example.invalid' 'Example Representative'
} finally {
    Remove-Item Env:IMPACTBRIDGE_RECEIVER_PASSWORD
    Remove-Variable receiverPassword
}
```

5. **Receiver:** Sign in and open **Projects** to see the organization's active and completed projects. Open a project to view scope, planned dates, verified milestones, and the dated delivery log.

## Progressive Web App and mobile experience

Ground Truth is a responsive browser app. Its [web manifest](src/app/manifest.ts) supplies the **GroundTruth** app name, 192 px and 512 px icons, and a standalone display mode. When installed in a supporting browser, it appears on the home screen and opens in an app-style window. On narrow screens, field workers have bottom navigation for **Home**, **Tasks**, **Updates**, and **Profile**.

### Open or install on a phone

1. Use a local HTTPS address that the phone can reach and trusts. Set `BETTER_AUTH_URL` to that same HTTPS origin before starting the server. A phone's `localhost` refers to the phone. Ordinary HTTP on the computer's LAN address is unsuitable for testing browser installation and the in-app camera. [MDN PWA installability guidance](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Making_PWAs_installable)
2. **Android Chrome:** Open Ground Truth and use Chrome's menu to choose **Install and create shortcut → Install** when offered. Menu labels can vary by Chrome version. [Chrome Help](https://support.google.com/chrome/answer/9658361?co=GENIE.Platform%3DAndroid&hl=en)
3. **iPhone Safari:** Open the Share menu, choose **Add to Home Screen**, enable **Open as Web App** if offered, and tap **Add**. [Apple Support](https://support.apple.com/guide/iphone/bookmark-a-website-iph42ab2f3a7/ios)
4. Open the new icon and sign in. The site remains usable in a supported browser without installing it.

### Photos and offline behavior

- **Choose files** opens the file picker. **Take photo** requests access to the camera and offers an in-app preview when available. On platforms without the in-app camera API, the app asks the platform's file input for camera capture.
- The [service worker](public/sw.js) stores the public offline page and icons. It tries the network for page navigation and shows the offline screen when the server cannot be reached. Field workers submit updates while connected to the server.
- Private dashboards, report data, and evidence are outside the service worker's cache list. Phone installation and physical camera behavior remain open verification items.

## Troubleshooting

| Symptom | What to check |
| --- | --- |
| PostgreSQL connection refused at `127.0.0.1:5432` | Start PostgreSQL, then check the host and port in `DATABASE_URL`. For the existing portable Windows installation only, use `powershell -ExecutionPolicy Bypass -File scripts/start-db.ps1`. That script expects the cluster under `%LOCALAPPDATA%\ImpactBridge`. |
| Sign-in fails or a page reports a missing table or column | Run `npm run auth:migrate` and `npm run db:migrate` against the database used by the app. Run `npm run db:seed` if the demo accounts are missing. |
| A demo email or password is rejected | Use the `@groundtruth.local` domain and the password set at the most recent seed or explicit rotation. To apply the current value of `GROUNDTRUTH_DEMO_PASSWORD` to existing demo accounts, run `npm run db:seed -- --rotate-passwords`. |
| Sign-in or a workflow form fails when using a different address | Compare the exact origin in the browser with `BETTER_AUTH_URL`, including scheme and port. Restart the app after changing the environment. |
| No location suggestions appear | Run `npm run db:locations` after applying the schema. Check any GeoNames download error, then retry the import. |
| No eligible project appears for an offer | Check the offer is open and has sufficient remaining budget. Verify the project is ready, unfunded, and eligible for the requested sector and location. A project with a pending proposal for the same offer is excluded from that offer's candidate list. |
| An offer with an assessment cannot close | Check that Operations quoted the cost for each assessment and that the donor allocated each quoted cost. Use the confirmation dialog once those allocations are recorded. |
| A worker cannot submit a photo | Use a supported image format and verify the three-file and 5 MB per-file limits. If camera access is blocked, use **Choose files** or check browser permissions. Confirm that the evidence folder is writable. |
| A report or evidence link returns 404 | Verify the signed-in account has access to the project and that the content is available to its role. For example, donors see published reports and approved evidence marked donor-visible for their own projects. |
| The install option is missing on a phone | Check the trusted HTTPS origin, browser support, and whether `/manifest.webmanifest` and the icon URLs load from that origin. |
| An installed app only shows the offline page | Confirm the local application server is running and reachable from that device. Reconnect and reopen the app. |

## Data and privacy

- Use synthetic records for the demonstration. The workbook's personal and donor records are outside the import scope. GeoNames provides place data only.
- Donor budget offers, project allocations, and assessment allocations are tracked commitments. Receiver delivery entries record actual spending and work time separately.
- Direct URLs are subject to server-side role and record authorization. Evidence stays outside `public/` and the evidence route uses `Cache-Control: private, no-store`.
- Keep credentials, photos, and generated build output outside version control. For a local backup, preserve the PostgreSQL database and its corresponding private evidence directory together.

## Testing and verification

```powershell
npm run typecheck
npm run lint
npm test
npm run test:integration
npm run build
npm run test:acceptance
```

| Check | What it exercises |
| --- | --- |
| TypeScript and ESLint | Static types and lint rules |
| Unit tests | Progress and health rules, location search normalization, image validation, and service-worker cache behavior |
| PostgreSQL integration tests | Donor isolation, competing proposal acceptance, budget limits, review rules, evidence requirements, and snapshot immutability |
| HTTP acceptance tests | Sign-in and role guards, synthetic seeding, funding and assessment workflows, private evidence, receiver accounting, report publication, and application restart persistence |

Integration tests use the local demo database and accounts. The HTTP acceptance suite requires a production build, a free port `3212`, and a PostgreSQL role that can create a schema in the configured database. The suite uses a disposable schema and temporary evidence directory and cleans both up. See the [implementation and verification checklist](docs/IMPLEMENTATION_PLAN.md) for recorded results and outstanding browser, print, and mobile checks.

## Proposed future enhancements

| Proposal | Potential benefit |
| --- | --- |
| Due-date reminders inside the portal | Surface approaching milestones, aging field reviews, and reporting deadlines to the responsible role. |
| Reporting comparisons and exports | Compare verified progress across reporting periods and export scoped portfolio summaries for internal use. |
| Local administration for account and assignment changes | Give authorized staff an audited way to provision accounts, deactivate users, and handle exceptional lead transfers. |
| Stronger field-work recovery | Explore private local drafts and explicit recovery after a lost connection. Keep evidence out of shared caches and define how retries and stale records are handled before enabling syncing. |
| Backup and restore tooling | Package a matching PostgreSQL backup and private evidence directory and verify that a restored sample can open its reports and images. |
| Mobile and accessibility test coverage | Add checks for keyboard interaction, narrow screens, installation, camera permissions, and print layouts across representative devices. |
