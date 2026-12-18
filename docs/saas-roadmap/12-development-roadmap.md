# Development roadmap

> Owner-approved foundation addendum (2026-12-17): the original roadmap below is retained. Updated future foundation Phase 3 purchase/onboarding, Phases 4–5 team/permissions, Phase 6 industry/widget layouts and Phase 8 investigation requirements are recorded in [updated-future-phase-requirements](../platform-foundation/updated-future-phase-requirements.md). This does not merge or renumber the original roadmap, and none of that future scope was implemented during foundation Phase 2.

Phase 3B local application checkpoint: **roadmap paused; do not begin Phase 4.** Real PHP/XAMPP browser customer/admin login and session/logout/authorization verification passed; see report 24a. Local application remains running for the owner's manual confirmation. This checkpoint adds no shared workspace or commercial product functionality.

Phase 3 complete (2026-12-09): product lifecycle/registration, additive schema, versioned plan definitions, backend feature eligibility/authorization and portal availability are implemented. Final 297-check database suite passed twice, along with all required baseline, portal and portfolio browser checks and local deployment-candidate packaging; evidence is in report 24. Reports 21–24 supersede earlier proposed identifiers/feature names where explicitly documented. Phase 4 remains unstarted and requires explicit instruction and authority/transition decisions. No messaging, CRM, AI or workflow feature implementation occurred.

Final Phase 2B status: **Stage 2 complete for local development/database acceptance.** Verified XAMPP `blitz_dev_test` connection, fresh migrations/reruns, repeated 153-check identity/tenant/Task Manager/payment regressions and all seven npm validation commands including final portfolio verification pass. Evidence and production-verification limits are in report 20. Stage 3 remains unstarted and requires explicit instruction plus commercial decisions. Earlier partial-status notes below are historical evidence superseded by report 20.

Phase 2B: owner has authorized existing XAMPP `blitztesting` / `blitz_test`. MariaDB executable/version identified; isolated database verification awaits private test credentials/configuration. Stage 2 remains partial until report 20 records actual passing database acceptance. No Phase 3 work started.

Phase 2 status: Stage 1 audit complete. Stage 2 partially complete: local baseline stabilized, but isolated MySQL integration, migration execution and real concurrent-renewal evidence remain blocked by missing verified test configuration. Stages 3–25 have not started. See reports 16–19. Historical Phase 1 findings remain preserved.

Each stage is independently reviewable; prerequisite is prior stage completion unless a narrower dependency is stated. No feature work is authorized by this plan. Every stage preserves public pages, existing payment/Task Manager behavior and published history. Run applicable baseline commands plus stated tests, and record real external/DB blockers.

| Stage | Prerequisites | Scope / affected modules | Required tests / completion gate |
|---|---|---|---|
| 1 Repository audit | Repository access | These 15 documents | Evidence/status distinctions and owner decisions recorded |
| 2 Environment/baseline stabilization | 1 | README/docs, line endings/lint config, test harness/env | All available baseline checks reproducible; isolated DB procedure and genuine blockers recorded |
| 3 Catalog/entitlements | 2, approved feature matrix | Catalog TS/PHP, disabled product seeds, resolver and allowlists | Legacy IDs preserved; expiry/refund/overlap/bundle tests; no unauthorized feature |
| 4 Workspace/permissions | 3, approved workspace ownership | Platform authorization, attach-product, membership/roles, portal | Two products share one business; role/tenant/concurrency matrix passes |
| 5 Jobs/usage | 4, cron and budget policy | Queue/outbox, workers, usage reservations, monitoring | Crash/lease/replay/cap tests; durable jobs observable |
| 6 WhatsApp onboarding | 5, Meta test assets | Account/phone registry, encryption, manual connect | Ownership/mapping/rotation/disconnect tests pass |
| 7 Meta API integration | 6 | Fixed-host adapter and version/error contract | Sandbox connection, timeout/redaction/rate handling verified |
| 8 Incoming messages | 7 | Signed ingress, durable events, worker normalization | Invalid signature denied; duplicates and mixed tenant batches safe |
| 9 Outgoing messages | 8, consent/template policy | Outbox send, status ledger, ambiguous outcome handling | Replay/status-order/policy tests; controlled test recipient delivery |
| 10 Shared inbox | 9 | Inbox polling, assignment, takeover controls | Role access, assignment race and AI generation cancellation pass |
| 11 AI engine | 10, approved provider/budget | Provider interface, structured output, usage/audit | Refusal/injection/budget/timeout validation; draft-only pilot |
| 12 Knowledge base | 11 | Private ingestion, versions, tenant retrieval | Retrieval quality/languages, deletion and tenant denial pass |
| 13 Inquiry/analytics | 12 | Reviewed inquiry extraction, WA metrics | Provenance/schema/metric denominator tests pass |
| 14 WhatsApp pilot | 13, owner-approved business/recipients | Controlled operation, escalation and observability | Agreed SLO, no cross-tenant leaks, spend and recovery evidence |
| 15 CRM foundation | 14 | Contacts/companies, CRM routes and customer directory | Independent CRM license and tenant CRUD tests pass |
| 16 Leads/deals | 15 | Lead conversion and deal ownership | No duplicate conversion, currency/assignment isolation |
| 17 Pipelines | 16 | Custom stages, ordering and history | Concurrent reorder and archived-stage integrity pass |
| 18 Follow-ups/activities | 17 | CRM tasks, reminders, notes, custom fields/import-export | Due/zone/revocation/replay/CSV/formula tests pass |
| 19 CRM AI | 18, common engine | Evidence-based summaries/insights | Source permissions, review and budget gates pass |
| 20 CRM reporting/testing | 19 | Filters, rollups, analytics and full regression | Defined metrics match fixtures; export/tenant/load tests pass |
| 21 All In One entitlement | 20, bundle commercial approval | Bundle source grants and component membership mapping | Standalone overlap, upgrade/downgrade/refund tests pass |
| 22 Conversation-to-CRM | 21 | Event projection, customer matching and journey | Replay creates no duplicate; ambiguous merge requires review |
| 23 Advanced workflows | 22, approved action set | Versioned triggers/actions, limits and human approval | Loop/step-replay/revocation/timeout tests pass |
| 24 Unified analytics | 23 | Shared customer journey and combined rollups | Source permissions, attribution and tenant totals verified |
| 25 Commercial readiness | 24 | Operational/security/recovery review and release candidate | All acceptance gates, restore drill, provider approvals and owner launch approval |

## Exact recommended scope for Codex Prompt #2

“Perform stage 2 only. Preserve public design, legacy IDs, migrations and all user changes. Reconcile stale README/architecture statements with verified PHP source. Diagnose CRLF/Prettier failures and apply the smallest reviewed formatting/configuration fix without broad unrelated refactoring. Make local baseline and portfolio verification reproducible with explicit server startup/cleanup and temporary report destinations. Document PHP/Composer/env and isolated MySQL prerequisites without exposing credentials or connecting to production. Add only meaningful baseline-harness tests if needed. Re-run the seven audit commands and report actual outcomes. Do not add products, messaging, CRM, AI, payment features or workflows; do not migrate, deploy, commit or push.”

Before stage 3 approve stable new product codes, bundle composition/quotas and upgrade rules. Before stage 4 approve shared workspace authority. Before pilot approve provider data handling, monthly caps, retention, support access and measurable SLOs. These decisions do not block completion of this documentation audit.
