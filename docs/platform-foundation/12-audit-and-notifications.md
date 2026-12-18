# Audit And Notifications

## Phase 2 infrastructure

be_admin_audit stores random immutable ID, actual administrator/role, action/target/business, reason, redacted before/after summaries, timestamp, correlation and outcome. Success rows share the sensitive mutation transaction; failed administrative requests are recorded after rollback. No mutation/deletion API exists. Host provisioning checks append actual OS operator identity to the private owner/provisioning.audit.jsonl file; no credentials are logged.

be_admin_status_history preserves suspension/restoration state and reasons. Restoration revokes access rather than reusing old sessions. Legacy decisions record reviewer/reason/status without new authority.

be_admin_notifications provides per-recipient unread count, paginated listing and scoped read/read-all. Owner invitation creation/acceptance/replacement/revocation, account/business changes, legacy reviews and important own security events produce notifications. Internal administrators receive only their own security notices and activities. Products alerts remain administrative, not confidential investigation data.

be_invitation_delivery links invitations to encrypted outbox jobs and issuer. be_mail_attempts records safe success/failure classes and times. Capture mode is labelled local_capture, never claimed as real SMTP. Resend/revoke invalidates queued obsolete messages. Delivered/expired ciphertext is cleared. Independent tamper-resistant storage/retention remains a production requirement.

Legacy be_audit_events is preserved. Phase 1 adds be_security_events with random event ID, actor, business where applicable, event/result, timestamp and correlation ID. Login/factor/activation/recovery/session changes and role-denial events are recorded without credentials or payload contents. Personal access is restricted to the authenticated user. No event mutation endpoint exists; independent storage against privileged DB tampering remains a release requirement.

Verified-contact security emails cover enrollment, recovery-code use/regeneration, authenticator reset and password change/recovery. Public SMTP recovery uses be_security_outbox with encrypted payloads, bounded retries and erasure after delivery/expiry. Database-backed general notification inbox, business activity reports and investigative audit remain later-phase work.
