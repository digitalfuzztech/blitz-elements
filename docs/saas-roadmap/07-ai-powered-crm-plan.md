# Independent AI Powered CRM plan

No CRM tables, API routes or connected CRM dashboard exist. Public `src/data/products.ts` is marketing only. Add module under a new TanStack route subtree and explicit PHP API routes, using existing account/workspace/auth patterns; no new frontend framework.

Shared CustomerDirectory owns person identity and channel identifiers. CRM contact profile references that customer, with company relationships, owner/team visibility and CRM-specific fields. Company records, leads and deals remain tenant-owned; lead conversion links existing contact/company rather than cloning. Deal values use integer minor units plus currency, with no unapproved cross-currency aggregate.

Pipelines are business-configurable ordered stages with stable IDs, versioned changes and won/lost semantics. Prevent deleting referenced stages; archive or migrate with explicit reviewed mapping. Activities include calls, meetings, notes and source links. CRM tasks/follow-ups have assignee, due UTC instant, business timezone display, completion and reminders. Recheck membership at assignment and dispatch. Notes are escaped text initially; rich content requires sanitization.

Custom fields use typed definitions with bounded options, validation and indexed values only for approved filters; no arbitrary SQL. Imports are private staged jobs with schema mapping, dry-run errors, normalized identities, row-level idempotency, quotas and downloadable error reports. CSV exports use the same record/field permissions and escape spreadsheet formulas; signed download links are tenant-bound and expire. No production demo fixtures.

AI customer summaries cite permitted source records and timestamp. Lead insights are suggestions with evidence and review; no automatic status or financial decision. Use the common engine in document 09, separate `crm.ai` entitlement and budget. Analytics cover conversion, stage aging, activities, follow-up completion and assignment; define denominator, timezone and archived-data handling.

Reuse `TaskManager` validation patterns, audit events, assignment checks, pagination and future job/reminder infrastructure. Do not store CRM follow-ups in `be_tasks`: it requires Task Manager projects and licenses. Keep `be_crm_tasks` independent initially; extract a narrow scheduling primitive only after both products have regression coverage. Optional explicit Task Manager linking later must preserve both permissions.

Implementation order: contacts/companies -> leads/deals -> pipelines -> activities/follow-ups/custom fields/import-export -> reviewed AI -> reporting. Acceptance: CRM can run without WhatsApp or Task Manager, member assignments cannot escape business, imports replay safely, unauthorized exports reveal nothing, lost access cancels follow-up delivery, pipeline changes preserve deal history. Dependencies and test gates: documents 05, 09, 10, 12 and 13.
