CREATE TABLE be_product_testers (
 user_id BIGINT UNSIGNED PRIMARY KEY, status VARCHAR(20) NOT NULL DEFAULT 'active',
 authorized_by BIGINT UNSIGNED NULL, authorization_reason VARCHAR(1000) NOT NULL,
 created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY(user_id) REFERENCES be_users(id), FOREIGN KEY(authorized_by) REFERENCES be_users(id),
 CHECK(status IN ('active','suspended','revoked'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE be_testing_workspaces (
 business_id BIGINT UNSIGNED PRIMARY KEY, user_id BIGINT UNSIGNED NOT NULL, industry_key VARCHAR(60) NOT NULL,
 created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 UNIQUE(user_id,industry_key), UNIQUE(business_id,user_id),
 FOREIGN KEY(business_id) REFERENCES be_businesses(id), FOREIGN KEY(user_id) REFERENCES be_product_testers(user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE be_testing_selection (
 user_id BIGINT UNSIGNED PRIMARY KEY, business_id BIGINT UNSIGNED NOT NULL,
 FOREIGN KEY(business_id,user_id) REFERENCES be_testing_workspaces(business_id,user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE be_account_setup_grants (
 user_id BIGINT UNSIGNED PRIMARY KEY, purpose VARCHAR(20) NOT NULL,
 token_hash CHAR(64) NOT NULL UNIQUE, temporary_hash VARCHAR(255) NULL,
 expires_at BIGINT NOT NULL, used_at BIGINT NULL, created_at BIGINT NOT NULL,
 local_assurance TINYINT NOT NULL DEFAULT 0,
 FOREIGN KEY(user_id) REFERENCES be_users(id), CHECK(purpose IN ('tester','recovery')),
 CHECK(local_assurance IN (0,1))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE be_assisted_recovery_requests (
 id CHAR(32) PRIMARY KEY, requested_identifier VARCHAR(254) NOT NULL, user_id BIGINT UNSIGNED NULL,
 open_user_id BIGINT UNSIGNED NULL UNIQUE, reason VARCHAR(1000) NOT NULL,
 status VARCHAR(20) NOT NULL DEFAULT 'received', verification_note VARCHAR(1000) NULL,
 verification_methods TEXT NULL, verified_by BIGINT UNSIGNED NULL, reviewed_by BIGINT UNSIGNED NULL,
 high_risk TINYINT NOT NULL DEFAULT 0, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY(user_id) REFERENCES be_users(id), FOREIGN KEY(open_user_id) REFERENCES be_users(id),
 FOREIGN KEY(verified_by) REFERENCES be_users(id), FOREIGN KEY(reviewed_by) REFERENCES be_users(id),
 CHECK(status IN ('received','verified','approved','rejected','completed')), CHECK(high_risk IN (0,1))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE be_assisted_recovery_history (
 id CHAR(32) PRIMARY KEY, request_id CHAR(32) NOT NULL, actor_id BIGINT UNSIGNED NULL,
 action VARCHAR(60) NOT NULL, justification VARCHAR(1000) NOT NULL,
 created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY(request_id) REFERENCES be_assisted_recovery_requests(id), FOREIGN KEY(actor_id) REFERENCES be_users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
INSERT INTO be_platform_permission_definitions(permission) VALUES ('platform.recovery.manage'),('platform.recovery.review'),('platform.testers.manage');
INSERT INTO be_platform_role_permissions(role,permission) VALUES ('products_admin','platform.recovery.manage'),('internal_admin','platform.recovery.review'),('internal_admin','platform.testers.manage');
