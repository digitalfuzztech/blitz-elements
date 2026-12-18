<?php
declare(strict_types=1);
require __DIR__.'/foundation-isolated.php';
use Blitz\Services\IdentityProvisioning;
try{
 [$c,$db]=foundationDatabase('dev',$argv);$run=bin2hex(random_bytes(6));$p=new IdentityProvisioning($db,$c);$accounts=[];$business=null;
 foreach(['internal_admin','products_admin','main_owner','co_owner','manager','staff']as$role){
  $data=['role'=>$role,'name'=>match($role){'main_owner'=>'John Dones','co_owner','manager'=>'Jacob Tully','staff'=>'Emma Smith',default=>'Blitz '.$role},'contactEmail'=>$role.'-'.$run.'@example.invalid'];
  if($role==='main_owner')$data['businessName']='The Digital Fuzz';
  elseif(!in_array($role,['internal_admin','products_admin']))$data['businessId']=$business;
  $u=$p->invite($data);if($role==='main_owner')$business=$u['businessId'];
  $token=null;foreach(glob($c->privateDirectory('MAIL_SPOOL_PATH').'/*.json')as$f){$mail=json_decode(file_get_contents($f),true);if($mail['to']===$data['contactEmail']){parse_str((parse_url($mail['body'],PHP_URL_FRAGMENT)?:parse_url($mail['body'],PHP_URL_QUERY)),$q);$token=$q['token'];}}
  $accounts[$role]=$u+['contactEmail'=>$data['contactEmail'],'password'=>bin2hex(random_bytes(20)),'activationToken'=>$token];
 }
 $b=$p->invite(['role'=>'main_owner','name'=>'Nepal Heaven Owner','contactEmail'=>'nepal-owner-'.$run.'@example.invalid','businessName'=>'Nepal Heaven']);
 foreach(['co_owner','manager','staff']as$role)$p->invite(['role'=>$role,'name'=>'Nepal '.$role,'contactEmail'=>'nepal-'.$role.'-'.$run.'@example.invalid','businessId'=>$b['businessId']]);
 foreach(['Sarah Wilson','David Miller']as$name)$p->invite(['role'=>$name==='Sarah Wilson'?'manager':'staff','name'=>$name,'contactEmail'=>strtolower(str_replace(' ','',$name)).$run.'@example.invalid','businessId'=>$business]);
 $root=getenv('LOCALAPPDATA').'/BlitzElements/foundation';file_put_contents($root.'/browser-accounts.json',json_encode($accounts,JSON_PRETTY_PRINT),LOCK_EX);chmod($root.'/browser-accounts.json',0600);
 echo "Created pending browser fixtures in isolated foundation development DB. Private activation/credential data saved outside repository; no delivery beyond local spool.\n";
}catch(Throwable $e){fwrite(STDERR,'Fixture provisioning failed: '.get_class($e)."\n");exit(1);}
