<?php
declare(strict_types=1);
namespace Blitz\Security;
use Blitz\Config\Config;
use Blitz\Http\ApiError;
final class Session {
    public function __construct(private Config $config) {
        if ($config->production() && ($_SERVER['HTTPS'] ?? '') !== 'on') throw new ApiError(503,'https_required','HTTPS is required.');
        ini_set('session.use_strict_mode','1'); ini_set('session.use_only_cookies','1'); ini_set('session.use_trans_sid','0');
        ini_set('session.gc_maxlifetime',(string)max(2592000,(int)$config->get('REMEMBER_ABSOLUTE_SECONDS','2592000')));
        session_name($config->production() ? 'blitz_session' : 'blitz_dev_'.substr(hash('sha256',$config->get('APP_URL').'|'.$config->get('DB_NAME')),0,16)); session_save_path($config->privateDirectory('SESSION_PATH'));
        session_set_cookie_params(['lifetime'=>0,'path'=>'/','secure'=>$config->production(),'httponly'=>true,'samesite'=>'Lax']);
        session_start();
        $now = time();
        if (isset($_SESSION['user_id']) && ($now - ($_SESSION['last_seen'] ?? 0) > (int)$config->get('SESSION_IDLE_SECONDS','1800') || $now - ($_SESSION['created'] ?? 0) > (int)$config->get('SESSION_ABSOLUTE_SECONDS','43200'))) $this->logout();
        $_SESSION['last_seen'] = $now; $_SESSION['csrf'] ??= bin2hex(random_bytes(32));
    }
    public function persistUntil(int $expires):void {
        setcookie(session_name(),session_id(),['expires'=>$expires,'path'=>'/','secure'=>$this->config->production(),'httponly'=>true,'samesite'=>'Lax']);
    }
    public function csrf(): string { return $_SESSION['csrf']; }
    public function verifyCsrf(): void {
        $origin = $_SERVER['HTTP_ORIGIN'] ?? '';
        if ($origin !== rtrim($this->config->require('APP_URL'),'/') || !hash_equals($this->csrf(), $_SERVER['HTTP_X_CSRF_TOKEN'] ?? '')) throw new ApiError(403,'csrf_failed','Refresh the page and try again.');
    }
    public function login(array $user, string $principal = 'customer'): void { session_regenerate_id(true); $_SESSION = ['user_id'=>$user['id'],'session_version'=>$user['session_version'],'principal'=>$principal,'created'=>time(),'last_seen'=>time(),'csrf'=>bin2hex(random_bytes(32))]; }
    public function logout(): void { $_SESSION = []; session_regenerate_id(true); $_SESSION['csrf'] = bin2hex(random_bytes(32)); }
}
