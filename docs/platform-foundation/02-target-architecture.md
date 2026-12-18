# Target Architecture

Phase 1 retains PHP/PDO/MariaDB and TanStack Start. CentralApplication is the active HTTP allowlist; CentralAuth owns authentication. Legacy Application::route descriptors remain for regression tests but do not dispatch HTTP traffic. Product services/data are preserved without granting new authority.

```mermaid
flowchart LR
 Browser --> CSRF[Exact Origin and CSRF]
 CSRF --> CentralApplication
 CentralApplication --> CentralAuth
 CentralAuth --> Identifiers[Global identifier reservations]
 Identifiers --> Users[Immutable user IDs]
 Users --> Contacts[Verified real contacts]
 Users --> PlatformRoles[Explicit platform roles]
 Users --> Memberships[Central business memberships]
 Memberships --> Ownership[Protected Main Owner]
 CentralAuth --> Restricted[Enrollment or challenge session]
 Restricted --> MFA[TOTP or recovery code]
 MFA --> Active[Rotated DB-backed session]
 Active --> Context[Fresh server-validated scope]
```

Email authorizes one explicit platform role or independently established Main Owner membership. Ambiguous email contexts fail closed pending reviewed selection. Synthetic identifiers bind exclusively to one membership, even when that user has other memberships. Multiple membership rows are supported; automatic context switching is unavailable.

The six landing pages verify actual identity and scope; they are not full dashboards. Complete onboarding, team administration, checkbox permissions and investigations remain outside Phase 1.
