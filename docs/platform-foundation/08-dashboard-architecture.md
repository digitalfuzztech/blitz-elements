# Dashboard Architecture

## Phase 2 administrative families

/admin/internal and /admin/products use AdministrationPage and an authorized bootstrap API. Shared shell includes official logo, navy/orange palette, responsive/collapsible sidebar, mobile dialog drawer, breadcrumb/header, own identity/role, notification badge/menu link, profile menu, security and logout. Radix dialogs manage focus and confirmation. Tables scroll inside their containers; the document does not overflow at tested widths.

Module selection uses ?view= and optional ?record= for details. Every dataset comes from an independently authorized API; editing the URL/family/role on the client grants no authority. SSR/static shells contain no private account data, use no-store/no-referrer/frame denial and are never treated as authentication controls.

Internal: actual own identity, creation, sessions/security activity, own activities/notifications/profile/security. CMS, portfolio management, CRM, inbox and tasks are unavailable.

Products: actual registration/membership/business/invitation/catalogue/security/legacy statistics; subscriber/business/member tables and details; pending-owner invitations; account/business containment; scoped session revocation; catalogue metadata; security monitoring; safe legacy review; audits; notifications and profile/security. Subscription/payment/change-request/investigation/evidence entries remain unavailable. No subscriber industry dashboard/widget engine was implemented.

Private redacted screenshots: LocalAppData/BlitzElements/foundation/phase2-screenshots. Responsive verification covered 1920, 1440, 1280, 1024, 768, 430, 390 and 360 pixels, including drawer Escape behavior. Six subscriber identity verification routes are retained for authentication testing.

Full dashboard layouts remain deferred. Phase 1 supplies six minimal authenticated identity pages under /account/verify/{role}, backed by exact-role APIs. Each displays actual identity, identifier, role, permitted business context and email/MFA status, with security/logout controls. Private redacted screenshots are in LocalAppData/BlitzElements/foundation/screenshots, desktop 1440 and mobile 390. These are verification pages, not operational dashboards.
