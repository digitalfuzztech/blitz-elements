<?php
declare(strict_types=1);
if(PHP_SAPI!=='cli')exit(2);
require dirname(__DIR__).'/bootstrap.php';
try {
    $c=Blitz\Config\Config::load(); $c->validate();
    if(!$c->foundationLocal() || $c->get('DB_NAME')!=='blitz-new-dev-testing' || $c->get('APP_URL')!==($argv[1]??''))throw new RuntimeException('Foundation boundary mismatch.');
    $d=new Blitz\Database\Database($c); $d->pdo();
    foreach(Blitz\Database\Migrator::files()as$f){
        $r=$d->one('SELECT checksum,completed_at FROM be_schema_migrations WHERE version=?',[basename($f)]);
        if(!$r || !$r['completed_at'] || !hash_equals($r['checksum'],hash_file('sha256',$f)))throw new RuntimeException('Migration review required.');
    }
    $vault=new Blitz\Security\SecretVault($c); $probe=bin2hex(random_bytes(16));
    if($vault->open($vault->seal($probe))!==$probe)throw new RuntimeException('Vault check failed.');
    echo "Verified foundation database, migrations, origin and MFA key. No writes.\n";
}catch(Throwable $e){fwrite(STDERR,'Foundation health check failed: '.get_class($e).". Inspect private configuration. No fallback.\n");exit(1);}
