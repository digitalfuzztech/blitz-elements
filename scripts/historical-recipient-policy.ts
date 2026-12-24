// Historical preservation/audit compatibility only; not imported by the application.
export const approvedRecipients = (env: Record<string, string | undefined>) =>
  (env["BLITZ_PHASE31_SMTP_RECIPIENTS"] ?? "")
    .split(",")
    .map((v) => v.trim())
    .filter(Boolean);
