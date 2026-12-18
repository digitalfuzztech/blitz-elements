<?php
declare(strict_types=1);
require __DIR__.'/foundation-isolated.php';
use Blitz\Database\Migrator;
use Blitz\Security\Session;
use Blitz\Services\{CentralAuth,IdentityProvisioning,Identifiers};
use Blitz\Http\ApiError;
$count=0;
function ok(bool $v,string $label):void {global $count;if(!$v)throw new RuntimeException($label);$count++;}
function deny(callable $f,int $status):void{try{$f();}catch(ApiError $e){ok($e->status===$status,'denial status '.$e->errorCode);return;}global $count;throw new RuntimeException('Missing denial after assertion '.$count);}
function tokenFor($config,string $contact,string $path):string{
 $found=[];foreach(glob($config->privateDirectory('MAIL_SPOOL_PATH').'/*.json')as$file){$m=json_decode(file_get_contents($file),true);if($m['to']===$contact && str_contains($m['body'],$path)){parse_str((parse_url($m['body'],PHP_URL_FRAGMENT)?:parse_url($m['body'],PHP_URL_QUERY)),$q);$found[filemtime($file).$file]=$q['token'];}}ksort($found);return array_values($found)[count($found)-1]??throw new RuntimeException('Mail missing');
}
try{
 [$config,$db]=foundationDatabase('test',$argv);
 ob_start();(new Migrator($db))->apply();ob_end_clean();
 $session=new Session($config);$auth=new CentralAuth($db,$config,$session);$provision=new IdentityProvisioning($db,$config);
 $run=bin2hex(random_bytes(6));$_SERVER['REMOTE_ADDR']='fixture-'.$run;
 $businesses=[];$users=[];$codes=[];$password=bin2hex(random_bytes(20));
 foreach(['internal_admin','products_admin','main_owner','co_owner','manager','staff']as$index=>$role){
  $_SERVER['REMOTE_ADDR']='fixture-'.$run.'-'.$role;
  $contact=$role.'-'.$run.'@example.invalid';
  $data=['name'=>match($role){'main_owner'=>'John Dones','co_owner','manager'=>'Jacob Tully','staff'=>'Emma Smith',default=>'Fixture '.$role},'contactEmail'=>$contact,'role'=>$role];
  if($role==='main_owner')$data['businessName']='The Digital Fuzz';
  if(in_array($role,['co_owner','manager','staff']))$data['businessId']=$businesses[0];
  $u=$provision->invite($data);$users[$role]=$u;
  if($role==='main_owner')$businesses[]=$u['businessId'];
  deny(fn()=>$auth->login(['identifier'=>$u['identifier'],'password'=>$password]),401);
  $token=tokenFor($config,$contact,'activate-account');
  $auth->activate(['token'=>$token,'password'=>$password,'passwordConfirmation'=>$password]);
  deny(fn()=>$auth->activate(['token'=>$token,'password'=>$password]),400);
  $before=session_id();$result=$auth->login(['identifier'=>$u['identifier'],'password'=>$password,'role'=>'products_admin']);
  ok(session_id()!==$before,'password session rotation');ok($result['stage']==='enroll','mandatory enrollment');
  deny(fn()=>$auth->context(),403);
  $enroll=$auth->enroll();ok(str_starts_with($enroll['qrDataUrl'],'data:image/svg+xml;base64,'),'QR generated');
  $dbMfa=$db->one('SELECT * FROM be_mfa WHERE user_id=?',[$u['userId']]);ok($dbMfa['verified_at']===null,'enrollment unverified');ok(!str_contains($dbMfa['secret_cipher'],$enroll['manualKey']),'secret encrypted');
  deny(fn()=>$auth->verify(['code'=>'000000']),401);
  $totp=OTPHP\TOTP::createFromSecret($enroll['manualKey']);$before=session_id();
  $acceptedCode=$totp->now();$verified=$auth->verify(['code'=>$acceptedCode]);$codes[$role]=$verified['recoveryCodes'];
  ok(session_id()!==$before,'MFA session rotation');ok(count($codes[$role])===10,'recovery codes issued');
  $context=$auth->context($role);ok($context['role']===$role && $context['mfaVerified'],'actual six-role context');
  foreach(['internal_admin','products_admin','main_owner','co_owner','manager','staff']as$other)if($other!==$role)deny(fn()=>$auth->context($other),403);
  $json=json_encode($auth->security());ok(!str_contains($json,$password) && !str_contains($json,$enroll['manualKey']) && !str_contains($json,$codes[$role][0]),'no credentials in security response');
  ok($db->query('SELECT COUNT(*) FROM be_recovery_codes WHERE code_hash=?',[$codes[$role][0]])->fetchColumn()==0,'codes hashed');
  $auth->logout();deny(fn()=>$auth->context(),401);
  $auth->login(['identifier'=>$u['identifier'],'password'=>$password]);
  deny(fn()=>$auth->verify(['code'=>$acceptedCode]),401);
  $auth->verify(['code'=>array_shift($codes[$role])]);ok($auth->context()['role']===$role,'recovery factor');
  $security=$auth->security();$sessionId=$security['currentSession'];$auth->revoke(['sessionId'=>$sessionId]);deny(fn()=>$auth->context(),401);$auth->logout();
 }
 $ownerB=$provision->invite(['name'=>'Independent Owner','contactEmail'=>'ownerb-'.$run.'@example.invalid','role'=>'main_owner','businessName'=>'Nepal Heaven']);
 $businesses[]=$ownerB['businessId'];
 foreach(['co_owner','manager','staff']as$role)$provision->invite(['name'=>'Independent '.$role,'contactEmail'=>$role.'b-'.$run.'@example.invalid','role'=>$role,'businessId'=>$businesses[1]]);
 foreach(['Sarah Wilson','David Miller']as$name)$provision->invite(['name'=>$name,'contactEmail'=>Identifiers::stem($name).$run.'@example.invalid','role'=>$name==='Sarah Wilson'?'manager':'staff','businessId'=>$businesses[0]]);
 $namespace=$db->query('SELECT namespace FROM be_business_identity WHERE business_id=?',[$businesses[0]])->fetchColumn();
 ok($users['co_owner']['identifier']==='jacobtully@'.$namespace,'first duplicate name');ok($users['manager']['identifier']==='jacobtully2@'.$namespace,'duplicate suffix');ok($users['staff']['identifier']==='emmasmith@'.$namespace,'staff identifier');
 $_SERVER['REMOTE_ADDR']='scope-'.$run;
 $staff=$users['staff'];$auth->login(['identifier'=>$staff['identifier'],'password'=>$password]);$used=array_shift($codes['staff']);$auth->verify(['code'=>$used]);
 $db->query("UPDATE be_memberships SET status='suspended' WHERE id=?",[$staff['membershipId']]);deny(fn()=>$auth->context(),401);$auth->logout();deny(fn()=>$auth->login(['identifier'=>$staff['identifier'],'password'=>$password]),401);
 $db->query("UPDATE be_memberships SET status='removed' WHERE id=?",[$staff['membershipId']]);deny(fn()=>$auth->login(['identifier'=>$staff['identifier'],'password'=>$password]),401);
 $db->query("UPDATE be_memberships SET status='active' WHERE id=?",[$staff['membershipId']]);
 $auth->login(['identifier'=>$staff['identifier'],'password'=>$password]);deny(fn()=>$auth->verify(['code'=>$used]),401);$auth->verify(['code'=>array_shift($codes['staff'])]);
 ok($auth->context()['membership']['business_id']==$businesses[0],'business-specific context');
 $auth->forgot(['identifier'=>$staff['identifier']]);$token=tokenFor($config,'staff-'.$run.'@example.invalid','reset-password');
 $newPassword=bin2hex(random_bytes(20));$auth->reset(['token'=>$token,'password'=>$newPassword]);deny(fn()=>$auth->context(),401);deny(fn()=>$auth->reset(['token'=>$token,'password'=>$newPassword]),400);
 $auth->login(['identifier'=>$staff['identifier'],'password'=>$newPassword]);ok($auth->status()['stage']==='challenge','password reset preserves MFA');
 $db->query('UPDATE be_auth_sessions SET expires_at=? WHERE id=?',[time()-1,$_SESSION['central_id']]);deny(fn()=>$auth->verify(['code'=>array_shift($codes['staff'])]),401);$auth->logout();
 deny(fn()=>$auth->login(['identifier'=>'unknown-'.$run.'@example.invalid','password'=>$password]),401);
 $db->query("UPDATE be_users SET status='suspended' WHERE id=?",[$staff['userId']]);deny(fn()=>$auth->login(['identifier'=>$staff['identifier'],'password'=>$newPassword]),401);
 $pending=$provision->invite(['name'=>'Pending Person','contactEmail'=>'pending-'.$run.'@example.invalid','role'=>'staff','businessId'=>$businesses[0]]);$pt=tokenFor($config,'pending-'.$run.'@example.invalid','activate-account');$provision->revoke($pending['invitationId']);deny(fn()=>$auth->activate(['token'=>$pt,'password'=>$password]),400);
 $db->query('UPDATE be_identity_invitations SET revoked_at=NULL,expires_at=? WHERE id=?',[time()-1,$pending['invitationId']]);deny(fn()=>$auth->activate(['token'=>$pt,'password'=>$password]),400);
 try{$db->transaction(function()use($db,$staff,$businesses){$db->query('INSERT INTO be_login_identifiers(identifier,user_id,kind,membership_id) VALUES (?,?,?,?)',['bad@example.invalid',$staff['userId'],'business',$usersUndefined??'99999999']);});throw new RuntimeException('FK accepted');}catch(PDOException){ok(true,'invalid membership FK rejected');}
 try{$db->query("INSERT INTO be_platform_roles(user_id,role) VALUES (?,'superuser')",[$staff['userId']]);throw new RuntimeException('invalid role accepted');}catch(PDOException){ok(true,'invalid role rejected');}
 foreach(['login','recovery']as$kind){$_SERVER['REMOTE_ADDR']='rate-'.$run.'-'.$kind;for($n=0;$n<10;$n++){try{$kind==='login'?$auth->login(['identifier'=>'rate-'.$run.'@example.invalid','password'=>$password]):$auth->forgot(['identifier'=>'rate-'.$run.'@example.invalid']);}catch(ApiError $e){if($e->status===429)throw new RuntimeException('premature rate limit');}}deny(fn()=>$kind==='login'?$auth->login(['identifier'=>'rate-'.$run.'@example.invalid','password'=>$password]):$auth->forgot(['identifier'=>'rate-'.$run.'@example.invalid']),429);}
 session_write_close();echo "Passed $count centralized MariaDB authentication/security assertions. Unique fixtures retained; no cleanup or persistent legacy DB writes.\n";
}catch(Throwable $e){fwrite(STDERR,'Foundation test failed: '.get_class($e).' '.($e instanceof ApiError?$e->errorCode:($e instanceof PDOException?($e->errorInfo[1]??'database error'):$e->getMessage()))."\n");exit(1);}
