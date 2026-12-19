# Backend migration coverage

Reverse-proxy follow-up (2026-12-19): native request security now verifies the raw
Node transport, retaining exact-IP TCP trust and adding an opt-in Linux Unix
socket proof with listener/path/permissions and explicit operator confirmation.
HTTPS, canonical origin, CSRF/cookies and all role/tenant boundaries remain in
force. Tests cover malformed/spoofed headers, missing peer/client metadata,
Unix permission policy, bounded sanitized diagnostics, Node 22 TCP/TLS artifact
probes, actual untrusted Windows pipes, and real isolated-database browser flows
for both administrator roles over TLS. Positive Linux socket execution and actual
Hostinger proxy isolation/header sanitization remain blocked on the hosting
environment; Unix trust must stay disabled until confirmed. See
[proxy compatibility and verification](hostinger-reverse-proxy-security.md).

Controlled local cutover: approved owner migrations 013/014 applied after full backup/restore verification. All 14 ledgers and original records verified; npm run dev now selects native Node with Windows Job Object containment. Actual owner password/MFA login remains manual. Production changes remain unapproved.

Generated from current source by `node scripts/audit-backend.mjs`. Partial implementations do not imply full method parity.

## Service and support modules

| PHP module | Public methods | TypeScript module or proposal | Status |
|---|---|---|---|
| backend/src/Config/Config.php | __construct, load, environmentKeys, get, require, production, localXamppRuntime, foundationLocal, validate, privateDirectory | src/backend/config.ts | Partial: runtime validation; private PHP config loading intentionally not imported |
| backend/src/Database/Database.php | __construct, pdo, query, one, all, transaction, retryTransaction, id | src/backend/database.ts | Pooling, pinned transactions, rollback/concurrency and bounded deadlock retry verified |
| backend/src/Database/Migrator.php | __construct, files, statements, safeStatement, inventory, apply | src/backend/migrations.ts | 14 migrations verified on isolated MariaDB; Hostinger MySQL pending |
| backend/src/Http/AdministrationApplication.php | __construct, handle | src/backend/administration.ts + admin-reads.ts + admin-writes.ts | Native permission-gated dispatch; products browser read/mutation tests and internal role denials |
| backend/src/Http/ApiError.php | __construct | src/backend/http.ts | Sanitized JSON errors with field validation; negative transport tests |
| backend/src/Http/Application.php | run, route | src/server.ts + src/backend/api.server.ts | Native API before SSR; unreachable legacy product routes remain blocked |
| backend/src/Http/CentralApplication.php | __construct, handle | src/backend/api.server.ts | Native central dispatch; real development/Node22 browser tests |
| backend/src/Http/Request.php | __construct, json, text, email, password, choice, integer | src/backend/http.ts + request-security.ts | Bounded JSON, origin/CSRF, trusted-peer proxy handling tested |
| backend/src/Security/Destination.php | resolve | src/backend/api.server.ts | Central role destinations preserved; frontend routing retained |
| backend/src/Security/FoundationBoundary.php | enforce | src/backend/api.server.ts + products.ts | Preserved fail-closed unfinished product/provider and legacy setup HTTP routes |
| backend/src/Security/Policy.php | requireRole, effectiveRole, invitationRole, active, token | src/backend/domain-policy.ts | Role/grant policy port; tenant and release denial tests |
| backend/src/Security/SecretVault.php | __construct, seal, open | src/backend/crypto.ts | Verified deterministic PHP secretbox compatibility |
| backend/src/Security/Session.php | __construct, persistUntil, csrf, verifyCsrf, login, logout | src/backend/api.server.ts + 013_node_browser_sessions.sql | New persistent browser session design; one-time sign-in at cutover |
| backend/src/Services/Administration.php | __construct, recordFailure, bootstrap, overview, subscribers, businesses, members, statusChange, revokeSessions, catalogue, securityEvents, legacy, audits, notifications, profile, invitations | src/backend/administration.ts + admin-reads.ts + admin-writes.ts + admin-common.ts | Native dispatcher operations implemented; products browser reads/mutations pass, complete per-operation negative/concurrency coverage pending |
| backend/src/Services/CentralAuth.php | __construct, event, password, hash, login, context, status, now, enroll, verify, reauthenticate, requireRecent, security, revoke, recoveryCodes, resetMfa, changePassword, forgot, reset, activate, manageTrustedDevices, logoutForget, requestContactVerification, verifyContact, logout | src/backend/api.server.ts + account.ts + identity.ts + crypto.ts + trusted-devices.ts | Native account-security operations implemented; browser and DB suites pass listed scenarios. Full negative/expiry regression matrix still incomplete |
| backend/src/Services/FeatureEntitlements.php | __construct, evaluate, requireFeature, summary | src/backend/entitlements.ts | Real SQL published/draft/subset/foreign-plan snapshots, full feature maps, inactive/expired grants, quota states/overlap and tenant/release denials pass |
| backend/src/Services/Identifiers.php | __construct, normalize, stem, namespace, reserve, member | src/backend/identifiers.ts | PHP normalization vectors and concurrent SQL namespace allocation pass |
| backend/src/Services/Identity.php | __construct, audit, throttle, user, register, login, forgot, consume, profile, changePassword | src/backend/domain-policy.ts + api.server.ts | Legacy authentication superseded by central identity; no dual authentication. Domain identity/version checks tested |
| backend/src/Services/IdentityProvisioning.php | __construct, invite, resend, revoke | src/backend/provisioning.ts + scripts/backend.ts | Administrator and central owner/member CLI invitation/idempotency/concurrent allocation tested; local operator boundary rejects isolated DB. Positive owner provisioning requires approval |
| backend/src/Services/Khalti.php | __construct, initiate, lookup, verified | src/backend/integrations.ts | Provider adapter implemented; verification negatives and disabled-provider tests pass; no live calls made |
| backend/src/Services/Mail.php | __construct, send | src/backend/mail.ts | SMTP implementation; live provider test pending |
| backend/src/Services/MailTemplate.php | render | src/backend/mail.ts | Exact PHP HTML/text rendering comparison and controlled SMTP TLS/sender tests pass; live SMTP pending |
| backend/src/Services/PaymentProvider.php | initiate, lookup | src/backend/integrations.ts + payments.ts | Typed provider contract and fail-closed selection; no live provider calls |
| backend/src/Services/Payments.php | __construct, create, reconcile, apply | src/backend/payments.ts | Apply/reconcile/checkout wrappers ported; replay/refund, concurrent same-order idempotency and distinct-order renewal tested. HTTP checkout remains blocked |
| backend/src/Services/PlanConfiguration.php | __construct, publish | src/backend/products.ts publishPlan | Append-only snapshots and available-plan denial tested; guarded plan:create/configure CLI implemented |
| backend/src/Services/Platform.php | __construct, catalog, access, authorize, portal, setup, settings, updateSettings, invite, accept, revoke, member, transfer, typeRequest, admin, review | src/backend/platform.ts | Real SQL setup allocation concurrency, settings, invitations/delivery failure, acceptance/replay, membership, ownership transfer, review/audit and tenant tests pass below unchanged public release boundary |
| backend/src/Services/ProductCatalog.php | __construct, contract, ids, known, product, all, purchasablePlan, plans | src/backend/products.ts | Catalogue keeps operational/purchasable false and plans empty; verified |
| backend/src/Services/RecoveryDelivery.php | __construct, send, enqueue, deliverOne | src/backend/mail.ts | Queue persistence, lease claiming, retry and delivery-attempt tests pass; SMTP live validation pending |
| backend/src/Services/TaskManager.php | __construct, projects, saveProject, projectMember, tasks, detail, saveTask, comment, summary, upload, dependency, download | src/backend/task-manager.ts | Real SQL CRUD, comments, hierarchy/dependency concurrency, attachment storage and tenant denial pass below unchanged release boundary; MIME heuristic difference documented |
| backend/src/Services/TrustedDevices.php | __construct, days, cookieName, selector, consume, establish, list, manage, forgetCurrent | src/backend/trusted-devices.ts | Browser trusted login/fresh-factor containment; DB rotation, stale cookie, expiry, removal, rename, tenant denial and policy-disable tests pass |
| backend/src/Services/WhatsApp.php | __construct, verifySignature, challenge, webhook | src/backend/integrations.ts | Signature validation and fail-closed webhook foundation tested; HTTP remains blocked |

