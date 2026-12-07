<?php
declare(strict_types=1);
namespace Blitz\Services;
use Blitz\Config\Config;
use Blitz\Http\ApiError;
final class WhatsApp {
    public function __construct(private Config $config) {}
    public static function verifySignature(string $body,string $signature,string $secret): bool { return $secret!=='' && hash_equals('sha256='.hash_hmac('sha256',$body,$secret),$signature); }
    public function challenge(): never {
        $verify=$this->config->require('WHATSAPP_VERIFY_TOKEN');
        if (($_GET['hub_mode'] ?? '')!=='subscribe' || !hash_equals($verify,(string)($_GET['hub_verify_token'] ?? ''))) throw new ApiError(403,'invalid_webhook','Webhook verification failed.');
        header('Content-Type: text/plain'); echo substr((string)($_GET['hub_challenge'] ?? ''),0,100); exit;
    }
    public function webhook(): array {
        $body=file_get_contents('php://input',false,null,0,65537); if (strlen($body)>65536) throw new ApiError(413,'body_too_large','Webhook is too large.');
        if (!self::verifySignature($body,$_SERVER['HTTP_X_HUB_SIGNATURE_256'] ?? '',$this->config->require('WHATSAPP_APP_SECRET'))) throw new ApiError(403,'invalid_webhook','Webhook signature is invalid.');
        // Integration is intentionally fail-closed until phone-to-tenant mapping and delivery are configured.
        throw new ApiError(503,'messaging_unavailable','Message processing is not enabled.');
    }
}
