> Historical evidence only. Superseded by the [final Phase 3 report](../final-report.md).
> Standalone testing accounts, permissions, credentials and workspaces described below have been removed.
> Historical screenshots of the retired accounts were removed.

# Phase 3.4 verification and manual acceptance

## Approved local cutover — 22 December 2026

The owner explicitly approved migration 017 and both tester records, plus stopping
the verified development session. A refreshed full backup restored successfully
and passed isolated 016→017 rehearsal before primary was changed. Only 017 then
applied to `blitz-new-dev-testing`: all 17 checksums, schema and safe rerun passed.
The original 16 ledger rows remain unchanged. Existing records matched the
reviewed restoration clone; the private profile/encryption key were unchanged.
Subsequent read-only comparison across 22 account/security/business/financial/
audit tables passed. No password reset, MFA reset, administrator reseed or
production operation occurred.

The six **current** Windows ConPTY cycles passed against the normal consolidated
runtime with 017 and its supervised SMTP worker: three Ctrl+C, terminal close,
supervisor termination and npm-owner termination. Each stopped its two owned
application processes and released port 3001 in 0.31–0.71 seconds after the
shutdown action. The separate isolated duplicate-start/native-launch test passed.
The recovery-email probe was explicitly skipped; no unnecessary live test mail
was requested. XAMPP/MariaDB remained untouched.

Both actual tester records are now provisioned as pending identities. Their
Argon2id temporary hashes matched the owner-supplied local credential in a
read-only check, without consuming activation; both expiry intervals are exactly
86,400 seconds. CLI reruns reused both identities. No platform roles, orders or
paid entitlement were created. Plaintext bootstrap fields in the private files
were cleared afterward. Approval is already obtained; do not ask for it again.
Read the [executed provisioning plan](migration-plan.md). Actual first-use,
permanent-password and MFA manual acceptance remains pending.

## Isolation

New mutable cases use `blitz_phase34_test` and the external
`%LOCALAPPDATA%\BlitzElements\phase34\test.json` capture profile. Existing suites use
`blitz_phase3_regression_test` or `blitz_typescript_migration_test`, never the owner
database or preserved `blitz_phase3_test` subscriber source.

Artifact HTTP tests use dedicated loopback ports 3197 (Phase 3/3.4) and 3196
(native identity/administrator suites). They refuse an occupied port and never
reuse the ordinary development listener on 3001. One initial authority regression
used its older profile's port 3001, encountered the existing owner runtime and
failed with 401; it was corrected to the dedicated profile and passed. No test
identity was inserted in primary, no owner password/MFA was reset, and the
preexisting development session was initially left untouched. It was later
stopped only after the owner's explicit approval, for the current lifecycle run.

Private fixture secrets/links are not printed or placed in screenshots. New
notifications were tested through controlled capture only. The owner's separate
ordinary Forgot Password receipt confirmation is retained as real mailbox evidence.

## Executed checks

| Check | Actual result |
| --- | --- |
| Unit/policy suite | 47 passed, zero failed; includes contact-bound grants, independent evidence, fresh MFA and shared templates |
| Phase 3.4 real SQL | Final run: 26 behavioral groups passed, zero failed |
| Node 22 Phase 3.4 browser | Final run passed: temporary/permanent password, mandatory MFA, Remember Me/trusted-device restart login, fresh-MFA sensitive-action denial, persistent industry selection, customer/role-specific dashboards, independent assisted recovery, tester suspension/revocation and new customer MFA |
| Phase 3 existing domain | 20 real-database behavioral groups passed with migration 017 |
| Phase 3 existing browser | Full purchase-to-business journey, interrupted continuation, permanent-password login after restart and existing MFA passed |
| Native database foundation | 17 checksums, full schema, safe rerun, partial/checksum rejection, lock exclusion, rollback and eight concurrent operations passed |
| Native identity/completed services | Password reset/contact replay, preserved ordinary MFA, provisioning, trusted-device policies, payment/renewal concurrency and tenant/release protections passed |
| Task/Platform foundations | Existing SQL/tenant/concurrency suites passed; public execution stayed closed |
| Native session authority | Role/version, suspension, expiry and revocation passed using dedicated artifact port |
| Administrator artifact | Existing internal/products dashboards, role separation, recovery/contact forms, Remember Me and trusted-device assurance passed |
| Public artifact | 49 routes, portfolio, print/PDF, metadata/headings, 404 and responsive checks passed |
| Portfolio browser | Eight projects, gallery behavior, responsive layouts, animation and reduced motion passed |
| TypeScript | Final frontend/backend checks passed |
| Lint | Zero errors, seven preexisting React-refresh warnings after formatting corrections |
| Dependencies | `npm audit`: zero reported vulnerabilities; no new dependencies |
| Node 22 artifact build | Passed using existing private Node 22.24.0; private operators packaged; no native password addon |
| Backup/restoration/rehearsal | Refreshed backup/restoration and clone rehearsal passed; approved primary 017 and 22-table preservation comparison passed |
| Current ordinary dev preflight | Passed against primary at 017, checkout enabled, same primary SMTP worker, Phase 3.4 enabled |
| Current Windows lifecycle rerun | All six cycles passed; duplicate-start rejection/native launcher check also passed |
| Packaged private operators | Artifact-only migration plan/status/rerun, administrator invitations, controlled queue delivery and tester provisioning/idempotence passed from an unrelated working directory |
| Production transport artifact | Separate rerun passed: plain HTTP/spoof denial, certificate-verified HTTPS proxy, client-header sanitization, protocol/host/client-IP rejection and Windows named-pipe denial; Linux positive Unix-socket case not executed on Windows |

