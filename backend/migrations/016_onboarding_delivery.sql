CREATE TABLE be_onboarding_reissue_limits (
 user_id BIGINT UNSIGNED PRIMARY KEY,
 issued_at BIGINT NOT NULL,
 FOREIGN KEY(user_id) REFERENCES be_users(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE be_phase3_mail_receipts (
 outbox_id CHAR(32) PRIMARY KEY,
 transport VARCHAR(10) NOT NULL,
 accepted_at DATETIME NULL,
 FOREIGN KEY(outbox_id) REFERENCES be_security_outbox(id),
 CHECK(transport IN ('spool','smtp'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
