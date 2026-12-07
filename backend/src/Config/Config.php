<?php
declare(strict_types=1);
namespace Blitz\Config;
use Blitz\Http\ApiError;
final class Config {
    public function __construct(private array $values) {}
    public static function load(): self {
        $values = [];
        $path = getenv('BLITZ_CONFIG_FILE') ?: (is_file(dirname(__DIR__,2).'/config/private.php') ? dirname(__DIR__,2).'/config/private.php' : false);
        if ($path) {
            $real = realpath($path);
            $webroot = realpath($_SERVER['DOCUMENT_ROOT'] ?? '');
            if (!$real || ($webroot && str_starts_with($real, $webroot . DIRECTORY_SEPARATOR))) throw new ApiError(503, 'configuration_unavailable', 'Private configuration is unavailable.');
            $values = require $real;
            if (!is_array($values)) throw new ApiError(503, 'configuration_unavailable', 'Private configuration is invalid.');
        }
        foreach (['APP_ENV','APP_URL','APP_TIMEZONE','DB_HOST','DB_PORT','DB_NAME','DB_USERNAME','DB_PASSWORD','DB_TLS_CA','SESSION_PATH','SESSION_IDLE_SECONDS','SESSION_ABSOLUTE_SECONDS','MAIL_TRANSPORT','MAIL_FROM','MAIL_HOST','MAIL_PORT','MAIL_USERNAME','MAIL_PASSWORD','MAIL_ENCRYPTION','MAIL_SPOOL_PATH','PAYMENT_PROVIDER','KHALTI_SECRET_KEY','KHALTI_MODE','WHATSAPP_VERIFY_TOKEN','WHATSAPP_APP_SECRET','WHATSAPP_ACCESS_TOKEN','WHATSAPP_PHONE_ID','UPLOAD_PATH','LOG_PATH'] as $key) {
            $value = getenv($key); if ($value !== false && $value !== '') $values[$key] = $value;
        }
        return new self($values);
    }
    public function get(string $key, string $default = ''): string { return (string)($this->values[$key] ?? $default); }
    public function require(string $key): string {
        $value = $this->get($key); if ($value === '') throw new ApiError(503, 'configuration_unavailable', 'Required server configuration is missing.'); return $value;
    }
    public function production(): bool { return $this->get('APP_ENV', 'production') === 'production'; }
    public function validate(): void {
        $url = $this->require('APP_URL');
        if (!filter_var($url, FILTER_VALIDATE_URL) || parse_url($url, PHP_URL_USER) || parse_url($url, PHP_URL_QUERY) || parse_url($url, PHP_URL_FRAGMENT) || !in_array(parse_url($url, PHP_URL_PATH), [null,'','/'], true) || !in_array(parse_url($url, PHP_URL_SCHEME), ['https','http'], true)) throw new ApiError(503, 'configuration_unavailable', 'Invalid application origin.');
        if ($this->production() && parse_url($url, PHP_URL_SCHEME) !== 'https') throw new ApiError(503, 'configuration_unavailable', 'Production requires HTTPS.');
        if (!in_array($this->get('APP_ENV', 'production'), ['production','development','test'], true)) throw new ApiError(503, 'configuration_unavailable', 'Invalid environment.');
        if (!in_array($this->get('APP_TIMEZONE', 'UTC'), \DateTimeZone::listIdentifiers(), true)) throw new ApiError(503, 'configuration_unavailable', 'Invalid timezone.');
        foreach (['DB_HOST','DB_PORT','DB_USERNAME','DB_PASSWORD','SESSION_PATH'] as $key) $this->require($key);
    }
    public function privateDirectory(string $key): string {
        $path = realpath($this->require($key)); $root = realpath($_SERVER['DOCUMENT_ROOT'] ?? '');
        if (!$path || !is_dir($path) || !is_writable($path) || ($root && ($path === $root || str_starts_with($path, $root . DIRECTORY_SEPARATOR)))) throw new ApiError(503, 'configuration_unavailable', 'Private writable storage is required.');
        return $path;
    }
}
