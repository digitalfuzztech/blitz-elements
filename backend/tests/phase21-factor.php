<?php
declare(strict_types=1);
require __DIR__.'/phase2-isolated.php';
try{[$c,$db]=phase2Database();$role=$argv[2]??'';if(!in_array($role,['internal_admin','products_admin'],true))exit(2);$users=json_decode(file_get_contents(getenv('LOCALAPPDATA').'/BlitzElements/foundation/phase21-browser-accounts.json'),true);$u=$users[$role];$m=$db->one('SELECT * FROM be_mfa WHERE user_id=?',[$u['userId']]);$step=intdiv(time(),30);if($step<=(int)$m['last_step'])sleep(max(1,((int)$m['last_step']+1)*30-time()));echo OTPHP\TOTP::createFromSecret((new Blitz\Security\SecretVault($c))->open($m['secret_cipher']))->now();}catch(Throwable){exit(1);}
