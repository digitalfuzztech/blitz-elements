<?php
declare(strict_types=1);
require __DIR__.'/foundation-isolated.php';
use Blitz\Database\Migrator;
try{
 [$c,$db]=foundationDatabase('legacy',$argv);$m=new Migrator($db);$files=Migrator::files();
 $tables=array_column($m->inventory(),'TABLE_NAME');
 if(!in_array('be_contacts',$tables,true)){
  ob_start();$m->apply(array_slice($files,0,3));ob_end_clean();
  $db->transaction(function()use($db){
   $db->query("INSERT INTO be_users(email,name,password_hash,status,email_verified_at) VALUES ('legacy-preserve@example.invalid','Legacy preserved',?,'active',UTC_TIMESTAMP())",[password_hash(bin2hex(random_bytes(20)),PASSWORD_BCRYPT)]);$user=$db->id();
   $db->query('INSERT INTO be_platform_administrators(user_id) VALUES (?)',[$user]);
   $db->query("INSERT INTO be_businesses(name,business_type,currency,staff_count,timezone) VALUES ('Legacy preserved business','Example','NPR',1,'UTC')");$business=$db->id();
   $db->query("INSERT INTO be_product_memberships(user_id,business_id,product_code,role) VALUES (?,?,'task-manager','member')",[$user,$business]);$member=$db->id();
   $db->query("INSERT INTO be_business_products(business_id,product_code,owner_membership_id) VALUES (?,'task-manager',?)",[$business,$member]);
   $db->query("INSERT INTO be_audit_events(actor_id,event,business_id) VALUES (?,'legacy_preserved',?)",[$user,$business]);
  });
  $snapshot=[];foreach(['be_users','be_businesses','be_product_memberships','be_business_products','be_platform_administrators','be_audit_events']as$t)$snapshot[$t]=$db->all('SELECT * FROM '.$t);
  file_put_contents(getenv('LOCALAPPDATA').'/BlitzElements/foundation/legacy-snapshot.json',json_encode($snapshot),LOCK_EX);
 }
 $snapshot=json_decode(file_get_contents(getenv('LOCALAPPDATA').'/BlitzElements/foundation/legacy-snapshot.json'),true);
 ob_start();$m->apply();$m->apply();ob_end_clean();
 $checks=0;foreach($snapshot as$t=>$rows){if($rows!==$db->all('SELECT * FROM '.$t))throw new RuntimeException('Legacy rows changed');$checks++;}
 if((int)$db->query('SELECT COUNT(*) FROM be_platform_roles')->fetchColumn()!==0 || (int)$db->query('SELECT COUNT(*) FROM be_memberships')->fetchColumn()!==0 || (int)$db->query('SELECT COUNT(*) FROM be_login_identifiers')->fetchColumn()!==0)throw new RuntimeException('Unexpected authority granted');$checks+=3;
 if((int)$db->query('SELECT COUNT(*) FROM be_identity_review')->fetchColumn()!==count($snapshot['be_users']))throw new RuntimeException('Missing review');$checks++;
 if((int)$db->query('SELECT COUNT(*) FROM be_contacts')->fetchColumn()!==count($snapshot['be_users']))throw new RuntimeException('Missing contact');$checks++;
 foreach($files as$f){$row=$db->one('SELECT checksum,completed_at FROM be_schema_migrations WHERE version=?',[basename($f)]);if(!$row['completed_at']||!hash_equals($row['checksum'],hash_file('sha256',$f)))throw new RuntimeException('Checksum mismatch');$checks++;}
 echo "Passed $checks real MariaDB legacy preservation/migration checks. No automatic role or ownership grants.\n";
}catch(Throwable $e){fwrite(STDERR,'Legacy migration test failed: '.get_class($e)."\n");exit(1);}
