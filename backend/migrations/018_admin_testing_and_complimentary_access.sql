CREATE TABLE be_admin_testing_workspaces (
 business_id BIGINT UNSIGNED PRIMARY KEY, admin_user_id BIGINT UNSIGNED NOT NULL,
 industry_key VARCHAR(60) NOT NULL, status VARCHAR(20) NOT NULL DEFAULT 'active',
 metadata TEXT NOT NULL, revision INT UNSIGNED NOT NULL DEFAULT 1,
 request_key VARCHAR(80) NOT NULL, request_fingerprint CHAR(64) NOT NULL,
 created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 UNIQUE(business_id,admin_user_id), UNIQUE(admin_user_id,request_key), FOREIGN KEY(business_id) REFERENCES be_businesses(id),
 FOREIGN KEY(admin_user_id) REFERENCES be_users(id), CHECK(status IN ('active','archived'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE be_admin_testing_selection (
 admin_user_id BIGINT UNSIGNED PRIMARY KEY, business_id BIGINT UNSIGNED NOT NULL,
 FOREIGN KEY(business_id,admin_user_id) REFERENCES be_admin_testing_workspaces(business_id,admin_user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE be_admin_testing_records (
 id CHAR(32) PRIMARY KEY, business_id BIGINT UNSIGNED NOT NULL, record_kind VARCHAR(60) NOT NULL,
 payload TEXT NOT NULL, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY(business_id) REFERENCES be_admin_testing_workspaces(business_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE be_complimentary_grants (
 id CHAR(32) PRIMARY KEY, user_id BIGINT UNSIGNED NOT NULL, business_id BIGINT UNSIGNED NULL,
 scope VARCHAR(30) NOT NULL, status VARCHAR(20) NOT NULL DEFAULT 'active', expires_at DATETIME NULL,
 actor_id BIGINT UNSIGNED NOT NULL, request_key VARCHAR(80) NOT NULL, justification VARCHAR(1000) NOT NULL,
 intended_business_name VARCHAR(120) NULL, intended_industry VARCHAR(60) NULL,
 outbox_id CHAR(32) NULL,
 created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 UNIQUE(actor_id,request_key), FOREIGN KEY(user_id) REFERENCES be_users(id), FOREIGN KEY(business_id) REFERENCES be_businesses(id),
 FOREIGN KEY(actor_id) REFERENCES be_users(id), FOREIGN KEY(outbox_id) REFERENCES be_security_outbox(id), CHECK(scope IN ('selected','current','future')),
 CHECK(status IN ('active','suspended','revoked'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE be_complimentary_products (
 grant_id CHAR(32) NOT NULL, product_code VARCHAR(40) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL, PRIMARY KEY(grant_id,product_code),
 FOREIGN KEY(grant_id) REFERENCES be_complimentary_grants(id), FOREIGN KEY(product_code) REFERENCES be_products(code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
ALTER TABLE be_purchase_onboarding MODIFY order_id BIGINT UNSIGNED NULL, ADD complimentary_grant_id CHAR(32) NULL UNIQUE, ADD FOREIGN KEY(complimentary_grant_id) REFERENCES be_complimentary_grants(id), ADD CHECK((order_id IS NOT NULL AND complimentary_grant_id IS NULL) OR (order_id IS NULL AND complimentary_grant_id IS NOT NULL));
CREATE TABLE be_mock_checkout_revisions (
 checkout_id CHAR(32) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci PRIMARY KEY, superseded_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY(checkout_id) REFERENCES be_mock_checkouts(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE be_checkout_delivery_resends (
 checkout_id CHAR(32) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci PRIMARY KEY, issued_at BIGINT NOT NULL,
 FOREIGN KEY(checkout_id) REFERENCES be_mock_checkouts(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
INSERT INTO be_platform_permission_definitions(permission) VALUES ('platform.testing.manage'),('platform.complimentary.manage');
INSERT INTO be_platform_role_permissions(role,permission) VALUES ('products_admin','platform.testing.manage'),('products_admin','platform.complimentary.manage');
