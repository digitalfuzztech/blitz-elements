# Phase 3 manual acceptance

**Use [the Phase 3.1 manual procedure](manual-testing-phase31.md).** It replaces
the business-first order, 20-minute credential and separate-worker instructions
below. The earlier Phase 3 checklist is retained as checkpoint history.

Use fictional customer details. Tests and this journey use only
`blitz_phase3_test`, never `blitz-new-dev-testing`. Existing owner administrator
credentials and authenticator records have not been copied, reset or reseeded.
Keep production disconnected. No real mail is sent in this profile.

## Prepare the isolated local profile

Start MariaDB manually in XAMPP. From the project in a **fresh** PowerShell
terminal, initialize the already guarded isolated profile (safe to repeat):

```powershell
npm run phase3 -- init
```

This verifies the exact local XAMPP instance before creating the specific test
database, applies migrations 001–015 using the native runner, and creates only
clearly labelled NPR 100 / 30-day development plans if absent. Existing migrations
are checksum-verified. It never migrates the persistent owner database. Do not
use `--reset-isolated-fixtures` for acceptance; that option explicitly destroys
only this isolated fixture database and was used for initial migration testing.

The command creates private files outside Git:

```text
%LOCALAPPDATA%\BlitzElements\phase3\test.json         (automated artifact tests, port 3197)
%LOCALAPPDATA%\BlitzElements\phase3\development.json  (manual native application, port 3001)
%LOCALAPPDATA%\BlitzElements\phase3\mail\              (private captured recipient emails)
```

The fixture MFA/mail encryption key is for this isolated database only. Never copy
it into owner or production settings. Existing private files are preserved; the
init command adds a missing self-reference to the exact Phase 3 manual profile
only. Mixing exported owner credentials/aliases with this profile may fail closed;
use a fresh shell rather than changing owner secrets.

## Complete the journey

1. In the development terminal select the private Phase 3 profile and start the
   ordinary foreground application:

   ```powershell
   $env:BLITZ_NATIVE_ENV_FILE = Join-Path $env:LOCALAPPDATA 'BlitzElements/phase3/development.json'
   npm run dev
   ```

   The existing Windows Job Object supervision remains in charge. This is one
   native application at `http://localhost:3001`; PHP and detached workers are
   unnecessary. The owner profile remains unchanged. Do not start a second app.

2. Open `http://localhost:3001/purchase`. Choose an explicitly labelled development
   plan. Public product pages still advertise their original availability.
3. Complete the personal name/email/telephone and billing fields. The personal
   email becomes the sign-in/contact identity. Read and acknowledge the displayed
   development terms/privacy notice. Continue to mock payment. Never enter card,
   bank or wallet credentials; the form does not request them.
4. Try pending, failure or cancellation, then retry the **same** checkout with
   success. Confirm the reference and server-calculated plan/amount. Unpaid quotes
   expire after 30 minutes; use “Start a new test checkout” if needed. After
   success, “Replay test confirmation” safely repeats the acknowledgement without
   another subscription.
5. In a second terminal process the existing encrypted queue to local capture:

   ```powershell
   npm run phase3 -- mail
   ```

   It processes at most 20 eligible jobs and exits. Repeat if fixture jobs were
   ahead of yours. Open the private mail directory printed by the command. Each
   JSON file contains recipient, branded HTML/text and delivery ID. Inspect the
   intended recipient's body privately; do not paste it into Git, screenshots,
   issues or chat. Setup credentials expire after 20 minutes, verification links
   after 30 minutes. Local capture is not proof of live SMTP delivery.

6. Open the verification link privately. Click **Verify email** on the branded
   screen. The fragment is removed from the address bar. Verification creates no
   authenticated session. A used/expired verification link must be rejected.
7. Use **Open sign-in in a new tab**, then sign in using the personal purchase email
   and the one-time setup credential from that email. You should reach
   `/onboarding`, with administrative/product APIs inaccessible.
8. Choose an industry and save business name/address/contact email/contact number.
   The business email is not the login email. Optionally upload a PNG logo up to
   512 KB and 1024×1024 pixels; remote URLs and executable formats are rejected.
   Use **Save business details** before leaving.
9. Close the browser midway. Return to `/purchase/continue` and request instructions
   for the same personal email if the one-time credential was already consumed
   or expired. Process local mail again and use the replacement credential. The
   previous credential/link is invalidated; the purchase/draft remain. If a
   permanent password was already set, use that password and your authenticator
   instead. No new payment or identity is required.
10. Set matching permanent passwords with at least 12 characters, uppercase,
    lowercase, a number and a symbol. The server additionally enforces its
    12–1024-byte bounds. Test the independent visibility controls. Save and continue.
11. Enroll through the existing authenticator screen. Scan the private QR or use
    the manual key, enter a current TOTP code, and save the one-time recovery codes
    privately. Never put these in evidence. Return to setup. If fresh MFA has
    aged beyond five minutes, confirm password and factor at `/account/security`,
    then return to `/onboarding`.
12. Complete setup. The native transaction creates one namespace/business/Main
    Owner and attaches the same verified identity's valid pending mock purchases
    to that workspace. You should reach `/business`, showing genuine business,
    plan, subscription dates, activities and security notifications. Product
    execution is still unavailable. Repeating completion must not create another
    workspace. `/account/security` retains normal security controls and logout.
13. Inspect the records using an **isolated** products-administrator account.
    Existing owner-database admin credentials are not accounts in this database.
    If needed, provision an invitation privately:

    ```powershell
    npm run phase3 -- invite-products YOUR_ISOLATED_ADMIN_EMAIL
    npm run phase3 -- mail
    ```

    Activate from capture, choose your own permanent password and enroll MFA.
    No admin password is seeded. On `/admin/products`, use **Development Purchases**
    for order/reconciliation/verification/setup/subscription/delivery/audit state,
    search, status, sort and pagination. All values are marked simulated. Existing
    subscriber/business views show the central records. Internal administrators
    receive no products-admin permissions.

14. Press Ctrl+C (or close the owning terminal). Confirm `localhost:3001` no longer
    responds. The foreground worker command should already have exited. Keep
    XAMPP/MariaDB manually controlled. Nothing should remain detached.

To return to the unchanged ordinary owner workflow, close the Phase 3 terminal
and open a fresh terminal without `BLITZ_NATIVE_ENV_FILE`. Do not migrate the owner
database to 015 without separate approval and a verified backup.

## Troubleshooting and boundary

An unavailable product/plan or missing mock authorization remains closed; do not
change readiness flags to make checkout work. If a credential expires, request
continuation rather than purchasing again. If local capture is empty, inspect
queue status with the private CLI and process another bounded batch. Queue retries
retain the purchase and encrypted payload; never expose a public setup endpoint.

No production rollout is authorized. A future rollout needs an approved backup,
schema review, real-provider verification and separate release policy; this
fixture-only gateway cannot be enabled in ordinary production. No real payment
provider, team invitation screen, industry dashboard, product execution, custom
permission builder, impersonation or Phase 4–6 feature is included.
