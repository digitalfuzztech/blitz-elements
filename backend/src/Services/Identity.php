<?php
declare(strict_types=1);
namespace Blitz\Services;
use Blitz\Database\Database;
use Blitz\Config\Config;
use Blitz\Http\ApiError;
use Blitz\Http\Request;
use Blitz\Security\Session;
use Blitz\Security\Policy;
final class Identity {
    public function __construct(private Database $db, private Config $config, private ?Session $session) {}
    public function audit(string $event, ?string $actor = null, ?string $business = null, ?string $product = null, ?string $resource = null): void { $this->db->query('INSERT INTO be_audit_events (event,actor_id,business_id,product_code,resource_id) VALUES (?,?,?,?,?)',[$event,$actor,$business,$product,$resource]); }
    public function throttle(string $operation, string $email = '', int $maximum = 10): void {
        $bucket = hash('sha256',$operation.'|'.($_SERVER['REMOTE_ADDR'] ?? 'cli').'|'.$email); $now = time();
        $count = $this->db->transaction(function () use ($bucket,$now) {
            $this->db->query('INSERT IGNORE INTO be_rate_limits (bucket,attempts,window_start) VALUES (?,0,?)',[$bucket,$now]);
            $row = $this->db->one('SELECT * FROM be_rate_limits WHERE bucket=? FOR UPDATE',[$bucket]);
            $count = $row['window_start'] < $now - 900 ? 1 : (int)$row['attempts'] + 1;
            $this->db->query('UPDATE be_rate_limits SET attempts=?,window_start=? WHERE bucket=?',[$count,$row['window_start'] < $now - 900 ? $now : $row['window_start'],$bucket]); return $count;
        });
        if ($count > $maximum) throw new ApiError(429,'rate_limited','Too many attempts. Try again later.');
    }
    public function user(bool $staff = false): array {
        if (!isset($_SESSION['user_id'])) throw new ApiError(401,'authentication_required','Sign in to continue.');
        $user = $this->db->one('SELECT id,email,name,status,email_verified_at,session_version FROM be_users WHERE id=?',[$_SESSION['user_id']]);
        if (!$user || $user['status'] !== 'active' || !$user['email_verified_at'] || (int)$user['session_version'] !== (int)$_SESSION['session_version']) { $this->session->logout(); throw new ApiError(401,'session_expired','Sign in again.'); }
        $isStaff = ($_SESSION['principal'] ?? '') === 'staff';
        if ($staff !== $isStaff || ($staff && !$this->db->one('SELECT user_id FROM be_platform_administrators WHERE user_id=? AND enabled=1',[$user['id']]))) throw new ApiError(403,'forbidden','This account context cannot access this area.');
        return $user;
    }
    public function register(array $data): array {
        $email = Request::email($data); $this->throttle('register'); $password = Request::password($data); $name = Request::text($data,'name',120);
        if (!$this->config->get('MAIL_TRANSPORT')) throw new ApiError(503,'mail_unavailable','Email is not configured.');
        $user = $this->db->one('SELECT id,status FROM be_users WHERE email=?',[$email]);
        if (!$user) {
            try { $this->db->query('INSERT INTO be_users (email,name,password_hash) VALUES (?,?,?)',[$email,$name,password_hash($password,PASSWORD_DEFAULT)]); $user=['id'=>$this->db->id(),'status'=>'pending']; }
            catch (\PDOException $e) { if ($e->getCode() !== '23000') throw $e; $user=null; }
        }
        if ($user && $user['status'] === 'pending') { try { $this->sendToken((string)$user['id'],$email,'verify'); } catch (\Throwable) { error_log('Blitz verification delivery unavailable'); } }
        return ['message'=>'If eligible, an account verification email has been requested.'];
    }
    public function login(array $data, bool $staff = false): array {
        $email = Request::email($data); $this->throttle('login-ip'); $this->throttle('login',$email);
        $password = $data['password'] ?? ''; if (!is_string($password) || strlen($password)>72) throw new ApiError(401,'invalid_credentials','Unable to sign in with these credentials.');
        $user = $this->db->one('SELECT * FROM be_users WHERE email=?',[$email]);
        $dummy = '$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2uheWG/igi';
        $valid = password_verify($password,$user['password_hash'] ?? $dummy);
        if (!$valid || !$user || $user['status'] !== 'active' || !$user['email_verified_at'] || ($staff && !$this->db->one('SELECT user_id FROM be_platform_administrators WHERE user_id=? AND enabled=1',[$user['id']]))) throw new ApiError(401,'invalid_credentials','Unable to sign in with these credentials.');
        if (password_needs_rehash($user['password_hash'],PASSWORD_DEFAULT)) $this->db->query('UPDATE be_users SET password_hash=? WHERE id=?',[password_hash($password,PASSWORD_DEFAULT),$user['id']]);
        $this->session->login($user,$staff ? 'staff' : 'customer'); $this->audit('login',(string)$user['id']); return ['message'=>'Signed in.'];
    }
    private function sendToken(string $id, string $email, string $kind): void {
        $raw = bin2hex(random_bytes(32)); $expires = gmdate('Y-m-d H:i:s',time()+($kind==='reset' ? 1800 : 86400));
        $this->db->query('INSERT INTO be_tokens (user_id,kind,token_hash,expires_at) VALUES (?,?,?,?)',[$id,$kind,hash('sha256',$raw),$expires]);
        $path = $kind === 'reset' ? '/reset-password' : '/auth/complete';
        (new Mail($this->config))->send($email,'Blitz Elements account access',rtrim($this->config->require('APP_URL'),'/').$path.'?kind='.$kind.'&token='.$raw);
    }
    public function forgot(array $data): array {
        $email=Request::email($data); $this->throttle('recovery'); $user=$this->db->one("SELECT id FROM be_users WHERE email=? AND status IN ('active','pending')",[$email]);
        // Validate adapter availability independently of account existence.
        if (!$this->config->get('MAIL_TRANSPORT')) throw new ApiError(503,'mail_unavailable','Email is not configured.');
        if ($user) { try { $this->sendToken((string)$user['id'],$email,'reset'); } catch (\Throwable) { error_log('Blitz recovery delivery unavailable'); } } return ['message'=>'If eligible, a recovery email has been requested.'];
    }
    public function consume(array $data, string $kind): array {
        $this->throttle('token'); $raw=Request::text($data,'token',64);
        if (!preg_match('/^[a-f0-9]{64}$/',$raw)) throw new ApiError(400,'invalid_token','This link is invalid or expired.');
        $password = $kind==='reset' ? Request::password($data) : null;
        $this->db->transaction(function () use ($raw,$kind,$password) {
            $token=$this->db->one('SELECT * FROM be_tokens WHERE token_hash=? FOR UPDATE',[hash('sha256',$raw)]);
            if (!$token) throw new ApiError(400,'invalid_token','This link is invalid or expired.'); Policy::token($token,$kind);
            $user=$this->db->one('SELECT status FROM be_users WHERE id=? FOR UPDATE',[$token['user_id']]);
            if (!$user || !in_array($user['status'],['pending','active'],true)) throw new ApiError(400,'invalid_token','This link is invalid or expired.');
            if ($kind==='reset') $this->db->query('UPDATE be_users SET password_hash=?,session_version=session_version+1 WHERE id=?',[password_hash($password,PASSWORD_DEFAULT),$token['user_id']]);
            else $this->db->query("UPDATE be_users SET email_verified_at=UTC_TIMESTAMP(),status='active' WHERE id=?",[$token['user_id']]);
            $this->db->query('UPDATE be_tokens SET consumed_at=UTC_TIMESTAMP() WHERE user_id=? AND kind=? AND consumed_at IS NULL',[$token['user_id'],$kind]);
            $this->audit($kind.'_completed',(string)$token['user_id']);
        }); return ['message'=>$kind==='reset' ? 'Password updated. Sign in again.' : 'Email verified. You can sign in.'];
    }
    public function profile(array $data): array {
        $user=$this->user(); $name=Request::text($data,'name',120);
        $this->db->query('UPDATE be_users SET name=? WHERE id=?',[$name,$user['id']]); $this->audit('profile_updated',(string)$user['id']); return ['message'=>'Profile updated.'];
    }
    public function changePassword(array $data): array {
        $user=$this->user(); $this->throttle('password-change'); $password=Request::password($data); $current=$data['currentPassword'] ?? '';
        $row=$this->db->one('SELECT password_hash FROM be_users WHERE id=?',[$user['id']]);
        if (!is_string($current) || !password_verify($current,$row['password_hash'])) throw new ApiError(403,'invalid_credentials','Current password could not be verified.');
        $this->db->query('UPDATE be_users SET password_hash=?,session_version=session_version+1 WHERE id=?',[password_hash($password,PASSWORD_DEFAULT),$user['id']]); $this->session->logout(); $this->audit('password_changed',(string)$user['id']); return ['message'=>'Password changed. Sign in again.'];
    }
}
