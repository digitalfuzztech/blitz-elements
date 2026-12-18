<?php
declare(strict_types=1);
require __DIR__.'/phase2-isolated.php';
try{[$c,$db]=phase2Database();$job=json_decode(stream_get_contents(STDIN),true,512,JSON_THROW_ON_ERROR);$r=$db->one('SELECT * FROM be_trusted_devices WHERE id=?',[$job['id']]);$u=$db->one('SELECT * FROM be_users WHERE id=?',[$r['user_id']]);$l=$db->one('SELECT * FROM be_login_identifiers WHERE id=?',[$r['identifier_id']]);$_COOKIE[(new Blitz\Services\TrustedDevices($db,$c))->cookieName((string)$l['id'])]=$r['id'].'.'.$job['secret'];echo (new Blitz\Services\TrustedDevices($db,$c))->consume($u,$l,['platform'=>$r['platform_role'],'membership'=>null])?'1':'0';}catch(Throwable){echo 'E';exit(1);}
