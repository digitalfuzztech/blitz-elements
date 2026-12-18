<?php
declare(strict_types=1);
namespace Blitz\Services;
use Blitz\Config\Config;
use Blitz\Database\Database;
use Blitz\Http\{ApiError,Request};
final class TrustedDevices {
 public function __construct(private Database $db,private Config $config){}
 public function days(?string $platform):int {
  if($platform!==null && $this->config->get('TRUST_ADMIN_ENABLED',$this->config->production()?'0':'1')!=='1')return 0;
  return max(0,min(365,(int)$this->config->get($platform!==null?'TRUST_ADMIN_DAYS':'TRUST_SUBSCRIBER_DAYS',$platform!==null?'7':'30')));
 }
 public function cookieName(string $identifier):string{return 'blitz_trust_'.substr(hash('sha256',$this->config->get('APP_URL').'|'.$this->config->get('DB_NAME').'|'.$identifier),0,24);}
 private function cookie(string $identifier,string $value,int $expiry):void {setcookie($this->cookieName($identifier),$value,['expires'=>$expiry,'path'=>'/api/v1','secure'=>$this->config->production(),'httponly'=>true,'samesite'=>'Lax']);}
 public function selector(string $identifier):?string{$value=$_COOKIE[$this->cookieName($identifier)]??'';return is_string($value)&&preg_match('/^([a-f0-9]{32})\.[a-f0-9]{64}$/D',$value,$m)?$m[1]:null;}
 public function consume(array $user,array $login,array $scope):?array {
  if(!$this->days($scope['platform']))return null;
  $value=$_COOKIE[$this->cookieName((string)$login['id'])]??'';if(!is_string($value)||!preg_match('/^([a-f0-9]{32})\.([a-f0-9]{64})$/D',$value,$parts))return null;
  return $this->db->transaction(function()use($parts,$user,$login,$scope){
   $r=$this->db->one('SELECT * FROM be_trusted_devices WHERE id=? FOR UPDATE',[$parts[1]]);
   if(!$r || (string)$r['user_id']!==(string)$user['id'] || (string)$r['identifier_id']!==(string)$login['id'] || !hash_equals($r['secret_hash'],hash('sha256',$parts[2])))return null;
   $role=$scope['platform']??$scope['membership']['role']??'main_owner';
   if($r['revoked_at'] || $r['expires_at']<=time() || (int)$r['version']!==(int)$user['session_version'] || (string)($r['membership_id']??'')!==(string)($scope['membership']['id']??'') || $r['platform_role']!==$scope['platform'] || $r['role_snapshot']!==$role){
    if(!$r['revoked_at']){$this->db->query('UPDATE be_trusted_devices SET revoked_at=?,revocation_reason=? WHERE id=?',[time(),$r['expires_at']<=time()?'expired':'context_changed',$r['id']]);if($r['expires_at']<=time())$this->db->query("INSERT INTO be_security_events(id,user_id,event,result,correlation_id) VALUES (?,?,'device_trust_expired','denied',?)",[bin2hex(random_bytes(16)),$r['user_id'],bin2hex(random_bytes(12))]);}return null;
   }
   $secret=bin2hex(random_bytes(32));$this->db->query('UPDATE be_trusted_devices SET secret_hash=?,last_used_at=? WHERE id=?',[hash('sha256',$secret),time(),$r['id']]);
   // Rotation never changes fixed expiry. A simultaneous old-cookie login fails closed to MFA.
   $this->cookie((string)$login['id'],$r['id'].'.'.$secret,(int)$r['expires_at']);return $r;
  });
 }
 public function establish(array $session):string {
  $days=$this->days($session['platform_role']);if(!$days)throw new ApiError(403,'device_trust_disabled','Device trust is disabled by policy.');
  $id=bin2hex(random_bytes(16));$secret=bin2hex(random_bytes(32));$browser=substr($_SERVER['HTTP_USER_AGENT']??'Unknown browser',0,200);$os='Unknown';foreach(['Windows','Android','iPhone','iPad','Macintosh','Linux']as$label)if(str_contains($browser,$label)){$os=$label;break;}
  $this->db->query('INSERT INTO be_trusted_devices(id,user_id,identifier_id,membership_id,platform_role,role_snapshot,secret_hash,version,display_name,browser,os,created_at,last_used_at,expires_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)',[$id,$session['user_id'],$session['identifier_id'],$session['membership_id'],$session['platform_role'],$session['role'],hash('sha256',$secret),$session['version'],'Trusted browser',$browser,$os,time(),time(),time()+$days*86400]);
  $this->cookie((string)$session['identifier_id'],$id.'.'.$secret,time()+$days*86400);return $id;
 }
 public function list(array $session):array {
  $rows=$this->db->all('SELECT id,identifier_id,display_name,browser,os,created_at,last_used_at,expires_at,revoked_at,revocation_reason FROM be_trusted_devices WHERE user_id=? ORDER BY created_at DESC,id DESC LIMIT 100',[$session['user_id']]);
  foreach($rows as&$r){$r['current']=$this->selector((string)$r['identifier_id'])===$r['id'];unset($r['identifier_id']);$r['status']=$r['revoked_at']?'revoked':($r['expires_at']<=time()?'expired':'active');}return $rows;
 }
 public function manage(array $session,array $data):array {
  $id=Request::text($data,'deviceId',32);$action=Request::text($data,'action',20);if(!in_array($action,['remove','remove_and_signout','rename'],true) || ($id==='all' && $action==='rename'))throw new ApiError(422,'invalid_action','Invalid trusted-device action.');
  return $this->db->transaction(function()use($session,$data,$id,$action){
   $args=[$session['user_id']];$condition='user_id=?';if($id!=='all'){$condition.=' AND id=?';$args[]=$id;}
   $rows=$this->db->all('SELECT id,identifier_id FROM be_trusted_devices WHERE '.$condition.' FOR UPDATE',$args);if(!$rows && $id!=='all')throw new ApiError(404,'not_found','Trusted device unavailable.');
   if($action==='rename'){$name=Request::text($data,'name',100);$this->db->query('UPDATE be_trusted_devices SET display_name=? WHERE '.$condition,[$name,...$args]);}
   else{$this->db->query("UPDATE be_trusted_devices SET revoked_at=?,revocation_reason='removed_by_account_owner' WHERE ".$condition.' AND revoked_at IS NULL',[time(),...$args]);foreach($rows as$r){if($this->selector((string)$r['identifier_id'])===$r['id'])$this->cookie((string)$r['identifier_id'],'',time()-3600);if($action==='remove_and_signout')$this->db->query('UPDATE be_auth_sessions SET revoked_at=? WHERE id IN(SELECT session_id FROM be_session_policy WHERE trust_id=?) AND revoked_at IS NULL',[time(),$r['id']]);}}
   return ['message'=>$action==='rename'?'Device renamed.':'Device trust removed. '.($action==='remove_and_signout'?'Associated sessions signed out.':'Active sessions remain; subsequent login requires two-factor authentication.')];
  });
 }
 public function forgetCurrent(array $session):void{$id=$this->selector((string)$session['identifier_id']);if($id)$this->db->query("UPDATE be_trusted_devices SET revoked_at=?,revocation_reason='signout_and_forget' WHERE id=? AND user_id=? AND identifier_id=? AND revoked_at IS NULL",[time(),$id,$session['user_id'],$session['identifier_id']]);$this->cookie((string)$session['identifier_id'],'',time()-3600);}
}
