CREATE TABLE be_mock_plan_policy (
 plan_id BIGINT UNSIGNED PRIMARY KEY, label VARCHAR(120) NOT NULL, enabled TINYINT NOT NULL DEFAULT 0,
 FOREIGN KEY(plan_id) REFERENCES be_plans(id), CHECK(enabled IN (0,1))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE be_mock_checkouts (
 id CHAR(32) PRIMARY KEY, browser_key CHAR(64) NOT NULL, request_key VARCHAR(80) NOT NULL,
 email VARCHAR(254) NOT NULL, customer_name VARCHAR(120) NOT NULL, phone VARCHAR(40) NOT NULL,
 billing_address VARCHAR(500) NOT NULL, country VARCHAR(80) NOT NULL, terms_version VARCHAR(30) NOT NULL,
 plan_id BIGINT UNSIGNED NOT NULL, snapshot TEXT NOT NULL, order_id BIGINT UNSIGNED NULL UNIQUE,
 authenticated_user_id BIGINT UNSIGNED NULL, status VARCHAR(20) NOT NULL DEFAULT 'pending',
 created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 UNIQUE(browser_key,request_key), FOREIGN KEY(plan_id) REFERENCES be_plans(id),
 FOREIGN KEY(order_id) REFERENCES be_orders(id), FOREIGN KEY(authenticated_user_id) REFERENCES be_users(id),
 CHECK(status IN ('pending','failed','cancelled','paid'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE be_mock_payment_attempts (
 id CHAR(32) PRIMARY KEY, checkout_id CHAR(32) NOT NULL, request_key VARCHAR(80) NOT NULL,
 outcome VARCHAR(20) NOT NULL, transaction_reference VARCHAR(80) NOT NULL UNIQUE,
 created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 UNIQUE(checkout_id,request_key), FOREIGN KEY(checkout_id) REFERENCES be_mock_checkouts(id),
 CHECK(outcome IN ('success','failed','cancelled','pending'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE be_onboarding_logos (
 id CHAR(32) PRIMARY KEY, user_id BIGINT UNSIGNED NOT NULL, png MEDIUMBLOB NOT NULL,
 created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, UNIQUE(id,user_id),
 FOREIGN KEY(user_id) REFERENCES be_users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE be_purchase_onboarding (
 user_id BIGINT UNSIGNED PRIMARY KEY, order_id BIGINT UNSIGNED NOT NULL UNIQUE,
 credential_hash VARCHAR(255) NOT NULL, credential_expires_at BIGINT NOT NULL, credential_used_at BIGINT NULL,
 verification_hash CHAR(64) NOT NULL UNIQUE, verification_expires_at BIGINT NOT NULL, verification_used_at BIGINT NULL,
 password_set_at DATETIME NULL, draft TEXT NULL, logo_id CHAR(32) NULL,
 business_id BIGINT UNSIGNED NULL UNIQUE, completed_at DATETIME NULL, outbox_id CHAR(32) NULL,
 FOREIGN KEY(user_id) REFERENCES be_users(id), FOREIGN KEY(order_id) REFERENCES be_orders(id),
 FOREIGN KEY(logo_id,user_id) REFERENCES be_onboarding_logos(id,user_id),
 FOREIGN KEY(business_id) REFERENCES be_businesses(id), FOREIGN KEY(outbox_id) REFERENCES be_security_outbox(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE be_business_profiles (
 business_id BIGINT UNSIGNED PRIMARY KEY, owner_user_id BIGINT UNSIGNED NOT NULL,
 industry_key VARCHAR(60) NOT NULL, address VARCHAR(500) NOT NULL, contact_email VARCHAR(254) NOT NULL,
 contact_phone VARCHAR(40) NOT NULL, logo_id CHAR(32) NULL,
 FOREIGN KEY(business_id) REFERENCES be_businesses(id), FOREIGN KEY(owner_user_id) REFERENCES be_users(id),
 FOREIGN KEY(logo_id,owner_user_id) REFERENCES be_onboarding_logos(id,user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
