# ImpactBridge

ImpactBridge is a local CSR project activity and progress tracker. It connects indicative donor budgets, reviewed delivery evidence, and published progress reports. All demo records and evidence images are synthetic.

## Run the demo

PostgreSQL 17.12 is installed on this machine under `%LOCALAPPDATA%\ImpactBridge`. It listens on `127.0.0.1:5432` and uses the dedicated non-superuser role `impactbridge_app`. The ignored `.env.local` contains the application connection string and Better Auth secret.

```powershell
powershell -ExecutionPolicy Bypass -File scripts/start-db.ps1
npm run dev -- --webpack
```

Open [ImpactBridge](http://localhost:3000). For the production build, run `npm run build` followed by `npm start` with port 3000 free.

For a fresh Windows setup, install [PostgreSQL for Windows](https://www.postgresql.org/download/windows/) and Node.js, then create an `impactbridge` database owned by a dedicated login role. Run `npm ci`, copy `.env.example` to `.env.local`, configure the database URL and local application origin, and set a randomly generated Better Auth secret. Initialize the data with these commands.

```powershell
npm run auth:migrate
npm run db:migrate
npm run db:seed
```

## Demo accounts and scope

Each email is `<name>@impactbridge.local` and its password is `ImpactDemo-<name>-2026!`, with the same lowercase name in both.

| Names | Role and access |
| --- | --- |
| manager | Partnerships Manager. Manages donor accounts and ownership, tracks funding, and publishes reports. |
| executive, executive2 | Partnerships Executives. Work with assigned donor accounts, funding requests, and projects. |
| operations | Operations Manager. Registers ready inventory, reviews assessments, assigns leads, monitors risks, and closes completed projects. |
| lead, lead2 | Team Leads. Plan milestones and tasks for their projects, assign supervised workers, and review claims. |
| worker, worker2 | Field Workers. See assigned tasks, submit progress and photos, and see their review history. |
| donor, donor2, donor3, donor4 | Donor representatives. See their organization's budget, proposals, verified projects, shared evidence, and published reports. |

The repeatable seed creates 12 users, 4 donors, 6 funding requests, 3 assessments, 18 projects, 8 proposals, 54 milestones, 108 tasks, 70 submissions, 25 private demonstration images, and 20 reports. Education, Healthcare, Skill Development, Environment, and Rural Development are represented.

## Demo walkthrough

1. Sign in as `executive` and open Project matching. Select the Education request from Aster Foundation and send the proposal for Learning spaces initiative. As `donor`, accept it from Proposals. Check the allocation and remaining budget in Funding requests. The Partnerships Proposals page lists the sent and decided proposals in your scope.
2. As `operations`, assign a lead to the activated project. As that lead, add a milestone and assign a task. As the worker, submit a claim with a local JPEG, PNG, or WebP. Try returning the claim with a reason, then have the worker resubmit. Approve it and choose whether to share the evidence with the donor.
3. Open Operations Overview to see the portfolio health and action queue. Published health is based on verified progress and the operational plan, with business dates in Asia/Kolkata.
4. As `manager`, schedule a report for the funded project. Prepare and preview the draft, add any delay explanation, then publish it. As `donor`, open the published version and choose Print or save as PDF. My Projects also offers Print current progress, which reflects subsequent approved changes. New publications record their period, publisher, and source update IDs. Partnerships staff can inspect these in Publication record.
5. For the alternate route, record a request for a site without an eligible ready project. Request an assessment from Project matching. Assign it from the Operations assessment queue, submit the site needs and estimate as the assigned lead, then approve the assessment into a ready project. Send and accept the resulting proposal.

## Architecture and verification

The role portals run in one Next.js app. Better Auth owns user and session tables. Twelve application tables model accounts, funding, delivery, evidence, reports, and audit events. PostgreSQL views derive verified progress from approved updates, and a database trigger freezes published report records. Evidence files live outside the public directory and are served only through the scoped evidence route. The service worker caches its public fallback and app icons.

Run `npm run typecheck`, `npm run lint`, `npm test` for unit tests, `npm run test:integration` for database rules, and `npm run test:acceptance` after `npm run build` for HTTP journeys. The acceptance test starts a separate local app and uses a temporary schema and evidence directory. See the verification record for tested outcomes and remaining device checks: [Implementation and verification checklist](docs/IMPLEMENTATION_PLAN.md).
