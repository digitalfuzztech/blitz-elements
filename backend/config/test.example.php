<?php
// Optional owner-approved Windows local mode requires no manual copy:
// $env:BLITZ_LOCAL_XAMPP_TEST='1'; php backend/tests/mysql.php --isolated-data-approved
// The root exception is fixed to 127.0.0.1:3306/blitz_dev_test and never enabled here.
// COPY OUTSIDE THE REPOSITORY. Fill from an explicitly provisioned local test server.
// No runtime/production configuration is imported by the test loader.
return [
    'TEST_DATABASE_ONLY' => true,
    'TEST_DB_ACCOUNT' => '', // Exact CURRENT_USER(), e.g. dedicated-user@localhost
    'TEST_SERVER_HOSTNAME' => '', // Exact @@hostname from the intended local server
    'APP_ENV' => 'test',
    'APP_URL' => 'http://127.0.0.1:8081',
    'DB_HOST' => '127.0.0.1',
    'DB_PORT' => '3306',
    'DB_NAME' => 'blitztesting',
    'DB_USERNAME' => 'blitz_test',
    'DB_PASSWORD' => '',
    'SESSION_PATH' => '', // Existing private absolute directory
    'MAIL_TRANSPORT' => 'spool',
    'MAIL_SPOOL_PATH' => '', // Existing private absolute directory
    'UPLOAD_PATH' => '', // Existing private absolute directory
    'PAYMENT_PROVIDER' => '', // Tests never call a real provider
];
