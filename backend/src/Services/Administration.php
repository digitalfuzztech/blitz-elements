<?php
declare(strict_types=1);
namespace Blitz\Services;
use Blitz\Config\Config;
use Blitz\Database\Database;
use Blitz\Http\{ApiError,Request};
final class Administration {
 private array $actor;
 public function __construct(private Database $db,private Config $config,private CentralAuth $auth,private string $correlation){$this->actor=$auth->context();if(!$this->actor['platformRole'])throw new ApiError(403,'forbidden','Platform administration is restricted.');}
 private function permit(string $permission,string $role='products_admin'):void {
  if($this->actor['platformRole']!==$role){$this->auth->event('administrative_authorization_denied',$this->actor['userId'],null,'denied');throw new ApiError(403,'forbidden','Your administrative role does not permit this action.');}
  $override=$this->db->one('SELECT allowed FROM be_platform_permission_overrides WHERE user_id=? AND permission=?',[$this->actor['userId'],$permission]);
  $allowed=$override ? (int)$override['allowed']===1 : (bool)$this->db->one('SELECT permission FROM be_platform_role_permissions WHERE role=? AND permission=?',[$role,$permission]);
  if(!$allowed){$this->auth->event('administrative_authorization_denied',$this->actor['userId'],null,'denied');throw new ApiError(403,'forbidden','This permission is not assigned.');}
 }
 private function recent():void{$this->auth->requireRecent();}
 private function audit(string $action,string $type,string $id,string $reason,array $before=[],array $after=[],?string $business=null,string $outcome='success'):void{
  $this->db->query('INSERT INTO be_admin_audit(id,actor_id,actor_role,action,target_type,target_id,business_id,reason,before_summary,after_summary,outcome,correlation_id) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)',[bin2hex(random_bytes(16)),$this->actor['userId'],$this->actor['platformRole'],$action,$type,$id,$business,$reason,json_encode($before),json_encode($after),$outcome,$this->correlation]);
 }
 public function recordFailure(string $path,int $status):void{$this->audit('administrative_request_denied','endpoint',substr($path,0,80),'Administrative request was denied',[],['httpStatus'=>$status],null,'failure');}
 private function alert(string $title,string $body,string $destination='/admin/products/notifications'):void{
  foreach($this->db->all("SELECT user_id FROM be_platform_roles WHERE role='products_admin' AND enabled=1")as$r)$this->db->query('INSERT INTO be_admin_notifications(id,user_id,title,body,destination) VALUES (?,?,?,?,?)',[bin2hex(random_bytes(16)),$r['user_id'],$title,$body,$destination]);
 }
 private function reason(array $data):string{return Request::text($data,'reason',1000);}
 private function filters():array{
  $page=filter_var($_GET['page']??1,FILTER_VALIDATE_INT);if(!$page||$page<1||$page>100000)throw new ApiError(422,'invalid_page','Invalid page.');
  $q=$_GET['q']??'';if(!is_string($q)||strlen($q)>120)throw new ApiError(422,'invalid_search','Invalid search.');
  return [$page,trim($q)];
 }
 private function listing(string $select,string $from,array $where,array $args,string $order='u.id DESC'):array{
  [$page]=$this->filters();$condition=$where?' WHERE '.implode(' AND ',$where):'';$size=20;$offset=($page-1)*$size;
  $total=(int)$this->db->query('SELECT COUNT(*) '.$from.$condition,$args)->fetchColumn();
  return ['items'=>$this->db->all($select.' '.$from.$condition.' ORDER BY '.$order.' LIMIT '.$size.' OFFSET '.$offset,$args),'page'=>$page,'pageSize'=>$size,'total'=>$total];
 }
 private function queryValue(string $key):string{$v=$_GET[$key]??'';if(!is_string($v)||strlen($v)>80)throw new ApiError(422,'invalid_filter','Invalid filter.');return $v;}
 public function bootstrap():array{
  $this->permit('platform.account.self',$this->actor['platformRole']);
  $role=$this->actor['platformRole'];$rows=$this->db->all('SELECT p.permission FROM be_platform_role_permissions p WHERE p.role=?',[$role]);$permissions=[];
  foreach($rows as$r){$o=$this->db->one('SELECT allowed FROM be_platform_permission_overrides WHERE user_id=? AND permission=?',[$this->actor['userId'],$r['permission']]);if(!$o||(int)$o['allowed']===1)$permissions[]=$r['permission'];}
  return ['context'=>$this->actor,'permissions'=>$permissions,'unread'=>(int)$this->db->query('SELECT COUNT(*) FROM be_admin_notifications WHERE user_id=? AND read_at IS NULL',[$this->actor['userId']])->fetchColumn(),'databaseEnvironment'=>$this->config->production()?'production':'local development'];
 }
 public function overview(bool $internal):array{
  if($internal){$this->permit('platform.internal.view','internal_admin');$s=$this->auth->security();$u=$this->db->one('SELECT created_at FROM be_users WHERE id=?',[$this->actor['userId']]);return ['context'=>$this->actor,'createdAt'=>$u['created_at'],'sessions'=>$s['sessions'],'events'=>$s['events'],'notifications'=>$this->notifications()['items']];}
  $this->permit('platform.subscribers.view');$count=fn($sql)=>(int)$this->db->query($sql)->fetchColumn();
  $stats=['registeredSubscriberIdentities'=>$count('SELECT COUNT(*) FROM be_users u WHERE NOT EXISTS(SELECT 1 FROM be_platform_roles p WHERE p.user_id=u.id)'), 'activeSubscriberIdentities'=>$count("SELECT COUNT(*) FROM be_users u WHERE status='active' AND NOT EXISTS(SELECT 1 FROM be_platform_roles p WHERE p.user_id=u.id)"),'registeredBusinesses'=>$count('SELECT COUNT(*) FROM be_businesses'),'activeBusinesses'=>$count("SELECT COUNT(*) FROM be_business_identity WHERE status='active'"),'suspendedBusinesses'=>$count("SELECT COUNT(*) FROM be_business_identity WHERE status='suspended'"),'suspendedSubscriberAccounts'=>$count("SELECT COUNT(*) FROM be_users u WHERE status='suspended' AND NOT EXISTS(SELECT 1 FROM be_platform_roles p WHERE p.user_id=u.id)"),'pendingInvitations'=>$count('SELECT COUNT(*) FROM be_identity_invitations WHERE accepted_at IS NULL AND revoked_at IS NULL AND expires_at>UNIX_TIMESTAMP()'),'pendingLegacyReviews'=>$count("SELECT COUNT(*) FROM be_identity_review r LEFT JOIN be_legacy_decisions d ON d.user_id=r.user_id WHERE d.status IS NULL OR d.status='pending'"),'catalogueRecords'=>$count('SELECT COUNT(*) FROM be_foundation_catalogue'),'launchedProducts'=>0];
  foreach(['main_owner','co_owner','manager','staff']as$role)$stats[$role.'Memberships']=(int)$this->db->query('SELECT COUNT(*) FROM be_memberships WHERE role=?',[$role])->fetchColumn();
  // Detailed security monitoring is separately permissioned; do not return its data in ordinary overview.
  try{$this->permit('platform.security.view');$stats['securityEvents']=$count('SELECT COUNT(*) FROM be_security_events');}catch(ApiError){}
  return ['stats'=>$stats,'context'=>$this->actor];
 }
 public function subscribers(?string $id=null):array{
  $this->permit('platform.subscribers.view');$where=['NOT EXISTS(SELECT 1 FROM be_platform_roles p WHERE p.user_id=u.id)'];$args=[];
  $select='SELECT u.id,u.name,u.status,u.created_at,c.email AS contact_email,c.phone,c.verified_at,(SELECT COUNT(*) FROM be_mfa f WHERE f.user_id=u.id AND f.verified_at IS NOT NULL) AS mfa_enrolled';$from='FROM be_users u JOIN be_contacts c ON c.user_id=u.id';
  if($id!==null){$where[]='u.id=?';$args[]=$id;$row=$this->db->one($select.' '.$from.' WHERE '.implode(' AND ',$where),$args);if(!$row)throw new ApiError(404,'not_found','Subscriber not found.');return ['record'=>$row,'identifiers'=>$this->db->all('SELECT id,identifier,kind,status,membership_id FROM be_login_identifiers WHERE user_id=?',[$id]),'memberships'=>$this->db->all('SELECT m.id,m.business_id,b.name,m.role,m.status FROM be_memberships m JOIN be_businesses b ON b.id=m.business_id WHERE m.user_id=?',[$id]),'history'=>$this->db->all("SELECT action,reason,created_at,actor_id FROM be_admin_audit WHERE target_type='user' AND target_id=? ORDER BY created_at DESC LIMIT 50",[$id])];}
  [, $q]=$this->filters();if($q!==''){$where[]='(u.name LIKE ? OR c.email LIKE ? OR EXISTS(SELECT 1 FROM be_login_identifiers l WHERE l.user_id=u.id AND l.identifier LIKE ?))';array_push($args,'%'.$q.'%','%'.$q.'%','%'.$q.'%');}
  if($v=$this->queryValue('status')){$where[]='u.status=?';$args[]=$v;}
  if($v=$this->queryValue('activation')){$where[]=$v==='verified'?'c.verified_at IS NOT NULL':'c.verified_at IS NULL';}
  $business=$this->queryValue('business');$role=$this->queryValue('role');if($business!==''||$role!==''){$condition='EXISTS(SELECT 1 FROM be_memberships m WHERE m.user_id=u.id';if($business!==''){$condition.=' AND m.business_id=?';$args[]=$business;}if($role!==''){$condition.=' AND m.role=?';$args[]=$role;}$where[]=$condition.')';}
  return $this->listing($select,$from,$where,$args);
 }
 public function businesses(?string $id=null):array{
  $this->permit('platform.businesses.view');$select="SELECT b.id,b.name,b.business_type,b.created_at,bi.namespace,COALESCE(bi.status,'legacy_review') AS status,ou.name AS main_owner,CASE WHEN b.business_type='Pending onboarding' THEN 'pending' ELSE 'not_recorded' END AS onboarding_status,(SELECT COUNT(*) FROM be_memberships m WHERE m.business_id=b.id) AS membership_count";
  $from='FROM be_businesses b LEFT JOIN be_business_identity bi ON bi.business_id=b.id LEFT JOIN be_ownership o ON o.business_id=b.id LEFT JOIN be_memberships om ON om.id=o.membership_id LEFT JOIN be_users ou ON ou.id=om.user_id';$where=[];$args=[];
  if($id!==null){$row=$this->db->one($select.' '.$from.' WHERE b.id=?',[$id]);if(!$row)throw new ApiError(404,'not_found','Business not found.');return ['record'=>$row,'memberships'=>$this->db->all('SELECT m.id,m.role,m.status,u.name,u.id AS user_id FROM be_memberships m JOIN be_users u ON u.id=m.user_id WHERE m.business_id=?',[$id]),'history'=>$this->db->all("SELECT action,reason,created_at,actor_id FROM be_admin_audit WHERE target_type='business' AND target_id=? ORDER BY created_at DESC LIMIT 50",[$id])];}
  [,$q]=$this->filters();if($q!==''){$where[]='(b.name LIKE ? OR bi.namespace LIKE ?)';array_push($args,'%'.$q.'%','%'.$q.'%');}if($v=$this->queryValue('status')){$where[]="COALESCE(bi.status,'legacy_review')=?";$args[]=$v;}return $this->listing($select,$from,$where,$args,'b.id DESC');
 }
 public function members():array{
  $this->permit('platform.subscribers.view');$where=[];$args=[];[,$q]=$this->filters();if($q!==''){$where[]='(u.name LIKE ? OR b.name LIKE ?)';array_push($args,'%'.$q.'%','%'.$q.'%');}foreach(['business'=>'m.business_id','role'=>'m.role','status'=>'m.status']as$key=>$column)if($v=$this->queryValue($key)){$where[]=$column.'=?';$args[]=$v;}
  return $this->listing('SELECT m.id,m.user_id,u.name,m.business_id,b.name AS business_name,m.role,m.status','FROM be_memberships m JOIN be_users u ON u.id=m.user_id JOIN be_businesses b ON b.id=m.business_id',$where,$args,'m.id DESC');
 }
 private function subscriberTarget(string $id,bool $lock=true):array{
  if($id===$this->actor['userId']||$this->db->one('SELECT user_id FROM be_platform_roles WHERE user_id=?',[$id]))throw new ApiError(403,'protected_account','Platform administrator accounts are protected.');
  $u=$this->db->one('SELECT id,status FROM be_users WHERE id=?'.($lock?' FOR UPDATE':''),[$id]);if(!$u)throw new ApiError(404,'not_found','Subscriber not found.');return $u;
 }
 public function statusChange(string $type,string $id,array $data):array{
  $this->permit($type==='user'?'platform.subscribers.manage':'platform.businesses.manage');$this->recent();$reason=$this->reason($data);$action=Request::text($data,'action',20);if(!in_array($action,['suspend','restore'],true))throw new ApiError(422,'invalid_action','Invalid action.');
  return $this->db->transaction(function()use($type,$id,$reason,$action){
   if($type==='user')$r=$this->subscriberTarget($id);else{$r=$this->db->one('SELECT business_id,status FROM be_business_identity WHERE business_id=? FOR UPDATE',[$id]);if(!$r)throw new ApiError(404,'not_found','Central business not found.');}
   $status=$action==='suspend'?'suspended':'active';
   if($action==='restore'&&$r['status']!=='suspended')throw new ApiError(409,'invalid_transition','Only suspended records may be restored.');
   if($action==='suspend'&&!in_array($r['status'],['pending','active'],true))throw new ApiError(409,'invalid_transition','Record is already restricted.');
   if($type==='user'&&$action==='restore'){$history=$this->db->all("SELECT DISTINCT previous_status FROM be_admin_status_history WHERE user_id=? AND new_status='suspended' AND created_at=(SELECT MAX(created_at) FROM be_admin_status_history WHERE user_id=? AND new_status='suspended')",[$id,$id]);if(count($history)!==1)throw new ApiError(409,'review_required','Suspension history requires review before restoration.');$status=$history[0]['previous_status']==='pending'?'pending':'active';}
   if($type==='user'){$this->db->query('UPDATE be_users SET status=?,session_version=session_version+1 WHERE id=?',[$status,$id]);$this->db->query('UPDATE be_auth_sessions SET revoked_at=? WHERE user_id=? AND revoked_at IS NULL',[time(),$id]);}
   else{$this->db->query('UPDATE be_business_identity SET status=? WHERE business_id=?',[$status,$id]);$this->db->query('UPDATE be_auth_sessions SET revoked_at=? WHERE membership_id IN(SELECT id FROM be_memberships WHERE business_id=?) AND revoked_at IS NULL',[time(),$id]);}
   $this->db->query('INSERT INTO be_admin_status_history(id,actor_id,user_id,business_id,previous_status,new_status,reason) VALUES (?,?,?,?,?,?,?)',[bin2hex(random_bytes(16)),$this->actor['userId'],$type==='user'?$id:null,$type==='business'?$id:null,$r['status'],$status,$reason]);
   $this->audit($type.'_'.$action,$type,$id,$reason,['status'=>$r['status']],['status'=>$status],$type==='business'?$id:null);$this->auth->event($type.'_'.$action,$this->actor['userId'],$type==='business'?$id:null);$this->alert(ucfirst($type).' '.$action,'Record '.$id.' status changed.');return ['message'=>'Status updated. A fresh login is required.'];
  });
 }
 public function revokeSessions(string $id,array $data):array{
  $this->permit('platform.subscribers.manage');$this->recent();$reason=$this->reason($data);
  return $this->db->transaction(function()use($id,$data,$reason){$this->subscriberTarget($id);$membership=$data['membershipId']??null;if($membership!==null&&(!is_string($membership)||!$this->db->one('SELECT id FROM be_memberships WHERE id=? AND user_id=?',[$membership,$id])))throw new ApiError(404,'not_found','Membership unavailable.');$sql='UPDATE be_auth_sessions SET revoked_at=? WHERE user_id=? AND revoked_at IS NULL';$args=[time(),$id];if($membership!==null){$sql.=' AND membership_id=?';$args[]=$membership;}$affected=$this->db->query($sql,$args)->rowCount();$this->audit('subscriber_sessions_revoked','user',$id,$reason,[],['membershipId'=>$membership,'revoked'=>$affected]);return ['message'=>'Authorized sessions revoked.','revoked'=>$affected];});
 }
 public function catalogue(?string $id=null,?array $data=null):array{
  $this->permit('platform.catalogue.manage');if($data!==null){$this->recent();$reason=$this->reason($data);foreach(['enabled','operational','purchasable','launched']as$forbidden)if(array_key_exists($forbidden,$data))throw new ApiError(422,'not_launched','Technical availability cannot be changed.');$name=Request::text($data,'name',120);$description=Request::text($data,'description',500);$lifecycle=Request::text($data,'lifecycle',20);if(!in_array($lifecycle,['coming_soon','not_launched','maintenance','disabled'],true))throw new ApiError(422,'not_launched','Products remain unavailable.');$order=Request::integer($data,'displayOrder',0,100);$visible=($data['visible']??false)===true?1:0;
   return $this->db->transaction(function()use($id,$reason,$name,$description,$lifecycle,$order,$visible){$old=$this->db->one('SELECT * FROM be_foundation_catalogue WHERE product_id=? FOR UPDATE',[$id]);if(!$old)throw new ApiError(404,'not_found','Product not found.');$this->db->query('UPDATE be_foundation_catalogue SET name=?,description=?,lifecycle=?,display_order=?,visible=? WHERE product_id=?',[$name,$description,$lifecycle,$order,$visible,$id]);$this->audit('catalogue_updated','product',$id,$reason,['lifecycle'=>$old['lifecycle']],['lifecycle'=>$lifecycle,'visible'=>$visible]);return ['message'=>'Catalogue metadata updated. Operational access remains unavailable.'];});
  }return ['items'=>array_map(fn($r)=>$r+['operational'=>false,'purchasable'=>false],$this->db->all('SELECT * FROM be_foundation_catalogue ORDER BY display_order,product_id')),'total'=>6];
 }
 public function securityEvents():array{
  $this->permit('platform.security.view');$where=[];$args=[];[,$q]=$this->filters();if($q!==''){$where[]='(e.event LIKE ? OR u.name LIKE ?)';array_push($args,'%'.$q.'%','%'.$q.'%');}foreach(['event'=>'e.event','result'=>'e.result']as$k=>$col)if($v=$this->queryValue($k)){$where[]=$col.'=?';$args[]=$v;}
  foreach(['from'=>'>=','to'=>'<=']as$k=>$operator)if($v=$this->queryValue($k)){if(!preg_match('/^\d{4}-\d{2}-\d{2}$/D',$v))throw new ApiError(422,'invalid_date','Invalid date.');$where[]='e.created_at'.$operator.'?';$args[]=$v.($k==='to'?' 23:59:59':' 00:00:00');}
  return $this->listing('SELECT e.id,e.user_id,u.name,e.business_id,e.event,e.result,e.correlation_id,e.created_at','FROM be_security_events e LEFT JOIN be_users u ON u.id=e.user_id',$where,$args,'e.created_at DESC,e.id DESC');
 }
 public function legacy(?string $id=null,?array $data=null):array{
  $this->permit('platform.legacy.review');if($data!==null){$this->recent();$reason=$this->reason($data);$status=Request::text($data,'status',30);if(!in_array($status,['pending','quarantined','reviewed_no_grant'],true))throw new ApiError(422,'invalid_review','Review cannot grant authority.');return $this->db->transaction(function()use($id,$reason,$status){if(!$this->db->one('SELECT user_id FROM be_identity_review WHERE user_id=? FOR UPDATE',[$id]))throw new ApiError(404,'not_found','Review not found.');$this->db->query('INSERT INTO be_legacy_decisions(user_id,status,reviewer_id,reason) VALUES (?,?,?,?) ON DUPLICATE KEY UPDATE status=VALUES(status),reviewer_id=VALUES(reviewer_id),reason=VALUES(reason),reviewed_at=UTC_TIMESTAMP()',[$id,$status,$this->actor['userId'],$reason]);$this->audit('legacy_reviewed','user',$id,$reason,[],['status'=>$status,'authorityGranted'=>false]);$this->alert('Legacy review updated','Identity '.$id.' reviewed without granting authority.');return ['message'=>'Review recorded. No authority granted.'];});}
  [,$q]=$this->filters();$where=[];$args=[];if($q!==''){$where[]='(u.name LIKE ? OR r.reason LIKE ?)';array_push($args,'%'.$q.'%','%'.$q.'%');}$list=$this->listing("SELECT r.user_id,u.name,r.reason,r.created_at,COALESCE(d.status,'pending') AS status,d.reviewer_id,d.reviewed_at",'FROM be_identity_review r JOIN be_users u ON u.id=r.user_id LEFT JOIN be_legacy_decisions d ON d.user_id=r.user_id',$where,$args,'r.user_id DESC');
  foreach($list['items']as&$row)$row['sourceRelationships']=$this->db->all('SELECT id,business_id,product_code,role,status FROM be_product_memberships WHERE user_id=?',[$row['user_id']]);return $list;
 }
 public function audits(bool $personal=false):array{
  if(!$personal)$this->permit('platform.audit.view');else $this->permit('platform.account.self',$this->actor['platformRole']);$where=[];$args=[];if($personal){$where[]='a.actor_id=?';$args[]=$this->actor['userId'];}[,$q]=$this->filters();if($q!==''){$where[]='(a.action LIKE ? OR a.reason LIKE ?)';array_push($args,'%'.$q.'%','%'.$q.'%');}return $this->listing('SELECT a.*,u.name AS actor_name','FROM be_admin_audit a JOIN be_users u ON u.id=a.actor_id',$where,$args,'a.created_at DESC,a.id DESC');
 }
 public function notifications(?array $data=null):array{
  $this->permit('platform.account.self',$this->actor['platformRole']);
  if($data!==null){$id=$data['id']??'all';if(!is_string($id))throw new ApiError(422,'invalid_id','Invalid notification.');if($id==='all')$this->db->query('UPDATE be_admin_notifications SET read_at=UTC_TIMESTAMP() WHERE user_id=? AND read_at IS NULL',[$this->actor['userId']]);else{if(!$this->db->one('SELECT id FROM be_admin_notifications WHERE id=? AND user_id=?',[$id,$this->actor['userId']]))throw new ApiError(404,'not_found','Notification unavailable.');$this->db->query('UPDATE be_admin_notifications SET read_at=COALESCE(read_at,UTC_TIMESTAMP()) WHERE id=? AND user_id=?',[$id,$this->actor['userId']]);}return ['message'=>'Notifications updated.'];}
  $list=$this->listing('SELECT n.id,n.title,n.body,n.destination,n.read_at,n.created_at','FROM be_admin_notifications n',['n.user_id=?'],[$this->actor['userId']],'n.created_at DESC,n.id DESC');$list['unread']=(int)$this->db->query('SELECT COUNT(*) FROM be_admin_notifications WHERE user_id=? AND read_at IS NULL',[$this->actor['userId']])->fetchColumn();return $list;
 }
 public function profile(?array $data=null):array{
  $this->permit('platform.account.self',$this->actor['platformRole']);
  if($data!==null){$name=Request::text($data,'name',120);$phone=Request::text($data,'phone',40,false);return $this->db->transaction(function()use($name,$phone){$this->db->query('UPDATE be_users SET name=? WHERE id=?',[$name,$this->actor['userId']]);$this->db->query('UPDATE be_contacts SET phone=? WHERE user_id=?',[$phone,$this->actor['userId']]);$this->audit('profile_updated','user',$this->actor['userId'],'Self profile update',[],['name'=>$name]);return ['message'=>'Profile updated. Protected email and roles are unchanged.'];});}
  return ['context'=>$this->actor,'profile'=>$this->db->one('SELECT u.name,u.created_at,c.email,c.phone,c.verified_at FROM be_users u JOIN be_contacts c ON c.user_id=u.id WHERE u.id=?',[$this->actor['userId']])];
 }
 public function invitations(?string $id=null,?array $data=null):array{
  $this->permit('platform.invitations.manage');if($data!==null){$this->recent();$reason=$this->reason($data);$action=$data['action']??'create';if($action==='create')return $this->inviteOwner($data,$reason);
   if(!in_array($action,['revoke','resend'],true))throw new ApiError(422,'invalid_action','Invalid action.');return $this->db->transaction(function()use($id,$action,$reason){$i=$this->db->one("SELECT i.*,c.email,u.name FROM be_identity_invitations i JOIN be_pending_owners p ON p.user_id=i.user_id JOIN be_users u ON u.id=i.user_id JOIN be_contacts c ON c.user_id=i.user_id WHERE i.id=? FOR UPDATE",[$id]);if(!$i||$i['accepted_at']||$i['revoked_at'])throw new ApiError(409,'invitation_unavailable','Pending invitation unavailable.');$delivery=$this->db->one('SELECT outbox_id FROM be_invitation_delivery WHERE invitation_id=?',[$id]);if($delivery)$this->db->query("UPDATE be_security_outbox SET status='expired',payload_cipher=NULL WHERE id=? AND status IN ('pending','processing')",[$delivery['outbox_id']]);if($action==='revoke')$this->db->query('UPDATE be_identity_invitations SET revoked_at=? WHERE id=?',[time(),$id]);else{$raw=bin2hex(random_bytes(32));$this->db->query('UPDATE be_identity_invitations SET token_hash=?,expires_at=? WHERE id=?',[hash('sha256',$raw),time()+86400,$id]);$job=$this->queueInvitation($i['email'],$raw);$this->db->query('UPDATE be_invitation_delivery SET outbox_id=? WHERE invitation_id=?',[$job,$id]);}$this->audit('owner_invitation_'.$action,'invitation',$id,$reason);$this->alert('Owner invitation '.$action,'Invitation updated.');return ['message'=>'Invitation updated. Previous links cannot be reused.'];});
  }
  [,$q]=$this->filters();$where=[];$args=[];if($q!==''){$where[]='(u.name LIKE ? OR i.recipient LIKE ?)';array_push($args,'%'.$q.'%','%'.$q.'%');}
  $list=$this->listing("SELECT i.id,i.user_id,u.name,i.recipient,i.role,i.issuer_id,d.created_at,i.expires_at,i.accepted_at,i.revoked_at,CASE WHEN i.accepted_at IS NOT NULL THEN 'accepted' WHEN i.revoked_at IS NOT NULL THEN 'revoked' WHEN i.expires_at<=UNIX_TIMESTAMP() THEN 'expired' ELSE 'pending' END AS status,o.status AS delivery_status,o.attempts,o.available_at",'FROM be_identity_invitations i JOIN be_pending_owners p ON p.user_id=i.user_id JOIN be_users u ON u.id=i.user_id LEFT JOIN be_invitation_delivery d ON d.invitation_id=i.id LEFT JOIN be_security_outbox o ON o.id=d.outbox_id',$where,$args,'d.created_at DESC,i.id DESC');foreach($list['items']as&$row){$row['delivery_mode']=$this->config->get('MAIL_TRANSPORT')==='spool'?'local_capture':'smtp';if($row['delivery_status']==='expired')$row['delivery_status']='failed_delivery';elseif($row['delivery_status']==='pending' && $row['attempts']>0)$row['delivery_status']='retry_pending';}return $list;
 }
 private function queueInvitation(string $email,string $raw):string{return (new RecoveryDelivery($this->db,$this->config))->enqueue($email,'Blitz Elements owner invitation',rtrim($this->config->require('APP_URL'),'/').'/activate-account#token='.$raw);}
 private function inviteOwner(array $data,string $reason):array{
  $name=Request::text($data,'name',120);$email=Request::email(['email'=>$data['contactEmail']??'']);$phone=Request::text($data,'phone',40,false);$hint=Request::text($data,'businessNameHint',120,false);$reference=Request::text($data,'reference',200,false);
  return $this->db->retryTransaction(function()use($name,$email,$phone,$hint,$reference,$reason){
   $requestKey=hash('sha256','admin-owner|'.$this->actor['userId'].'|'.$email);$insert=$this->db->query('INSERT IGNORE INTO be_invitation_requests(request_key) VALUES (?)',[$requestKey]);$request=$this->db->one('SELECT invitation_id FROM be_invitation_requests WHERE request_key=? FOR UPDATE',[$requestKey]);if(!$insert->rowCount()&&$request['invitation_id'])return ['message'=>'An owner invitation already exists. Review it before resending.','invitationId'=>$request['invitation_id']];
   if($this->db->one('SELECT id FROM be_login_identifiers WHERE identifier=?',[$email]))throw new ApiError(409,'identity_exists','An identity reservation already exists. Review it before proceeding.');
   $this->db->query("INSERT INTO be_users(email,name,password_hash) VALUES (?,?,?)",[$email,$name,CentralAuth::hash(bin2hex(random_bytes(32)))]);$user=$this->db->id();$this->db->query('INSERT INTO be_contacts(user_id,email,phone) VALUES (?,?,?)',[$user,$email,$phone]);$login=(new Identifiers($this->db))->reserve($user,'email',$email);$this->db->query('INSERT INTO be_pending_owners(user_id,business_name_hint,admin_reference) VALUES (?,?,?)',[$user,$hint,$reference]);$raw=bin2hex(random_bytes(32));$id=bin2hex(random_bytes(16));
   $this->db->query("INSERT INTO be_identity_invitations(id,user_id,identifier_id,recipient,role,issuer_id,token_hash,expires_at) VALUES (?,?,?,?,'main_owner',?,?,?)",[$id,$user,$login,$email,$this->actor['userId'],hash('sha256',$raw),time()+86400]);$job=$this->queueInvitation($email,$raw);$this->db->query('INSERT INTO be_invitation_delivery(invitation_id,outbox_id,issuer_id) VALUES (?,?,?)',[$id,$job,$this->actor['userId']]);$this->db->query('UPDATE be_invitation_requests SET invitation_id=? WHERE request_key=?',[$id,$requestKey]);$this->audit('owner_invitation_created','invitation',$id,$reason,[],['userId'=>$user,'businessCreated'=>false]);$this->alert('Owner invitation created','A pending owner was invited. No business has been created.');return ['message'=>'Invitation queued. No business workspace was created.','invitationId'=>$id];
  });
 }
}
