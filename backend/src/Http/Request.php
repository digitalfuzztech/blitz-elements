<?php
declare(strict_types=1);
namespace Blitz\Http;
final class Request {
    public readonly string $method;
    public readonly string $path;
    public function __construct() {
        $this->method = strtoupper($_SERVER['REQUEST_METHOD'] ?? 'GET');
        $this->path = rtrim(parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?: '/', '/') ?: '/';
    }
    public function json(): array {
        if ((int)($_SERVER['CONTENT_LENGTH'] ?? 0) > 65536) throw new ApiError(413,'body_too_large','Request is too large.');
        if (!str_starts_with(strtolower($_SERVER['CONTENT_TYPE'] ?? ''), 'application/json')) throw new ApiError(415,'json_required','Use application/json.');
        $raw = file_get_contents('php://input', false, null, 0, 65537);
        if (strlen($raw) > 65536) throw new ApiError(413,'body_too_large','Request is too large.');
        try { $data = json_decode($raw, true, 32, JSON_THROW_ON_ERROR); } catch (\JsonException) { throw new ApiError(400,'invalid_json','Invalid JSON.'); }
        if (!is_array($data) || !str_starts_with(ltrim($raw), '{')) throw new ApiError(400,'invalid_json','Expected a JSON object.');
        return $data;
    }
    public static function text(array $data, string $key, int $max = 255, bool $required = true): string {
        $value = $data[$key] ?? ''; if (!is_string($value) || mb_strlen(trim($value)) > $max || ($required && trim($value) === '')) throw new ApiError(422,'validation_failed','Check the submitted fields.', [$key => 'Invalid value.']); return trim($value);
    }
    public static function email(array $data): string { $email = strtolower(self::text($data,'email',254)); if (!filter_var($email,FILTER_VALIDATE_EMAIL)) throw new ApiError(422,'validation_failed','Enter a valid email.', ['email'=>'Invalid email.']); return $email; }
    public static function password(array $data): string { $p = $data['password'] ?? ''; if (!is_string($p) || strlen($p) < 12 || strlen($p) > 72) throw new ApiError(422,'validation_failed','Password must be 12–72 bytes.', ['password'=>'Use 12–72 bytes.']); return $p; }
    public static function choice(array $data, string $key, array $choices): string { $v = self::text($data,$key); if (!in_array($v,$choices,true)) throw new ApiError(422,'validation_failed','Invalid option.',[$key=>'Invalid option.']); return $v; }
    public static function integer(array $data, string $key, int $min, int $max): int { $v = filter_var($data[$key] ?? null,FILTER_VALIDATE_INT); if ($v === false || $v < $min || $v > $max) throw new ApiError(422,'validation_failed','Invalid number.',[$key=>'Invalid number.']); return $v; }
}
