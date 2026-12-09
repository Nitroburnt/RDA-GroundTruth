# Final implementation specification

The user request overrides the supplied document. The system is a single local Next.js application using PostgreSQL, pg, Better Auth email/password, TypeScript, Zod, CSS Modules, Lucide and Recharts. No external service, cloud account, Docker, real workbook records, receiver dashboard or payment system is in scope.

Six roles have server-enforced access: Partnership Manager, Partnership Executive, Operations Manager, Team Lead, Field Worker and Donor. Donors can access only their organization; workers can access only their own assigned work. Users cannot select roles or sign themselves up.

Budget offers are commitments, not received cash or expenditure. A READY unfunded project may be proposed against an OPEN funding request. Donor acceptance must lock the request and project in a transaction, verify remaining allocation, activate the project and prevent duplicate funding. The alternative route creates a READY project through a reviewed assessment.

Progress updates are claims until approved by an authorized different reviewer. A 100% claim requires valid private image evidence. Task progress uses the latest approved update; milestones average tasks; projects weight milestones. Explainable RAG rules use Kolkata business dates. Published report JSON is immutable and includes verified data only.

PWA caching is limited to public static assets and offline fallback. Evidence remains private and is validated on the server. Seed data must be synthetic. Acceptance requires the six-role lifecycle, isolation, transaction races, upload validation, report immutability, persistence, responsive layouts and a successful production build to be actually tested.

The workbook supplies conceptual structure only: vertical dashboards and detailed project registers, milestone/RAG information and report status tracking. No workbook identities or records may be imported.
