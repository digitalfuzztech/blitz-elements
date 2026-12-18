# Phase 2.2 UI and configuration checkpoint

Implemented on `foundation/security-audit`. No commit, push, deployment, production database access or Phase 3 implementation occurred. No database schema migration was needed. Owner credentials, enrolled authenticators and trusted devices are preserved; no owner seed, reset or intentional session revocation was performed. Only isolated fixture accounts were used for authentication mutations.

## Local services

- Owner frontend: http://localhost:3001
- Login: http://localhost:3001/login
- PHP backend: http://127.0.0.1:8083
- Internal Administration: http://localhost:3001/admin/internal
- Products Administration: http://localhost:3001/admin/products
- Security / trusted devices: http://localhost:3001/account/security#trusted-devices
- Persistent database: `blitz-new-dev-testing`.

The hidden loopback frontend/PHP and owner capture mail worker remain available. Startup is `powershell -NoProfile -File scripts/start-foundation.ps1`; stop uses the recorded process identity checks in `scripts/stop-foundation.ps1`. Startup validates the database, migration checksums and existing encryption key; it does not seed, reset or migrate. Owner and isolated configurations remain separate.

## UI changes

The public desktop/mobile header no longer contains Book Demo. Existing unrelated contact/demo routes and body/footer calls to action are preserved. The session-aware Login/Dashboard action now uses the actual former demo gradient, white text, pill shape, padding, weight, hover lift, arrow and transition, with visible focus treatment. Both states use the same component and the existing server-authorized destination resolver. Neutral prerendered Account state and no-store session checking remain intact.

Reusable `PasswordInput` places Lucide Eye/EyeOff inside each input. Each field owns its visibility state, has padded text space and an accessible non-submit keyboard-focusable button. All existing password fields, including legacy contained AccountSettings, use it. Password creation/confirmation, current-password autocomplete, pasting and password-manager behavior are preserved. No password handling or API contract was rewritten.

The actual full `src/assets/blitz-new-logo.png` is now rendered without cropping/recoloring/distortion inside a padded rectangular white field in dark Logo placements: footer, authentication branding and administrative sidebars/mobile drawer. Compact sidebar still uses the full asset. Existing light-background branding and portfolio artwork are preserved. The loader uses the actual `public/portfolio/brand/blitz-new-logo-icon.png`. Transactional mail also uses the full official logo on a white field.

Visible security wording uses two-factor authentication or clearer authenticator/trusted-device labels. Technical database fields, permissions, event codes and method/API names retain compatibility. Historical notification/event display is formatted at render time; stored records are not rewritten. The assurance display distinguishes a trusted-device login from fresh authenticator verification.

`AuthenticatedAccountMenu` replaces the basic details dropdown in both admin shells and is reused on existing subscriber identity pages. It shows actual initials, name, role, login identity and actual security assurance, with profile, Security, Trusted Devices, website, sign-out and forget-device actions. Radix provides portal positioning, keyboard navigation, Escape/outside-click closing and focus restoration. It remains within mobile viewports and never loads unauthorized account data. Subscriber My Profile points to that account's existing authorized identity verification route; no fake profile page or new subscriber dashboard was introduced.

## Public content review and reductions

Reviewed the homepage, catalog/index/detail route structures, shared header/footer and public data sources. Concentrated changes on repeated introductory copy; service descriptions, contact/legal/security information, SEO metadata, project facts and portfolio compositions were retained.

- Homepage hero: replaced a repeated product-growth paragraph with a short technology/services introduction and upcoming-ecosystem framing.
- Capability heading: shortened the repeated three-product explanation to a shared-foundation description.
- Company value introduction: replaced the long reseller/finance-review comparison with a concise engineering/design/support sentence.
- Product ecosystem introduction: replaced repeated purchase/upgrade wording with an explicit planned/unavailable disclosure.
- Service index introduction: shortened scope/team/metrics/handover wording to one clear sentence.
- Industry index introduction: removed the clinic/restaurant/factory comparison in favor of one workflows/customer/industry sentence.
- Footer: removed a repeated systems description and unsupported 2,400-company claim; actual contacts and tagline remain.

No clients, statistics or testimonials were added. Existing unrelated public demonstration material was not reclassified as operational product data. Commercial products, purchases, public registration and investigations remain unavailable behind the existing backend containment.

## Mobile card strips

Native horizontal CSS-grid scrolling below 640px, with 86% card width (about 1.16 cards), next-card preview, snap alignment, overscroll containment and focus outline:

1. Homepage capabilities.
2. Homepage planned product ecosystem.
3. Homepage industry cards.
4. Services index cards.
5. Products index cards.
6. Industries index cards.

At 640px and above, the original responsive grid classes apply. No slider dependency, autoplay or portfolio carousel was added. Sequential workflow instructions, administrative tables, forms and legal content remain ordinary layouts. Native focus/keyboard navigation can scroll the region, and first/last cards remain reachable without page-level horizontal overflow.

