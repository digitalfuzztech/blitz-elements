<?php
declare(strict_types=1);
namespace Blitz\Services;
use Blitz\Config\Config;
use Blitz\Database\Database;
use Blitz\Http\{ApiError,Request};
use Blitz\Security\{Session,SecretVault};
use OTPHP\TOTP;
final class CentralAuth {
    private Identity $limits;
    private SecretVault $vault;
    public function __construct(private Database $db,private Config $config,private Session $session,private ?string $correlationId=null) {
        $this->limits=new Identity($db,$config,$session); $this->vault=new SecretVault($config);
    }
    public function event(string $event,?string $user=null,?string $business=null,string $result='success'): void {
        $this->db->query('INSERT INTO be_security_events(id,user_id,business_id,event,result,correlation_id) VALUES (?,?,?,?,?,?)',[bin2hex(random_bytes(16)),$user,$business,$event,$result,$this->correlationId??bin2hex(random_bytes(12))]);
        if($user && in_array($event,['device_trusted','trusted_devices_removed','all_trusted_devices_removed','mfa_enrollment_completed','recovery_code_used','password_changed','password_recovery_completed','mfa_reset','session_revoked'],true) && $this->db->one('SELECT user_id FROM be_platform_roles WHERE user_id=? AND enabled=1',[$user])) {
            $this->db->query('INSERT INTO be_admin_notifications(id,user_id,title,body,destination) VALUES (?,?,?,?,?)',[bin2hex(random_bytes(16)),$user,'Account security update',str_ireplace('mfa','two-factor authentication',str_replace('_',' ',$event)),'/account/security']);
        }

    }
    private function limit(string $action,string $identifier=''): void {
        $this->limits->throttle('central-'.$action.'-ip','',120);
        if($identifier!=='') {
            // Account bucket intentionally independent of IP, bounded to 15 minutes.
            $ip=$_SERVER['REMOTE_ADDR']??null;
            $_SERVER['REMOTE_ADDR']='account';
            try{$this->limits->throttle('central-'.$action.'-account',$identifier);}finally{if($ip===null)unset($_SERVER['REMOTE_ADDR']);else $_SERVER['REMOTE_ADDR']=$ip;}
        }
    }
    private function userLimit(string $action,string $user): void {
        $ip=$_SERVER['REMOTE_ADDR']??null;$_SERVER['REMOTE_ADDR']='account';
        try{$this->limits->throttle('central-'.$action.'-user',$user);}finally{if($ip===null)unset($_SERVER['REMOTE_ADDR']);else $_SERVER['REMOTE_ADDR']=$ip;}
    }
    public static function password(array $data): string {
        $p=$data['password']??null;
        if(!is_string($p) || strlen($p)<12 || strlen($p)>1024 || str_contains($p,"\0")) throw new ApiError(422,'invalid_password','Use a password of 12 to 1024 bytes.');
        if(isset($data['passwordConfirmation']) && $data['passwordConfirmation']!==$p) throw new ApiError(422,'password_mismatch','Passwords do not match.');
        return $p;
    }
    public static function hash(string $password): string {return password_hash($password,PASSWORD_ARGON2ID,['memory_cost'=>65536,'time_cost'=>3,'threads'=>1]);}
    private function identifier(array $data): string {
        $value=$data['identifier']??$data['email']??'';
        return Identifiers::normalize(is_string($value)?$value:'');
    }
    private function invalid(): never {throw new ApiError(401,'invalid_credentials','Unable to sign in with these credentials.');}
    private function scope(array $id): array {
        if($id['kind']==='business') {
            $m=$this->db->one("SELECT m.id,m.business_id,m.role,b.name FROM be_memberships m JOIN be_business_identity bi ON bi.business_id=m.business_id JOIN be_businesses b ON b.id=m.business_id WHERE m.id=? AND m.user_id=? AND m.status='active' AND bi.status='active'",[$id['membership_id'],$id['user_id']]);
            if(!$m || $m['role']==='main_owner') $this->invalid();
            return ['membership'=>$m,'platform'=>null];
        }
        $roles=$this->db->all('SELECT role FROM be_platform_roles WHERE user_id=? AND enabled=1 ORDER BY role',[$id['user_id']]);
        // Ambiguous authority requires separate identities/provisioning review; never choose arbitrary roles.
        if(count($roles)>1) $this->invalid();
        if(count($roles)===1 && $this->db->one("SELECT m.id FROM be_memberships m JOIN be_ownership o ON o.membership_id=m.id WHERE m.user_id=? AND m.status='active' LIMIT 1",[$id['user_id']]))$this->invalid();
        if(count($roles)===1) return ['membership'=>null,'platform'=>$roles[0]['role']];
        $members=$this->db->all("SELECT m.id,m.business_id,m.role,b.name FROM be_memberships m JOIN be_ownership o ON o.membership_id=m.id AND o.business_id=m.business_id JOIN be_business_identity bi ON bi.business_id=m.business_id JOIN be_businesses b ON b.id=m.business_id WHERE m.user_id=? AND m.role='main_owner' AND m.status='active' AND bi.status='active'",[$id['user_id']]);
        if(count($members)!==1) { if(count($members)===0 && $this->db->one("SELECT user_id FROM be_pending_owners WHERE user_id=? AND status='activated'",[$id['user_id']]))return ['membership'=>null,'platform'=>null,'pendingOwner'=>true];$this->invalid(); }
        return ['membership'=>$members[0],'platform'=>null];
    }
    private function contactAllowed(array $user): bool {
        if($user['verified_at']??null)return true;
        return $this->config->foundationLocal() && $this->config->get('DB_NAME')==='blitz-new-dev-testing'
            && (bool)$this->db->one("SELECT user_id FROM be_contact_assurance WHERE user_id=? AND basis='local_operator'",[$user['user_id']??$user['id']]);
    }
    public function login(array $data): array {
        $identifier=$this->identifier($data); $this->limit('login',$identifier);
        $id=$this->db->one('SELECT * FROM be_login_identifiers WHERE identifier=?',[$identifier]);
        $u=$id?$this->db->one('SELECT u.*,c.verified_at FROM be_users u JOIN be_contacts c ON c.user_id=u.id WHERE u.id=?',[$id['user_id']]):null;
        if($id)$this->userLimit('login',(string)$id['user_id']);
        $p=$data['password']??'';
        $dummy='$argon2id$v=19$m=65536,t=3,p=1$MDExMjIzMzQ0NTU2Njc3OA$Juw8/DqCUI1FofHxtTYF+9fhsBChVeQDb4jTaN6zsHQ';
        $valid=is_string($p) && strlen($p)<=1024 && !str_contains($p,"\0") && password_verify($p,$u['password_hash']??$dummy);
        if(!$valid || !$u || $u['status']!=='active' || !$this->contactAllowed($u) || $id['status']!=='active') {$this->event('login_failed',$u?(string)$u['id']:null,null,'denied');$this->invalid();}
        try{$scope=$this->scope($id);}catch(ApiError){$this->event('login_failed',(string)$u['id'],null,'denied');$this->invalid();}
        if(password_needs_rehash($u['password_hash'],PASSWORD_ARGON2ID,['memory_cost'=>65536,'time_cost'=>3,'threads'=>1])) $this->db->query('UPDATE be_users SET password_hash=? WHERE id=?',[self::hash($p),$u['id']]);
        $mfa=$this->db->one('SELECT verified_at FROM be_mfa WHERE user_id=?',[$u['id']]);
        $this->newSession($u,$id,$scope,$mfa && $mfa['verified_at']?'challenge':'enroll',($data['rememberMe']??false)===true);
        if($mfa && $mfa['verified_at']){
            $device=(new TrustedDevices($this->db,$this->config))->consume($u,$id,$scope);
            if($device){$this->activateSession(null,(string)$device['id']);$this->event('trusted_device_login',(string)$u['id']);return ['stage'=>'active','destination'=>$this->context()['destination']];}
            if((new TrustedDevices($this->db,$this->config))->selector((string)$id['id']))$this->event('device_credential_invalid',(string)$u['id'],null,'denied');
        }
        $this->event('mfa_challenge_initiated',(string)$u['id']);
        return ['stage'=>$mfa && $mfa['verified_at']?'challenge':'enroll','destination'=>'/security/verify'];
    }
    private function newSession(array $u,array $id,array $scope,string $stage,bool $remember=false): void {
        if(isset($_SESSION['central_id'])) $this->db->query('UPDATE be_auth_sessions SET revoked_at=? WHERE id=?',[time(),$_SESSION['central_id']]);
        $this->session->logout();
        $sid=bin2hex(random_bytes(16)); $now=time();
        $this->db->query('INSERT INTO be_auth_sessions(id,token_hash,user_id,identifier_id,membership_id,platform_role,stage,version,created_at,last_seen,expires_at,browser) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)',[$sid,hash('sha256',session_id()),$u['id'],$id['id'],$scope['membership']['id']??null,$scope['platform'],$stage,$u['session_version'],$now,$now,$now+600,substr($_SERVER['HTTP_USER_AGENT']??'Unknown browser',0,200)]);
        $idle=$remember?(int)$this->config->get($scope['platform']!==null?'ADMIN_REMEMBER_IDLE_SECONDS':'REMEMBER_IDLE_SECONDS',$scope['platform']!==null?'43200':'604800'):(int)$this->config->get('SESSION_IDLE_SECONDS','1800');
        $this->db->query("INSERT INTO be_session_policy(session_id,remember_me,assurance,idle_seconds) VALUES (?,?,'password',?)",[$sid,$remember?1:0,max(60,$idle)]);
        $_SESSION['central_id']=$sid; $_SESSION['central_role']=$scope['platform']??$scope['membership']['role']??'main_owner';
        $this->event('session_created',(string)$u['id']);
    }
    private function current(bool $active=true,bool $lock=false,bool $touch=true): array {
        $id=$_SESSION['central_id']??null;
        if(!$id) throw new ApiError(401,'authentication_required','Sign in to continue.');
        $r=$this->db->one('SELECT s.*,u.status AS user_status,u.name,u.session_version,c.email,c.verified_at,l.identifier,l.kind,l.status AS identifier_status FROM be_auth_sessions s JOIN be_users u ON u.id=s.user_id JOIN be_contacts c ON c.user_id=u.id JOIN be_login_identifiers l ON l.id=s.identifier_id AND l.user_id=s.user_id WHERE s.id=?'.($lock?' FOR UPDATE':''),[$id]);
        $policy=$r?$this->db->one('SELECT * FROM be_session_policy WHERE session_id=?',[$id]):null;
        $now=time();
        if(!$r || !hash_equals($r['token_hash'],hash('sha256',session_id())) || $r['revoked_at'] || $r['expires_at']<=$now || $now-(int)$r['last_seen']>(int)($policy['idle_seconds']??$this->config->get('SESSION_IDLE_SECONDS','1800')) || $r['user_status']!=='active' || !$this->contactAllowed($r) || (int)$r['version']!==(int)$r['session_version'] || $r['identifier_status']!=='active') throw new ApiError(401,'session_expired','Sign in again.');
        $identifier=$this->db->one('SELECT * FROM be_login_identifiers WHERE id=?',[$r['identifier_id']]);
        $scope=$this->scope($identifier);
        if((string)($scope['membership']['id']??'')!==(string)($r['membership_id']??'') || $scope['platform']!==$r['platform_role']) throw new ApiError(401,'session_expired','Sign in again.');
        $r['membership']=$scope['membership']; $r['role']=$scope['platform']??$scope['membership']['role']??'main_owner';
        if(($_SESSION['central_role']??null)!==$r['role'])throw new ApiError(401,'session_expired','Sign in again.');
        if($active && ($r['stage']!=='active' || (!$r['mfa_at'] && ($policy['assurance']??'')!=='trusted_device'))) throw new ApiError(403,'mfa_required','Complete multi-factor authentication.');
        $r['assurance']=$r['mfa_at']?'password+mfa':(($policy['assurance']??'')==='trusted_device'?'password+trusted_device':'password');
        if($touch)$this->db->query('UPDATE be_auth_sessions SET last_seen=? WHERE id=?',[$now,$id]);
        return $r;
    }
    public function context(?string $role=null,bool $touch=true): array {
        $r=$this->current(true,false,$touch);
        if($role!==null && $r['role']!==$role) {$this->event('authorization_failed',(string)$r['user_id'],null,'denied');throw new ApiError(403,'forbidden','Your role does not permit this action.');}
        return ['userId'=>(string)$r['user_id'],'name'=>$r['name'],'identifier'=>$r['identifier'],'contactEmail'=>$r['email'],'accountStatus'=>$r['user_status'],'role'=>$r['role'],'platformRole'=>$r['platform_role'],'membership'=>$r['membership'],'emailVerified'=>(bool)$r['verified_at'],'mfaVerified'=>(bool)$r['mfa_at'],'assurance'=>$r['assurance'],'onboardingStatus'=>$r['membership']===null && $r['platform_role']===null?'pending':'not_applicable','destination'=>\Blitz\Security\Destination::resolve($r['role'])];
    }
    public function status(): array {
        if(!isset($_SESSION['central_id'])) return ['stage'=>'anonymous','csrfToken'=>$this->session->csrf()];
        try{$r=$this->current(false,false,false);}catch(ApiError $e){if($e->status===503)throw $e;$this->session->logout();return ['stage'=>'anonymous','csrfToken'=>$this->session->csrf()];}
        return ['trustDays'=>(new TrustedDevices($this->db,$this->config))->days($r['platform_role']),'stage'=>$r['stage'],'context'=>$r['stage']==='active'?$this->context(null,false):null,'csrfToken'=>$this->session->csrf()];
    }
    private function otp(string $secret): TOTP {return TOTP::createFromSecret($secret,new class implements \Psr\Clock\ClockInterface {public function now(): \DateTimeImmutable{return new \DateTimeImmutable('now',new \DateTimeZone('UTC'));}});}
    public function enroll(): array {
        $r=$this->current(false); if($r['stage']!=='enroll') throw new ApiError(403,'forbidden','Enrollment unavailable.');
        $this->limit('enroll',(string)$r['user_id']);
        return $this->db->transaction(function()use($r){
            $this->db->one('SELECT id FROM be_users WHERE id=? FOR UPDATE',[$r['user_id']]);
            $m=$this->db->one('SELECT * FROM be_mfa WHERE user_id=?',[$r['user_id']]);
            if($m && $m['verified_at']) throw new ApiError(409,'already_enrolled','Use your existing authenticator.');
            if(!$m){$otp=TOTP::generate();$cipher=$this->vault->seal($otp->getSecret());$this->db->query('INSERT INTO be_mfa(user_id,secret_cipher) VALUES (?,?)',[$r['user_id'],$cipher]);}else{$otp=$this->otp($this->vault->open($m['secret_cipher']));}
            $otp->setLabel($r['identifier']);$otp->setIssuer('Blitz Elements');
            $uri=$otp->getProvisioningUri();
            $qr=(new \Endroid\QrCode\Writer\SvgWriter())->write(new \Endroid\QrCode\QrCode($uri));
            return ['manualKey'=>$otp->getSecret(),'qrDataUrl'=>$qr->getDataUri()];
        });
    }
    private function factor(array $r,string $code,bool $allowRecovery): bool {
        $m=$this->db->one('SELECT * FROM be_mfa WHERE user_id=? FOR UPDATE',[$r['user_id']]);
        if(!$m) return false;
        if(preg_match('/^[0-9]{6}$/D',$code)) {
            $otp=$this->otp($this->vault->open($m['secret_cipher'])); $step=intdiv(time(),30);
            foreach([$step,$step-1,$step+1]as $s) if($s>(int)$m['last_step'] && $otp->verify($code,$s*30)) {
                $this->db->query('UPDATE be_mfa SET last_step=? WHERE user_id=?',[$s,$r['user_id']]);return true;
            }
        }elseif($allowRecovery && preg_match('/^[a-f0-9]{24}$/D',$code)){
            $q=$this->db->query('UPDATE be_recovery_codes SET used_at=UTC_TIMESTAMP() WHERE user_id=? AND code_hash=? AND used_at IS NULL',[$r['user_id'],hash('sha256',$code)]);
            if($q->rowCount()===1){$this->event('recovery_code_used',(string)$r['user_id']);return true;}
        }
        return false;
    }
    private function codes(string $user): array {
        $this->db->query('UPDATE be_recovery_codes SET used_at=UTC_TIMESTAMP() WHERE user_id=? AND used_at IS NULL',[$user]);
        $codes=[];for($n=0;$n<10;$n++){$code=bin2hex(random_bytes(12));$this->db->query('INSERT INTO be_recovery_codes(user_id,code_hash) VALUES (?,?)',[$user,hash('sha256',$code)]);$codes[]=$code;}
        return $codes;
    }
    private function activateSession(?int $freshMfa,?string $trust=null):void {
        $r=$this->current(false);$policy=$this->db->one('SELECT * FROM be_session_policy WHERE session_id=?',[$r['id']]);
        session_regenerate_id(true);$_SESSION=['central_id'=>$r['id'],'central_role'=>$r['role'],'csrf'=>bin2hex(random_bytes(32))];
        $remember=(bool)($policy['remember_me']??false);$absolute=$remember?(int)$this->config->get($r['platform_role']!==null?'ADMIN_REMEMBER_ABSOLUTE_SECONDS':'REMEMBER_ABSOLUTE_SECONDS',$r['platform_role']!==null?'604800':'2592000'):(int)$this->config->get('SESSION_ABSOLUTE_SECONDS','43200');
        $expiry=time()+max(60,$absolute);
        $this->db->query("UPDATE be_auth_sessions SET token_hash=?,stage='active',mfa_at=?,reauth_at=?,expires_at=? WHERE id=?",[hash('sha256',session_id()),$freshMfa,$freshMfa,$expiry,$r['id']]);
        $this->db->query('UPDATE be_session_policy SET assurance=?,trust_id=? WHERE session_id=?',[$freshMfa?'mfa':'trusted_device',$trust,$r['id']]);
        if($remember)$this->session->persistUntil($expiry);
    }
    public function verify(array $data): array {
        $r=$this->current(false); if(!in_array($r['stage'],['enroll','challenge'],true)) throw new ApiError(403,'forbidden','No challenge pending.');
        $this->limit('mfa',(string)$r['user_id']);
        $code=Request::text($data,'code',64);
        $trust=($data['trustDevice']??false)===true;
        if($trust && (!preg_match('/^[0-9]{6}$/D',$code) || !(new TrustedDevices($this->db,$this->config))->days($r['platform_role'])))throw new ApiError(422,'fresh_authenticator_required','Trust setup requires a fresh authenticator code and an enabled device policy.');
        $result=$this->db->transaction(function()use($code,$trust){
            $r=$this->current(false,true);
            if(!$this->factor($r,$code,$r['stage']==='challenge')) return null;
            $codes=[];
            if($r['stage']==='enroll'){$this->db->query('UPDATE be_mfa SET verified_at=UTC_TIMESTAMP() WHERE user_id=?',[$r['user_id']]);$codes=$this->codes((string)$r['user_id']);$this->event('mfa_enrollment_completed',(string)$r['user_id']);}
            $device=$trust?(new TrustedDevices($this->db,$this->config))->establish($r):null;
            $this->activateSession(time(),$device);
            if($device)$this->event('device_trusted',(string)$r['user_id']);
            $this->event('mfa_challenge_passed',(string)$r['user_id']);$this->event('login_success',(string)$r['user_id']);
            return ['recoveryCodes'=>$codes];
        });
        if($result===null){$this->event('mfa_challenge_failed',(string)$r['user_id'],null,'denied');throw new ApiError(401,'invalid_code','Unable to verify this code.');}
        if($trust)$this->notify((string)$r['user_id'],'A new browser was trusted for password login until its fixed expiry. Review Trusted Devices in Security if unexpected.');
        if(strlen($code)===24)$this->notify((string)$r['user_id'],'A single-use recovery code was used to sign in. Review your account security if this was unexpected.');
        if(count($result['recoveryCodes']))$this->notify((string)$r['user_id'],'Your authenticator enrollment was confirmed.');
        return $result+['context'=>$this->context()];
    }
    public function reauthenticate(array $data): array {
        $r=$this->current();$this->limit('reauth',(string)$r['user_id']);
        $p=$data['password']??'';$u=$this->db->one('SELECT password_hash FROM be_users WHERE id=?',[$r['user_id']]);
        $ok=$this->db->transaction(fn()=>is_string($p) && strlen($p)<=1024 && password_verify($p,$u['password_hash']) && $this->factor($r,Request::text($data,'code',64),true));
        if(!$ok) $this->invalid();
        session_regenerate_id(true);
        $this->db->query('UPDATE be_auth_sessions SET token_hash=?,reauth_at=?,mfa_at=? WHERE id=?',[hash('sha256',session_id()),time(),time(),$r['id']]);
        $this->db->query("UPDATE be_session_policy SET assurance='mfa' WHERE session_id=?",[$r['id']]);
        $policy=$this->db->one('SELECT remember_me FROM be_session_policy WHERE session_id=?',[$r['id']]);if($policy && $policy['remember_me'])$this->session->persistUntil((int)$r['expires_at']);
        return ['message'=>'Identity confirmed.'];
    }
    public function requireRecent(): array { return $this->recent(); }
    private function recent(): array {
        $r=$this->current();if(!$r['mfa_at'] || time()-(int)$r['mfa_at']>300 || time()-(int)$r['reauth_at']>300) {$this->event('fresh_mfa_required',(string)$r['user_id'],null,'denied');throw new ApiError(403,'reauthentication_required','Confirm your password and second factor again.');}return $r;
    }
    public function security(): array {
        $r=$this->current();return ['trustedDevices'=>(new TrustedDevices($this->db,$this->config))->list($r),'context'=>$this->context(),'sessions'=>$this->db->all("SELECT s.id,s.browser,s.stage,s.created_at,s.last_seen,s.expires_at FROM be_auth_sessions s LEFT JOIN be_session_policy p ON p.session_id=s.id WHERE s.user_id=? AND s.revoked_at IS NULL AND s.expires_at>? AND s.last_seen>? - COALESCE(p.idle_seconds,?) ORDER BY s.created_at DESC LIMIT 100",[$r['user_id'],time(),time(),(int)$this->config->get('SESSION_IDLE_SECONDS','1800')]),'currentSession'=>$r['id'],'events'=>$this->db->all('SELECT id,event,result,created_at FROM be_security_events WHERE user_id=? ORDER BY created_at DESC,id DESC LIMIT 50',[$r['user_id']]),'recoveryCodesRemaining'=>(int)$this->db->query('SELECT COUNT(*) FROM be_recovery_codes WHERE user_id=? AND used_at IS NULL',[$r['user_id']])->fetchColumn()];
    }
    public function revoke(array $data): array {
        $r=$this->recent();$id=Request::text($data,'sessionId',32);
        if($id==='all')$this->db->query('UPDATE be_auth_sessions SET revoked_at=? WHERE user_id=? AND revoked_at IS NULL',[time(),$r['user_id']]);
        elseif($id==='others')$this->db->query('UPDATE be_auth_sessions SET revoked_at=? WHERE user_id=? AND id<>? AND revoked_at IS NULL',[time(),$r['user_id'],$r['id']]);
        else $this->db->query('UPDATE be_auth_sessions SET revoked_at=? WHERE user_id=? AND id=? AND revoked_at IS NULL',[time(),$r['user_id'],$id]);
        $this->event('session_revoked',(string)$r['user_id']);return ['message'=>'Sessions updated.'];
    }
    public function recoveryCodes(): array {$r=$this->recent();$codes=$this->db->transaction(fn()=>$this->codes((string)$r['user_id']));$this->notify((string)$r['user_id'],'Recovery codes regenerated.');$this->event('recovery_codes_regenerated',(string)$r['user_id']);return ['recoveryCodes'=>$codes];}
    public function resetMfa(): array {
        $r=$this->recent();
        $this->db->transaction(function()use($r){
            $this->db->one('SELECT id FROM be_users WHERE id=? FOR UPDATE',[$r['user_id']]);
            $secret=TOTP::generate()->getSecret();
            $this->db->query('UPDATE be_mfa SET secret_cipher=?,verified_at=NULL,last_step=-1 WHERE user_id=?',[$this->vault->seal($secret),$r['user_id']]);
            $this->db->query('UPDATE be_recovery_codes SET used_at=UTC_TIMESTAMP() WHERE user_id=? AND used_at IS NULL',[$r['user_id']]);
            $this->db->query('UPDATE be_users SET session_version=session_version+1 WHERE id=?',[$r['user_id']]);
            $this->db->query('UPDATE be_auth_sessions SET revoked_at=? WHERE user_id=? AND revoked_at IS NULL',[time(),$r['user_id']]);
            $this->event('mfa_reset',(string)$r['user_id']);
        });
        $this->notify((string)$r['user_id'],'Your authenticator was reset using recent password and two-factor authentication. All sessions were revoked. Sign in to enroll a new authenticator.');
        $this->session->logout(); return ['message'=>'Authenticator reset. Sign in and enroll again.'];
    }
    public function changePassword(array $data): array {
        $r=$this->recent();$password=self::password($data);
        $current=$data['currentPassword']??'';$row=$this->db->one('SELECT password_hash FROM be_users WHERE id=?',[$r['user_id']]);
        if(!is_string($current) || !password_verify($current,$row['password_hash']))$this->invalid();
        $this->replacePassword((string)$r['user_id'],$password);$this->notify((string)$r['user_id'],'Your password was changed.');$this->event('password_changed',(string)$r['user_id']);$this->session->logout();return ['message'=>'Password changed. Sign in again.'];
    }
    private function replacePassword(string $user,string $password): void {
        $this->db->query('UPDATE be_users SET password_hash=?,session_version=session_version+1 WHERE id=?',[self::hash($password),$user]);
        $this->db->query('UPDATE be_auth_sessions SET revoked_at=? WHERE user_id=? AND revoked_at IS NULL',[time(),$user]);
    }
    private function notify(string $user,string $body): void {
        $c=$this->db->one('SELECT user_id,email,verified_at FROM be_contacts WHERE user_id=?',[$user]);
        if($c && $this->contactAllowed($c)){try{(new RecoveryDelivery($this->db,$this->config))->send($c['email'],'Blitz Elements account security',$body);}catch(\Throwable){error_log('Blitz security notification delivery unavailable');}}
    }
    public function forgot(array $data): array {
        $identifier=$this->identifier($data);$this->limit('recovery',$identifier);$this->vault->seal('recovery-configuration-check');
        $id=$this->db->one("SELECT l.*,c.email,c.verified_at FROM be_login_identifiers l JOIN be_contacts c ON c.user_id=l.user_id JOIN be_users u ON u.id=l.user_id WHERE l.identifier=? AND l.status='active' AND u.status='active'",[$identifier]);
        if($id && !$this->contactAllowed($id))$id=null;
        if($id){try{$this->scope($id);}catch(ApiError){$id=null;}}
        if(!$this->config->get('MAIL_TRANSPORT'))throw new ApiError(503,'mail_unavailable','Email is not configured.');
        if($id){
            try{$this->userLimit('recovery',(string)$id['user_id']);}catch(ApiError){return ['message'=>'If eligible, a recovery email has been requested.'];}
            $raw=bin2hex(random_bytes(32));
            $this->db->transaction(function()use($id,$raw){$this->db->one('SELECT id FROM be_users WHERE id=? FOR UPDATE',[$id['user_id']]);$this->db->query('UPDATE be_identity_resets SET used_at=? WHERE user_id=? AND used_at IS NULL',[time(),$id['user_id']]);$this->db->query('INSERT INTO be_identity_resets(id,user_id,identifier_id,token_hash,expires_at) VALUES (?,?,?,?,?)',[bin2hex(random_bytes(16)),$id['user_id'],$id['id'],hash('sha256',$raw),time()+1800]);});
            try{(new RecoveryDelivery($this->db,$this->config))->send($id['email'],'Blitz Elements account recovery',rtrim($this->config->require('APP_URL'),'/').'/reset-password#token='.$raw);}catch(\Throwable){error_log('Blitz recovery delivery unavailable');}
            $this->event('password_recovery_initiated',(string)$id['user_id']);
        }
        return ['message'=>'If eligible, a recovery email has been requested.'];
    }
    public function reset(array $data): array {
        $this->limit('reset');$token=Request::text($data,'token',64);$password=self::password($data);
        $this->db->transaction(function()use($token,$password){
            $t=$this->db->one('SELECT * FROM be_identity_resets WHERE token_hash=? FOR UPDATE',[hash('sha256',$token)]);
            if(!$t || $t['used_at'] || $t['expires_at']<=time())throw new ApiError(400,'invalid_token','This link is invalid or expired.');
            $u=$this->db->one("SELECT id FROM be_users WHERE id=? AND status='active' FOR UPDATE",[$t['user_id']]);if(!$u)throw new ApiError(400,'invalid_token','This link is invalid or expired.');
            $id=$this->db->one("SELECT * FROM be_login_identifiers WHERE id=? AND user_id=? AND status='active'",[$t['identifier_id'],$t['user_id']]);if(!$id)throw new ApiError(400,'invalid_token','This link is invalid or expired.');$this->scope($id);
            $this->replacePassword((string)$t['user_id'],$password);$this->db->query('UPDATE be_identity_resets SET used_at=? WHERE user_id=? AND used_at IS NULL',[time(),$t['user_id']]);$this->event('password_recovery_completed',(string)$t['user_id']);
        });
        // MFA remains enrolled; password recovery never creates any authenticated session.
        $this->notify((string)$this->db->query('SELECT user_id FROM be_identity_resets WHERE token_hash=?',[hash('sha256',$token)])->fetchColumn(),'Your account password was recovered.');
        return ['message'=>'Password updated. Sign in with your second factor.'];
    }
    public function activate(array $data): array {
        $this->limit('activation');$token=Request::text($data,'token',64);$password=self::password($data);
        $this->db->transaction(function()use($token,$password){
            $i=$this->db->one('SELECT * FROM be_identity_invitations WHERE token_hash=? FOR UPDATE',[hash('sha256',$token)]);
            if(!$i || $i['accepted_at'] || $i['revoked_at'] || $i['expires_at']<=time())throw new ApiError(400,'invalid_token','This link is invalid or expired.');
            $u=$this->db->one('SELECT * FROM be_users WHERE id=? FOR UPDATE',[$i['user_id']]);
            $c=$this->db->one('SELECT email FROM be_contacts WHERE user_id=?',[$i['user_id']]);
            if(!$u || $u['status']!=='pending' || $c['email']!==$i['recipient'])throw new ApiError(400,'invalid_token','This link is invalid or expired.');
            if($i['membership_id']) {
                $membership=$this->db->one("SELECT m.role,m.status,bi.status AS business_status FROM be_memberships m JOIN be_business_identity bi ON bi.business_id=m.business_id WHERE m.id=? AND m.user_id=? FOR UPDATE",[$i['membership_id'],$i['user_id']]);
                if(!$membership || $membership['role']!==$i['role'] || $membership['status']!=='pending' || $membership['business_status']!=='active') throw new ApiError(400,'invalid_token','This link is invalid or expired.');
            }else if($i['role']==='main_owner' && $this->db->one("SELECT user_id FROM be_pending_owners WHERE user_id=? AND status='pending'",[$i['user_id']])){$this->db->query("UPDATE be_pending_owners SET status='activated' WHERE user_id=?",[$i['user_id']]);$this->db->query("INSERT INTO be_admin_notifications(id,user_id,title,body,destination) SELECT ?,issuer_id,'Owner invitation accepted','The invited owner verified their email. Onboarding remains pending.','/admin/products?view=invitations' FROM be_identity_invitations WHERE id=? AND issuer_id IS NOT NULL",[bin2hex(random_bytes(16)),$i['id']]);}
            else if(!$this->db->one('SELECT user_id FROM be_platform_roles WHERE user_id=? AND role=? AND enabled=1',[$i['user_id'],$i['role']]))throw new ApiError(400,'invalid_token','This link is invalid or expired.');
            $this->db->query("UPDATE be_users SET password_hash=?,status='active',email_verified_at=UTC_TIMESTAMP() WHERE id=?",[self::hash($password),$i['user_id']]);
            $this->db->query('UPDATE be_contacts SET verified_at=UTC_TIMESTAMP() WHERE user_id=?',[$i['user_id']]);
            if($i['membership_id'])$this->db->query("UPDATE be_memberships SET status='active' WHERE id=? AND user_id=? AND status='pending'",[$i['membership_id'],$i['user_id']]);
            $this->db->query('UPDATE be_identity_invitations SET accepted_at=? WHERE id=?',[time(),$i['id']]);$this->event('invitation_accepted',(string)$i['user_id']);$this->event('account_activation',(string)$i['user_id']);
        });return ['message'=>'Account activated. Sign in to enroll your authenticator.'];
    }
    public function manageTrustedDevices(array $data):array {
        $r=$this->recent();$result=(new TrustedDevices($this->db,$this->config))->manage($r,$data);$this->event(($data['action']??'')==='rename'?'trusted_device_renamed':(($data['deviceId']??'')==='all'?'all_trusted_devices_removed':'trusted_devices_removed'),(string)$r['user_id']);$this->notify((string)$r['user_id'],'Trusted-device settings changed. Review your security settings if unexpected.');return $result;
    }
    public function logoutForget():array {
        $r=$this->current(false);(new TrustedDevices($this->db,$this->config))->forgetCurrent($r);return $this->logout();
    }
    public function requestContactVerification(): array {
        $r=$this->recent();$this->limit('contact-verification',(string)$r['user_id']);
        if($this->config->get('MAIL_TRANSPORT')!=='smtp' || $this->config->get('MAIL_SENDER_CONFIRMED')!=='1')throw new ApiError(503,'smtp_required','Real mailbox verification requires configured, approved SMTP delivery. Local capture does not prove mailbox ownership.');
        $raw=bin2hex(random_bytes(32));
        $this->db->transaction(function()use($r,$raw){$this->db->query("UPDATE be_tokens SET consumed_at=UTC_TIMESTAMP() WHERE user_id=? AND kind='contact' AND consumed_at IS NULL",[$r['user_id']]);$this->db->query("INSERT INTO be_tokens(user_id,kind,token_hash,expires_at) VALUES (?,'contact',?,?)",[$r['user_id'],hash('sha256',$raw),gmdate('Y-m-d H:i:s',time()+1800)]);(new RecoveryDelivery($this->db,$this->config))->enqueue($r['email'],'Blitz Elements contact verification',rtrim($this->config->require('APP_URL'),'/').'/verify-contact#token='.$raw);});
        return ['message'=>'Contact verification email queued.'];
    }
    public function verifyContact(array $data): array {
        $this->limit('contact-token');$raw=Request::text($data,'token',64);
        $this->db->transaction(function()use($raw){$t=$this->db->one("SELECT * FROM be_tokens WHERE token_hash=? AND kind='contact' FOR UPDATE",[hash('sha256',$raw)]);if(!$t||$t['consumed_at']||strtotime($t['expires_at'].' UTC')<=time())throw new ApiError(400,'invalid_token','This link is invalid or expired.');$u=$this->db->one("SELECT id FROM be_users WHERE id=? AND status='active' FOR UPDATE",[$t['user_id']]);if(!$u)throw new ApiError(400,'invalid_token','This link is invalid or expired.');$this->db->query('UPDATE be_contacts SET verified_at=UTC_TIMESTAMP() WHERE user_id=?',[$t['user_id']]);$this->db->query('UPDATE be_users SET email_verified_at=UTC_TIMESTAMP() WHERE id=?',[$t['user_id']]);$this->db->query("UPDATE be_tokens SET consumed_at=UTC_TIMESTAMP() WHERE user_id=? AND kind='contact' AND consumed_at IS NULL",[$t['user_id']]);$this->event('contact_verified',(string)$t['user_id']);});return ['message'=>'Contact email verified. Two-factor authentication remains required.'];
    }
    public function logout(): array {
        if(isset($_SESSION['central_id'])){$r=$this->db->one('SELECT user_id FROM be_auth_sessions WHERE id=? AND token_hash=?',[$_SESSION['central_id'],hash('sha256',session_id())]);if($r){$this->db->query('UPDATE be_auth_sessions SET revoked_at=? WHERE id=?',[time(),$_SESSION['central_id']]);$this->event('logout',(string)$r['user_id']);}}
        $this->session->logout();return ['message'=>'Signed out.'];
    }
}
