CREATE TABLE be_security_outbox (
 id CHAR(32) PRIMARY KEY, payload_cipher MEDIUMTEXT NULL, status VARCHAR(20) NOT NULL DEFAULT 'pending',
 attempts INT NOT NULL DEFAULT 0, available_at BIGINT NOT NULL, expires_at BIGINT NOT NULL,
 CHECK(status IN ('pending','processing','delivered','expired')), INDEX(status,available_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