## Application loading and browser-check investigation

No matching browser-checking phrase/component was found in application source or inspected local routing/hosting files. A direct unauthenticated HTTPS request to the public site returned HTTP 200 with `server: hcdn`, the normal Blitz title, no supplied checking phrase and no observed Cloudflare challenge markers. This does **not** prove the source of an intermittent, network-specific challenge. The owner was asked which URL showed it; exact challenge attribution remains unconfirmed. No CDN/WAF/bot/hosting settings or genuine security mechanism were disabled or replaced.

A separate `ApplicationLoader` lives in the document root shell, so it appears in initial SSR/prerendered HTML for public and authenticated document entry, reload and direct links. It uses midnight navy, the official icon, low-contrast dim/illumination and restrained orange glow. It reveals on hydration readiness, with a short subsecond transition rather than a multi-second forced wait. It does not replay on normal client route transitions or claim browser verification. Reduced motion uses a static icon/simple removal. A CSS-only eight-second failsafe and no-script fallback prevent a permanent overlay if initialization fails. It never waits indefinitely on session/provider/font requests; authentication forms retain their independent CSRF/session readiness gate.

## Environment configuration

See [the full supported-variable and precedence guide](environment-configuration-guide.md). Actual private overlay:

`C:\Users\Aashish Risal\AppData\Local\BlitzElements\foundation\backend.env`

The existing `owner.php` database/key configuration and `owner-mail.php` sender/credential configuration remain unchanged. New overlay has comments only and restricted owner/SYSTEM ACL. The loader uses maintained phpdotenv 5.8.1; old vulnerable dependency constraints were rejected rather than bypassed. Explicit PHP configuration, mail overlay, non-empty allowlisted dotenv and explicit process overrides have documented precedence. Unknown/malformed dotenv is rejected with sanitized errors. The owner and test runtime cannot be redirected into each other's schema through overrides. Backend secrets are never exposed through `VITE_` fields or client bundles.

Safe `.env.example`, `backend/.env.example` and `.env.production.example` reflect actual supported keys. TLS verification, mandatory two-factor authentication, cookie security, SMTP authentication and disabled debug output remain enforced behavior rather than optional weakening switches. Supported new mail timeout/reply-name/retry fields are consumed by PHPMailer/outbox and integration-tested. Production validation requires HTTPS, non-root database credentials, explicit schema, valid existing security key and approved SMTP. Packaged bootstrap additionally rejects development/test configuration and disables local database exceptions.

`config-check.php --check-private-config` prints booleans only for secret presence. The owner startup passes identical selectors to HTTP and the long-running mail worker. Restart the stack after configuration edits. Existing queue encryption, generic public recovery responses, attempt tracking, expiry and provider isolation remain. Retry delay and maximum attempts now have validated configuration; final failed jobs expire/clear payloads while attempt history remains. No readable password/token/secret logging was introduced.

## SMTP status

The intended configuration remains Products SMTP authentication with Registration From alias and Products Reply-To, port 465 `ssl`; 587 `tls` is supported. No sender substitution, new mailbox, DNS change or insecure TLS option was introduced. Existing private mail configuration was preserved. The alias probe now uses the same dotenv-aware loader as HTTP/worker and is excluded from deployment packages.

**Actual SMTP authentication, alias acceptance, mailbox receipt and received From/Reply-To/authentication headers remain unverified:** no actual private mailbox password is configured. The previous verified TLS connection/greeting evidence is retained; it is not delivery evidence. Automated tests used capture and reserved recipients. No real mail was sent. Use [the exact private SMTP/worker instructions](email-configuration-guide.md); enter passwords directly in the private file, never in chat or Git.

## Security and verification

- 22 actual configuration-loading/precedence/isolation/production rejection checks.
- 5 actual MariaDB queue encryption/retry-delay/maximum-attempt/history checks, without SMTP.
- 290 new real browser checks (plus three client-route/reload/direct-portfolio loader checks): requested eight widths, desktop grids/mobile strips, last-card reachability, document overflow, password eyes, reduced-motion/failure loader, both admin menus, focus/escape/outside click, real two-factor login and backend logout/forget.
- Existing 68 administrative browser assertions and 8 password recovery/change/persistence browser groups passed. Recovery was rerun sequentially with fresh isolated fixture state after an initial shared-fixture overlap, not worked around by weakening authentication.
- Existing 158 + 48 MariaDB authentication/security assertions; 51 + 10 administration checks; 126 trusted-device/persistence checks; existing 16-worker concurrency groups passed.
- Trusted-device browser/restart and negative/concurrency suites were rerun with actual PHP/MariaDB, not mocked authentication.
- 220 PHP unit/security checks and 19 HTTP checks passed; frontend 13 tests, TypeScript and ESLint passed (seven existing component-export warnings).
- Composer audit reported no advisories after installing phpdotenv 5.8.1.
- Standard production build, shared-hosting build, deployment package and static artifact verification passed. Public site/portfolio regression passed, preserving all eight portfolio routes and PDF functionality.
- Owner HTTP containment remained effective. Production artifact was checked for its marker, disabled local exceptions and rejection of development settings.

