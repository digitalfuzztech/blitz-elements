CREATE TABLE be_browser_sessions (
 token_hash CHAR(64) PRIMARY KEY,
 csrf_token CHAR(64) NOT NULL,
 auth_session_id CHAR(32) NULL,
 created_at BIGINT NOT NULL,
 expires_at BIGINT NOT NULL,
 FOREIGN KEY(auth_session_id) REFERENCES be_auth_sessions(id),
 INDEX(expires_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
