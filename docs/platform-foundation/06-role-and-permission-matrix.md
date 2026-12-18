# Role And Permission Matrix

## Phase 2 platform permissions

| Permission | Default family |
| --- | --- |
| platform.internal.view | Internal Admin only |
| platform.account.self | Both families, own identity/resources only |
| platform.subscribers.view / manage | Products Admin |
| platform.businesses.view / manage | Products Admin |
| platform.invitations.manage | Products Admin |
| platform.catalogue.manage | Products Admin |
| platform.security.view | Products Admin, independently checked from subscriber viewing |
| platform.legacy.review | Products Admin; no authority grants |
| platform.audit.view | Products Admin |

Database role mappings and individual overrides are read server-side on each request. An override cannot cross the role-family check. No wildcard, self-assignment or permission mutation API exists. Ordinary subscriber administration excludes every platform-role identity and the actor's own account. Main Owner suspension is permitted only through the explicitly authorized Products Admin containment operation with recent MFA/reason, never through subordinate business roles.

All administration constructors require completed MFA and an active platform context. Synthetic membership login cannot inherit a platform role belonging to the same identity. Read operations validate role and explicit permission; mutations additionally require CSRF and target validation, with recent assurance for sensitive actions. Six-role subscriber verification pages remain available, but cannot enter administration.

| Role slug | Authority | Login |
| --- | --- | --- |
| internal_admin | Explicit platform role | Verified email reservation |
| products_admin | Explicit platform role | Verified email reservation |
| main_owner | Central membership plus protected ownership | Verified email reservation |
| co_owner | Central membership | Membership-bound synthetic ID |
| manager | Central membership | Membership-bound synthetic ID |
| staff | Central membership | Membership-bound synthetic ID |

GET /api/v1/account/verify/{role} requires a live MFA-complete session and exact server-validated role. Each has a corresponding /account/verify/{role} frontend page. Platforms/businesses do not inherit authority over one another. Email strings, submitted roles and legacy product records do not create privileges.

Synthetic login binds one membership. Ambiguous platform/email-owner contexts fail closed pending reviewed selection. Future granular permissions and delegation are deferred; operations without authorization implementation have no HTTP entry point.
