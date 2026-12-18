<?php
declare(strict_types=1);
require __DIR__.'/foundation-isolated.php';
use Blitz\Services\{CentralAuth,Identifiers};
use Blitz\Security\Session;
try{
 [$config,$db]=foundationDatabase('test',['--isolated-data-approved']);
 $private=realpath(getenv('LOCALAPPDATA').'/BlitzElements/foundation');$file=realpath($argv[1]??'');
 if(!$file || !str_starts_with(strtolower($file),strtolower($private).DIRECTORY_SEPARATOR))exit(2);
 $job=json_decode(file_get_contents($file),true);
 if($job['action']==='accept'){
  $_SERVER['REMOTE_ADDR']='concurrency-'.$job['worker'];$a=new CentralAuth($db,$config,new Session($config));
  $a->activate(['token'=>$job['token'],'password'=>$job['password']]);
 }elseif($job['action']==='provision'){
  (new \Blitz\Services\IdentityProvisioning($db,$config))->invite($job['data']);
 }elseif($job['action']==='namespace'){
  $db->query("INSERT INTO be_businesses(name,business_type,currency,staff_count,timezone) VALUES (?,'Fixture','NPR',1,'UTC')",[$job['name']]);$b=$db->id();
  $db->transaction(fn()=>(new Identifiers($db))->namespace($b,$job['name']));
 }elseif($job['action']==='identifier'){
  $db->query("INSERT INTO be_users(email,name,password_hash) VALUES (?,'Concurrent member','not-an-active-credential')",[bin2hex(random_bytes(16)).'@example.invalid']);$u=$db->id();
  $db->query("INSERT INTO be_memberships(user_id,business_id,role) VALUES (?,?,'staff')",[$u,$job['business']]);$m=$db->id();
  $db->transaction(fn()=>(new Identifiers($db))->member($u,$m,$job['name']));
 }else exit(2);
 echo 'success';
}catch(Blitz\Http\ApiError $e){echo $e->errorCode;}catch(Throwable $e){echo 'failure-'.get_class($e).($e instanceof PDOException?'-'.($e->errorInfo[1]??''): '');exit(1);}
