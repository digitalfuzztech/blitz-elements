# Phase 3.1 owner manual testing

**Manual acceptance is withdrawn.** The owner reports checkout, existing-subscriber
login and Forgot Password failures in ordinary development. Earlier isolated-profile
results and an earlier partial confirmation do not establish acceptance of that
runtime. Preserve the isolated identity and MFA; do not repeat registration or reset
credentials to bypass the profile/database mismatch. Follow the runtime-consolidation
audit and obtain the required database-preservation approval before retesting.

Use the isolated database only. Do not deploy this branch. Existing owner
accounts in `blitz-new-dev-testing` are not used or changed by this procedure.

1. Start MariaDB manually in XAMPP. Close any existing application terminal with
   Ctrl+C before starting another session. Do not stop MariaDB when stopping Blitz.
2. Run `npm run phase3 -- init` if migration 016 is pending in the isolated
   database. This uses the guarded native runner and idempotent fixture policy;
   **never** add `--reset-isolated-fixtures` for manual acceptance.
3. Choose private capture by opening a fresh PowerShell terminal:

   ```powershell
   $env:BLITZ_NATIVE_ENV_FILE = Join-Path $env:LOCALAPPDATA 'BlitzElements/phase3/development.json'
   npm run dev
   ```

   The terminal stays occupied. Open `http://localhost:3001`. The supervised mail
   worker starts with this explicit profile; no second mail terminal is required.

4. For **approved live SMTP**, first follow [private SMTP configuration](phase-3.1.md).
   Use `smtp-manual.json` instead of `development.json`. Enter the real Products
   mailbox password in the private local file, and approve/set only the exact
   recipient(s). Do not send random fixture messages to SMTP. If the profile is
   incomplete startup fails closed; return to capture or complete the private fields.
   Never copy production database credentials into this profile.
5. On the homepage or product listing choose **Choose Your Plan** on an eligible
   product, or open that product's details/pricing section. Confirm checkout
   selects the correct product. Products without an authorized fixture plan do
   not offer a purchase action. `/purchase` still offers all eligible plans.
6. Enter customer name, personal email, billing address, country and Phone.
   Search the country list, then change the dialing country independently. Confirm
   malformed numbers are rejected. In live mode use only the approved email.
   The business contact email will be collected separately later.
7. Review the server-generated amount, currency and duration, consent to the
   notice and continue to payment. Choose **Complete checkout — no charge**.
   This is a preview, not financial payment. Never enter card or bank credentials.
8. Check the completion screen: order reference, email, product, duration and
   summary should be correct. It must say queued/processing/retry until accepted.
   Capture mode must say **private local inbox**, not external delivery. For
   SMTP, confirm acceptance on the screen and independently confirm actual inbox
   receipt, sender alias, subject and links. Check spam if needed. Report receipt
   separately; acceptance alone does not prove it.
9. In capture mode, inspect the new private JSON file in
   `%LOCALAPPDATA%\BlitzElements\phase3\mail` using the local editor. The file
   contains email text/HTML and credentials; do not publish, screenshot, commit
   or paste it into chat. Match its order reference. External SMTP is not used.
10. Open the verification link. Select **Verify email**, then open the login page
    using the new-tab action. Verification alone must not log you in. Sign in with
    the original personal email and **Temporary Password** from the message.
11. Confirm only permanent-password setup is offered. Close the browser before
    completing it. Return to Login → **Request Password**, submit the email and
    wait for delivery. Replacements within 60 seconds receive the same generic
    response without another credential. The previous password must stop working;
    email verification must remain intact. Subscription expiry must not move.
    For activated accounts, use the unchanged **Forgot Password** flow.
12. Sign in with the replacement Temporary Password. Set a matching strong
    permanent password (12+ characters, uppercase, lowercase, number and symbol).
    Test the independent eye controls. Complete mandatory authenticator enrollment
    or challenge and save recovery codes privately.
13. Only now complete business setup. Search a parent category/niche, or choose
    Other and describe it. Provide name, address, country, separate business contact
    email and Phone. Optionally upload a valid PNG logo within the displayed limits.
    Save the draft, reload/close the browser and sign in with permanent password
    and MFA to confirm it resumes. Complete setup once. Repeated submission must
    not create a second workspace, owner relationship or subscription.
14. Confirm the genuine Main Business Owner overview: business classification,
    logo, purchase and expiry, account security and activity. Product execution
    remains closed. Sign out. Using an isolated, authorized Products Administrator,
    inspect Development Purchases, reconciliation, verification, onboarding,
    subscriptions and delivery/audit information. Internal Administrator permissions
    remain separate. Do not use/reseed persistent owner administrators for tests.
15. Press Ctrl+C in the original terminal. Both application and mail worker must
    stop; `http://localhost:3001` must stop responding. Closing the owning terminal
    must also end the supervised processes. XAMPP remains running under your control.

For bounded capture processing while the application is stopped:

```powershell
npm run phase3 -- mail
```

That defaults to private capture. For approved live processing use a fresh
terminal with `BLITZ_TEST_CONFIG_FILE` set to the absolute `smtp-manual.json`
path and `BLITZ_PHASE3_TEST_AUTHORIZED=1`, then run the same bounded command.
Do not enable live SMTP for any automated test command.

Stop at Phase 3.1 acceptance. No Phase 4, production preview, deployment,
owner-database migration or production initialization is authorized.
**Superseded local startup:** use the [Phase 3.2 consolidated manual procedure](phase-3.2.md#manual-owner-acceptance).
Ordinary development now uses the primary database and supervised worker without
temporary profiles. Previous manual acceptance remains withdrawn.

