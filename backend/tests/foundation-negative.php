<?php
declare(strict_types=1);
require __DIR__.'/foundation-isolated.php';
use Blitz\Services\{IdentityProvisioning,CentralAuth};
use Blitz\Security\Session;
use Blitz\Http\ApiError;
$n=0;
function expectDenied(callable $f,int $status):void{global$n;try{$f();}catch(ApiError$e){if($e->status!==$status)throw new RuntimeException('Wrong denial '.$e->errorCode);$n++;return;}throw new RuntimeException('Denied action succeeded');}
function assertion(bool $ok):void{global$n;if(!$ok)throw new RuntimeException('Assertion failed after '.$n.' checks');$n++;}
function mailToken($c,$contact,$path):string { $t=null;foreach(glob($c->privateDirectory('MAIL_SPOOL_PATH').'/*.json')as$f){$m=json_decode(file_get_contents($f),true);if($m['to']===$contact&&str_contains($m['body'],$path)){parse_str(parse_url($m['body'],PHP_URL_FRAGMENT),$q);$t=$q['token'];}}return $t??throw new RuntimeException('Missing mail');}
try{
 [$c,$db]=foundationDatabase('test',$argv);$s=new Session($c);$a=new CentralAuth($db,$c,$s);$p=new IdentityProvisioning($db,$c);$run=bin2hex(random_bytes(8));$_SERVER['REMOTE_ADDR']='negative-'.$run;
 $contact='negative-'.$run.'@example.invalid';$u=$p->invite(['role'=>'main_owner','name'=>'Security Fixture','contactEmail'=>$contact,'businessName'=>'Security Fixture '.$run]);$password=str_repeat('long passphrase ',20).bin2hex(random_bytes(8));$t=mailToken($c,$contact,'activate-account');$a->activate(['token'=>$t,'password'=>$password]);
 $db->query('UPDATE be_contacts SET verified_at=NULL WHERE user_id=?',[$u['userId']]);expectDenied(fn()=>$a->login(['identifier'=>$u['identifier'],'password'=>$password]),401);$db->query('UPDATE be_contacts SET verified_at=UTC_TIMESTAMP() WHERE user_id=?',[$u['userId']]);
 $a->login(['identifier'=>$u['identifier'],'password'=>$password]);$e=$a->enroll();$otp=OTPHP\TOTP::createFromSecret($e['manualKey']);$result=$a->verify(['code'=>$otp->now()]);$codes=$result['recoveryCodes'];assertion($a->context()['role']==='main_owner');
 $db->query("UPDATE be_business_identity SET status='suspended' WHERE business_id=?",[$u['businessId']]);expectDenied(fn()=>$a->context(),401);$db->query("UPDATE be_business_identity SET status='active' WHERE business_id=?",[$u['businessId']]);
 $session=$a->security()['currentSession'];$db->query('UPDATE be_auth_sessions SET reauth_at=? WHERE id=?',[time()-301,$session]);expectDenied(fn()=>$a->recoveryCodes(),403);expectDenied(fn()=>$a->resetMfa(),403);expectDenied(fn()=>$a->revoke(['sessionId'=>'others']),403);
 $a->reauthenticate(['password'=>$password,'code'=>array_shift($codes)]);$r=$a->recoveryCodes();assertion(count($r['recoveryCodes'])===10);$stale=array_shift($codes);$codes=$r['recoveryCodes'];
 $a->logout();$a->login(['identifier'=>$u['identifier'],'password'=>$password]);expectDenied(fn()=>$a->verify(['code'=>$stale]),401);$a->verify(['code'=>array_shift($codes)]);
 $current=$a->security()['currentSession'];$db->query('UPDATE be_auth_sessions SET last_seen=? WHERE id=?',[time()-1801,$current]);expectDenied(fn()=>$a->context(),401);$a->logout();
 $a->login(['identifier'=>$u['identifier'],'password'=>$password]);$a->verify(['code'=>array_shift($codes)]);$db->query('UPDATE be_users SET session_version=session_version+1 WHERE id=?',[$u['userId']]);expectDenied(fn()=>$a->context(),401);$a->logout();
 $a->login(['identifier'=>$u['identifier'],'password'=>$password]);$a->verify(['code'=>array_shift($codes)]);
 $a->resetMfa();expectDenied(fn()=>$a->context(),401);$a->login(['identifier'=>$u['identifier'],'password'=>$password]);assertion($a->status()['stage']==='enroll');expectDenied(fn()=>$a->verify(['code'=>array_shift($codes)]),401);
 $m=$a->enroll();$r=$a->verify(['code'=>OTPHP\TOTP::createFromSecret($m['manualKey'])->now()]);$codes=$r['recoveryCodes'];
 $a->changePassword(['currentPassword'=>$password,'password'=>$password.' changed']);$password.=' changed';expectDenied(fn()=>$a->context(),401);
 $a->forgot(['identifier'=>$u['identifier']]);$t=mailToken($c,$contact,'reset-password');$db->query('UPDATE be_identity_resets SET expires_at=? WHERE token_hash=?',[time()-1,hash('sha256',$t)]);expectDenied(fn()=>$a->reset(['token'=>$t,'password'=>$password]),400);
 // An old filesystem session principal cannot authenticate the central application.
 $s->login(['id'=>$u['userId'],'session_version'=>1],'staff');expectDenied(fn()=>$a->context(),401);$s->logout();
 $a->login(['identifier'=>$u['identifier'],'password'=>$password]);
 $rateContact='mfa-rate-'.$run.'@example.invalid';$rateUser=$p->invite(['role'=>'main_owner','name'=>'MFA Limit Fixture','contactEmail'=>$rateContact,'businessName'=>'MFA Rate '.$run]);$a->activate(['token'=>mailToken($c,$rateContact,'activate-account'),'password'=>$password]);$a->login(['identifier'=>$rateUser['identifier'],'password'=>$password]);
 for($i=0;$i<10;$i++)expectDenied(fn()=>$a->verify(['code'=>'111111']),401);expectDenied(fn()=>$a->verify(['code'=>'111111']),429);
 // A fixture-created full IP bucket verifies limits across distinct identifiers.
 $_SERVER['REMOTE_ADDR']='ip-spray-'.$run;$bucket=hash('sha256','central-login-ip|'.$_SERVER['REMOTE_ADDR'].'|');$db->query('INSERT INTO be_rate_limits(bucket,attempts,window_start) VALUES (?,120,?)',[$bucket,time()]);expectDenied(fn()=>$a->login(['identifier'=>'other-'.$run.'@example.invalid','password'=>$password]),429);
 // Foreign user membership bindings fail at the DB layer, before authorization.
 $other=$p->invite(['role'=>'main_owner','name'=>'Other Fixture','contactEmail'=>'other-'.$run.'@example.invalid','businessName'=>'Other '.$run]);
 try{$db->query('INSERT INTO be_login_identifiers(identifier,user_id,kind,membership_id) VALUES (?,?,?,?)',['bad-'.$run.'@example.invalid',$u['userId'],'business',$other['membershipId']]);throw new RuntimeException('Cross user membership accepted');}catch(PDOException){assertion(true);}
 try{$db->transaction(function()use($db,$u){$db->query("INSERT INTO be_platform_roles(user_id,role) VALUES (?,'internal_admin')",[$u['userId']]);throw new LogicException('rollback');});}catch(LogicException){}assertion((int)$db->query('SELECT COUNT(*) FROM be_platform_roles WHERE user_id=?',[$u['userId']])->fetchColumn()===0);

 try{$db->query("UPDATE be_memberships SET role='co_owner' WHERE id=?",[$u['membershipId']]);throw new RuntimeException('Main Owner demoted');}catch(PDOException){assertion(true);}
 // Shared contact email remains distinct from account/login identity.
 $shared='shared-'.$run.'@example.invalid';
 $one=$p->invite(['role'=>'staff','name'=>'Shared One','contactEmail'=>$shared,'businessId'=>$u['businessId']]);
 $two=$p->invite(['role'=>'staff','name'=>'Shared Two','contactEmail'=>$shared,'businessId'=>$other['businessId']]);
 foreach([$one,$two]as$person){
   $expected=$db->query('SELECT token_hash FROM be_identity_invitations WHERE id=?',[$person['invitationId']])->fetchColumn();$raw=null;
   foreach(glob($c->privateDirectory('MAIL_SPOOL_PATH').'/*.json')as$f){$mail=json_decode(file_get_contents($f),true);if($mail['to']===$shared){parse_str(parse_url($mail['body'],PHP_URL_FRAGMENT),$q);if(isset($q['token'])&&hash_equals($expected,hash('sha256',$q['token'])))$raw=$q['token'];}}
   $a->activate(['token'=>$raw,'password'=>$password]);
 }
 $_SERVER['REMOTE_ADDR']='shared-'.$run;
 $a->forgot(['identifier'=>$one['identifier']]);
 $reset=$db->one('SELECT user_id,identifier_id FROM be_identity_resets WHERE user_id=?',[$one['userId']]);
 assertion($reset && (string)$reset['user_id']===$one['userId']);
 assertion((int)$db->query('SELECT COUNT(*) FROM be_identity_resets WHERE user_id=?',[$two['userId']])->fetchColumn()===0);
 $again=$p->invite(['role'=>'staff','name'=>'Shared One','contactEmail'=>$shared,'businessId'=>$u['businessId']]);assertion($again['userId']===$one['userId'] && $again['reused']===true);
 // Retired reservations remain unavailable and case variants cannot duplicate identities.
 $db->query("UPDATE be_login_identifiers SET status='retired' WHERE identifier=?",[$one['identifier']]);
 try{$db->query('INSERT INTO be_login_identifiers(identifier,user_id,kind,membership_id) VALUES (?,?,?,?)',[strtoupper($one['identifier']),$two['userId'],'business',$two['membershipId']]);throw new RuntimeException('Retired/case reservation reused');}catch(PDOException){assertion(true);}
 // Cross-business membership binding and changing the bound membership invalidate context.
 $a->logout();$a->login(['identifier'=>$two['identifier'],'password'=>$password]);$mfa=$a->enroll();$otherCodes=$a->verify(['code'=>OTPHP\TOTP::createFromSecret($mfa['manualKey'])->now()])['recoveryCodes'];
 $oldSession=$a->security()['currentSession'];
 $db->query("UPDATE be_memberships SET role='manager' WHERE id=?",[$two['membershipId']]);expectDenied(fn()=>$a->context(),401);
 $db->query("UPDATE be_memberships SET role='staff' WHERE id=?",[$two['membershipId']]);
 $db->query("UPDATE be_users SET status='suspended' WHERE id=?",[$two['userId']]);expectDenied(fn()=>$a->context(),401);

 foreach(['suspended','removed','unverified']as$status){
   $contact=$status.'-'.$run.'@example.invalid';$fixture=$p->invite(['role'=>'staff','name'=>'Fixture '.$status,'contactEmail'=>$contact,'businessId'=>$u['businessId']]);$a->activate(['token'=>mailToken($c,$contact,'activate-account'),'password'=>$password]);
   if($status==='unverified')$db->query('UPDATE be_contacts SET verified_at=NULL WHERE user_id=?',[$fixture['userId']]);
   else $db->query('UPDATE be_memberships SET status=? WHERE id=?',[$status,$fixture['membershipId']]);
   expectDenied(fn()=>$a->login(['identifier'=>$fixture['identifier'],'password'=>$password]),401);
 }

 $resendContact='resend-'.$run.'@example.invalid';$ri=$p->invite(['role'=>'staff','name'=>'Resend Fixture','contactEmail'=>$resendContact,'businessId'=>$u['businessId']]);$oldToken=mailToken($c,$resendContact,'activate-account');$p->resend($ri['invitationId']);expectDenied(fn()=>$a->activate(['token'=>$oldToken,'password'=>$password]),400);

 $queue=new \Blitz\Services\RecoveryDelivery($db,$c);$privateToken=bin2hex(random_bytes(32));$job=$queue->enqueue('queue-'.$run.'@example.invalid','Local queue test','Private link #token='.$privateToken);
 $stored=$db->one('SELECT * FROM be_security_outbox WHERE id=?',[$job]);assertion(!str_contains($stored['payload_cipher'],$privateToken));
 for($attempt=0;$attempt<200;$attempt++){if($db->query('SELECT status FROM be_security_outbox WHERE id=?',[$job])->fetchColumn()==='delivered')break;$queue->deliverOne();}
 $stored=$db->one('SELECT * FROM be_security_outbox WHERE id=?',[$job]);assertion($stored['status']==='delivered' && $stored['payload_cipher']===null);

 // One immutable identity can have multiple memberships and platform roles;
 // a synthetic login still authorizes only the membership bound to that identifier.
 $db->query("UPDATE be_users SET status='active' WHERE id=?",[$two['userId']]);$a->logout();
 $a->login(['identifier'=>$two['identifier'],'password'=>$password]);$a->verify(['code'=>array_shift($otherCodes)]);assertion((string)$a->context()['membership']['business_id']===$other['businessId']);
 $db->query("INSERT INTO be_memberships(user_id,business_id,role,status) VALUES (?,?,'staff','active')",[$two['userId'],$u['businessId']]);$additional=$db->id();
 $identifierId=(new \Blitz\Services\Identifiers($db))->member($two['userId'],$additional,'Multi membership fixture');$identifier=$db->query('SELECT identifier FROM be_login_identifiers WHERE id=?',[$identifierId])->fetchColumn();
 $a->logout();$a->login(['identifier'=>$identifier,'password'=>$password,'businessId'=>$other['businessId'],'role'=>'internal_admin']);$a->verify(['code'=>array_shift($otherCodes)]);assertion((string)$a->context()['membership']['business_id']===$u['businessId']);
 $db->query("INSERT INTO be_platform_roles(user_id,role) VALUES (?,'internal_admin')",[$two['userId']]);assertion($a->context()['role']==='staff');expectDenied(fn()=>$a->context('internal_admin'),403);
 expectDenied(fn()=>$a->login(['identifier'=>$shared,'password'=>$password]),401);
 session_write_close();echo "Passed $n additional MariaDB negative/security assertions, including MFA reset, reauthentication, long passphrases, expiry, privilege invalidation, account/IP limits and rollback.\n";
}catch(Throwable$e){fwrite(STDERR,'Negative tests failed: '.get_class($e).' '.($e instanceof ApiError?$e->errorCode:($e instanceof PDOException?'database operation':$e->getMessage()))."\n");exit(1);}
