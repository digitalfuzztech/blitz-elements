<?php
declare(strict_types=1);
use Blitz\Config\Config;
use Blitz\Database\Database;

// Test-only loader: never falls back to runtime private.php or process DB variables.
function isolatedValues(array $values): Config {
    $local = ($values['LOCAL_XAMPP_TEST'] ?? false) === true;
    if ($local && (PHP_OS_FAMILY !== 'Windows' || getenv('BLITZ_LOCAL_XAMPP_TEST') !== '1'
        || ($values['DB_HOST'] ?? '') !== '127.0.0.1' || ($values['DB_PORT'] ?? '') !== '3306'
        || ($values['DB_NAME'] ?? '') !== 'blitz_dev_test' || ($values['DB_USERNAME'] ?? '') !== 'root'
        || ($values['DB_PASSWORD'] ?? null) !== '')) throw new RuntimeException('Local XAMPP exception tuple/opt-in mismatch.');
    if (($values['APP_ENV'] ?? '') !== 'test'
        || !in_array($values['DB_HOST'] ?? '', ['127.0.0.1', '::1'], true)
        || (!$local && !preg_match('/^(blitztesting|blitz_test_[a-z0-9_]+|blitz_elements_test)$/D', $values['DB_NAME'] ?? ''))
        || (!$local && !preg_match('/^blitz_test(?:_[a-z0-9_]+)?$/D', $values['DB_USERNAME'] ?? ''))
        || ($values['MAIL_TRANSPORT'] ?? '') !== 'spool'
        || ($values['TEST_DATABASE_ONLY'] ?? false) !== true
        || empty($values['TEST_DB_ACCOUNT']) || empty($values['TEST_SERVER_HOSTNAME'])
        || ($values['PAYMENT_PROVIDER'] ?? '') !== '') {
        throw new RuntimeException('Explicit isolated loopback test configuration required.');
    }
    $config = new Config($values);
    // Validate every ordinary setting without changing production's nonempty-password rule.
    if ($local) { $validation=$values; $validation['DB_PASSWORD']='test-validation-only'; (new Config($validation))->validate(); }
    else $config->validate();
    foreach (['SESSION_PATH','MAIL_SPOOL_PATH','UPLOAD_PATH'] as $key) $config->privateDirectory($key);
    return $config;
}
function isolatedDatabase(array $args): array {
    if (!in_array('--isolated-data-approved', $args, true)) throw new RuntimeException('Explicit test write opt-in required.');
    if (getenv('BLITZ_LOCAL_XAMPP_TEST') === '1') {
        require_once __DIR__.'/local-xampp.php';
        return localXamppDatabase();
    }
    $path = getenv('BLITZ_TEST_CONFIG_FILE');
    if (!$path || !is_file($path)) throw new RuntimeException('Set BLITZ_TEST_CONFIG_FILE to a private test-only PHP configuration.');
    $real = realpath($path); $repo = realpath(dirname(__DIR__, 2));
    if (str_starts_with(strtolower($real), strtolower($repo).DIRECTORY_SEPARATOR)) throw new RuntimeException('Test credentials must be outside the repository.');
    $values = require $real;
    if (!is_array($values)) throw new RuntimeException('Invalid test configuration.');
    $config = isolatedValues($values);
    $db = new Database($config);
    $actual = $db->one('SELECT DATABASE() AS db, CURRENT_USER() AS account, @@hostname AS host, @@port AS port');
    if ($actual['db'] !== $config->get('DB_NAME') || $actual['account'] !== $config->get('TEST_DB_ACCOUNT')
        || $actual['host'] !== $config->get('TEST_SERVER_HOSTNAME') || (string)$actual['port'] !== $config->get('DB_PORT')) {
        throw new RuntimeException('Test database identity mismatch. No writes performed.');
    }
    // A name containing test is insufficient: reject accounts with other-schema/global authority.
    foreach ($db->all('SHOW GRANTS FOR CURRENT_USER') as $row) {
        $grant = (string)array_values($row)[0];
        if (str_starts_with($grant, 'GRANT USAGE ON *.* ')) continue;
        $scope = '`'.$config->get('DB_NAME').'`.*';
        if (!str_contains($grant, ' ON '.$scope.' TO ') || str_contains($grant, 'WITH GRANT OPTION')) {
            throw new RuntimeException('Test account must have grants only on the dedicated schema.');
        }
    }
    return [$config, $db];
}
