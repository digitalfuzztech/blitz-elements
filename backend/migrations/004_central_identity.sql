CREATE TABLE be_contacts (
 user_id BIGINT UNSIGNED PRIMARY KEY, email VARCHAR(254) NOT NULL, verified_at DATETIME NULL,
 phone VARCHAR(40) NULL, FOREIGN KEY (user_id) REFERENCES be_users(id), INDEX(email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
INSERT INTO be_contacts (user_id,email,verified_at) SELECT id,email,email_verified_at FROM be_users;
CREATE TABLE be_platform_roles (
 user_id BIGINT UNSIGNED NOT NULL, role VARCHAR(30) NOT NULL, enabled TINYINT NOT NULL DEFAULT 1,
 PRIMARY KEY(user_id,role), FOREIGN KEY(user_id) REFERENCES be_users(id),
 CHECK(role IN ('internal_admin','products_admin'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE be_business_identity (
 business_id BIGINT UNSIGNED PRIMARY KEY, namespace VARCHAR(100) NOT NULL UNIQUE,
 status VARCHAR(20) NOT NULL DEFAULT 'active', FOREIGN KEY(business_id) REFERENCES be_businesses(id),
 CHECK(status IN ('active','suspended'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE be_memberships (
 id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, user_id BIGINT UNSIGNED NOT NULL,
 business_id BIGINT UNSIGNED NOT NULL, role VARCHAR(20) NOT NULL, status VARCHAR(20) NOT NULL DEFAULT 'pending',
 UNIQUE(user_id,business_id), UNIQUE(id,business_id), UNIQUE(id,user_id), UNIQUE(id,business_id,role),
 FOREIGN KEY(user_id) REFERENCES be_users(id), FOREIGN KEY(business_id) REFERENCES be_business_identity(business_id),
 CHECK(role IN ('main_owner','co_owner','manager','staff')), CHECK(status IN ('pending','active','suspended','removed'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE be_ownership (
 business_id BIGINT UNSIGNED PRIMARY KEY, membership_id BIGINT UNSIGNED NOT NULL UNIQUE,
 role VARCHAR(20) NOT NULL DEFAULT 'main_owner', CHECK(role='main_owner'),
 FOREIGN KEY(membership_id,business_id,role) REFERENCES be_memberships(id,business_id,role)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE be_login_identifiers (
 id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, identifier VARCHAR(254) NOT NULL UNIQUE,
 user_id BIGINT UNSIGNED NOT NULL, kind VARCHAR(20) NOT NULL, membership_id BIGINT UNSIGNED NULL,
 status VARCHAR(20) NOT NULL DEFAULT 'active', created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY(user_id) REFERENCES be_users(id), FOREIGN KEY(membership_id,user_id) REFERENCES be_memberships(id,user_id),
 CHECK(kind IN ('email','business')), CHECK(status IN ('active','reserved','retired')),
 CHECK((kind='email' AND membership_id IS NULL) OR (kind='business' AND membership_id IS NOT NULL))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE be_identity_review (
 user_id BIGINT UNSIGNED PRIMARY KEY, reason VARCHAR(200) NOT NULL, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY(user_id) REFERENCES be_users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
INSERT INTO be_identity_review (user_id,reason) SELECT id,'Legacy identity requires explicit contact, role and ownership review. No authority migrated.' FROM be_users;
CREATE TABLE be_mfa (
 user_id BIGINT UNSIGNED PRIMARY KEY, secret_cipher TEXT NOT NULL, verified_at DATETIME NULL,
 last_step BIGINT NOT NULL DEFAULT -1, FOREIGN KEY(user_id) REFERENCES be_users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE be_recovery_codes (
 id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, user_id BIGINT UNSIGNED NOT NULL,
 code_hash CHAR(64) NOT NULL UNIQUE, used_at DATETIME NULL, FOREIGN KEY(user_id) REFERENCES be_users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE be_auth_sessions (
 id CHAR(32) PRIMARY KEY, token_hash CHAR(64) NOT NULL UNIQUE, user_id BIGINT UNSIGNED NOT NULL,
 identifier_id BIGINT UNSIGNED NOT NULL, membership_id BIGINT UNSIGNED NULL, platform_role VARCHAR(30) NULL,
 stage VARCHAR(20) NOT NULL, version INT NOT NULL, mfa_at BIGINT NULL, reauth_at BIGINT NULL,
 created_at BIGINT NOT NULL, last_seen BIGINT NOT NULL, expires_at BIGINT NOT NULL,
 revoked_at BIGINT NULL, browser VARCHAR(200) NOT NULL,
 FOREIGN KEY(user_id) REFERENCES be_users(id), FOREIGN KEY(identifier_id) REFERENCES be_login_identifiers(id),
 FOREIGN KEY(membership_id,user_id) REFERENCES be_memberships(id,user_id),
 CHECK(stage IN ('enroll','challenge','active')), CHECK(platform_role IS NULL OR platform_role IN ('internal_admin','products_admin')),
 CHECK(NOT(platform_role IS NOT NULL AND membership_id IS NOT NULL)), INDEX(user_id,revoked_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE be_identity_invitations (
 id CHAR(32) PRIMARY KEY, user_id BIGINT UNSIGNED NOT NULL, identifier_id BIGINT UNSIGNED NOT NULL,
 membership_id BIGINT UNSIGNED NULL, recipient VARCHAR(254) NOT NULL, role VARCHAR(30) NOT NULL,
 issuer_id BIGINT UNSIGNED NULL, token_hash CHAR(64) NOT NULL UNIQUE, expires_at BIGINT NOT NULL,
 accepted_at BIGINT NULL, revoked_at BIGINT NULL, FOREIGN KEY(user_id) REFERENCES be_users(id),
 FOREIGN KEY(identifier_id) REFERENCES be_login_identifiers(id), FOREIGN KEY(membership_id,user_id) REFERENCES be_memberships(id,user_id),
 FOREIGN KEY(issuer_id) REFERENCES be_users(id),
 CHECK(role IN ('internal_admin','products_admin','main_owner','co_owner','manager','staff'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE be_identity_resets (
 id CHAR(32) PRIMARY KEY, user_id BIGINT UNSIGNED NOT NULL, identifier_id BIGINT UNSIGNED NOT NULL,
 token_hash CHAR(64) NOT NULL UNIQUE, expires_at BIGINT NOT NULL, used_at BIGINT NULL,
 FOREIGN KEY(user_id) REFERENCES be_users(id), FOREIGN KEY(identifier_id) REFERENCES be_login_identifiers(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE be_security_events (
 id CHAR(32) PRIMARY KEY, user_id BIGINT UNSIGNED NULL, business_id BIGINT UNSIGNED NULL,
 event VARCHAR(80) NOT NULL, result VARCHAR(20) NOT NULL, correlation_id CHAR(24) NOT NULL,
 created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, INDEX(user_id,created_at),
 FOREIGN KEY(user_id) REFERENCES be_users(id), FOREIGN KEY(business_id) REFERENCES be_businesses(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
