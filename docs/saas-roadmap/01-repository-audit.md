# Repository audit

Audit date: 2026-12-08. Scope: source review and local baseline, not production certification. No production database, provider account or deployed host was inspected. All target modules in this directory are proposals unless explicitly described as implemented. Start with this document; verification is in [15](15-baseline-verification-report.md), findings in [10](10-security-and-multi-tenancy.md), and sequencing in [12](12-development-roadmap.md).

## Evidence inventory

| Area | Exact source | Observed status |
|---|---|---|
| Public agency site | `src/routes/_public.*.tsx`, `src/components/layout/`, `src/data/{site,services,solutions,industries,case-studies,posts}.ts` | Implemented public presentation; preserve branding, responsive layout and SEO |
| Product marketing | `src/data/products.ts`, `src/components/products/ProductComparison.tsx` | WhatsApp Automation, AI Powered CRM, All In One advertised; not proof of runtime capability |
| Portfolio | `src/portfolio/`, `src/routes/_public.portfolio.*.tsx`, `src/routes/portfolio.print.tsx`, `public/`, `scripts/generate-portfolio.mjs` | Integrated project gallery, screenshots, print/PDF assets and motion; browser verifier is environment dependent |
| Public inquiry | `src/components/public/InquiryForm.tsx` | Explicitly local validation only; no submission, booking or persistence |
| Central account | `src/components/platform/{AuthPages,AccountSettings,useAccount}.tsx`, `backend/src/Services/Identity.php` | Register, verification, login, recovery, password/profile changes implemented in source; live mail/database unverified |
| Portal/admin | `src/components/platform/{PortalPage,AdminConsole}.tsx`, `backend/src/Services/Platform.php` | Connected portal, orders, settings, membership and change-request review; separate staff principal |
| Routing | `src/routes/README.md`, `src/router.tsx`, `src/routes/__root.tsx`, `src/routeTree.gen.ts`, `src/lib/{routes,route-access,api}.ts` | TanStack file routes, session adapter and UX guards; generated tree already dirty at entry; do not hand-edit |
| Task Manager | `src/components/task-manager/{ConnectedPages,FoundationPages,AppShell,SetupPage,PageStates}.tsx`, `backend/src/Services/TaskManager.php` | Projects/tasks, subtasks, comments, attachments, assignments, dependencies, summary and notifications implemented; no real DB acceptance performed |
| WhatsApp | `backend/src/Services/WhatsApp.php`, `src/components/platform/ChatbotDashboard.tsx`, `Application::chatbot()` | Challenge and HMAC verification implemented; valid POST deliberately returns 503; dashboard only unconfigured status |
| Payments | `backend/src/Services/{Payments,Khalti}.php`, `backend/bin/console.php` | Khalti initiation, verified lookup, entitlement issuance, refund revocation, bounded reconciliation; provider operation unverified |
| Persistence | `backend/migrations/001_platform.sql`, `002_task_manager.sql`, `backend/src/Database/{Database,Migrator}.php` | PDO/native prepares, UTC, InnoDB/utf8mb4, checksum ledger and partial-migration safeguards; actual schema unknown |
| Deployment | `vite.shared-hosting.config.ts`, `scripts/{package-shared-hosting,package-deployment,preview-shared-hosting,shared-hosting-routes}.mjs` | Static public prerender plus private application shell; separate PHP deployment candidate packaging; Apache unverified |
| Tests | `tests/{api,product-access}.test.ts`, `backend/tests/{run,mysql}.php`, `scripts/test-*.mjs`, `scripts/verify-portfolio.mjs` | Unit, local HTTP and artifact checks; sparse DB integration coverage; no full tenant/role matrix |

## Inconsistencies and missing capabilities

`README.md`, `docs/platform-architecture.md`, `docs/task-manager-foundation.md`, `docs/php-mysql-backend-plan.md` and `docs/shared-hosting-frontend-readiness.md` contain earlier frontend-only/no-backend statements contradicted by current PHP code. `docs/mysql-migration-plan.md` calls migrations proposals although executable files now exist. Treat them as historical context, not current implementation evidence. `src/lib/route-access.ts` also retains future-adapter wording and an `admin` business role absent from backend role allowlists. `.env.example` and `src/lib/env.server.ts` retain Node-era configuration names; PHP uses `Config::load()` and does not automatically load `.env`.

Internal catalog and API/CLI allowlists recognize only `task-manager` and `whatsapp-ai-chatbot`. No CRM, bundle, feature resolver, durable queue, AI provider, knowledge retrieval, provider-connection registry, messages, conversations or automation engine exists. Foundation components are unavailable/empty states rather than customer fixtures. Existing `/app/tasks`, projects, reports, setup and settings routes are compatibility redirects, not separate applications. Do not remove them as obsolete without bookmark coverage.

Task service is more complete than its UI surface; verify each workflow against PHP rather than inferring parity from a page. Notifications are inserted/read but a complete notification lifecycle is absent. Current setup always creates a business; existing data model permits multi-product businesses, but application onboarding does not attach a second product. No plans are seeded purchasable; operational plan creation is CLI-only. Approved pricing and provider credentials are prerequisites.

## Health and limitations

Useful platform foundation, not launch-ready SaaS. Local non-DB checks mostly pass; lint is red. No confirmed critical exploit was established. High-priority architectural risks are shared settings authority, lack of comprehensive tenant tests and concurrent renewal serialization. Detailed distinctions between confirmed code behavior and potential exploits appear in document 10. No exhaustive penetration test, asset-by-asset visual certification, remote schema inventory or production configuration review is claimed.
