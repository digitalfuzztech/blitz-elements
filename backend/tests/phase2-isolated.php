<?php
declare(strict_types=1);
require dirname(__DIR__).'/bootstrap.php';
use Blitz\Config\Config;
use Blitz\Database\Database;
function phase2Database(?array $args=null):array {
 if(!in_array('--isolated-data-approved',$args??$_SERVER['argv']??[],true))throw new RuntimeException('Test write approval required.');
 putenv('BLITZ_FOUNDATION_LOCAL=1');$v=require getenv('LOCALAPPDATA').'/BlitzElements/foundation/phase2-test.php';
 if($v['DB_NAME']!=='blitz_foundation_phase2_test'||$v['DB_HOST']!=='127.0.0.1'||$v['APP_ENV']!=='test'||$v['MAIL_TRANSPORT']!=='spool'||!$v['FOUNDATION_ISOLATED']||!$v['ALLOW_FIXTURE_WRITES'])throw new RuntimeException('Phase 2 isolation invalid.');
 $c=new Config($v);$c->validate();$db=new Database($c);$db->pdo();return [$c,$db];
}
