<?php
declare(strict_types=1);
// Local XAMPP bootstrap. No existing development schema writes; explicit schema allowlist.
if(PHP_SAPI!=='cli' || PHP_OS_FAMILY!=='Windows' || !in_array('--create-isolated', $argv,true))exit(2);
require dirname(__DIR__).'/bootstrap.php';
use Blitz\Config\Config;
use Blitz\Database\{Database,Migrator};
$root=getenv('LOCALAPPDATA').'/BlitzElements/foundation';
try {
    putenv('BLITZ_LOCAL_RUNTIME=1');
    $runtime=getenv('LOCALAPPDATA').'/BlitzElements/local-runtime/runtime.php';
    $config=new Config(require $runtime);
    if(!$config->localXamppRuntime())throw new RuntimeException('Local configuration boundary invalid.');
    $admin=(new Database($config))->pdo(); // verifies DATABASE/account/version/XAMPP paths before any DDL
    putenv('BLITZ_LOCAL_RUNTIME'); putenv('BLITZ_FOUNDATION_LOCAL=1');
    if(!is_dir($root))mkdir($root,0700,true);
    foreach(['test','dev','legacy'] as $kind){
        $name='blitz_foundation_'.$kind;$path=$root.'/'.$kind.'.php';
        if(is_file($path)){
            $v=require $path;
            if($v['DB_NAME']!==$name || $v['DB_HOST']!=='127.0.0.1' || $v['APP_ENV']!==($kind==='dev'?'development':'test'))throw new RuntimeException('Existing config boundary mismatch.');
            $db=new Database(new Config($v));$db->pdo();echo "Verified existing isolated $name; no setup or migration performed.\n";continue;
        }
        $q=$admin->prepare('SELECT SCHEMA_NAME FROM information_schema.SCHEMATA WHERE SCHEMA_NAME=?');$q->execute([$name]);
        if($q->fetch()) {
            $q=$admin->prepare('SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA=?');$q->execute([$name]);
            if($name!=='blitz_foundation_test' || (int)$q->fetchColumn()!==0)throw new RuntimeException('Existing unrelated schema; stop and inspect.');
            // This empty test schema was created by the failed least-privilege bootstrap in this session.
        }else $admin->exec('CREATE DATABASE `'.$name.'` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci');
        $user='root'; $password='';
        $private=$root.'/'.$kind;
        foreach(['','/sessions','/mail','/uploads','/logs']as$suffix)if(!is_dir($private.$suffix))mkdir($private.$suffix,0700,true);
        $v=['FOUNDATION_LOCAL_XAMPP'=>'1','APP_ENV'=>$kind==='dev'?'development':'test','APP_URL'=>'http://localhost:3001','APP_TIMEZONE'=>'UTC','DB_HOST'=>'127.0.0.1','DB_PORT'=>'3306','DB_NAME'=>$name,'DB_USERNAME'=>$user,'DB_PASSWORD'=>$password,'SESSION_PATH'=>$private.'/sessions','MAIL_TRANSPORT'=>'spool','MAIL_SPOOL_PATH'=>$private.'/mail','MAIL_FROM'=>'local@example.invalid','UPLOAD_PATH'=>$private.'/uploads','LOG_PATH'=>$private.'/logs','MFA_ENCRYPTION_KEY'=>base64_encode(random_bytes(SODIUM_CRYPTO_SECRETBOX_KEYBYTES)),'FOUNDATION_ISOLATED'=>true,'ALLOW_FIXTURE_WRITES'=>$kind!=='dev'];
        file_put_contents($path,"<?php\nreturn ".var_export($v,true).";\n",LOCK_EX);chmod($path,0600);
        $db=new Database(new Config($v));
        if($kind!=='legacy')(new Migrator($db))->apply();
        echo "Created isolated $name using explicitly constrained local XAMPP exception.\n";
    }
}catch(Throwable $e){fwrite(STDERR,'Isolated setup stopped: '.get_class($e).'. Inspect configuration privately; no fallback.\n');exit(1);}
