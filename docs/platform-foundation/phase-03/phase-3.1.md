# Phase 3.1 refinement — local acceptance

Branch: `phase3/mock-purchase-onboarding`. No commit, push, deployment, production
connection or persistent owner-database write is authorized or performed.

## Registration email diagnosis

The actual private `development.json` selected `MAIL_TRANSPORT=spool`, contained
no SMTP mailbox password, and did not configure the Hostinger SMTP host. The
previous `npm run dev` started Vite without a mail worker. The previous bounded
`phase3 mail` command forcibly selected capture. Checkout therefore enqueued
encrypted messages; it did not send them externally.

Read-only inspection confirmed `DATABASE() = blitz_phase3_test` on local XAMPP
MariaDB 10.4.32. At inspection there were 3 pending jobs with zero attempts,
14 expired jobs with zero attempts, and 150 delivered records. With this profile,
“delivered” meant private file capture, not SMTP acceptance or mailbox receipt.
Expired credentials/messages are replaced through Request Password, never revived.

## Delivery modes and private configuration

Automated tests always use private capture. `npm run dev` now owns an additional
foreground-session child, `scripts/phase3-mail-worker.ts`, only when the explicit
isolated Phase 3 profile is selected. It uses no additional HTTP port. The
existing Windows Job Object contains this descendant. Application shutdown stops
the worker; MariaDB remains manually controlled. Ordinary owner/production startup
does not start this test worker.

Create a disabled, external SMTP profile with:

```powershell
npm run phase3 -- prepare-smtp
```

Exact private file on this machine:
`C:\Users\Aashish Risal\AppData\Local\BlitzElements\phase3\smtp-manual.json`.
The matching existing `MAIL_PASSWORD` was copied privately from the existing
Hostinger mailbox configuration; its validity has not been tested externally.
If it must be corrected, enter the **Products mailbox SMTP password** into
`MAIL_PASSWORD` there using the local editor. Do not paste it into chat, place it
in Git, or reuse an account login password. Keep the fixture tuple and key.

After approval of the exact test recipient, set these private fields:

```text
MAIL_TRANSPORT=smtp
MAIL_HOST=smtp.hostinger.com
MAIL_PORT=465
MAIL_ENCRYPTION=ssl
MAIL_USERNAME=products@blitzelement.com
MAIL_FROM=registration@blitzelement.com
MAIL_FROM_NAME=Blitz Elements Registration
MAIL_REPLY_TO=products@blitzelement.com
MAIL_SENDER_CONFIRMED=1
BLITZ_PHASE31_LIVE_SMTP_AUTHORIZED=1
BLITZ_PHASE31_SMTP_RECIPIENTS=EXACT_APPROVED_ADDRESS
APP_URL=http://localhost:3001
APP_PUBLIC_URL=https://blitzelement.com
```

These are **JSON fields**, not a second dotenv file. `APP_PUBLIC_URL` supplies
public brand-image URLs; action links stay on the exact local `APP_URL` origin.
The generated profile is disabled (`...AUTHORIZED=0`) and has an empty allowlist.
Preparation copies a password only when matching Hostinger SMTP credentials from
the existing private sources are unambiguous; otherwise it leaves the field blank.
Incomplete live configuration fails closed. Wildcards, arbitrary
recipients, owner database targets, non-loopback database hosts, production and
non-local application origins cannot enable live Phase 3 delivery.

Use a fresh terminal:

```powershell
$env:BLITZ_NATIVE_ENV_FILE = Join-Path $env:LOCALAPPDATA 'BlitzElements/phase3/smtp-manual.json'
npm run dev
```

SMTP processing only considers jobs explicitly created for SMTP, then decrypts
privately and checks the exact approved recipient before claiming. Existing
capture jobs are never promoted to live SMTP. Capture processing likewise does
not consume SMTP jobs. TLS validation remains enabled. An SMTP acceptance receipt
requires Nodemailer's accepted-recipient result; it is not evidence of inbox
receipt. No real external delivery has yet been verified in this refinement:
approved recipient authorization, actual SMTP acceptance and receipt confirmation
remain required.

