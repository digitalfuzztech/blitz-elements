<?php
declare(strict_types=1);
namespace Blitz\Security;
use Blitz\Config\Config;
use Blitz\Http\ApiError;
final class SecretVault {
    public function __construct(private Config $config) {}
    private function key(): string {
        $key=base64_decode($this->config->require('MFA_ENCRYPTION_KEY'),true);
        if ($key===false || strlen($key)!==SODIUM_CRYPTO_SECRETBOX_KEYBYTES) throw new ApiError(503,'key_unavailable','Account security configuration unavailable.');
        return $key;
    }
    public function seal(string $secret): string {
        $nonce=random_bytes(SODIUM_CRYPTO_SECRETBOX_NONCEBYTES);
        return base64_encode($nonce.sodium_crypto_secretbox($secret,$nonce,$this->key()));
    }
    public function open(string $cipher): string {
        $raw=base64_decode($cipher,true);
        if ($raw===false || strlen($raw)<SODIUM_CRYPTO_SECRETBOX_NONCEBYTES+SODIUM_CRYPTO_SECRETBOX_MACBYTES) throw new ApiError(503,'key_unavailable','Account security configuration unavailable.');
        $plain=sodium_crypto_secretbox_open(substr($raw,SODIUM_CRYPTO_SECRETBOX_NONCEBYTES),substr($raw,0,SODIUM_CRYPTO_SECRETBOX_NONCEBYTES),$this->key());
        if ($plain===false) throw new ApiError(503,'key_unavailable','Account security configuration unavailable.');
        return $plain;
    }
}
