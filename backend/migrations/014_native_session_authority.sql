CREATE TABLE be_auth_authority (
 session_id CHAR(32) PRIMARY KEY,
 role_snapshot VARCHAR(30) NOT NULL,
 permission_fingerprint CHAR(64) NOT NULL,
 FOREIGN KEY(session_id) REFERENCES be_auth_sessions(id),
 CHECK(role_snapshot IN ('internal_admin','products_admin','main_owner','co_owner','manager','staff'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
