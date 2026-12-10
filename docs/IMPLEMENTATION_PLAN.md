# Implementation and verification checklist

- Added expandable Partnerships Team cards with assigned donors and projects, open offers, and open reports. Authenticated HTTP checks verified the executive-specific contents and the shared report card markup. ESLint and TypeScript passed.

- Changed manager report cards to click-to-expand with animated height and opacity. Local HTTP confirmed the collapsed markup and report actions. ESLint and TypeScript passed. Animation timing was not checked in the browser.

- Added expandable report cards for the Partnerships Manager. ESLint and TypeScript passed. Authenticated HTTP checks verified collapsed manager cards and existing report actions, plus the executive and donor layouts. Hover and touch interaction were not checked in the browser.

- Added an inset hover glow to sidebar links and checked the scoped CSS and Git whitespace. The transition is disabled when reduced motion is preferred.

### Funding offer filters and commitment dialog

- TypeScript and local HTTP checks passed for the donor-specific filters. Donors retain sector filtering, and stale executive or donor URL parameters are ignored. Partnerships retains all three filters.
- TypeScript and ESLint passed. Authenticated local HTTP checks verified that the three filters combine, an unmatched filter returns an empty list, and Create commitment contains the existing offer form in a dialog. Browser interaction was not checked.

### Donor accounts table and dialogs

- Browser verification covered the donor table, the blank add dialog, and the prefilled edit dialog. Local HTTP checks verified the manager controls and the executive read-only view. The production build, ESLint, and HTTP acceptance suite passed, including donor creation and ownership updates.

- [x] Provision local PostgreSQL and a dedicated non-superuser role. Apply the Better Auth and application migrations.
- [x] Seed the requested synthetic records across all five verticals, with active, ready, draft, and completed projects.
- [x] Implement donor accounts, request ownership, eligible matching, proposal decisions and transactional allocation, and assessed project creation.
- [x] Implement project and task assignment, weighted milestones, field submissions, evidence review, and verified progress.
- [x] Implement portfolio health with deadline and blocker reasons, the action queue, responsible lead, and workload.
- [x] Implement report scheduling, due dates, draft previews, publication, and immutable, donor-scoped print views. New snapshots include reporting dates, publisher ID, and source update IDs. Donors can also print the live verified summary for their projects.
- [x] Add role navigation, mobile worker shortcuts, field validation and retry feedback, private image access, and a safe offline fallback. Provide scoped proposal history for Partnerships and searchable, paginated operational lists.
- [x] Verify the workflow over HTTP and PostgreSQL with synthetic fixtures.
- [x] Add receiver organizations, organization-scoped accounts, and project assignments. Display active and completed projects, planned dates, and verified milestone progress in the receiver portal.
- [x] Add dated actual spending and work-time entries with retry protection and auditable voids. Verify receiver isolation and totals over HTTP.
- [ ] Perform on-screen verification at 1440, 1024, 768, and 360 CSS pixels, including keyboard interaction.
- [ ] Verify the browser's automatic cross-session refresh, actual print output, local installability, and physical phone camera/gallery behavior. Phone installation needs a trusted HTTPS origin.

## Checks run

- The production build, TypeScript check, ESLint, and nine unit tests passed.
- PostgreSQL integration tests covered competing proposal acceptance, donor ownership, insufficient remaining budget, review authorization, return reasons, evidence at completion, and immutable report snapshots.
- The HTTP acceptance suite ran the production app against a disposable PostgreSQL schema and evidence directory. It checked seed counts and idempotence, all six role destinations, session and record boundaries, both funding routes, assignment, valid and invalid uploads, review and verified progress, donor evidence and report access, report scheduling and freezing, the risk queue, and persistence across an application restart.
- The HTTP suite also checked staff proposal filters, two report pages, field-specific date errors, live summary isolation, and new snapshot provenance. It verified that a project title change appeared in the live view while the published report retained the original title.
- The service-worker tests exercised the public cache list, offline fallback, and exclusion of private API responses. The manifest and offline route also responded over HTTP.
- The in-app browser's saved origin permission denied observation of localhost. The checklist leaves browser rendering, installation, and physical-device items open.

