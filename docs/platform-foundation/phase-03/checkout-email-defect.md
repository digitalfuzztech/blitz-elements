# Final checkout email defect correction

Investigated and corrected on 2026-12-23 in the consolidated local environment.
This is a final Phase 3 correction, not another subphase. No migration, new default
profile, new customer purchase, production operation, push or merge was required.

## Confirmed cause and purchase

Order **8**, checkout `ef776f385e4ae92e56fdd55218dc486d`, is for
`whatsapp-ai-chatbot` on the manual NPR 100 / 30-day development plan. Its order is
`paid`, development payment is `completed`, and exactly one active entitlement
exists. Business allocation awaits normal onboarding; stored expiry remains
2027-01-22 06:06:30 UTC. The identity is pending and unverified, with no permanent
password or completed business onboarding.

The recipient was not SMTP-approved. Registration outbox
`baaa643d287c13094309d73208032b65` was processed once using **spool** at
**06:06:32 UTC**, with a matching private capture outside Git. Its encrypted queue
payload was cleared afterward. `delivered` means capture completed, not external
email delivery. There was no SMTP failure/retry or acceptance for that job.
The original new-customer branch also lacked a separate purchase-confirmation event.

The verified Blitz Windows session contained both server and worker. Restarting
ordinary `npm run dev` again selected `blitz-new-dev-testing`, 19 migrations, SMTP
mode and the supervised worker. Hostinger host, 465/SSL, products authentication
mailbox, registration sender alias and private credentials were preserved.

## Implemented corrections

- New registrations queue both purchase confirmation and verification/temporary
  setup credentials in the existing purchase transaction.
- Completed pending purchases can resend both directly using the shared secure
  reissue implementation. Previous temporary credentials/links are invalidated;
  cooldown, purchase validity and browser binding are enforced. No repeated
  payment, duplicate identity or extra entitlement is created.
- Activated customers receive confirmation only; permanent password, MFA, owned
  business and completed onboarding remain unchanged.
- Resend audit events now include the purchase owner. Previously their null actor
  prevented the confirmation page from finding the resent message's receipt.
- The page reports each message's transport/status, explicitly says private
  capture is not external email, distinguishes SMTP acceptance from inbox receipt,
  and refreshes/polls both message states after resend.
- A private local operator supplies status/resend by completed checkout reference.
  It requires exact local write/target flags and refuses unapproved external
  resend before changing credentials or queueing mail. No HTTP input can authorize
  recipients. No source edit or new runtime profile is needed per mailbox.

An intentionally blocked persistent resend was checked against before/after
snapshots: the affected identity, setup credential and single order/payment/
entitlement were identical. The allowlist was not expanded implicitly. External
delivery for the affected recipient remains pending deliberate private approval.

## Private approval and resend

Stop development with Ctrl+C, then approve the controlled address privately:

```powershell
node --import tsx scripts/authorize-development-recipient.ts --owner-approved --recipient='YOUR_CONTROLLED_ADDRESS'
npm run dev
```

Restarting loads the updated private configuration into both server and worker.
In another terminal, resend the existing purchase:

```powershell
node --import tsx scripts/resend-checkout-mail.ts --checkout=ef776f385e4ae92e56fdd55218dc486d --resend --allow-write --database=blitz-new-dev-testing
```

Queueing is not SMTP acceptance. Read status without further writes:

```powershell
node --import tsx scripts/resend-checkout-mail.ts --checkout=ef776f385e4ae92e56fdd55218dc486d
```

The original browser completion page's **Request delivery again** button also
works. Do not purchase again. Pending customers must use the newest verification
link (30-minute expiry) and temporary password (24-hour expiry). Status output
never prints credentials or message contents. Inspect captures only using the
existing private `scripts/inspect-mail-capture.ts` operator.

## Actual SMTP evidence and inbox verification

The ordinary supervised worker sent a benign diagnostic to an **already approved**
mailbox. Subject: **Blitz Elements local checkout mail worker verification**.
Outbox `518103a4bf312806a1db7b49e41050e2` records `smtp`, one attempt, one successful
delivery and acceptance at **2026-12-23 06:19:19 UTC**. The approved recipient and
sanitized receipt are in
`%LOCALAPPDATA%\BlitzElements\consolidation\checkout-email-defect-smtp.json`.

This proves the configured Hostinger sender and actual persistent worker accepted
delivery for an approved recipient. It does not prove affected-recipient delivery
or inbox receipt. After approval/resend, wait for both statuses to become
`smtp_accepted`, then personally check Inbox, Spam/Junk and Gmail Promotions/All
Mail for sender `registration@blitzelement.com`. Expect purchase confirmation and
fresh verification/setup instructions. Continue activation from the newest email
without another payment. Activated customers should receive only confirmation.

## Regression results

Both TypeScript checks, all 49 unit/security tests and lint passed (zero errors;
seven existing warnings). The expanded domain suite passed 19 groups, including
approval/resend, cooldown, financial preservation and activated-customer
credential/business preservation. The original purchase suite passed 20 groups.
Actual isolated worker failure/retry, overlapping capture workers and expired
payload cleanup passed. Node 22 build and packaged browser onboarding passed;
the browser exercises resend, truthful capture status, unchanged financial records,
activation and login after restart. Its later resume step advances only the
isolated fixture beyond the resend cooldown; runtime cooldown is unchanged.

Codex-started application/worker processes are stopped at handover. No unrelated
account, business, administrator authority or financial record was changed.
