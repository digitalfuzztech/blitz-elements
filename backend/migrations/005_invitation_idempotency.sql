CREATE TABLE be_invitation_requests (
 request_key CHAR(64) PRIMARY KEY, invitation_id CHAR(32) NULL UNIQUE,
 created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY(invitation_id) REFERENCES be_identity_invitations(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
