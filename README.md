# GroundTruth

## Problem statement

Nirmaan Organization manages corporate social responsibility (CSR) partnerships, project activities, and progress through spreadsheets and email. Donor commitments, milestones, field evidence, and reporting deadlines are spread across files and conversations. Partnerships and Operations spend time reconciling updates, have difficulty seeing current progress, and must assemble donor reports manually.

## How GroundTruth solves it

GroundTruth brings funding and delivery into one locally hosted application. Partnerships records an indicative donor budget and preferences, then matches it to an eligible ready project or requests a need assessment. The donor reviews a proposal, and acceptance allocates the project against the available budget.

Operations assigns a lead to plan milestones and tasks. Field workers submit progress and photographic evidence for review. Approved submissions drive verified progress, while rule-based red, amber, and green health indicators explain risks and deadlines. Partnerships publishes report snapshots, and donors see their own verified projects, shared evidence, and reports.

Receiver organizations have their own dashboard for active and completed projects. They can review project scope, planned dates, verified milestones, recorded spending, and logged work time. Operations records actuals separately from donor commitments.

The demo uses synthetic users, organizations, projects, and evidence. Budgets and allocations are commitments, not payments or expenditure. Reports are demonstration progress summaries, not audited statutory CSR reports.

## Technology stack

| Technology | Purpose |
| --- | --- |
| Next.js App Router, React, TypeScript | Full-stack application, role portals, routes, and UI |
| Node.js and npm | Local runtime and dependency management |
| PostgreSQL and `pg` | Relational storage and parameterized queries |
| Better Auth | Local email/password authentication and sessions |
| Zod | Input validation |
| CSS and CSS Modules, Lucide React, Recharts | Responsive styling, icons, and charts |
| Sharp and private local filesystem | Image validation and evidence storage |
| Web manifest and service worker | App metadata and a public offline fallback |
| React, HTML, and print CSS | Report previews and browser Print / Save as PDF |
| Node test runner and tsx | Unit, database integration, and HTTP acceptance tests |

The prototype runs locally. The service worker caches public fallback content and icons. Evidence lives outside the public directory and is served through an authenticated route.

## Install and run on Windows

The steps below use PowerShell and a standard local PostgreSQL installation. Run commands from the project directory unless stated otherwise.

### 1. Install prerequisites

