# ImpactBridge repository instructions

- Keep all functionality local. Never import personal or donor records from the supplied workbook; use synthetic fixtures only.
- Use PostgreSQL, Better Auth, parameterized SQL, server-side role and record authorization, and transactions for state transitions.
- Approved progress and published report snapshots are authoritative. Do not treat offered budgets as cash or expenditure.
- Private evidence must never be publicly served or cached. Do not commit credentials, uploads or generated build output.
- Record unfinished work and actual test results honestly in docs/IMPLEMENTATION_PLAN.md.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
