# Owner-approved future phase addendum

Recorded during Phase 2. This supplements the original roadmap; it does not renumber, merge or implement subsequent phases.

## Phase 3: development purchase and resumable onboarding

Use a clearly labelled development-only mock gateway with no funds transferred. Production must reject mock authorization. Future real provider interfaces may accommodate eSewa, Khalti, cards and bank transfer; no real provider is implemented now.

Future sequence: choose product → purchase information and real owner email → mock payment → server-recorded successful mock purchase → registration email from an actually authorized registration@blitzelement.com sender → registered login ID, generated temporary bootstrap credential and verification link → verify email → login → required security/password/MFA/business setup → authorized workspace. This is not enabled in Phase 2.

Temporary bootstrap credentials must be cryptographically generated, hashed, expiring, single-use/restricted, replaceable through authorized recovery and never become permanent passwords. Do not store readable credentials or put passwords in URLs. Mail delivery must protect the credential payload. Retain current stronger password/MFA/session controls.

Onboarding must resume while the purchase remains valid. Persist purchase reference/validity, registered email, email verification, activation, password replacement, MFA and onboarding states. Reissue an expired bootstrap credential securely without duplicating account or business. Use transactional idempotency and verified purchase-to-owner binding.

Collect business type/name/logo/address/business email/business phone, new permanent password and confirmation. Distinguish owner login email, owner contact email, business contact email and synthetic team identifiers. Business email never implicitly becomes the owner login. Future password replacement must require uppercase, lowercase, number, symbol, matching confirmation and an appropriate minimum, retaining stronger existing requirements and mandatory MFA.

## Phases 4 and 5

Phase 4 retains Main Owner team management, Co-owner/Manager/Staff creation, synthetic login IDs, duplicate handling, secure invitations and lifecycle. Phase 5 retains checkbox permissions, delegation limits, protected Main Owner, Co-owner restrictions, departments/reporting hierarchy, manager/staff scopes and comprehensive tenant isolation. These interfaces were not built in Phase 2.

## Phase 6: industry starting layouts and authorized widgets

Business type from Phase 3 determines the starting subscriber dashboard template, not one generic layout for every industry. Travel/tour may later arrange inquiries, bookings, departures, leads, follow-ups and team activity. Salon/beauty may arrange appointments, visits, staff schedules, service inquiries and follow-ups. Also support retail, e-commerce, restaurants, hospitality, education, healthcare, real estate, professional services, technology, media/entertainment and other configurable types.

A future reusable widget system supports adding/removing, rearranging, resizing where supported, preferences, restoring industry defaults and saved layouts. Templates/layouts do not grant product entitlements or permissions. Unimplemented operations cannot appear as working widgets or fabricated metrics. Future product modules explicitly integrate authorized widgets after development. No widget engine or industry subscriber dashboard was implemented in Phase 2.

## Phase 8

Investigation/emergency access remains separately scoped, approved, time-limited and audited. No password viewing, master password, hidden bypass or unrestricted impersonation. Phase 2 does not expose its console or evidence APIs.
