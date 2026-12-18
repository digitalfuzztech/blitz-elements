<?php
declare(strict_types=1);
if(PHP_SAPI!=='cli' || PHP_OS_FAMILY!=='Windows' || !in_array('--initialize-owner-db',$argv,true))exit(2);
require dirname(__DIR__).'/bootstrap.php';
use Blitz\Config\Config;
use Blitz\Database\{Database,Migrator};
try {
    $root=getenv('LOCALAPPDATA').'/BlitzElements/foundation'; $path=$root.'/owner.php';
    putenv('BLITZ_FOUNDATION_LOCAL=1');
    if(is_file($path)) {
        $v=require $path;
        if($v['DB_NAME']!=='blitz-new-dev-testing' || $v['APP_ENV']!=='development')throw new RuntimeException('Owner boundary mismatch.');
    }else{
        $base=require $root.'/dev.php'; $admin=(new Database(new Config($base)))->pdo();
        $q=$admin->prepare('SELECT SCHEMA_NAME FROM information_schema.SCHEMATA WHERE SCHEMA_NAME=?');$q->execute(['blitz-new-dev-testing']);
        if($q->fetch()) {
            $q=$admin->prepare('SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA=?');$q->execute(['blitz-new-dev-testing']);
            if((int)$q->fetchColumn()!==0)throw new RuntimeException('Nonempty existing database requires explicit review.');
        }else $admin->exec('CREATE DATABASE `blitz-new-dev-testing` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci');
        $private=$root.'/owner';foreach(['','/sessions','/mail','/uploads','/logs']as$suffix)if(!is_dir($private.$suffix))mkdir($private.$suffix,0700,true);
        $v=$base;$v['DB_NAME']='blitz-new-dev-testing';$v['APP_ENV']='development';$v['FOUNDATION_ISOLATED']=false;$v['ALLOW_FIXTURE_WRITES']=false;
        foreach(['SESSION_PATH'=>'sessions','MAIL_SPOOL_PATH'=>'mail','UPLOAD_PATH'=>'uploads','LOG_PATH'=>'logs']as$key=>$dir)$v[$key]=$private.'/'.$dir;
        $v['MFA_ENCRYPTION_KEY']=base64_encode(random_bytes(32));
        file_put_contents($path,"<?php\nreturn ".var_export($v,true).";\n",LOCK_EX);chmod($path,0600);
    }
    $c=new Config($v);$c->validate();$db=new Database($c);(new Migrator($db))->apply();
    echo "Owner database blitz-new-dev-testing configured. No existing databases migrated. No seeding performed.\n";
}catch(Throwable $e){fwrite(STDERR,'Owner setup stopped: '.get_class($e).". No fallback.\n");exit(1);}
