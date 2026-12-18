<?php
declare(strict_types=1);
if(PHP_SAPI!=='cli')exit(2);
require dirname(__DIR__).'/bootstrap.php';
use Blitz\Config\Config;
use Blitz\Database\Database;
use Blitz\Services\IdentityProvisioning;
$o=getopt('',['allow-write','request-id:','role:','name:','contact-email:','business-id:','business-name:','phone:','revoke:','resend:']);
if(!array_key_exists('allow-write',$o)){fwrite(STDERR,"Explicit --allow-write is required. All accounts are invitation-pending; no password can be supplied.\n");exit(2);}
try{
 $c=Config::load();$c->validate();$db=new Database($c);$p=new IdentityProvisioning($db,$c);
 if(isset($o['resend'])){$p->resend($o['resend']);echo "Invitation replaced and delivered. Previous link is invalid.\n";exit;}
 if(isset($o['revoke'])){$p->revoke($o['revoke']);echo "Invitation revoked.\n";exit;}
 $data=['role'=>$o['role']??'','name'=>$o['name']??'','contactEmail'=>$o['contact-email']??''];
 foreach(['request-id'=>'requestId','business-id'=>'businessId','business-name'=>'businessName','phone'=>'phone']as$arg=>$field)if(isset($o[$arg]))$data[$field]=$o[$arg];
 $result=$p->invite($data);
 echo json_encode($result,JSON_PRETTY_PRINT|JSON_UNESCAPED_SLASHES)."\n"; echo ($result['reused']??false)?"Existing invitation retained; use --resend for a replacement link.\n":"Invitation delivered to the configured real-contact transport. No password or token is printed.\n";
}catch(Throwable $e){fwrite(STDERR,'Provisioning failed: '.get_class($e).'. Inspect private configuration/transport. Pending records may need reviewed revocation; do not overwrite existing accounts.' ."\n");exit(1);}
