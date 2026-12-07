CREATE TABLE be_users (
 id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, email VARCHAR(254) NOT NULL UNIQUE,
 name VARCHAR(120) NOT NULL, password_hash VARCHAR(255) NOT NULL,
 status VARCHAR(20) NOT NULL DEFAULT 'pending', email_verified_at DATETIME NULL,
 session_version INT NOT NULL DEFAULT 1, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE be_tokens (
 id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, user_id BIGINT UNSIGNED NOT NULL,
 kind VARCHAR(20) NOT NULL, token_hash CHAR(64) NOT NULL UNIQUE, expires_at DATETIME NOT NULL,
 consumed_at DATETIME NULL, FOREIGN KEY (user_id) REFERENCES be_users(id), INDEX (user_id, kind)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE be_products (
 code VARCHAR(40) PRIMARY KEY, name VARCHAR(120) NOT NULL, description TEXT NOT NULL,
 enabled TINYINT NOT NULL DEFAULT 1
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
INSERT INTO be_products (code,name,description) VALUES
 ('task-manager','Task Manager','Projects, tasks, timelines and team delivery.'),
 ('whatsapp-ai-chatbot','WhatsApp AI Chatbot','A separate customer messaging product.');
CREATE TABLE be_plans (
 id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, product_code VARCHAR(40) NOT NULL,
 name VARCHAR(120) NOT NULL, amount_minor BIGINT UNSIGNED NOT NULL, currency CHAR(3) NOT NULL,
 duration_days INT UNSIGNED NOT NULL, enabled TINYINT NOT NULL DEFAULT 0,
 FOREIGN KEY (product_code) REFERENCES be_products(code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE be_businesses (
 id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, name VARCHAR(120) NOT NULL,
 business_type VARCHAR(80) NOT NULL, annual_amount_minor BIGINT UNSIGNED NOT NULL DEFAULT 0,
 currency CHAR(3) NOT NULL, staff_count INT UNSIGNED NOT NULL, timezone VARCHAR(80) NOT NULL,
 created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE be_product_memberships (
 id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, user_id BIGINT UNSIGNED NOT NULL,
 business_id BIGINT UNSIGNED NOT NULL, product_code VARCHAR(40) NOT NULL,
 role VARCHAR(20) NOT NULL, status VARCHAR(20) NOT NULL DEFAULT 'active',
 UNIQUE (user_id,business_id,product_code), UNIQUE (id,business_id,product_code),
 FOREIGN KEY (user_id) REFERENCES be_users(id), FOREIGN KEY (business_id) REFERENCES be_businesses(id),
 FOREIGN KEY (product_code) REFERENCES be_products(code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE be_business_products (
 business_id BIGINT UNSIGNED NOT NULL, product_code VARCHAR(40) NOT NULL,
 owner_membership_id BIGINT UNSIGNED NOT NULL, PRIMARY KEY (business_id,product_code),
 FOREIGN KEY (owner_membership_id,business_id,product_code) REFERENCES be_product_memberships(id,business_id,product_code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE be_orders (
 id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, user_id BIGINT UNSIGNED NOT NULL,
 plan_id BIGINT UNSIGNED NOT NULL, product_code VARCHAR(40) NOT NULL, business_id BIGINT UNSIGNED NULL,
 amount_minor BIGINT UNSIGNED NOT NULL, currency CHAR(3) NOT NULL, duration_days INT UNSIGNED NOT NULL,
 status VARCHAR(20) NOT NULL DEFAULT 'pending', request_key VARCHAR(80) NOT NULL,
 created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, UNIQUE (user_id,request_key),
 FOREIGN KEY (user_id) REFERENCES be_users(id), FOREIGN KEY (plan_id) REFERENCES be_plans(id),
 FOREIGN KEY (product_code) REFERENCES be_products(code),
 FOREIGN KEY (business_id,product_code) REFERENCES be_business_products(business_id,product_code), UNIQUE (id,product_code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE be_payments (
 id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, order_id BIGINT UNSIGNED NOT NULL UNIQUE,
 provider VARCHAR(30) NOT NULL, provider_reference VARCHAR(120) NULL UNIQUE,
 transaction_reference VARCHAR(120) NULL UNIQUE, status VARCHAR(30) NOT NULL DEFAULT 'initiating',
 payment_url TEXT NULL, updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY (order_id) REFERENCES be_orders(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE be_entitlements (
 id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, user_id BIGINT UNSIGNED NOT NULL,
 product_code VARCHAR(40) NOT NULL, business_id BIGINT UNSIGNED NULL, order_id BIGINT UNSIGNED NULL UNIQUE,
 status VARCHAR(20) NOT NULL DEFAULT 'active', expires_at DATETIME NOT NULL,
 created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY (user_id) REFERENCES be_users(id), FOREIGN KEY (product_code) REFERENCES be_products(code),
 FOREIGN KEY (business_id,product_code) REFERENCES be_business_products(business_id,product_code),
 FOREIGN KEY (order_id,product_code) REFERENCES be_orders(id,product_code), INDEX (user_id,product_code,status), INDEX (business_id,product_code,status,expires_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE be_invitations (
 id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, business_id BIGINT UNSIGNED NOT NULL,
 product_code VARCHAR(40) NOT NULL, email VARCHAR(254) NOT NULL, role VARCHAR(20) NOT NULL,
 inviter_id BIGINT UNSIGNED NOT NULL, token_hash CHAR(64) NOT NULL UNIQUE,
 expires_at DATETIME NOT NULL, accepted_at DATETIME NULL, revoked_at DATETIME NULL,
 FOREIGN KEY (business_id,product_code) REFERENCES be_business_products(business_id,product_code),
 FOREIGN KEY (inviter_id) REFERENCES be_users(id), INDEX (business_id,product_code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE be_platform_administrators (
 user_id BIGINT UNSIGNED PRIMARY KEY, enabled TINYINT NOT NULL DEFAULT 1,
 FOREIGN KEY (user_id) REFERENCES be_users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE be_audit_events (
 id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, actor_id BIGINT UNSIGNED NULL,
 event VARCHAR(80) NOT NULL, business_id BIGINT UNSIGNED NULL, product_code VARCHAR(40) NULL,
 resource_id VARCHAR(80) NULL, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 INDEX (business_id,product_code,created_at), INDEX (actor_id,created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE be_rate_limits (
 bucket CHAR(64) PRIMARY KEY, attempts INT UNSIGNED NOT NULL, window_start BIGINT UNSIGNED NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE be_change_requests (
 id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, business_id BIGINT UNSIGNED NOT NULL,
 user_id BIGINT UNSIGNED NOT NULL, requested_type VARCHAR(80) NOT NULL,
 status VARCHAR(20) NOT NULL DEFAULT 'pending', created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY (business_id) REFERENCES be_businesses(id), FOREIGN KEY (user_id) REFERENCES be_users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
