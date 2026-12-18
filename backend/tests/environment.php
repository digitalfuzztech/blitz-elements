<?php
declare(strict_types=1);
require dirname(__DIR__).'/bootstrap.php';
use Blitz\Config\Config;use Blitz\Http\ApiError;
$root=getenv('LOCALAPPDATA').'/BlitzElements/foundation';$temp=$root.'/env-fixture-'.bin2hex(random_bytes(8)).'.env';$n=0;
function envcheck(bool$v):void{global$n;if(!$v)throw new RuntimeException('Environment verification failed');$n++;}
function envdeny(callable$f):void{try{$f();}catch(ApiError$e){envcheck($e->status===503);return;}throw new RuntimeException('Missing environment denial');}
try{putenv('BLITZ_FOUNDATION_LOCAL=1');putenv('BLITZ_CONFIG_FILE='.$root.'/phase2-test.php');putenv('BLITZ_MAIL_CONFIG_FILE');putenv('BLITZ_ENV_FILE='.$temp);file_put_contents($temp,"APP_URL=http://localhost:3099\nMAIL_TRANSPORT=spool\nMAIL_HOST=smtp.hostinger.com\nMAIL_USERNAME=products@blitzelement.com\nMAIL_FROM=registration@blitzelement.com\nMAIL_REPLY_TO=products@blitzelement.com\nMAIL_QUEUE_ENABLED=true\nMAIL_TIMEOUT=30\nMAIL_RETRY_DELAY_SECONDS=60\nTRUST_ADMIN_DAYS=3\n");$c=Config::load();$c->validate();foreach(['APP_URL'=>'http://localhost:3099','DB_NAME'=>'blitz_foundation_phase2_test','MAIL_TRANSPORT'=>'spool','MAIL_USERNAME'=>'products@blitzelement.com','MAIL_FROM'=>'registration@blitzelement.com','MAIL_REPLY_TO'=>'products@blitzelement.com','MAIL_QUEUE_ENABLED'=>'1','MAIL_TIMEOUT'=>'30','MAIL_RETRY_DELAY_SECONDS'=>'60','TRUST_ADMIN_DAYS'=>'3']as$k=>$v)envcheck($c->get($k)===$v);
 envcheck((new Blitz\Services\TrustedDevices(new Blitz\Database\Database($c),$c))->days('products_admin')===3);
 putenv('MAIL_TIMEOUT=45');envcheck(Config::load()->get('MAIL_TIMEOUT')==='45');putenv('MAIL_TIMEOUT');
 file_put_contents($temp,'IGNORED_SETTING=value');envdeny(fn()=>Config::load());file_put_contents($temp,'MAIL_PASSWORD="unterminated');envdeny(fn()=>Config::load());
 file_put_contents($temp,"DB_NAME=blitz_foundation_phase2_test\n");putenv('BLITZ_CONFIG_FILE='.$root.'/owner.php');envdeny(fn()=>Config::load());
 putenv('BLITZ_CONFIG_FILE='.$root.'/phase2-test.php');file_put_contents($temp,"MAIL_TIMEOUT=0\n");envdeny(fn()=>Config::load()->validate());
 file_put_contents($temp,"MAIL_TRANSPORT=smtp\nMAIL_ENCRYPTION=none\n");envdeny(fn()=>Config::load()->validate());
 $_SERVER['DOCUMENT_ROOT']=$root;envdeny(fn()=>Config::load());unset($_SERVER['DOCUMENT_ROOT']);
 $v=require $root.'/phase2-test.php';$v['APP_ENV']='production';$v['APP_URL']='http://localhost';envdeny(fn()=>(new Config($v))->validate());$v['APP_URL']='https://blitzelement.com';envdeny(fn()=>(new Config($v))->validate());
 file_put_contents($temp,"DB_NAME=blitz-new-dev-testing\nAPP_ENV=development\n");putenv('BLITZ_CONFIG_FILE='.$root.'/phase2-test.php');envdeny(fn()=>Config::load());
 define('BLITZ_DEPLOYMENT_ARTIFACT',true);$dev=require $root.'/phase2-test.php';envdeny(fn()=>(new Config($dev))->validate());
 echo "Passed $n real configuration-loading, precedence, policy, isolation and insecure-production rejection checks. No SMTP or owner writes.\n";
}finally{if(is_file($temp))unlink($temp);}