Private actual rendered captures are in `%LOCALAPPDATA%/BlitzElements/foundation/phase22-screenshots/`: desktop/mobile homepage, login, recovery, both admin account menus and initial loader. Blank public login/recovery captures show eye controls without masks; authenticated captures redact password/code/QR/recovery secrets. Additional two-factor/trust screenshots from rerun Phase 2.1 tests remain in the sibling private screenshot directory. Captures are not shipped or committed.

Git ignores actual environment files and generic `*.env` overlays while retaining safe examples. Checked secret configuration paths were not tracked and had no matching Git history. Packaging rejects private configuration filenames and client secret markers; source maps/private settings are absent from public artifacts. No history rewrite or staging/commit was performed. This is not an independent exhaustive historical-secret scan, penetration test or accessibility certification.

## Checkpoint limitations

SMTP acceptance and received headers need the actual private password and owner receipt confirmation. The original browser-check screen's precise source remains unconfirmed; a branded application overlay cannot customize a challenge served before the application's HTML. Production still requires approved release/security operations and least-privileged infrastructure. The scope ends here: no Phase 3 purchase, registration or business-onboarding workflow was started.

## Implementation file inventory and preservation evidence

Created: `src/components/ui/password-input.tsx`, `src/components/common/ApplicationLoader.tsx`, `src/components/platform/AuthenticatedAccountMenu.tsx`, `.env.production.example`, `backend/bin/config-check.php`, `backend/tests/environment.php`, `backend/tests/environment-mail.php`, `scripts/test-phase22-browser.mjs`, `scripts/test-phase22-loader.mjs`, `scripts/capture-phase22-public.mjs`, this report and the environment guide. The actual private `backend.env` was created outside the repository, without copying credentials.

Modified: shared Navbar, SessionNavigationLink, Logo, Footer, AuthLayout/AuthPages, AccountSettings, AdministrationPage, root document shell, stylesheet, homepage/services/products/industries index routes; backend Config, Mail, RecoveryDelivery, MailTemplate and user-facing security strings; Composer manifest/lock; safe environment/PHP config examples, gitignore, startup/alias-probe and packaging scripts; the required foundation guides/reports. Existing user favicon and unrelated changes were preserved. All eight portfolio project implementations and their PDF assets were left intact.

Final private pre/post snapshots of owner `be_users`, `be_mfa`, `be_recovery_codes` and `be_trusted_devices` matched exactly. This includes password hashes, authenticator ciphertext and existing device state. No owner database write fixtures or schema migration were executed. Normal owner session files and registry were retained across service restart; no owner authenticated session was intentionally revoked. PHP syntax validation passed 68 files. The owner runtime diagnostic confirmed the dotenv selector is active, queue configuration is active and the existing encryption key is present, without printing its value. No SMTP password is present. Owner capture remains selected.


## Reproducing checks safely

Use the isolated Phase 2 configuration and a loopback frontend on 3002, with a distinct PHP port selected through `BLITZ_LOCAL_PHP_PORT`. Explicitly unset owner `BLITZ_ENV_FILE` and `BLITZ_MAIL_CONFIG_FILE` for the isolated servers. Never select the owner private PHP file in fixture commands. Existing `phase2-isolated.php` validates the exact database and capture/write-approval flags before fixtures are created.

```powershell
php backend/tests/phase2.php --isolated-data-approved
node scripts/test-phase2-browser.mjs
node scripts/test-phase2-recovery.mjs
node scripts/test-phase22-browser.mjs
node scripts/test-phase22-loader.mjs
node scripts/capture-phase22-public.mjs
php backend/tests/environment.php
php backend/tests/environment-mail.php --isolated-data-approved
php backend/tests/phase21.php --isolated-data-approved
node scripts/test-phase21-browser.mjs
node scripts/test-phase21-restart.mjs
php backend/tests/trust-negative.php --isolated-data-approved
```

Run shared-fixture browser consumers sequentially. Fresh fixtures are append-only and private manifests must track consumed codes; regenerate a fresh isolated run rather than resetting owner data. The trust-negative test intentionally alters only isolated fixture factors, so it runs after browser authentication. Existing database regressions select the same authorized isolated schema using `BLITZ_PHASE2_REGRESSION=1`; do not run old migration/reset suites on previous databases. Standard checks remain `npm run test:backend`, `npm test`, `npm run typecheck`, `npm run lint`, `composer audit --working-dir=backend`, `npm run build`, `npm run build:shared-hosting`, `npm run package:deployment`, `npm run test:shared-hosting`, and `npm run test:portfolio`.
