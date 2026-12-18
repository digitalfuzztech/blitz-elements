# Api Reference

## Phase 2 administrative API

Base /api/v1/administration. All require active MFA-complete platform context. Every POST requires exact Origin/current CSRF. Input is validated and SQL parameterized. High-impact POSTs require recent password+MFA assurance. Errors are sanitized; no auth secrets returned.

| Method/path | Permission / input |
| --- | --- |
| GET /bootstrap | platform.account.self; own context, authorized permissions, unread count |
| GET /internal/overview | Internal role + platform.internal.view; own identity/sessions/activity only |
| GET /products/overview | Products role + platform.subscribers.view; security count separately permissioned |
| GET /subscribers, /subscribers/{id} | platform.subscribers.view; nonplatform registration records only |
| GET /businesses, /businesses/{id} | platform.businesses.view; registration metadata, owner/member references |
| GET /members | platform.subscribers.view; centralized membership metadata |
| POST /subscribers/{id}/status | platform.subscribers.manage; action suspend/restore, reason; protected-platform targets rejected |
| POST /businesses/{id}/status | platform.businesses.manage; action/reason; preserves records and revokes business sessions |
| POST /subscribers/{id}/sessions | platform.subscribers.manage; reason, optional membershipId; validates membership's user |
| GET/POST /invitations | platform.invitations.manage; create name/contactEmail/phone/businessNameHint/reference/reason; no business claim |
| POST /invitations/{id} | same permission; action revoke/resend, reason; old token/mail invalidated |
| GET /catalogue | platform.catalogue.manage; exactly six records, operational/purchasable false |
| POST /catalogue/{id} | same permission; name/description/lifecycle/displayOrder/visible/reason; launch/operational fields rejected |
| GET /security | platform.security.view; real auth/security events |
| GET /legacy; POST /legacy/{userId} | platform.legacy.review; pending/quarantined/reviewed_no_grant plus reason only |
| GET /audit | platform.audit.view; immutable application audit records |
| GET /activities | platform.account.self; actor's own audit records |
| GET/POST /notifications | platform.account.self; recipient-only list/read update (id or all) |
| GET/POST /profile | platform.account.self; own name/phone only; email/role cannot be reassigned |

Listings: page (20 rows/page), q; subscriber status/business/role/activation; business status; member business/role/status; security event/result/from/to. Date inputs use YYYY-MM-DD. Response items/page/pageSize/total; detail record plus appropriate memberships/identifiers/history. No generic database query/update endpoint exists. 401 invalid session, 403 permission/CSRF/assurance, 404 unknown/unauthorized target, 409 invalid transition/duplicate/review needed, 422 invalid input, 429 limits, 503 unavailable infrastructure.

POST /api/v1/account/email-verification requests a recent-MFA-backed real contact verification email, and requires confirmed SMTP; local capture is rejected as mailbox proof. POST /api/v1/auth/verify-contact consumes a hashed single-use 30-minute token, verifies contact only, and creates no application session. /verify-contact is the frontend consumption page.

All product/payment/webhook and legacy onboarding containment remains in force; mock purchases and investigation endpoints remain unavailable. Administrative failures are audited after mutation rollback; sensitive successful changes and their audit/notifications commit together.

## Phase 1 active API

Base /api/v1. All POST bodies are JSON and require exact Origin plus X-CSRF-Token from GET /auth/session. Errors contain sanitized error.code/message/fields and requestId. Responses are no-store. The legacy access field remains anonymous deliberately; new clients use stage/context.

| Method/path | Input | Output / boundary |
| --- | --- | --- |
| GET /auth/session | None | stage, csrfToken; context only when active |
| POST /auth/login, /auth/staff-login | identifier (email alias accepted), password | Restricted stage and fixed MFA destination; role input ignored |
| POST /auth/logout | Empty object | Current session revoked |
| POST /auth/activate | token, password, optional passwordConfirmation | Bound single-use activation; no active session |
| POST /auth/mfa/enroll | Empty object | Restricted enrollment only; manualKey and local QR data URL |
| POST /auth/mfa/verify | code | Active context; recovery codes shown once on enrollment |
| POST /auth/forgot-password | identifier | Generic response; verified real contact targeting |
| POST /auth/reset-password | token, password, optional passwordConfirmation | Password replaced, all sessions invalidated, MFA retained |
| GET /account/context | None | Own MFA-complete identity/context |
| GET /account/verify/{role} | Six defined role slugs | Exact role required |
| GET /account/security | None | Own context, sessions, events, unused code count |
| POST /account/reauthenticate | password, code | Recent assurance and cookie rotation |
| POST /account/sessions/revoke | sessionId (own public reference or others) | Recent assurance; own sessions only |
| POST /account/password | currentPassword, password, optional passwordConfirmation | Recent assurance; all sessions invalidated |
| POST /account/recovery-codes | Empty object | Recent assurance; ten one-time displayed codes |
| POST /account/mfa/reset | Empty object | Recent assurance; reset own authenticator and revoke sessions |
| GET /catalog | None | Nonoperational catalogue, no plans |

Context includes userId, name, identifier, contactEmail, accountStatus, role, platformRole, membership(id/business_id/role/name) or null, emailVerified, mfaVerified, assurance and fixed destination. Client business IDs never select authority.

400 invalid/expired token; 401 credentials/session/factor failure; 403 MFA/role/recent-assurance/CSRF denial; 422 invalid fields; 429 bounded rate limit; 503 unavailable configuration/key/delivery. Auth operations use separate IP/account buckets; activation, token and enrollment operations are also limited.

Public registration remains 403; product/order/webhook endpoints and legacy onboarding/invitation acceptance remain 503. Old portal/admin/profile/feature APIs are unavailable (404). No alternate legacy authentication path exists.

## Historical Phase 0 notes (superseded above)

Existing /api/v1/auth/session GET returns anonymous/authenticated session and CSRF; POST auth/login and auth/staff-login use email/password, Origin/CSRF, DB rate limits; POST auth/logout uses Origin/CSRF. Recovery POST auth/forgot-password, reset-password, verify-email remain existing implementations. POST auth/register returns 403 invitation_required. /products/*, /orders/*, /webhooks/* return 503 not_launched regardless of method. Legacy /businesses and /invitations/accept return 503 foundation_pending. Full new API schemas/authorization are not implemented. Boundary responses contain sanitized error and requestId; never include tokens except existing CSRF session response.