Queue states shown to the customer distinguish queued, processing, retry pending,
permanent failure, private capture and SMTP accepted. The confirmation polls only
its browser-bound order. Previously processed jobs without sufficient transport
evidence have an explicitly unconfirmed delivery state. Retry limits, encrypted
payloads, expiry cleanup, stable message IDs and the existing connection-scoped
worker lock remain in force. Acceptance receipts avoid resending a job after a
receipt was persisted but queue acknowledgement failed. SMTP cannot provide
strict exactly-once delivery across an ambiguous network/process failure.

## Checkout and onboarding

Eligible product cards, listing pages, details and pricing sections show
**Choose Your Plan** only when the server exposes the isolated selection policy.
Public product slugs are mapped explicitly to canonical catalogue codes. The
query preselects the product; the server checks product/plan pairing and resolves
pricing, duration, features and availability. A stale checkout for another
product cannot override the selection.

Customer checkout uses a single non-charging confirmation action, order summary,
processing/retry handling and a branded completion screen. It clearly states
that no money is charged. Internal simulation outcomes and reconciliation remain
available only behind the original isolated gate. `checkout-provider.ts` defines
the non-charging adapter boundary; no real provider is implemented. Production
preview is **not enabled**: the original production-denial policy remains intact.
No production financial receipt or publicly usable fulfillment bypass is added.

`libphonenumber-js` 1.13.19, full metadata, supplies the country/calling-code list
and common browser/server E.164 validation. Country and phone country are separate
ISO-backed selections, searchable with keyboard-accessible comboboxes. A change
of residence country defaults the dialing selection; it can be changed separately.
Previously stored country/phone values are not rewritten. New checkout writes
require a valid country and phone country. Draft metadata stores ISO country,
phone country and optional custom business classification without extra columns.
See the [library documentation](https://www.npmjs.com/package/libphonenumber-js).

The mandatory order is now: verify email → Temporary Password login → permanent
password → native MFA → business details/logo → Main Business Owner dashboard.
Business draft/upload APIs require the native MFA-authenticated stage; restricted
sessions cannot use them. Returning active subscribers retain their credentials.

New Temporary Passwords are hashed, valid for at most 86,400 seconds, single use,
and restricted to pending subscriber setup. Existing credentials are not silently
extended. Replacement rotates the credential and verification token atomically,
revokes existing setup sessions, cancels the previous pending email payload and
records an audit event. Per-user locking plus a 60-second replacement cooldown
serializes concurrent requests. Verified contacts stay verified; subscription
expiry never changes. Active permanent-password accounts and platform admins do
not receive onboarding passwords. Responses remain generic, with the existing
IP/email rate limits and CSRF/origin protections.

Registration and replacement mail use branded HTML, the official logo, real
purchase snapshot, personal login email, verification action, Temporary Password,
24-hour validity, support and next steps. Business-completion mail uses the same
brand treatment. Legacy administrator/security templates retain PHP compatibility.

The central business catalogue adds more than 80 stable categorized niches while
retaining all old identifiers. Search includes the parent category. Other requires
a custom description. The business record stores its human-readable classification,
the profile stores the stable niche identifier, and the linked onboarding draft
retains country/custom metadata. No industry dashboard is launched.

## Additive migration

`016_onboarding_delivery.sql` adds only:

- `be_onboarding_reissue_limits`: per-user atomic replacement cooldown.
- `be_phase3_mail_receipts`: transport identity and acceptance timestamp.

Applied only to `blitz_phase3_test` using the native migration runner. Migrations
001–015 are immutable. No owner/production migration or account reseeding occurs.
Any future rollout needs separate approval, backup and migration review; do not
run production migrations or initialization as part of application startup/build.

## Acceptance evidence and outstanding gates

The later owner-authorized SMTP continuation and the now-completed original
six-cycle lifecycle checks are recorded in [current verification](verification.md)
and [SMTP acceptance](smtp-acceptance.md). The earlier blocker description below
is checkpoint history. Production review now targets the [Ubuntu VPS](vps-deployment-handover.md).

See [verification](verification.md) for executed results and screenshots, and
[manual testing](manual-testing.md) for the full owner procedure. External SMTP
authentication, alias acceptance and actual receipt remain an explicit manual
gate. The existing owner-started process on port 3001 must be closed before the
updated six-cycle lifecycle test can run; it is not terminated automatically.
Phase 4 and production rollout remain out of scope.
