<?php
declare(strict_types=1);
require dirname(__DIR__).'/bootstrap.php';
use Blitz\Config\Config;
use Blitz\Http\{ApiError,Application,Request};
use Blitz\Security\{Policy,Session};
use Blitz\Services\{Khalti,WhatsApp,Mail};
use Blitz\Database\Migrator;
$count=0;
function check(bool $condition,string $label): void { global $count; if (!$condition) throw new RuntimeException('Failed: '.$label); $count++; }
function rejects(callable $f,int $status,string $label): void { try { $f(); } catch (ApiError $e) { check($e->status===$status,$label); return; } throw new RuntimeException('Expected rejection: '.$label); }
$private=sys_get_temp_dir().'/blitz-unit-'.bin2hex(random_bytes(8)); mkdir($private,0700);
$values=['APP_ENV'=>'test','APP_URL'=>'http://127.0.0.1:8081','APP_TIMEZONE'=>'UTC','DB_HOST'=>'invalid.test','DB_PORT'=>'3306','DB_USERNAME'=>'isolated-test-placeholder','DB_PASSWORD'=>'isolated-test-placeholder','SESSION_PATH'=>$private,'MAIL_TRANSPORT'=>'spool','MAIL_SPOOL_PATH'=>$private];
try {
    rejects(fn()=>(new Config([]))->validate(),503,'missing config');
    rejects(fn()=>(new Config($values+['unused'=>'x']))->require('missing'),503,'required secret absent');
    $bad=$values; $bad['APP_ENV']='production'; rejects(fn()=>(new Config($bad))->validate(),503,'production https');
    $bad=$values; $bad['APP_TIMEZONE']='unknown'; rejects(fn()=>(new Config($bad))->validate(),503,'timezone');
    (new Config($values))->validate(); check(true,'valid explicit test config');
    check((new Config($values))->get('DB_NAME','blitz-auth')==='blitz-auth','confirmed database default');
    rejects(fn()=>Request::password(['password'=>'short']),422,'weak password');
    rejects(fn()=>Request::password(['password'=>str_repeat('x',73)]),422,'bcrypt truncation prevented');
    check(Request::password(['password'=>'a-long-test-password'])==='a-long-test-password','valid password');
    rejects(fn()=>Request::email(['email'=>'invalid']),422,'email validation');
    check(Request::email(['email'=>'TEST@example.invalid'])==='test@example.invalid','email normalize');
    rejects(fn()=>Request::integer(['value'=>-1],'value',0,10),422,'negative amount');
    rejects(fn()=>Request::integer(['value'=>1.5],'value',0,10),422,'currency integer');
    rejects(fn()=>Request::choice(['role'=>'owner'],'role',['member','viewer']),422,'role allowlist');
    foreach (['member','viewer','admin'] as $role) rejects(fn()=>Policy::invitationRole($role,'member'),403,'invite denial '.$role);
    rejects(fn()=>Policy::invitationRole('manager','manager'),403,'manager escalation');
    rejects(fn()=>Policy::invitationRole('owner','owner'),403,'second owner escalation');
    rejects(fn()=>Policy::invitationRole('owner','platform-admin'),403,'staff escalation');
    Policy::invitationRole('owner','manager'); check(true,'owner manager invite');
    check(Policy::effectiveRole(['id'=>'1','role'=>'member'],['owner_membership_id'=>'1'])==='owner','owner pointer');
    check(Policy::effectiveRole(['id'=>'2','role'=>'viewer'],['owner_membership_id'=>'1'])==='viewer','product role independent');
    foreach (['pending','revoked','expired','suspended'] as $status) check(!Policy::active(['status'=>$status,'expires_at'=>'2099-01-01 00:00:00']),'inactive grant '.$status);
    check(!Policy::active(['status'=>'active','expires_at'=>'2000-01-01 00:00:00']),'grant expiry');
    check(Policy::active(['status'=>'active','expires_at'=>'2099-01-01 00:00:00']),'active grant');
    rejects(fn()=>Policy::token(['kind'=>'reset','consumed_at'=>null,'expires_at'=>'2000-01-01'],'reset'),400,'expired reset');
    rejects(fn()=>Policy::token(['kind'=>'reset','consumed_at'=>'2026-01-01','expires_at'=>'2099-01-01'],'reset'),400,'used reset');
    rejects(fn()=>Policy::token(['kind'=>'verify','consumed_at'=>null,'expires_at'=>'2099-01-01'],'reset'),400,'token purpose');
    $order=['amount_minor'=>'1000','currency'=>'NPR']; $result=['pidx'=>'ref','status'=>'Completed','total_amount'=>1000,'transaction_id'=>'transaction'];
    check(Khalti::verified($result,$order,'ref'),'authoritative result');
    foreach (['status'=>'Pending','pidx'=>'wrong','total_amount'=>999,'transaction_id'=>''] as $key=>$v) { $tampered=$result; $tampered[$key]=$v; check(!Khalti::verified($tampered,$order,'ref'),'payment mismatch '.$key); }
    check(!Khalti::verified($result,['amount_minor'=>'1000','currency'=>'USD'],'ref'),'payment currency');
    $signature='sha256='.hash_hmac('sha256','payload','unit-secret'); check(WhatsApp::verifySignature('payload',$signature,'unit-secret'),'webhook signature'); check(!WhatsApp::verifySignature('tampered',$signature,'unit-secret'),'webhook spoof'); check(!WhatsApp::verifySignature('payload',$signature,''),'webhook missing config');
    $router=new Application();
    foreach ([['/api/v1/auth/login','POST','login'],['/api/v1/auth/session','GET','session'],['/api/v1/products/task-manager/businesses/1/tasks/2','PATCH','updateTask'],['/api/v1/products/whatsapp-ai-chatbot/businesses/2/dashboard','GET','chatbot'],['/api/v1/admin','GET','admin'],['/api/v1/products/task-manager/businesses/1/tasks/2/dependencies','POST','dependency']] as [$path,$method,$action]) check($router->route($path,$method)['action']===$action,'route '.$action);
    rejects(fn()=>$router->route('/api/v1/unknown','GET'),404,'unknown api'); rejects(fn()=>$router->route('/api/v1/auth/login','GET'),405,'method mismatch'); rejects(fn()=>$router->route('/api/v1/products/task-manager/businesses/1/projects/2/comments','POST'),404,'invalid subroute');
    $_SERVER['HTTP_ORIGIN']='http://127.0.0.1:8081'; $session=new Session(new Config($values)); $csrf=$session->csrf(); check(strlen($csrf)===64,'csrf random');
    $_SERVER['HTTP_X_CSRF_TOKEN']='wrong'; rejects(fn()=>$session->verifyCsrf(),403,'csrf reject');
    $_SERVER['HTTP_X_CSRF_TOKEN']=$csrf; $session->verifyCsrf(); check(true,'csrf valid');
    $_SERVER['HTTP_ORIGIN']='https://evil.invalid'; rejects(fn()=>$session->verifyCsrf(),403,'origin rejection');
    $id=session_id(); $session->login(['id'=>'isolated-unit-user','session_version'=>1]); check(session_id()!==$id,'login session rotation'); $session->logout(); check(!isset($_SESSION['user_id']),'logout principal'); check($session->csrf()!==$csrf,'logout csrf rotation'); session_write_close();
    (new Mail(new Config($values)))->send('test@example.invalid','Test only','Unit test message'); check(count(glob($private.'/*.json'))===1,'private development spool');
    $bad=$values; $bad['APP_ENV']='production'; rejects(fn()=>(new Mail(new Config($bad)))->send('test@example.invalid','Test','No delivery'),503,'production spool disabled');
    foreach (Migrator::files() as $file) { $sql=file_get_contents($file); check(!preg_match('/\b(DROP|TRUNCATE|DELETE|ALTER)\b/i',$sql),'additive migration'); check(count(Migrator::statements($sql))>0,'migration statement plan'); }
    echo "Passed $count PHP unit/security checks. No database or provider connections attempted.\n";
} finally { foreach (glob($private.'/*') as $file) unlink($file); rmdir($private); }
