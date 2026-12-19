# Backend migration audit

Working branch: migration/typescript-backend. Starting checkpoint b48e10f is preserved. Both origin (digitalfuzztech/blitz-new-orange-with-backend) and production (digitalfuzztech/blitz-elements) remain. No rewritten history, commits, pushes or production deployment occurred.

Approved local cutover update: 013/014 are applied to blitz-new-dev-testing after a private full backup/restoration test. All 519 original records remain intact. npm run dev selects native Node with the retained Windows Job Object ownership model. Actual owner login is manual; see local-native-cutover-verification.md.

## Source and baseline

The inventory covers 31 PHP modules, original 12 migrations, CLI/provisioning/mail commands, frontend transports/routes/components, startup scripts and tests. backend-migration-coverage.md is generated from current source and includes public PHP methods, HTTP dispatcher literals, SQL declarations and raw checksums.

Baseline: 14 frontend tests and 220 PHP unit/security checks passed; typecheck passed; lint had seven existing fast-refresh warnings; default build targeted Cloudflare. npm audit reported 30 findings (8 critical, 14 high, 8 moderate). The accepted earlier native checkpoint had 16 TypeScript tests. Current results are in backend-migration-verification.md.

## Architectural findings and decisions

- Application.run delegates to CentralApplication after FoundationBoundary. The legacy Application.route listing is not the active public contract. Native dispatch preserves central identity and administration, with unfinished legacy/product/provider paths denied.
- PHP private file sessions cannot safely reconstruct native browser state. A controlled one-time sign-in is required. Accounts, credentials, MFA, recovery codes and authorities are preserved.
- PHP Argon2id and historical bcrypt verify natively. Secretbox uses the original base64 nonce+cipher format/key. Deterministic non-production vectors and templates were compared with actual PHP.
- Original SQL files remain byte-identical. The approved 013 persists browser state and 014 snapshots native authority; both are applied locally after verified backup/restore. Production writes remain unapproved.
- The corrupt MariaDB privilege index was bypassed using the user's approved exact local test root tuple. No grants, repairs, authentication changes or new database users were attempted.
- Standard framework plugins replace the Lovable Vite helper because its peer constraints conflicted with the patched Nitro prerelease. The existing frontend/framework/design remain. Native production is the ordinary build target.
- Runtime configuration is read from process.env. Test exceptions are isolated behind explicit Windows/loopback/exact-database/server-identity checks. Production root/blank credentials fail closed.
- Native API security includes origin/CSRF, bounded validation, live authorization, fresh factors, session/role/permission invalidation and exact-peer forwarded-header trust.
- Catalogue administration contains six foundation entries; canonical executable catalogue contains four. All remain non-operational/non-purchasable with empty public plans. Visibility/lifecycle editing does not launch technical integrations.
- Domain Platform/Task Manager/payment/entitlement ports preserve SQL behavior below the release boundary. No new CRM, WhatsApp, checkout or subscription functionality was launched.
- Encrypted mail jobs retain compatibility, atomic claims, bounded retry/expiry and delivery history. Exactly-once SMTP delivery across crash/acknowledgement boundaries cannot be guaranteed.
- Attachment MIME detection moved from libmagic to maintained file-type plus bounded text checks; obscure format equivalence still needs review.

## Read-only owner findings

blitz-new-dev-testing identity was confirmed against local XAMPP. Migrations 001–012 retain original checksums and approved additive 013/014 are complete. Both administrators retain active roles, Argon2id passwords, MFA and local_operator contact assurance; their email-verified flags are unchanged. Assurance remains local-development only.

Safe aggregates: two structurally valid secretbox MFA envelopes, 100 SHA256-length recovery records (19 unused), 11 permission definitions, internal role two permissions, products role ten, no overrides. Six visible coming_soon foundation products and 23 delivered mail jobs with cleared payloads were observed. No hashes, codes, keys or tokens were printed. No owner record was modified.

The cutover verified both existing MFA envelopes decrypt with the original private key without printing or altering secrets. Existing password/MFA login remains manual; synthetic fixtures provide automated authentication coverage.

## Remaining boundaries

Exhaustive visual/input-space equivalence is not claimed. Hostinger proxy peers, scheduler/account path, SMTP sender authorization and remote MySQL execution remain unverified. Default dev is native; PHP remains an explicit foreground reference/rollback command. No Phase 3 work occurred.