### Receiver dashboard verification

- Applied the SQL migration and repeatable synthetic seed to the local database. Verified demo sign-in and dashboard rendering over HTTP on `localhost:3000`.
- ESLint, the production build with TypeScript checks, all 12 unit tests, and the PostgreSQL integration suite passed.
- The production HTTP acceptance suite passed creation and provisioning of a test receiver organization, guards for all seven roles, cross-organization denial on direct URLs, and private no-store dashboard responses. It verified that ready projects are hidden until activation, assignments lock on activation, invalid ledger inputs are rejected, retries are idempotent, and INR totals, work minutes, and correction audit records are accurate. It also verified that approved milestones appeared in the receiver portal, and that evidence and pending claim details remained private.
- Browser viewport and keyboard checks for the receiver screens are still open.
- Removed the shared sign-in query’s dependency on the receiver column. Confirmed the live local database contains the receiver schema and verified authenticated HTTP responses for donor funding offers, the receiver dashboard, and Operations receiver management. TypeScript and ESLint passed after the change.

### Funding offer sector verification

- The production build, ESLint, and all 12 unit tests passed. Authenticated HTTP checks confirmed the sector labels on the donor, Partnerships, and Operations pages.
- The HTTP acceptance suite verified preset sector saving, rejection of an invalid option and a blank custom sector, and the custom sector workflow through assessment and matching to a project.

### Portal pagination build verification

- Moved shared pagination settings out of the PostgreSQL query module and marked the query module as server-only. The Next.js 16.5.1 Turbopack production build, including TypeScript, passed. Turbopack reported filesystem tracing warnings in the evidence storage module.
- ESLint and all 12 unit tests passed. The HTTP acceptance suite initially could not connect to local PostgreSQL and passed after the database was started, including staff proposal filtering and report pagination. Authenticated requests to the local Partnerships reports and Donor projects pages returned HTTP 200 with the expected content.

### Funding offer ownership verification

- The production build, ESLint, all 12 unit tests, and the HTTP acceptance suite passed. The suite verified that managers can assign an open, unassigned offer once, the manager and assigned executive see the saved name on a fresh request, and closed offers have no assignment control. Direct requests to reassign an offer or assign a closed offer were rejected.

### Sign-in footer verification

- Removed the prototype footer text. The local `/login` route returned HTTP 200 with the sign-in form and without the removed text. ESLint passed.

### Donor relationship ownership verification

- Applied migration `005_donor_relationship_owner.sql` twice to local PostgreSQL. The four synthetic donors retain their account owners across two executives, and offers and projects derive ownership from the donor. One offer had a different legacy owner and now follows its donor account. A disposable schema verified backfill from a single legacy owner and rollback when legacy ownership was ambiguous.
- The production build, ESLint, all 12 unit tests, and the PostgreSQL integration suite passed. On localhost, authenticated executive requests loaded overview, donor accounts, offers, projects, proposals and reports. The manager's team page also loaded.
- The HTTP acceptance suite passed on a fresh PostgreSQL schema. It checked the owner requirement at both the API and database, then transferred a donor and verified the new and previous executives' access to open and closed offers, projects, proposals, published reports and private evidence. The report test uses Kolkata business dates so it includes evidence approved after Kolkata midnight and before UTC midnight.

### Report navigation verification

- Confirmed the local donor report list renders the printable report links as buttons and the report toolbar includes a left-arrow link back to the list. ESLint and TypeScript passed.

### Executive display names verification

- Updated the existing demo names through the seed and verified that Executive 1 and Executive 2 appear on the local Partnerships team, funding offers, and donor accounts pages. TypeScript passed.

### Donor display names verification

