# External services and owner requirements

| Dependency | Required for | Owner-supplied information / acceptance |
|---|---|---|
| Current shared host/domain | PHP/API/webhooks/cron | HTTPS, Apache rules, PHP CLI/web parity, cron interval, limits, private storage, outgoing HTTPS/SMTP, backup restore |
| Isolated MySQL/MariaDB | Integration tests and migration rehearsal | Version, unique `blitz_test_*` database, restricted credentials, confirmed isolation and restore evidence; no production test target |
| SMTP | Verification, recovery, invitations | Approved sender/domain, credentials through private config, delivery testing; SPF/DKIM/DMARC operational review |
| Khalti merchant sandbox/live | Existing checkout/reconciliation verification | Approved NPR plans, appropriate mode, private credentials, sandbox lookup/refund scenarios; no new payment feature in audit |
| Meta developer app/business assets | WhatsApp pilot | Test WABA/phone/recipients, app secret and verification token, account ownership, allowed scopes, webhook HTTPS, business/app review requirements for chosen signup model |
| OpenAI project/API account | Initial AI adapter | Private scoped key, approved models, project budget plus application hard cap, data controls/terms and region review |
| Secret/key custody | Provider credential encryption | Master encryption key outside DB/root, key version/rotation/recovery owner; no browser/env-public keys |
| Operational monitoring | Launch readiness | Cron heartbeat, queue/spend/error alerts, redaction and incident owner; existing host facilities first |

No vector database, Redis, external queue, new frontend framework or VPS is required for the first MVP. Domain/hosting, provider usage and mail may incur costs; no account creation or spending was performed.

Live external references reviewed during audit: [Meta platform overview](https://developers.facebook.com/documentation/business-messaging/whatsapp/overview/), [OpenAI structured outputs](https://developers.openai.com/api/docs/guides/structured-outputs?api-mode=responses), [OpenAI data controls](https://developers.openai.com/api/docs/guides/your-data?popup=false). These are implementation inputs, not a guarantee that a given account has approvals, zero retention or any particular rate limit. Revalidate Graph version, permissions, templates/window exceptions, pricing and model availability when implementing; no fixed provider prices are assumed.

Owner decisions: stable CRM/bundle codes; whether Task Manager joins bundle; workspace ownership and cross-product field visibility; upgrade/refund/seat/quota policy; phone identity merge behavior; allowed AI uses/languages and human review; retention/export/deletion; provider region and budget; pilot recipients and success metrics; support access; launch and migration approval. Store answers without credentials in a future decision log. None authorizes deployment now.