## Native endpoint milestone

| Method/path (under /api/v1) | Implementation | Verification |
|---|---|---|
| GET /auth/session | api.server.ts, browser/session SQL | Development and Node 22 artifact browser pass |
| POST /auth/login | api.server.ts + crypto.ts | PHP hash, form submission and MFA stage pass |
| POST /auth/staff-login | Same central handler | Alias implemented; separate test pending |
| POST /auth/logout | Token rotation + central revocation | Browser pass |
| POST /auth/mfa/enroll, /auth/mfa/verify | secretbox + otplib + locked step/recovery rows | Enrollment/challenge/QR/10 codes/replay denial pass |
| GET /account/context, /auth/context, /account/verify/:role | Live scope and role checks | Wrong role denied; active context pass |
| POST /account/reauthenticate | Password + locked single-use factor + rotation | Node 22 browser pass |
| POST /account/sessions/revoke | Recent-factor check + user-scoped update | Revoke others browser pass |
| POST /auth/activate | identity.ts invitation transaction | Isolated activation/single-use pass |
| POST /auth/forgot-password | identity.ts + encrypted outbox | Isolated token/queue persistence pass |
| POST /auth/reset-password, /auth/verify-contact | identity.ts | Real browser forms, encrypted recovery queue, persistence, replay/expiry and preserved MFA pass |
| GET /account/security | User-scoped queries | Existing account-security page and trusted-device inventory browser pass |
| GET /administration/bootstrap | administration.ts live permissions | Internal admin pass |
| GET /administration/internal/overview, /administration/profile | administration.ts | Existing internal dashboard/profile/notifications/activities browser views pass |
| GET /administration/catalogue | products_admin + permission gate | Products browser positive and internal admin denial pass |
| POST /account/password, /account/mfa/reset, /account/recovery-codes | account.ts | SQL persistence/revocation and fresh-factor containment pass |
| POST /account/trusted-devices, /auth/logout-forget | trusted-devices.ts | Rotation/expiry/removal/policy DB tests; browser trusted login pass |
| POST /account/email-verification | account.ts + encrypted outbox | Implemented; complete browser delivery flow pending |
| GET/POST /administration/* | admin-reads.ts + admin-writes.ts | Statistics/subscriber and business detail/status/session writes, invitations/catalogue/profile/notifications/audit browser scenarios pass; exhaustive per-operation negative/concurrency matrix pending |
| Product/payment/provider endpoints | Explicit fail-closed release boundary | Product denial browser pass |
| Unknown routes | JSON 404 | No temporary success or migration placeholder |


## HTTP dispatch source

`Application.run()` invokes FoundationBoundary then CentralApplication, not Application.route(). The latter inventories legacy routes but does not dispatch production requests.

### backend/src/Http/CentralApplication.php

Literal paths and dynamic dispatch patterns, in source order:

    '/auth/verify-contact'=>['POST'=>'verifyContact'], '/account/email-verification'=>['POST'=>'requestContactVerification'], '/account/trusted-devices'=>['POST'=>'manageTrustedDevices'],'/auth/logout-forget'=>['POST'=>'logoutForget'],'/auth/session'=>['GET'=>'status'], '/auth/login'=>['POST'=>'login'], '/auth/staff-login'=>['POST'=>'login'],
    '/auth/logout'=>['POST'=>'logout'], '/auth/activate'=>['POST'=>'activate'],
    '/auth/forgot-password'=>['POST'=>'forgot'], '/auth/reset-password'=>['POST'=>'reset'],
    '/auth/mfa/enroll'=>['POST'=>'enroll'], '/auth/mfa/verify'=>['POST'=>'verify'],
    '/account/context'=>['GET'=>'context'], '/account/security'=>['GET'=>'security'],
    '/account/reauthenticate'=>['POST'=>'reauthenticate'], '/account/sessions/revoke'=>['POST'=>'revoke'],
    '/account/mfa/reset'=>['POST'=>'resetMfa'], '/account/recovery-codes'=>['POST'=>'recoveryCodes'], '/account/password'=>['POST'=>'changePassword'],
    '/catalog'=>['GET'=>'catalog']
    if(str_starts_with($path,'/administration/')) {
    if(preg_match('#^/account/verify/(internal_admin|products_admin|main_owner|co_owner|manager|staff)$#D',$path,$m)){$role=$m[1];$routes[$path]=['GET'=>'context'];}
    if($action==='catalog')return ['products'=>(new ProductCatalog($this->db))->all(),'plans'=>[]];
    if($action==='status')return $auth->status()+['access'=>['status'=>'anonymous'],'user'=>null];

### backend/src/Http/AdministrationApplication.php

Literal paths and dynamic dispatch patterns, in source order:

    '/administration/bootstrap'=>$this->admin->bootstrap(),'/administration/internal/overview'=>$this->admin->overview(true),'/administration/products/overview'=>$this->admin->overview(false),
    '/administration/subscribers'=>$this->admin->subscribers(),'/administration/businesses'=>$this->admin->businesses(),'/administration/members'=>$this->admin->members(),'/administration/invitations'=>$this->admin->invitations(),'/administration/catalogue'=>$this->admin->catalogue(),'/administration/security'=>$this->admin->securityEvents(),'/administration/legacy'=>$this->admin->legacy(),'/administration/audit'=>$this->admin->audits(),'/administration/activities'=>$this->admin->audits(true),'/administration/notifications'=>$this->admin->notifications(),'/administration/profile'=>$this->admin->profile(),
    if($path==='/administration/invitations')return $this->admin->invitations(null,$data);
    if($path==='/administration/notifications')return $this->admin->notifications($data);
    if($path==='/administration/profile')return $this->admin->profile($data);
    if(preg_match('#^/administration/subscribers/(\d+)/(status|sessions)$#D',$path,$m))return $m[2]==='status'?$this->admin->statusChange('user',$m[1],$data):$this->admin->revokeSessions($m[1],$data);
    if(preg_match('#^/administration/businesses/(\d+)/status$#D',$path,$m))return $this->admin->statusChange('business',$m[1],$data);
    if(preg_match('#^/administration/invitations/([a-f0-9]{32})$#D',$path,$m))return $this->admin->invitations($m[1],$data);
    if(preg_match('#^/administration/catalogue/([a-z0-9-]+)$#D',$path,$m))return $this->admin->catalogue($m[1],$data);
    if(preg_match('#^/administration/legacy/(\d+)$#D',$path,$m))return $this->admin->legacy($m[1],$data);
    private function detail(string $path):array{if(preg_match('#^/administration/(subscribers|businesses)/(\d+)$#D',$path,$m))return $m[1]==='subscribers'?$this->admin->subscribers($m[2]):$this->admin->businesses($m[2]);throw new ApiError(404,'not_found','Administrative endpoint unavailable.');}

### backend/src/Http/Application.php

Literal paths and dynamic dispatch patterns, in source order:

    } catch (ApiError $e) { if ($e->status===429) header('Retry-After: 900'); $this->respond(['error'=>['code'=>$e->errorCode,'message'=>$e->getMessage(),'fields'=>(object)$e->fields]],$e->status); }
    $this->respond(['error'=>['code'=>'service_unavailable','message'=>'The service is unavailable. Please retry later.']],503);
    if (!isset($_SESSION['user_id'])) return ['access'=>['status'=>'anonymous'],'user'=>null,'csrfToken'=>$s->csrf()];
    '/auth/session'=>['GET'=>'session'], '/catalog'=>['GET'=>'catalog'], '/auth/register'=>['POST'=>'register'],
    '/auth/login'=>['POST'=>'login'], '/auth/staff-login'=>['POST'=>'staffLogin'], '/auth/logout'=>['POST'=>'logout'],
    '/auth/forgot-password'=>['POST'=>'forgot'], '/auth/reset-password'=>['POST'=>'reset'], '/auth/verify-email'=>['POST'=>'verify'],
    '/portal'=>['GET'=>'portal'], '/businesses'=>['POST'=>'setup'], '/invitations/accept'=>['POST'=>'accept'], '/orders'=>['POST'=>'checkout'],
    '/account/profile'=>['PATCH'=>'profile'], '/account/password'=>['POST'=>'password'],
    '/admin'=>['GET'=>'admin'], '/webhooks/whatsapp'=>['GET'=>'whatsappWebhook','POST'=>'whatsappWebhook']
    if (!$routes && preg_match('#^/catalog/([^/]+)$#',$relative,$m)) { if (!ProductCatalog::known($m[1])) throw new ApiError(404,'unknown_product','Unknown product.'); $routes=['GET'=>'productAvailability']; $args=[$m[1]]; }
    if (!$routes && preg_match('#^/businesses/(\d+)/features(?:/([a-z_]+\.[a-z_]+))?$#',$relative,$m)) { $routes=['GET'=>isset($m[2]) ? 'featureEligibility' : 'featureSummary']; $args=isset($m[2]) ? [$m[1],$m[2]] : [$m[1]]; }
    if (!$routes && preg_match('#^/orders/(\d+)/reconcile$#',$relative,$m)) { $routes=['POST'=>'reconcile']; $args=[$m[1]]; }
    if (!$routes && preg_match('#^/admin/requests/(\d+)$#',$relative,$m)) { $routes=['PATCH'=>'review']; $args=[$m[1]]; }
    if (!$routes && preg_match('#^/products/(task-manager|whatsapp-ai-chatbot)/businesses/(\d+)/(settings|invitations|transfer-owner|type-request)(?:/(\d+))?$#',$relative,$m)) {
    $routes=match ($m[3]) { 'settings'=>['GET'=>'settings','PATCH'=>'updateSettings'], 'invitations'=>isset($m[4]) ? ['DELETE'=>'revoke'] : ['POST'=>'invite'], 'transfer-owner'=>['POST'=>'transfer'], 'type-request'=>['POST'=>'typeRequest'] };
    if (!$routes && preg_match('#^/products/(task-manager|whatsapp-ai-chatbot)/businesses/(\d+)/members/(\d+)$#',$relative,$m)) { $args=[$m[1],$m[2],$m[3]]; $routes=['PATCH'=>'member']; }
    if (!$routes && preg_match('#^/products/whatsapp-ai-chatbot/businesses/(\d+)/dashboard$#',$relative,$m)) { $args=[$m[1]]; $routes=['GET'=>'chatbot']; }
    if (!$routes && preg_match('#^/products/task-manager/businesses/(\d+)/(projects|tasks|summary|attachments)(?:/(\d+))?(?:/(comments|attachments|members|dependencies))?$#',$relative,$m)) {
    $routes=match ($m[2]) { 'summary'=>['GET'=>'summary'],'attachments'=>isset($m[3]) ? ['GET'=>'download'] : [],'projects'=>isset($m[4]) ? ($m[4]==='members' ? ['POST'=>'projectMember'] : []) : (isset($m[3]) ? ['PATCH'=>'project'] : ['GET'=>'projects','POST'=>'newProject']), 'tasks'=>isset($m[4]) ? match ($m[4]) { 'comments'=>['POST'=>'comment'],'attachments'=>['POST'=>'upload'],'dependencies'=>['POST'=>'dependency'],default=>[] } : (isset($m[3]) ? ['GET'=>'task','PATCH'=>'updateTask'] : ['GET'=>'tasks','POST'=>'newTask']) };

### backend/src/Security/FoundationBoundary.php

Literal paths and dynamic dispatch patterns, in source order:

    if ($path === '/api/v1/auth/register') {
    if (preg_match('#^/api/v1/(?:products|orders|webhooks)(?:/|$)#D', $path)) {
    if ($path === '/api/v1/businesses' || $path === '/api/v1/invitations/accept') {

## SQL schema inventory and immutable checksums

Checksums cover raw bytes, matching PHP hash_file. Original 001–012 files are unchanged; 013 persists browser state and 014 snapshots native authority. Isolated MariaDB verification covers 63 declared tables/columns, 114 indexes, 98 foreign-key relationships, 26 CHECK expressions, trigger presence and seeded roles. Hostinger MySQL execution remains pending.

### 001_platform.sql

SHA-256: `c2e3e61c6a63462247ef56563f93f89df03a13ee688240ec467aea8f071cbcca`

    CREATE TABLE be_users (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, email VARCHAR(254) NOT NULL UNIQUE,
    CREATE TABLE be_tokens (
    kind VARCHAR(20) NOT NULL, token_hash CHAR(64) NOT NULL UNIQUE, expires_at DATETIME NOT NULL,
    consumed_at DATETIME NULL, FOREIGN KEY (user_id) REFERENCES be_users(id), INDEX (user_id, kind)
    CREATE TABLE be_products (
    CREATE TABLE be_plans (
    FOREIGN KEY (product_code) REFERENCES be_products(code)
    CREATE TABLE be_businesses (
    CREATE TABLE be_product_memberships (
    UNIQUE (user_id,business_id,product_code), UNIQUE (id,business_id,product_code),
    FOREIGN KEY (user_id) REFERENCES be_users(id), FOREIGN KEY (business_id) REFERENCES be_businesses(id),
    FOREIGN KEY (product_code) REFERENCES be_products(code)
    CREATE TABLE be_business_products (
    owner_membership_id BIGINT UNSIGNED NOT NULL, PRIMARY KEY (business_id,product_code),
    FOREIGN KEY (owner_membership_id,business_id,product_code) REFERENCES be_product_memberships(id,business_id,product_code)
    CREATE TABLE be_orders (
    status VARCHAR(20) NOT NULL DEFAULT 'pending', request_key VARCHAR(80) NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, UNIQUE (user_id,request_key),
    FOREIGN KEY (user_id) REFERENCES be_users(id), FOREIGN KEY (plan_id) REFERENCES be_plans(id),
    FOREIGN KEY (product_code) REFERENCES be_products(code),
    FOREIGN KEY (business_id,product_code) REFERENCES be_business_products(business_id,product_code), UNIQUE (id,product_code)
    CREATE TABLE be_payments (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, order_id BIGINT UNSIGNED NOT NULL UNIQUE,
    provider VARCHAR(30) NOT NULL, provider_reference VARCHAR(120) NULL UNIQUE,
    transaction_reference VARCHAR(120) NULL UNIQUE, status VARCHAR(30) NOT NULL DEFAULT 'initiating',
    FOREIGN KEY (order_id) REFERENCES be_orders(id)
    CREATE TABLE be_entitlements (
    product_code VARCHAR(40) NOT NULL, business_id BIGINT UNSIGNED NULL, order_id BIGINT UNSIGNED NULL UNIQUE,
    FOREIGN KEY (user_id) REFERENCES be_users(id), FOREIGN KEY (product_code) REFERENCES be_products(code),
    FOREIGN KEY (business_id,product_code) REFERENCES be_business_products(business_id,product_code),
    FOREIGN KEY (order_id,product_code) REFERENCES be_orders(id,product_code), INDEX (user_id,product_code,status), INDEX (business_id,product_code,status,expires_at)
    CREATE TABLE be_invitations (
    inviter_id BIGINT UNSIGNED NOT NULL, token_hash CHAR(64) NOT NULL UNIQUE,
    FOREIGN KEY (business_id,product_code) REFERENCES be_business_products(business_id,product_code),
    FOREIGN KEY (inviter_id) REFERENCES be_users(id), INDEX (business_id,product_code)
    CREATE TABLE be_platform_administrators (
    FOREIGN KEY (user_id) REFERENCES be_users(id)
    CREATE TABLE be_audit_events (
    CREATE TABLE be_rate_limits (
    CREATE TABLE be_change_requests (
    FOREIGN KEY (business_id) REFERENCES be_businesses(id), FOREIGN KEY (user_id) REFERENCES be_users(id)

### 002_task_manager.sql

SHA-256: `be2384df2935ddfd99ba653c3d1a71fa1cb25a4883b28981818fda8997351762`

    CREATE TABLE be_projects (
    UNIQUE (id,business_id), FOREIGN KEY (business_id,product_code) REFERENCES be_business_products(business_id,product_code),
    FOREIGN KEY (created_by) REFERENCES be_users(id), INDEX (business_id,status)
    CREATE TABLE be_project_members (
    PRIMARY KEY (project_id,user_id), FOREIGN KEY (project_id) REFERENCES be_projects(id),
    FOREIGN KEY (user_id) REFERENCES be_users(id)
    CREATE TABLE be_tasks (
    UNIQUE (id,project_id,business_id), FOREIGN KEY (project_id,business_id) REFERENCES be_projects(id,business_id),
    FOREIGN KEY (parent_id,project_id,business_id) REFERENCES be_tasks(id,project_id,business_id),
    FOREIGN KEY (assignee_id) REFERENCES be_users(id), FOREIGN KEY (created_by) REFERENCES be_users(id),
    CREATE TABLE be_comments (
    FOREIGN KEY (task_id) REFERENCES be_tasks(id), FOREIGN KEY (user_id) REFERENCES be_users(id), INDEX (task_id,created_at)
    CREATE TABLE be_attachments (
    user_id BIGINT UNSIGNED NOT NULL, original_name VARCHAR(160) NOT NULL, storage_name CHAR(64) NOT NULL UNIQUE,
    FOREIGN KEY (task_id) REFERENCES be_tasks(id), FOREIGN KEY (user_id) REFERENCES be_users(id)
    CREATE TABLE be_task_dependencies (
    PRIMARY KEY (task_id,depends_on_id), FOREIGN KEY (task_id) REFERENCES be_tasks(id),
    FOREIGN KEY (depends_on_id) REFERENCES be_tasks(id)
    CREATE TABLE be_notifications (
    FOREIGN KEY (user_id) REFERENCES be_users(id), INDEX (user_id,read_at)

### 003_product_features.sql

SHA-256: `4f41ac096d7a1611e17e0e47417e10e3f5ea74602bc65adae50564dcdb1e27ed`

    CREATE TABLE be_product_lifecycle (
    FOREIGN KEY (product_code) REFERENCES be_products(code)
    CREATE TABLE be_features (
    FOREIGN KEY (module_product) REFERENCES be_products(code)
    CREATE TABLE be_product_features (
    PRIMARY KEY (product_code,feature_code),
    FOREIGN KEY (product_code) REFERENCES be_products(code), FOREIGN KEY (feature_code) REFERENCES be_features(code)
    CREATE TABLE be_limit_definitions (
    CREATE TABLE be_plan_feature_sets (
    UNIQUE (plan_id,version_number), UNIQUE (id,plan_id), FOREIGN KEY (plan_id) REFERENCES be_plans(id)
    CREATE TABLE be_plan_features (
    PRIMARY KEY (feature_set_id,feature_code),
    FOREIGN KEY (feature_set_id) REFERENCES be_plan_feature_sets(id), FOREIGN KEY (feature_code) REFERENCES be_features(code)
    CREATE TABLE be_plan_limits (
    limit_value BIGINT UNSIGNED NULL, PRIMARY KEY (feature_set_id,limit_code),
    FOREIGN KEY (feature_set_id) REFERENCES be_plan_feature_sets(id), FOREIGN KEY (limit_code) REFERENCES be_limit_definitions(code),
    CHECK ((limit_state='limited' AND limit_value IS NOT NULL) OR (limit_state<>'limited' AND limit_value IS NULL))
    CREATE TABLE be_plan_settings (
    FOREIGN KEY (plan_id) REFERENCES be_plans(id),
    FOREIGN KEY (active_feature_set_id,plan_id) REFERENCES be_plan_feature_sets(id,plan_id)
    CREATE TABLE be_order_feature_sets (
    FOREIGN KEY (order_id) REFERENCES be_orders(id), FOREIGN KEY (feature_set_id) REFERENCES be_plan_feature_sets(id)
    CREATE TABLE be_entitlement_feature_sets (
    FOREIGN KEY (entitlement_id) REFERENCES be_entitlements(id), FOREIGN KEY (feature_set_id) REFERENCES be_plan_feature_sets(id)

### 004_central_identity.sql

SHA-256: `5dc43aedcb3447db9bec7c367d8aa0e974b27de785353c6e449feb08ce47c10c`

    CREATE TABLE be_contacts (
    phone VARCHAR(40) NULL, FOREIGN KEY (user_id) REFERENCES be_users(id), INDEX(email)
    CREATE TABLE be_platform_roles (
    PRIMARY KEY(user_id,role), FOREIGN KEY(user_id) REFERENCES be_users(id),
    CHECK(role IN ('internal_admin','products_admin'))
    CREATE TABLE be_business_identity (
    business_id BIGINT UNSIGNED PRIMARY KEY, namespace VARCHAR(100) NOT NULL UNIQUE,
    status VARCHAR(20) NOT NULL DEFAULT 'active', FOREIGN KEY(business_id) REFERENCES be_businesses(id),
    CHECK(status IN ('active','suspended'))
    CREATE TABLE be_memberships (
    UNIQUE(user_id,business_id), UNIQUE(id,business_id), UNIQUE(id,user_id), UNIQUE(id,business_id,role),
    FOREIGN KEY(user_id) REFERENCES be_users(id), FOREIGN KEY(business_id) REFERENCES be_business_identity(business_id),
    CHECK(role IN ('main_owner','co_owner','manager','staff')), CHECK(status IN ('pending','active','suspended','removed'))
    CREATE TABLE be_ownership (
    business_id BIGINT UNSIGNED PRIMARY KEY, membership_id BIGINT UNSIGNED NOT NULL UNIQUE,
    role VARCHAR(20) NOT NULL DEFAULT 'main_owner', CHECK(role='main_owner'),
    FOREIGN KEY(membership_id,business_id,role) REFERENCES be_memberships(id,business_id,role)
    CREATE TABLE be_login_identifiers (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, identifier VARCHAR(254) NOT NULL UNIQUE,
    FOREIGN KEY(user_id) REFERENCES be_users(id), FOREIGN KEY(membership_id,user_id) REFERENCES be_memberships(id,user_id),
    CHECK(kind IN ('email','business')), CHECK(status IN ('active','reserved','retired')),
    CHECK((kind='email' AND membership_id IS NULL) OR (kind='business' AND membership_id IS NOT NULL))
    CREATE TABLE be_identity_review (
    FOREIGN KEY(user_id) REFERENCES be_users(id)
    CREATE TABLE be_mfa (
    last_step BIGINT NOT NULL DEFAULT -1, FOREIGN KEY(user_id) REFERENCES be_users(id)
    CREATE TABLE be_recovery_codes (
    code_hash CHAR(64) NOT NULL UNIQUE, used_at DATETIME NULL, FOREIGN KEY(user_id) REFERENCES be_users(id)
    CREATE TABLE be_auth_sessions (
    id CHAR(32) PRIMARY KEY, token_hash CHAR(64) NOT NULL UNIQUE, user_id BIGINT UNSIGNED NOT NULL,
    FOREIGN KEY(user_id) REFERENCES be_users(id), FOREIGN KEY(identifier_id) REFERENCES be_login_identifiers(id),
    FOREIGN KEY(membership_id,user_id) REFERENCES be_memberships(id,user_id),
    CHECK(stage IN ('enroll','challenge','active')), CHECK(platform_role IS NULL OR platform_role IN ('internal_admin','products_admin')),
    CHECK(NOT(platform_role IS NOT NULL AND membership_id IS NOT NULL)), INDEX(user_id,revoked_at)
    CREATE TABLE be_identity_invitations (
    issuer_id BIGINT UNSIGNED NULL, token_hash CHAR(64) NOT NULL UNIQUE, expires_at BIGINT NOT NULL,
    accepted_at BIGINT NULL, revoked_at BIGINT NULL, FOREIGN KEY(user_id) REFERENCES be_users(id),
    FOREIGN KEY(identifier_id) REFERENCES be_login_identifiers(id), FOREIGN KEY(membership_id,user_id) REFERENCES be_memberships(id,user_id),
    FOREIGN KEY(issuer_id) REFERENCES be_users(id),
    CHECK(role IN ('internal_admin','products_admin','main_owner','co_owner','manager','staff'))
    CREATE TABLE be_identity_resets (
    token_hash CHAR(64) NOT NULL UNIQUE, expires_at BIGINT NOT NULL, used_at BIGINT NULL,
    FOREIGN KEY(user_id) REFERENCES be_users(id), FOREIGN KEY(identifier_id) REFERENCES be_login_identifiers(id)
    CREATE TABLE be_security_events (
    FOREIGN KEY(user_id) REFERENCES be_users(id), FOREIGN KEY(business_id) REFERENCES be_businesses(id)

### 005_invitation_idempotency.sql

SHA-256: `a4a73f7faf0b90c9a8aff54a2af6a966f7b54570e2a5484e3bf120c5602da176`

    CREATE TABLE be_invitation_requests (
    request_key CHAR(64) PRIMARY KEY, invitation_id CHAR(32) NULL UNIQUE,
    FOREIGN KEY(invitation_id) REFERENCES be_identity_invitations(id)

### 006_security_outbox.sql

SHA-256: `60513459df22de5380aadbdb0a5c31030dee295d8dfa8f17adff9a5a51da6a17`

    CREATE TABLE be_security_outbox (
    CHECK(status IN ('pending','processing','delivered','expired')), INDEX(status,available_at)

### 007_local_contact_assurance.sql

SHA-256: `c1d6a1b12877be05ba6a3d069032344bd266e543e06026ec14f137be9533a196`

    CREATE TABLE be_contact_assurance (
    FOREIGN KEY(user_id) REFERENCES be_users(id), CHECK(basis='local_operator')

### 008_platform_administration.sql

SHA-256: `b82fbb29789947f1638bcd708826a70c153da6a69e1f1b5fe52bfbfda1548de7`

    CREATE TABLE be_platform_permission_definitions (permission VARCHAR(80) PRIMARY KEY) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    CREATE TABLE be_platform_role_permissions (role VARCHAR(30) NOT NULL, permission VARCHAR(80) NOT NULL, PRIMARY KEY(role,permission), FOREIGN KEY(permission) REFERENCES be_platform_permission_definitions(permission), CHECK(role IN ('internal_admin','products_admin'))) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    CREATE TABLE be_platform_permission_overrides (user_id BIGINT UNSIGNED NOT NULL,permission VARCHAR(80) NOT NULL,allowed TINYINT NOT NULL,PRIMARY KEY(user_id,permission),FOREIGN KEY(user_id) REFERENCES be_users(id),FOREIGN KEY(permission) REFERENCES be_platform_permission_definitions(permission),CHECK(allowed IN (0,1))) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    CREATE TABLE be_admin_audit (id CHAR(32) PRIMARY KEY,actor_id BIGINT UNSIGNED NOT NULL,actor_role VARCHAR(30) NOT NULL,action VARCHAR(80) NOT NULL,target_type VARCHAR(40) NOT NULL,target_id VARCHAR(80) NOT NULL,business_id BIGINT UNSIGNED NULL,reason VARCHAR(1000) NOT NULL,before_summary TEXT NULL,after_summary TEXT NULL,outcome VARCHAR(20) NOT NULL,correlation_id CHAR(24) NOT NULL,created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,FOREIGN KEY(actor_id) REFERENCES be_users(id),FOREIGN KEY(business_id) REFERENCES be_businesses(id),INDEX(created_at),INDEX(target_type,target_id)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    CREATE TABLE be_admin_notifications (id CHAR(32) PRIMARY KEY,user_id BIGINT UNSIGNED NOT NULL,title VARCHAR(160) NOT NULL,body VARCHAR(500) NOT NULL,destination VARCHAR(120) NOT NULL,read_at DATETIME NULL,created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,FOREIGN KEY(user_id) REFERENCES be_users(id),INDEX(user_id,read_at,created_at)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    CREATE TABLE be_admin_status_history (id CHAR(32) PRIMARY KEY,actor_id BIGINT UNSIGNED NOT NULL,user_id BIGINT UNSIGNED NULL,business_id BIGINT UNSIGNED NULL,previous_status VARCHAR(20) NOT NULL,new_status VARCHAR(20) NOT NULL,reason VARCHAR(1000) NOT NULL,created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,FOREIGN KEY(actor_id) REFERENCES be_users(id),FOREIGN KEY(user_id) REFERENCES be_users(id),FOREIGN KEY(business_id) REFERENCES be_businesses(id),CHECK((user_id IS NULL)<>(business_id IS NULL))) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    CREATE TABLE be_legacy_decisions (user_id BIGINT UNSIGNED PRIMARY KEY,status VARCHAR(20) NOT NULL,reviewer_id BIGINT UNSIGNED NOT NULL,reason VARCHAR(1000) NOT NULL,reviewed_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,FOREIGN KEY(user_id) REFERENCES be_identity_review(user_id),FOREIGN KEY(reviewer_id) REFERENCES be_users(id),CHECK(status IN ('pending','quarantined','reviewed_no_grant'))) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    CREATE TABLE be_foundation_catalogue (product_id VARCHAR(40) PRIMARY KEY,name VARCHAR(120) NOT NULL,slug VARCHAR(80) NOT NULL UNIQUE,description VARCHAR(500) NOT NULL,icon VARCHAR(30) NOT NULL,display_order INT NOT NULL,visible TINYINT NOT NULL DEFAULT 1,lifecycle VARCHAR(20) NOT NULL DEFAULT 'coming_soon',FOREIGN KEY(product_id) REFERENCES be_products(code),CHECK(lifecycle IN ('coming_soon','not_launched','maintenance','disabled')),CHECK(visible IN (0,1))) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    CREATE TABLE be_pending_owners (user_id BIGINT UNSIGNED PRIMARY KEY,business_name_hint VARCHAR(120) NULL,admin_reference VARCHAR(200) NULL,status VARCHAR(20) NOT NULL DEFAULT 'pending',created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,FOREIGN KEY(user_id) REFERENCES be_users(id),CHECK(status IN ('pending','activated'))) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    CREATE TABLE be_invitation_delivery (invitation_id CHAR(32) PRIMARY KEY,outbox_id CHAR(32) NOT NULL,issuer_id BIGINT UNSIGNED NOT NULL,created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,FOREIGN KEY(invitation_id) REFERENCES be_identity_invitations(id),FOREIGN KEY(outbox_id) REFERENCES be_security_outbox(id),FOREIGN KEY(issuer_id) REFERENCES be_users(id)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

### 009_admin_self_permissions.sql

SHA-256: `d9bb44af375431ab7b2309f4f4844d8562c8a189e73d65794798e9c367f5df01`


### 010_mail_delivery_attempts.sql

SHA-256: `6cf6ed53ad794f8e246bdaa0d222f7b1888f4df32027d0d81ac0d3eee80e30fe`

    CREATE TABLE be_mail_attempts (id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,outbox_id CHAR(32) NOT NULL,outcome VARCHAR(20) NOT NULL,error_code VARCHAR(60) NULL,created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,FOREIGN KEY(outbox_id) REFERENCES be_security_outbox(id),CHECK(outcome IN ('delivered','failed')),INDEX(outbox_id,created_at)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

### 011_remember_and_trusted_devices.sql

SHA-256: `cbaea712cb9d6e6bfcb9113172a20027550454cd4f7f58e99534f13f283af640`

    CREATE TABLE be_trusted_devices (
    FOREIGN KEY(user_id) REFERENCES be_users(id),FOREIGN KEY(identifier_id) REFERENCES be_login_identifiers(id),FOREIGN KEY(membership_id,user_id) REFERENCES be_memberships(id,user_id),INDEX(user_id,revoked_at),INDEX(identifier_id,expires_at)
    CREATE TABLE be_session_policy (
    FOREIGN KEY(session_id) REFERENCES be_auth_sessions(id),FOREIGN KEY(trust_id) REFERENCES be_trusted_devices(id),CHECK(remember_me IN(0,1)),CHECK(assurance IN('password','mfa','trusted_device'))
    CREATE TRIGGER be_trust_user_change AFTER UPDATE ON be_users FOR EACH ROW UPDATE be_trusted_devices SET revoked_at=UNIX_TIMESTAMP(),revocation_reason='account_security_changed' WHERE user_id=NEW.id AND revoked_at IS NULL AND (NEW.status<>OLD.status OR NEW.session_version<>OLD.session_version OR NEW.password_hash<>OLD.password_hash);
    CREATE TRIGGER be_trust_membership_change AFTER UPDATE ON be_memberships FOR EACH ROW UPDATE be_trusted_devices SET revoked_at=UNIX_TIMESTAMP(),revocation_reason='membership_changed' WHERE membership_id=NEW.id AND revoked_at IS NULL AND (NEW.status<>OLD.status OR NEW.role<>OLD.role OR NEW.business_id<>OLD.business_id OR NEW.user_id<>OLD.user_id);
    CREATE TRIGGER be_trust_platform_change AFTER UPDATE ON be_platform_roles FOR EACH ROW UPDATE be_trusted_devices SET revoked_at=UNIX_TIMESTAMP(),revocation_reason='platform_role_changed' WHERE user_id=OLD.user_id AND platform_role=OLD.role AND revoked_at IS NULL AND (NEW.enabled<>OLD.enabled OR NEW.role<>OLD.role OR NEW.user_id<>OLD.user_id);
    CREATE TRIGGER be_trust_identifier_change AFTER UPDATE ON be_login_identifiers FOR EACH ROW UPDATE be_trusted_devices SET revoked_at=UNIX_TIMESTAMP(),revocation_reason='login_identity_changed' WHERE identifier_id=OLD.id AND revoked_at IS NULL AND (NEW.status<>OLD.status OR NEW.identifier<>OLD.identifier OR NOT(NEW.membership_id<=>OLD.membership_id) OR NEW.kind<>OLD.kind OR NEW.user_id<>OLD.user_id);
    CREATE TRIGGER be_trust_business_change AFTER UPDATE ON be_business_identity FOR EACH ROW UPDATE be_trusted_devices SET revoked_at=UNIX_TIMESTAMP(),revocation_reason='business_status_changed' WHERE membership_id IN(SELECT id FROM be_memberships WHERE business_id=NEW.business_id) AND revoked_at IS NULL AND NEW.status<>OLD.status;
    CREATE TRIGGER be_trust_mfa_change AFTER UPDATE ON be_mfa FOR EACH ROW UPDATE be_trusted_devices SET revoked_at=UNIX_TIMESTAMP(),revocation_reason='mfa_configuration_changed' WHERE user_id=NEW.user_id AND revoked_at IS NULL AND (NEW.secret_cipher<>OLD.secret_cipher OR NOT(NEW.verified_at<=>OLD.verified_at));
    CREATE TRIGGER be_trust_revocation_event AFTER UPDATE ON be_trusted_devices FOR EACH ROW INSERT INTO be_security_events(id,user_id,business_id,event,result,correlation_id) SELECT REPLACE(UUID(),'-',''),NEW.user_id,NULL,'device_trust_revoked','success',LEFT(REPLACE(UUID(),'-',''),24) WHERE OLD.revoked_at IS NULL AND NEW.revoked_at IS NOT NULL;

### 012_trust_authority_invalidation.sql

SHA-256: `d2ea345c32fcbb21962aadeeaca37877d90625f666794e70653d4b61a081155c`

    CREATE TRIGGER be_trust_platform_removed AFTER DELETE ON be_platform_roles FOR EACH ROW UPDATE be_trusted_devices SET revoked_at=UNIX_TIMESTAMP(),revocation_reason='platform_authority_changed' WHERE user_id=OLD.user_id AND revoked_at IS NULL;
    CREATE TRIGGER be_trust_platform_added AFTER INSERT ON be_platform_roles FOR EACH ROW UPDATE be_trusted_devices SET revoked_at=UNIX_TIMESTAMP(),revocation_reason='platform_authority_changed' WHERE user_id=NEW.user_id AND revoked_at IS NULL;
    CREATE TRIGGER be_trust_permission_added AFTER INSERT ON be_platform_permission_overrides FOR EACH ROW UPDATE be_trusted_devices SET revoked_at=UNIX_TIMESTAMP(),revocation_reason='permissions_changed' WHERE user_id=NEW.user_id AND revoked_at IS NULL;
    CREATE TRIGGER be_trust_permission_changed AFTER UPDATE ON be_platform_permission_overrides FOR EACH ROW UPDATE be_trusted_devices SET revoked_at=UNIX_TIMESTAMP(),revocation_reason='permissions_changed' WHERE user_id=NEW.user_id AND revoked_at IS NULL AND (NEW.allowed<>OLD.allowed OR NEW.permission<>OLD.permission);
    CREATE TRIGGER be_trust_permission_removed AFTER DELETE ON be_platform_permission_overrides FOR EACH ROW UPDATE be_trusted_devices SET revoked_at=UNIX_TIMESTAMP(),revocation_reason='permissions_changed' WHERE user_id=OLD.user_id AND revoked_at IS NULL;
    CREATE TRIGGER be_trust_containment_sessions AFTER UPDATE ON be_trusted_devices FOR EACH ROW UPDATE be_auth_sessions SET revoked_at=UNIX_TIMESTAMP() WHERE id IN(SELECT session_id FROM be_session_policy WHERE trust_id=NEW.id) AND revoked_at IS NULL AND OLD.revoked_at IS NULL AND NEW.revoked_at IS NOT NULL AND NEW.revocation_reason NOT IN('removed_by_account_owner','expired');

### 013_node_browser_sessions.sql

SHA-256: `d45486d1dac17afebc003fc148bc59b32b086bb4c728fa4ff004d7d559b729f6`

    CREATE TABLE be_browser_sessions (
    FOREIGN KEY(auth_session_id) REFERENCES be_auth_sessions(id),

### 014_native_session_authority.sql

SHA-256: `441078f816801cd54a52174875dac0ea524a4a8f9541bedaa6386d0742fea43e`

    CREATE TABLE be_auth_authority (
    FOREIGN KEY(session_id) REFERENCES be_auth_sessions(id),
    CHECK(role_snapshot IN ('internal_admin','products_admin','main_owner','co_owner','manager','staff'))
