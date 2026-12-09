# Implementation and verification checklist

- [x] Provision local PostgreSQL and a dedicated non-superuser role. Apply the Better Auth and application migrations.
- [x] Seed the requested synthetic records across all five verticals, with active, ready, draft, and completed projects.
- [x] Implement donor accounts, request ownership, eligible matching, proposal decisions and transactional allocation, and assessed project creation.
- [x] Implement project and task assignment, weighted milestones, field submissions, evidence review, and verified progress.
- [x] Implement portfolio health with deadline and blocker reasons, the action queue, responsible lead, and workload.
- [x] Implement report scheduling, due dates, draft previews, publication, and immutable, donor-scoped print views. New snapshots include reporting dates, publisher ID, and source update IDs. Donors can also print the live verified summary for their projects.
- [x] Add role navigation, mobile worker shortcuts, field validation and retry feedback, private image access, and a safe offline fallback. Provide scoped proposal history for Partnerships and searchable, paginated operational lists.
- [x] Verify the workflow over HTTP and PostgreSQL with synthetic fixtures.
- [ ] Perform on-screen verification at 1440, 1024, 768, and 360 CSS pixels, including keyboard interaction.
- [ ] Verify the browser's automatic cross-session refresh, actual print output, local installability, and physical phone camera/gallery behavior. Phone installation needs a trusted HTTPS origin.

## Checks run

- The production build, TypeScript check, ESLint, and nine unit tests passed.
- PostgreSQL integration tests covered competing proposal acceptance, donor ownership, insufficient remaining budget, review authorization, return reasons, evidence at completion, and immutable report snapshots.
- The HTTP acceptance suite ran the production app against a disposable PostgreSQL schema and evidence directory. It checked seed counts and idempotence, all six role destinations, session and record boundaries, both funding routes, assignment, valid and invalid uploads, review and verified progress, donor evidence and report access, report scheduling and freezing, the risk queue, and persistence across an application restart.
- The HTTP suite also checked staff proposal filters, two report pages, field-specific date errors, live summary isolation, and new snapshot provenance. It verified that a project title change appeared in the live view while the published report retained the original title.
- The service-worker tests exercised the public cache list, offline fallback, and exclusion of private API responses. The manifest and offline route also responded over HTTP.
- The in-app browser's saved origin permission denied observation of localhost. The checklist leaves browser rendering, installation, and physical-device items open.
