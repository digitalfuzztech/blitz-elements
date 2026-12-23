# Final Phase 3 manual verification

## Start and stop

1. Start MariaDB manually in XAMPP.
2. Open the project in PhpStorm and run `npm run dev`.
3. Open `http://localhost:3001`. Startup reports development mode, the persistent
   `blitz-new-dev-testing` database, 19 migrations and the supervised mail worker.
4. Ctrl+C or closing the terminal stops the application and worker. MariaDB is
   manually controlled. A duplicate start must report the owning listener and exit.

No profile switch or migration command is required for ordinary use. Private
configuration is `%LOCALAPPDATA%\BlitzElements\native\owner.json`; `.env` is legacy
reference and is not loaded by native startup/build. Do not put secrets in Git.

## Private mail tools

List captured message filenames without printing their contents:

```powershell
node --import tsx scripts/inspect-mail-capture.ts
```

Inspect one message only in your private local terminal:

```powershell
node --import tsx scripts/inspect-mail-capture.ts --read=CAPTURE_FILENAME.json
```

Use a filename from the list. The command accepts only capture filenames confined
to the external configured directory. Output may contain credentials or links;
never copy it into reports, screenshots, issues or public pages.

To authorize an additional mailbox you control, stop the session and run:

```powershell
node --import tsx scripts/authorize-development-recipient.ts --owner-approved --recipient=YOUR_CONTROLLED_ADDRESS
npm run dev
```

This updates only the finite private recipient list. It does not send or resend
mail. Request a new message through the ordinary workflow afterward. Other
recipients continue through checkout with private capture. Inspect truthful queue,
capture and SMTP acceptance states; personally confirm inbox receipt separately.

For a completed purchase, the completion page's **Request delivery again** now
resends confirmation plus fresh setup instructions for a pending customer, and
confirmation only for an activated customer. After private recipient approval and
restart, an operator can also run:

```powershell
node --import tsx scripts/resend-checkout-mail.ts --checkout=COMPLETED_CHECKOUT_REFERENCE --resend --allow-write --database=blitz-new-dev-testing
```

Omit `--resend --allow-write --database=...` to inspect status without mutation.
The operator refuses an unapproved recipient before changing credentials. See the
[actual purchase diagnosis and SMTP evidence](checkout-email-defect.md). Do not
purchase again. SMTP acceptance remains separate from personal inbox receipt.

## Checkout and customer onboarding

1. Choose a product/plan from the existing public purchase action.
2. Enter contact details, country and phone. Move back to plans and change the
   selection; confirm that relevant details remain. Continue to payment, return
   to details, correct them and continue again. The old quote is superseded.
3. Complete the explicitly non-charging development checkout. Refresh and repeat
   submission: the completed order must remain single and immutable.
4. For a new controlled address, inspect its private registration message. Verify
   email, use the expiring temporary password, establish a permanent password,
   enroll MFA, save recovery codes privately and complete business setup.
5. Logout and sign in again with the permanent password/MFA. Confirm the same
   business and entitlement. Test an additional purchase only after authenticating
   the existing identity, and select an existing owned business.
6. Existing genuine subscriber/administrator personal login is owner-only. Never
   reset credentials just to facilitate acceptance.

## Products Admin Product Testing

1. Sign into the existing Products Admin and open Product Testing in its sidebar.
2. Use Account Security to reauthenticate with the password and a fresh
   authenticator code before sensitive writes.
3. Create two fictional test businesses with different centralized business types.
   Add appropriate logo/contact/country/address data. Switch and reload; each
   selection and data set must remain independent.
4. Edit a business/type. Inspect product availability and the industry template.
   Unfinished products must remain non-executable.
5. Reset only a selected workspace by entering its exact name. Archive another.
   Genuine customer businesses must never appear as editable test contexts.
6. Return to Products Administration. The actor is still Products Admin; no extra
   login, customer account, order, payment or subscription was created.

## Complimentary Add Customer

1. Open Customers → Add Customer and reauthenticate with password/fresh MFA.
2. Enter genuine intended recipient details manually; no example company is seeded.
3. Deliberately choose selected products, all current products, or all current and
   future products. Select indefinite or dated validity and record authorization.
4. Inspect delivery. The recipient follows the same verification, temporary login,
   permanent password, MFA/recovery-code and business setup flow as any customer.
5. Confirm the ordinary customer workspace labels the grant as complimentary and
   does not fabricate paid sales/subscriptions.
6. For an existing activated customer, explicitly supply its active owned business;
   verify credentials and MFA remain unchanged. Never attach an unrelated tenant.
7. Inspect grant scope/history. Suspend and restore a controlled grant; verify
   access changes. Revocation is permanent; restore does not extend an old expiry.

## Recovery and security

Use Forgot Password normally. A lost authenticator plus lost recovery codes uses
Recovery Assistance. Products Admin records two independent identity checks and
fresh assurance. Owner/high-risk requests require a different Internal Admin's
review before recovery. Instructions go only to the established verified contact;
the customer personally creates the new password and enrolls MFA again.

Protected platform recovery is a separate private operator process with independent
review references. Do not use customer assistance to recover administrator accounts.
Trusted devices do not replace fresh MFA for sensitive administrator actions.

## Reproduce automated checks

Ordinary source checks do not require database fixtures:

```powershell
npm run typecheck
npm run typecheck:backend
npm test
npm run lint
npm audit
npm exec --yes --package=node@22 -- node scripts/build-node.mjs
npm exec --yes --package=node@22 -- node scripts/test-final-public.mjs
```

Database/browser suites require their explicitly isolated private test profiles.
Use `scripts/prepare-phase3-regression.ts --isolated-regression-approved --phase35`
for `blitz_phase3_final_regression_test`, and the prepared native final-complete
profile for `blitz_typescript_final_complete_test`. These are automated-test
profiles, not alternate ordinary development environments. Never point fixture
suites at the persistent database or the preserved original subscriber source.

The [final report](final-report.md) records executed suites and their limits.
Deployment is postponed; these instructions authorize no production operation.
