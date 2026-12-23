# Phase 3.1 controlled SMTP acceptance

Live delivery was explicitly authorized by the owner for one exact recipient.
That address and the mailbox password exist only in the external private SMTP
profile, not in this document, source, screenshots or Git. The ordinary development
profile and all automated regression fixtures remain in private capture mode.

## Actual first-stage evidence

### Earlier manual confirmation withdrawn

The owner subsequently reported checkout, login and recovery failures in ordinary
development and withdrew the earlier partial success confirmation. No manual
acceptance is claimed. The isolated subscriber remains active with a permanent
password, business and MFA, but is absent from the primary development database.
The fresh-account SMTP driver must not recreate or reset this identity. Historical
SMTP acceptance records do not prove delivery or functionality in ordinary development.

The earlier live QA process is no longer running. Port 3001 is occupied by a
development session started after that test; it is preserved until the owner stops
its terminal. No credentials or MFA are reset to regain automated access.

`scripts/phase31-existing-account-mail.ts` prepares the remaining safe mail check
for an activated subscriber. It requires explicit prior mailbox-receipt confirmation,
the single approved recipient and a free port before it can start its own supervised
session. It can resend a factual notice of the already-recorded permanent-password
setup event and exercise normal Forgot Password through the application. It never
changes the current password/MFA or consumes the recovery link. The owner must
confirm actual receipt and may complete recovery privately through the regular UI.
This remaining live check has not been executed.

The guarded local target is `blitz_phase3_test`; the persistent owner database and
production are not used. The approved address already had a pending subscriber
without a permanent password, MFA or a business. That identity and its prior
purchase were preserved. Checkout creates a genuine non-charging test order and
reuses the pending identity; Request Password safely supplies fresh continuation
credentials rather than deleting or recreating the subscriber.

The Node 22 supervised native application and its real encrypted outbox accepted
these messages through Hostinger SMTP:

| Message                                                            | SMTP result | Mailbox receipt             |
| ------------------------------------------------------------------ | ----------- | --------------------------- |
| Existing-pending-subscriber checkout confirmation                  | Accepted    | Awaiting owner confirmation |
| Registration verification link and Temporary Password continuation | Accepted    | Awaiting owner confirmation |

Nodemailer used the configured Products mailbox, TLS on port 465, the authorized
registration alias, registration sender name and Products reply-to. Acceptance
requires the approved recipient in the server's accepted-recipient result. No
message is sent directly outside the queue. Inbox arrival and visible sender alias
must be confirmed by the owner; SMTP acceptance alone is not delivery proof.

The live browser driver pauses **before consuming the verification link or
Temporary Password** until the owner confirms receipt. It never prints credentials,
records browser traces/video, takes screenshots of the live account, or writes
plaintext authentication material to reports. Credential/token inspection needed
to exercise the application happens in process memory from the still-encrypted
pending outbox; the existing worker performs delivery and clears payloads normally.

## Additional acceptance stages

After explicit receipt confirmation the controlled driver is designed to verify:

- Verification does not create an authenticated application session.
- Replacement through the dedicated login link invalidates the earlier credential,
  preserves verified status and does not extend the subscription.
- Permanent password setup sends a credential-free confirmation before native MFA.
- MFA enrollment, genuine business allocation and the database-backed owner dashboard.
- Logout and password plus fresh-MFA sign-in.
- Normal Forgot Password after permanent setup, queue delivery, single-use reset,
  unchanged MFA ciphertext and recovered-password login.

These stages must not be marked passed until executed. A second owner confirmation
must distinguish actual arrival of replacement, confirmation/security and recovery
messages from acceptance records. See the current verification report for results.

## Corrections discovered during acceptance

The live worker originally selected only Phase 3-specific receipt rows, while
standard recovery and security messages use the shared encrypted `enqueue` function.
The shared function now registers receipt metadata only within the exact authorized
Phase 3 test tuple; arbitrary live recipients are rejected before insertion.
Existing production 001–014 environments do not query new tables through this path.
Permanent onboarding password setup now queues a credential-free confirmation in
the same transaction as credential/version changes and audit recording.

Returning pending subscribers can hold earlier purchases. Per-checkout email audit
records now bind each browser-owned checkout to its own outbox delivery, without
changing immutable commercial snapshots or adding another migration. The customer
screen distinguishes a checkout confirmation from a Temporary Password email and
does not claim the latter was sent when an existing-identity purchase only sends
the former. Existing credentials are not reset by making another purchase.

## Controlled rerun and privacy

`scripts/phase31-live-smtp.ts --run` is a private local acceptance tool. It requires
the explicit isolated SMTP profile with exactly one approved recipient and refuses
to recreate or reset an already activated identity. Its non-secret progress and
receipt-control files are in `%LOCALAPPDATA%\BlitzElements\phase3`, outside Git.
Do not enable it in ordinary CI or automated fixture generation. Do not manually
set a receipt-confirmation control flag unless the owner has confirmed actual
mailbox arrival. Actual authentication values remain private and transient.

Existing administrator credentials/MFA, migration checksums, persistent owner data,
production records and infrastructure remain unchanged. No production mock checkout,
real payment provider, public setup endpoint or Phase 4 functionality is introduced.
