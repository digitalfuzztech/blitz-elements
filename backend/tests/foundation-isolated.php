<?php
declare(strict_types=1);
require_once dirname(__DIR__).'/bootstrap.php';
use Blitz\Config\Config;
use Blitz\Database\Database;
function foundationDatabase(string $kind,array $args): array {
    if(getenv('BLITZ_PHASE2_REGRESSION')==='1'){if(!in_array($kind,['test','dev'],true))throw new RuntimeException('Legacy schema must not be migrated by Phase 2 regressions.');require_once __DIR__.'/phase2-isolated.php';return phase2Database($args);}
    if(!in_array($kind,['test','legacy','dev'],true) || !in_array('--isolated-data-approved',$args,true))throw new RuntimeException('Explicit isolated fixture opt-in required.');
    $path=getenv('LOCALAPPDATA').'/BlitzElements/foundation/'.$kind.'.php';
    if(!is_file($path))throw new RuntimeException('Foundation private config absent.');
    $v=require $path;
    if(($v['FOUNDATION_ISOLATED']??false)!==true || $v['DB_HOST']!=='127.0.0.1' || $v['DB_PORT']!=='3306' || $v['DB_NAME']!=='blitz_foundation_'.$kind || $v['APP_ENV']!==($kind==='dev'?'development':'test') || $v['MAIL_TRANSPORT']!=='spool' || ($kind!=='dev' && ($v['ALLOW_FIXTURE_WRITES']??false)!==true))throw new RuntimeException('Isolation validation failed; no fallback.');
    putenv('BLITZ_FOUNDATION_LOCAL=1');$c=new Config($v);$c->validate();
    if(!$c->foundationLocal())throw new RuntimeException('Local boundary invalid.');
    $db=new Database($c);$db->pdo();
    foreach(['SESSION_PATH','MAIL_SPOOL_PATH','UPLOAD_PATH'] as $key)$c->privateDirectory($key);
    return [$c,$db];
}