- Applied AMD, Lloyds, DELL, and Oracle to the existing demo donor records through the seed. Verified all four names in PostgreSQL and on the local Donor accounts and Funding offers pages. Existing published snapshots retain their original donor names. TypeScript passed.

### Evidence photo picker and demo review notes verification

- Checked the styled photo picker in the local browser and confirmed a 100% claim without a photo shows the validation message beside the picker. ESLint and TypeScript passed. Physical-device photo selection remains open.
- Reseeded the local demo records. PostgreSQL showed 10 returned demo submissions with four distinct task-specific notes and no copies of the old placeholder. The worker's Returned history showed distinct notes for attendance, resources, participation, and checklist tasks.

### Active project progress chart verification

- Verified in the Operations dashboard that all six displayed project tracks extend to 100% at 18% opacity and that verified progress uses a solid fill of the same color. The completed project fills the entire track. ESLint and TypeScript passed.

### Team lead display names verification

- Reseeded the existing demo accounts and verified Team Lead 1 and Team Lead 2 appear in order in the local Operations assessment assignment dropdowns. TypeScript passed.

### One-time team lead assignment verification

- The production build, ESLint, all 12 unit tests, and the HTTP acceptance suite passed. The suite assigned leads to an assessment and an active project, verified the saved names and absent assignment forms on fresh requests, and confirmed that direct reassignment requests leave the saved lead intact. It also verified that returning an assessment keeps the lead and allows that lead to resubmit.

### Project registration dialog verification

- Added 12 px of spacing above the registration button. Verified the scoped CSS rule and ran the Git whitespace check.
- The production build, ESLint, and the HTTP acceptance suite passed. The suite registered a synthetic project through the form and carried it through the funding workflow. In the browser, the button opened a modal containing all nine fields and focused the project title. Escape and Cancel dismissed the modal and restored focus to the button.

### Evidence camera verification

- The production build, ESLint, and the HTTP acceptance suite passed. In the worker portal, verified separate Choose files and Take photo controls, keyboard focus, adding and removing local image previews, and the shared three-photo limit. The browser camera path requests video only and stops the stream when the dialog closes. Physical camera capture and the phone's native capture fallback remain unverified.

### Local sign-in verification

- Renamed all 14 local accounts to `@groundtruth.local` in place and rotated their individually salted Better Auth password hashes. Verified every hash against the configured demo password and confirmed a local HTTP sign-in accepts the new credentials and rejects the old email and password. The shared password is configured in the ignored `.env.local` file.
- The production build, ESLint, PostgreSQL integration suite, and HTTP acceptance suite passed. The acceptance suite verified that a legacy email and credential can be migrated without creating a second account, then signed in across all seven portal roles with its own generated test password.

### Project pipeline chart verification

- Verified in the Operations browser that the new chart rendered four slices across 18 projects. Its counts matched local PostgreSQL: 3 Draft, 7 Ready for funding, 7 Active and 1 Completed. The Portfolio health section is still available below the charts. ESLint and TypeScript passed.

### Portal header verification

- Verified in the Operations browser that GroundTruth appears on the left of the top header, opposite the theme toggle. The receiver portal uses the same header. ESLint and TypeScript passed.

### Donor proposal status verification

- Authenticated local HTTP checks verified the RECEIVED status and filter, the Received date label for donors, the Sent labels for Partnerships, and the donor decision controls. TypeScript and ESLint for the changed components passed.

### Assessment cost and offer closure verification

- Applied the assessment cost migration twice to local PostgreSQL. The production build, ESLint, all 12 unit tests, and the PostgreSQL integration suite passed.
- The HTTP acceptance suite verified donor assessment requests, record and role checks, the donor and Partnerships closure prompts in rendered HTML, exact quoted-cost allocation, rejection of repeat allocations and later quote edits, confirmed closure after allocation, and direct closure without an assessment. An existing funded project remained active after the assessed offer was closed.
- Authenticated local HTTP requests verified the Partnerships closure dialog markup and the Operations cost request controls. Browser interaction with the dialog was not tested.