Initial unit failures were stale migration-count expectations and strip-only
constructor syntax introduced by a newly imported module; both were corrected.
An added packaged-operator fixture initially failed its cleanup filename allowlist;
cleanup was corrected and the rerun passed. The strengthened browser initially
expected a detailed denial code, but the existing administration dispatcher
normalizes authorization failures to `forbidden`. The test now checks that
contract and the fresh-authenticator instruction before proving reauthentication
allows the reviewed action. Repeated isolated runs also exhausted their shared
public abuse window; the fixture harness now clears only the exact isolated
database's rate-limit records before each run. Production limits were not changed.
A browser-only rerun without fresh core fixtures correctly refused repeating
already-completed MFA enrollment; use the documented core-then-browser sequence.
An initial transport diagnostic assertion failed while artifact tests overlapped;
the separate rerun passed. These failed runs are not counted as successful checks.

Final Phase 3.4 SQL/browser exit codes were both zero at
2026-12-22 09:39 UTC. Private sanitized exit-code evidence is in
`%LOCALAPPDATA%\BlitzElements\phase34\final-browser-result.json`.
After completion no Codex artifact listener remained on 3196, 3197 or 3198.
The owner development session was restarted externally during the earlier
isolated work; that verified listener (PID 37212) was later stopped through its
supervisor only after explicit owner approval. Its original primary profile/key
were preserved. The new six-cycle results are recorded separately from historical
Phase 3.2 results in private `native/consolidated-lifecycle.json`.

## Reproduce isolated checks

```powershell
$env:BLITZ_PHASE3_TEST_AUTHORIZED = '1'
$env:BLITZ_TEST_CONFIG_FILE = Join-Path $env:LOCALAPPDATA 'BlitzElements/phase34/test.json'
node --import tsx scripts/test-phase34.ts
node --import tsx scripts/test-phase34-browser.ts
```

The database/profile already exist. A fresh test setup can use
`node --import tsx scripts/prepare-phase3-regression.ts --isolated-regression-approved --phase34`.
Use Node.js 22 for the artifact browser command. Run the commands sequentially;
each core run prepares fresh private browser fixtures. The proxy-artifact suite
also uses 3197 and must not overlap this browser suite.
No existing database is dropped. Test fixtures never belong in primary. Close the
test terminal before ordinary development so inherited test selection cannot leak.

## Manual acceptance — ready for the owner

1. Stop the existing project terminal. Start XAMPP MariaDB manually and run
   `npm run dev` in a fresh PhpStorm terminal. No profile selection is needed.
   Confirm primary database, migration 017 and the supervised worker in startup.
2. Sign into the existing Products Admin with its existing password/MFA. Open
   Account Recovery. The new permission changes require fresh sign-in; credentials
   and enrolled authenticators are preserved.
3. In an anonymous browser, open the login/recovery help link and request assistance
   for an authorized controlled test customer. Keep the reference. Verify that
   arbitrary/protected identifiers do not reveal account existence or permit recovery.
4. Reauthenticate the administrator, record two independent checks and a non-secret
   evidence reference, confirm the exact target, and record the reason. Main-owner
   or takeover cases must wait for independent Internal Admin approval.
5. Complete the controlled recovery. Check queued/accepted/received separately.
   Do not recover the genuine subscriber merely to exercise a destructive security
   test; use the isolated fixture workflow unless a real case is explicitly approved.
6. Customer follows the unique link, personally sets the permanent password,
   signs in, enrolls a new authenticator, verifies the code and saves new recovery
   codes. Old password/devices/sessions/codes must fail. Original business,
   membership and subscription must remain.
7. Sign in separately as each newly provisioned Product Tester using the privately
   supplied local temporary credential. Establish an individual permanent password,
   enroll MFA, save recovery codes and reach Product Testing Dashboard without
   purchase or customer business onboarding.
8. Switch multiple supported business categories, reload, sign out, restart the
   application and return. Testing contexts persist separately; no customer or
   other tester workspace can be selected. No product execution/provider action
   is available before its technical release gate permits it.
9. Internal Admin reviews, suspends and revokes tester authorization. Products
   Admin ordinary subscriber/recovery controls cannot modify tester identities.
10. Verify the genuine customer workspace, existing purchase/onboarding/recovery
    workflow, role-appropriate navigation, mobile drawer, keyboard controls,
    reduced motion, security menu, public portfolio and PDF.
11. Press Ctrl+C or close the owning terminal. All owned application/mail processes
    must stop. Do not stop XAMPP/MariaDB. Explicitly confirm manual acceptance;
    automated results and historical email receipt are not substitutes.

## Sanitized screenshots

- [Tester desktop](../phase34-screenshots/tester-dashboard-1440.png)
- [Tester mobile](../phase34-screenshots/tester-dashboard-390.png)
- [Customer desktop](../phase34-screenshots/customer-dashboard-1440.png)
- [Customer mobile](../phase34-screenshots/customer-dashboard-390.png)
- [Recovery management desktop](../phase34-screenshots/recovery-management-1440.png)
- [Recovery management mobile](../phase34-screenshots/recovery-management-390.png)
- [Internal tester administration](../phase34-screenshots/tester-administration-1440.png)
- [Internal tester administration mobile](../phase34-screenshots/tester-administration-390.png)

Screenshots contain only isolated fixture identities. No real customer or owner
data, password, code, authenticator QR/secret or activation/reset link is shown.

## Remaining acceptance boundary

Primary 017/provisioning approval is obtained; migration, both pending tester
identities and current Windows lifecycle verification are complete. Manual
owner confirmation remains required. No production deployment or new actual
product/provider functionality is authorized. All Codex-owned servers/workers are
stopped after testing; the approved previous owner session was also stopped.
