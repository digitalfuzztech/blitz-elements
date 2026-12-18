<?php
// Copy OUTSIDE the public root and Git; actual credentials must be supplied privately.
return [
    'MFA_ENCRYPTION_KEY' => '', // Private base64 32-byte random key; never a frontend variable.
    'APP_ENV' => '', 'APP_URL' => '', 'APP_TIMEZONE' => 'UTC',
    'DB_HOST' => '', 'DB_PORT' => '', 'DB_NAME' => 'blitz-auth',
    'DB_USERNAME' => '', 'DB_PASSWORD' => '', 'DB_TLS_CA' => '',
    'SESSION_PATH' => '', 'UPLOAD_PATH' => '', 'LOG_PATH' => '',
    'SESSION_IDLE_SECONDS' => '1800', 'SESSION_ABSOLUTE_SECONDS' => '43200',
    'REMEMBER_IDLE_SECONDS' => '604800', 'REMEMBER_ABSOLUTE_SECONDS' => '2592000',
    'ADMIN_REMEMBER_IDLE_SECONDS' => '43200', 'ADMIN_REMEMBER_ABSOLUTE_SECONDS' => '604800',
    'TRUST_SUBSCRIBER_DAYS' => '30', 'TRUST_ADMIN_DAYS' => '7',
    'TRUST_ADMIN_ENABLED' => '0', // Production privilege policy: explicit opt-in only.
    'MAIL_TRANSPORT' => '', 'MAIL_FROM' => '', 'MAIL_HOST' => '', 'MAIL_PORT' => '',
    'MAIL_TIMEOUT' => '30', 'MAIL_REPLY_TO_NAME' => 'Blitz Elements',
    'MAIL_MAX_ATTEMPTS' => '5', 'MAIL_RETRY_DELAY_SECONDS' => '300',
    'MAIL_QUEUE_ENABLED' => '1', 'MAIL_SENDER_CONFIRMED' => '0',
    'MAIL_FROM_NAME' => 'Blitz Elements Registration', 'MAIL_REPLY_TO' => '',
    'MAIL_USERNAME' => '', 'MAIL_PASSWORD' => '', 'MAIL_ENCRYPTION' => '', 'MAIL_SPOOL_PATH' => '',
    'PAYMENT_PROVIDER' => '', 'KHALTI_MODE' => '', 'KHALTI_SECRET_KEY' => '',
    'WHATSAPP_VERIFY_TOKEN' => '', 'WHATSAPP_APP_SECRET' => '', 'WHATSAPP_ACCESS_TOKEN' => '', 'WHATSAPP_PHONE_ID' => '',
];
// No repository .env file is automatically parsed. BLITZ_ENV_FILE explicitly selects
// a private dotenv overlay parsed with phpdotenv. Use BLITZ_CONFIG_FILE to point to
// this private PHP array or supply the supported process environment variables.
// Owner-approved Windows-only local runtime is prepared by scripts/start-local.ps1;
// never enable that root/empty-password exception in production or staging.