1. Install Node.js **20.9 or later**. The project has been run with Node.js 24. In a new PowerShell window, check `node --version` and `npm --version`.
2. Install PostgreSQL 17 or another compatible version using the [PostgreSQL Windows installer](https://www.postgresql.org/download/windows/). Set and retain the PostgreSQL administrator password. The examples use port `5432`.
3. Install Git if you plan to clone the repository, and check `git --version`.

The PostgreSQL server and `psql` command-line tool must be available. If `psql` is not on PATH, use its full path, for example `C:\Program Files\PostgreSQL\17\bin\psql.exe`.

### 2. Get the project and install packages

Download or clone the repository. Open PowerShell in its root folder, where `package.json` is located:

```powershell
cd <path-to-ImpactBridge>
npm ci
```

`npm ci` uses the versions recorded in `package-lock.json`.

### 3. Create a database and application role

Start the local PostgreSQL server. Connect as its administrator and enter the administrator password when prompted:

```powershell
psql -h 127.0.0.1 -p 5432 -U postgres -d postgres
```

At the `psql` prompt, create a dedicated login role, set its password interactively, and create its database:

```sql
CREATE ROLE impactbridge_app LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE;
\password impactbridge_app
CREATE DATABASE impactbridge OWNER impactbridge_app;
\q
```

Keep the role password for the next step. If either name already exists, inspect the existing object and use an appropriate dedicated role and database rather than overwriting it.

### 4. Configure the environment

```powershell
Copy-Item .env.example .env.local
notepad .env.local
```

Set these values in `.env.local`:

```dotenv
DATABASE_URL=postgresql://impactbridge_app:YOUR_DATABASE_PASSWORD@127.0.0.1:5432/impactbridge
BETTER_AUTH_SECRET=REPLACE_WITH_A_SECURE_RANDOM_SECRET
BETTER_AUTH_URL=http://localhost:3000
STORAGE_PROVIDER=local
LOCAL_EVIDENCE_DIR=./storage/evidence
```

Replace `YOUR_DATABASE_PASSWORD` with the role password. Percent-encode URL-reserved characters such as `@`, `:`, `/`, `?`, and `#` in the password portion of the URL. Keep the evidence directory outside `public`.

Generate a secure authentication secret and write it directly to `.env.local` in PowerShell:

```powershell
$impactSecret = [Convert]::ToBase64String([Security.Cryptography.RandomNumberGenerator]::GetBytes(32))
$impactEnvPath = Join-Path (Get-Location) '.env.local'
$impactEnv = [IO.File]::ReadAllText($impactEnvPath)
$impactEnv = $impactEnv -replace '(?m)^BETTER_AUTH_SECRET=.*$', "BETTER_AUTH_SECRET=$impactSecret"
[IO.File]::WriteAllText($impactEnvPath, $impactEnv)
Remove-Variable impactSecret, impactEnv
```

Keep the secret and database password private. The environment file and evidence uploads are excluded by `.gitignore`.

### 5. Initialize authentication, schema, and synthetic data

Run these commands in order:

```powershell
npm run auth:migrate
npm run db:migrate
npm run db:locations
npm run db:seed
```

The commands apply Better Auth and application migrations, import a geographic catalog, and seed synthetic demo data. The location import uses the [GeoNames downloads](https://download.geonames.org/export/dump/) once during setup. It loads the full India extract, worldwide populated places from cities500, and international administrative areas. Searches then run in local PostgreSQL. To add detailed regions for another country, run `npm run db:locations -- XX` with its two-letter country code. The search returns known places from the imported data. Geographic data is provided by [GeoNames](https://www.geonames.org/) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The seed is repeatable and does not reset existing workflow changes. Use a fresh dedicated database if you need the original demo state.

### 6. Start the application

```powershell
npm run dev -- --webpack
```

Open [http://localhost:3000](http://localhost:3000) and sign in with a demo account below. Keep the terminal open while using the app. Press `Ctrl+C` to stop it.

For a production-mode local run, stop the development server first:

```powershell
npm run build
npm start
```

On the machine where this project's portable PostgreSQL cluster was installed, `powershell -ExecutionPolicy Bypass -File scripts/start-db.ps1` starts that cluster after a reboot. A standard PostgreSQL installation is started through its own service or tools.

## Demo accounts

Public signup is disabled. Each email follows `<name>@impactbridge.local`, and its password follows `ImpactDemo-<name>-2026!`, with the same lowercase name in both. For example, `manager@impactbridge.local` uses `ImpactDemo-manager-2026!`.

| Account names | Role | Main responsibilities |
| --- | --- | --- |
| `manager` | Partnerships Manager | Manage donor accounts and ownership, monitor funding, and publish reports |
| `executive`, `executive2` | Partnerships Executive | Work with assigned donor accounts, requests, and proposals |
| `operations` | Operations Manager | Manage assessments, assignments, receiver organizations, and project delivery |
| `lead`, `lead2` | Team Lead | Plan milestones and tasks, assign supervised workers, and review submissions |
| `worker`, `worker2` | Field Worker | View assigned tasks, submit progress and photos, and see review history |
| `donor`, `donor2`, `donor3`, `donor4` | Donor | Review own proposals and see own verified projects, evidence, and published reports |
| `receiver`, `receiver2` | Receiver | View the Demo Community Clinic or Demo Learning Centre portfolio, respectively |

The synthetic seed includes 14 users, 2 receiver organizations, 2 delivery entries, 4 donors, 6 funding offers, 3 assessments, 18 projects, 8 proposals, 54 milestones, 108 tasks, 70 submissions, 25 demonstration evidence images, and 20 reports. It covers Education, Healthcare, Skill Development, Environment, and Rural Development.

In **Partnerships → Donor accounts**, a manager selects one Relationship owner per donor. Changing the owner transfers the donor's offers, projects, and reports to the selected executive. An executive can manage multiple donors.

## Try the workflow

1. Sign in as `executive`. In **Project matching**, select AMD’s Education offer and send the proposal for **Learning spaces initiative**. Sign in as `donor` and accept it from **Proposals**. The funding offer shows the allocated and remaining budget.
2. As `operations`, assign a lead to the active project. As that lead, create a milestone and assign a task to a supervised field worker.
3. As the assigned worker, submit progress. A 100% claim requires an image. As the lead, approve the submission or return it with a reason. Approved progress appears in the project views.
4. Open **Operations → Overview** for project health and the action queue. As `manager`, create or schedule a report, preview its draft, and publish it. The donor can view the published snapshot or print current verified project progress.
5. For the assessment route, record an offer for a site without a suitable ready project. Request an assessment from **Project matching**, assign it in **Operations → Assessments**, submit it as the assigned lead, and approve it as `operations`. The ready project can then be proposed to the donor.

Demo records persist as you use them, so a proposal already sent or accepted will no longer be available for the same step.

### Set up a receiver

If you are updating an existing installation, run `npm run db:migrate` from the project directory before opening the receiver pages. Run `npm run db:seed` if you also want the synthetic receiver demo accounts.

1. Sign in as `operations` and create the organization under **Receivers**.
2. Under **Projects**, open **Manage receiver and delivery** for the project and select the organization. Each project has one receiver. An existing assignment is locked once the project is active or completed.
3. For an active or completed project, record actual INR spent, work time in minutes, or both. Use a description appropriate for the receiver. To correct a record, void it with a reason and enter the correct values. The receiver sees totals based on current entries, and Operations keeps the voided entry and reason.
4. From the repository directory, a local administrator can provision an account with the following PowerShell commands. Use the exact organization name created in step 1 and an unused email. Repeat for each representative who needs access.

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

5. Sign in as the receiver and open **Projects** to view the organization’s project details, milestones, and dated spending and work log. Planned dates follow the project schedule. Logged time is the sum of recorded work, and spending is the sum of recorded INR entries.

## Tests and project layout

```powershell
npm run typecheck
npm run lint
npm test
npm run test:integration
npm run build
npm run test:acceptance
```

Integration tests use local PostgreSQL. The acceptance test requires a successful production build, local PostgreSQL, and a free port 3212. It creates a disposable database schema and temporary evidence directory, then removes them afterward. The [implementation and verification checklist](docs/IMPLEMENTATION_PLAN.md) records completed checks and outstanding visual, print, PWA installation, and physical-device checks.

| Path | Contents |
| --- | --- |
| `src/app/` | Portal pages, auth routes, workflow endpoints, and report views |
| `src/components/` | Layout, forms, charts, and report components |
| `src/lib/` and `src/services/` | Authentication, database, storage, funding, progress, and reporting logic |
| `db/migrations/` | Application schema and database views |
| `scripts/` | Migration, synthetic seed, and integration/acceptance scripts |
| `tests/` | Unit tests |
| `storage/evidence/` | Private local evidence files, excluded from version control |
| `docs/` | Implementation requirements and verification status |
