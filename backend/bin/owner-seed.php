<?php
declare(strict_types=1);
if(PHP_SAPI!=='cli' || !in_array('--seed-local-admins',$argv,true))exit(2);
require dirname(__DIR__).'/bootstrap.php';
use Blitz\Config\Config;
use Blitz\Database\Database;
use Blitz\Services\{CentralAuth,Identifiers};
try {
    putenv('BLITZ_FOUNDATION_LOCAL=1');$c=new Config(require getenv('LOCALAPPDATA').'/BlitzElements/foundation/owner.php');
    if(!$c->foundationLocal() || $c->get('DB_NAME')!=='blitz-new-dev-testing')throw new RuntimeException('Local seed boundary invalid.');
    $input=json_decode(stream_get_contents(STDIN),true,512,JSON_THROW_ON_ERROR);$db=new Database($c);
    foreach(['internal_admin'=>'admin@blitzelement.com','products_admin'=>'products@blitzelement.com']as$role=>$email){
        $db->transaction(function()use($db,$input,$role,$email){
            $u=$db->one('SELECT id FROM be_users WHERE email=? FOR UPDATE',[$email]);
            if($u){if(!$db->one('SELECT user_id FROM be_platform_roles WHERE user_id=? AND role=?',[$u['id'],$role]))throw new RuntimeException('Existing identity mismatch; not promoted.');return;}
            $password=$input[$role]??null;if(!is_string($password)||strlen($password)<8)throw new RuntimeException('Private initial credential required.');
            $db->query("INSERT INTO be_users(email,name,password_hash,status) VALUES (?,?,?,'active')",[$email,$role==='internal_admin'?'Blitz Internal Administrator':'Blitz Products Administrator',CentralAuth::hash($password)]);$id=$db->id();
            $db->query('INSERT INTO be_contacts(user_id,email) VALUES (?,?)',[$id,$email]);
            $db->query("INSERT INTO be_contact_assurance(user_id,basis) VALUES (?,'local_operator')",[$id]);
            $db->query('INSERT INTO be_platform_roles(user_id,role) VALUES (?,?)',[$id,$role]);
            (new Identifiers($db))->reserve($id,'email',$email);
            $db->query("INSERT INTO be_security_events(id,user_id,event,result,correlation_id) VALUES (?,?,'local_admin_provisioned','success',?)",[bin2hex(random_bytes(16)),$id,bin2hex(random_bytes(12))]);
        });
    }
    file_put_contents(getenv('LOCALAPPDATA').'/BlitzElements/foundation/owner/provisioning.audit.jsonl',json_encode(['id'=>bin2hex(random_bytes(16)),'at'=>gmdate('c'),'actor'=>(getenv('USERDOMAIN')?:'local').'\\'.(getenv('USERNAME')?:'operator'),'authority'=>'explicit_local_operator','action'=>'idempotent_admin_provisioning_check','targets'=>['internal_admin','products_admin']])."\n",FILE_APPEND|LOCK_EX);
    echo "Local administrators provisioned idempotently. Mailbox ownership is unverified; MFA remains mandatory. Existing credentials/settings unchanged.\n";
}catch(Throwable $e){fwrite(STDERR,'Local seed stopped: '.get_class($e).". No fallback or password reset.\n");exit(1);}
