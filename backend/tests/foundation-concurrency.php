<?php
declare(strict_types=1);
require __DIR__.'/foundation-isolated.php';
use Blitz\Services\IdentityProvisioning;
try{
 [$config,$db]=foundationDatabase('test',$argv);$root=getenv('LOCALAPPDATA').'/BlitzElements/foundation';$run=bin2hex(random_bytes(8));$checks=0;
 function concurrent(array $jobs,string $root):array {
  $processes=[];
  foreach($jobs as$i=>$job){$path=$root.'/worker-'.bin2hex(random_bytes(12)).'.json';file_put_contents($path,json_encode($job+['worker'=>$i]),LOCK_EX);$pipes=[];$p=proc_open([PHP_BINARY,__DIR__.'/foundation-worker.php',$path],[0=>['pipe','r'],1=>['pipe','w'],2=>['pipe','w']],$pipes,null,null,['bypass_shell'=>true]);fclose($pipes[0]);$processes[]=[$p,$pipes,$path];}
  $results=[];foreach($processes as[$p,$pipes,$path]){$results[]=stream_get_contents($pipes[1]);fclose($pipes[1]);fclose($pipes[2]);proc_close($p);unlink($path);}return $results;
 }
 $name='Concurrent Namespace '.$run;$jobs=array_fill(0,4,['action'=>'namespace','name'=>$name]);$r=concurrent($jobs,$root);
 if(count(array_filter($r,fn($v)=>$v==='success'))!==4)throw new RuntimeException('Namespace allocation '.implode(',',$r));$checks++;
 $rows=$db->all('SELECT bi.namespace FROM be_business_identity bi JOIN be_businesses b ON b.id=bi.business_id WHERE b.name=?',[$name]);if(count(array_unique(array_column($rows,'namespace')))!==4)throw new RuntimeException('Namespace uniqueness');$checks++;
 $owner=(new IdentityProvisioning($db,$config))->invite(['name'=>'Concurrency Owner','contactEmail'=>'concurrency-'.$run.'@example.invalid','role'=>'main_owner','businessName'=>'Concurrent Business '.$run]);
 $r=concurrent(array_fill(0,4,['action'=>'identifier','business'=>$owner['businessId'],'name'=>'Concurrent Member']),$root);
 if(count(array_filter($r,fn($v)=>$v==='success'))!==4)throw new RuntimeException('Identifier allocation '.implode(',',$r));$checks++;
 $rows=$db->all("SELECT l.identifier FROM be_login_identifiers l JOIN be_memberships m ON m.id=l.membership_id WHERE m.business_id=? AND m.role='staff'",[$owner['businessId']]);if(count(array_unique(array_column($rows,'identifier')))!==4)throw new RuntimeException('Identifier uniqueness');$checks++;
 $token=null;foreach(glob($config->privateDirectory('MAIL_SPOOL_PATH').'/*.json')as$f){$mail=json_decode(file_get_contents($f),true);if($mail['to']==='concurrency-'.$run.'@example.invalid'){parse_str((parse_url($mail['body'],PHP_URL_FRAGMENT)?:parse_url($mail['body'],PHP_URL_QUERY)),$q);$token=$q['token'];}}
 $r=concurrent(array_fill(0,4,['action'=>'accept','token'=>$token,'password'=>bin2hex(random_bytes(20))]),$root);
 if(count(array_filter($r,fn($v)=>$v==='success'))!==1 || count(array_filter($r,fn($v)=>$v==='invalid_token'))!==3)throw new RuntimeException('Concurrent activation '.implode(',',$r));$checks++;
 $contact='idempotent-'.$run.'@example.invalid';
 $r=concurrent(array_fill(0,4,['action'=>'provision','data'=>['role'=>'main_owner','name'=>'Idempotent Owner','contactEmail'=>$contact,'businessName'=>'Idempotent '.$run]]),$root);
 if(count(array_filter($r,fn($v)=>$v==='success'))!==4 || (int)$db->query('SELECT COUNT(*) FROM be_contacts WHERE email=?',[$contact])->fetchColumn()!==1)throw new RuntimeException('Concurrent invitation idempotency '.implode(',',$r));$checks++;
 echo "Passed $checks real MariaDB concurrency groups (16 independent PHP workers).\n";
}catch(Throwable $e){fwrite(STDERR,'Concurrency tests failed: '.($e instanceof PDOException?'database operation':$e->getMessage())."\n");exit(1);}
