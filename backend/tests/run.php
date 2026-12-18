<?php
declare(strict_types=1);
require dirname(__DIR__).'/bootstrap.php';
require __DIR__.'/isolated.php';
require __DIR__.'/local-xampp.php';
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
    if (PHP_OS_FAMILY==='Windows') {
        $priorRuntime=getenv('BLITZ_LOCAL_RUNTIME'); putenv('BLITZ_LOCAL_RUNTIME=1');
        try {
            $runtime=$values; $runtime['LOCAL_XAMPP_RUNTIME']='1'; $runtime['APP_ENV']='development'; $runtime['APP_URL']='http://localhost:3000';
            $runtime['DB_HOST']='127.0.0.1'; $runtime['DB_NAME']='blitz_dev_test'; $runtime['DB_USERNAME']='root'; $runtime['DB_PASSWORD']='';
            (new Config($runtime))->validate(); check((new Config($runtime))->localXamppRuntime(),'explicit runtime exception validates without DB');
            foreach (['APP_ENV'=>'production','APP_URL'=>'https://production.invalid','DB_HOST'=>'localhost','DB_PORT'=>'3307','DB_NAME'=>'blitz-auth','LOCAL_XAMPP_RUNTIME'=>'0'] as $key=>$value) {
                $invalid=$runtime; $invalid[$key]=$value;
                rejects(fn()=>(new Config($invalid))->validate(),503,'runtime rejects boundary change '.$key);
            }
            putenv('BLITZ_LOCAL_RUNTIME'); rejects(fn()=>(new Config($runtime))->validate(),503,'runtime requires process opt-in');
        } finally { $priorRuntime===false ? putenv('BLITZ_LOCAL_RUNTIME') : putenv('BLITZ_LOCAL_RUNTIME='.$priorRuntime); }
    }
    if (PHP_OS_FAMILY==='Windows') {
        $priorFoundation=getenv('BLITZ_FOUNDATION_LOCAL');putenv('BLITZ_FOUNDATION_LOCAL=1');
        try {
            $foundation=$values; $foundation['FOUNDATION_LOCAL_XAMPP']='1';$foundation['APP_ENV']='test';$foundation['APP_URL']='http://localhost:3001';$foundation['DB_HOST']='127.0.0.1';$foundation['DB_NAME']='blitz_foundation_test';$foundation['DB_USERNAME']='root';$foundation['DB_PASSWORD']='';
            (new Config($foundation))->validate(); check(true,'explicit foundation exception');
            foreach(['APP_ENV'=>'production','DB_NAME'=>'blitz_dev_test','DB_HOST'=>'localhost','DB_PORT'=>'3307','FOUNDATION_LOCAL_XAMPP'=>'0'] as$key=>$value){$bad=$foundation;$bad[$key]=$value;rejects(fn()=>(new Config($bad))->validate(),503,'foundation boundary '.$key);}
            putenv('BLITZ_FOUNDATION_LOCAL'); rejects(fn()=>(new Config($foundation))->validate(),503,'foundation process opt-in required');
        }finally{$priorFoundation===false?putenv('BLITZ_FOUNDATION_LOCAL'):putenv('BLITZ_FOUNDATION_LOCAL='.$priorFoundation);}
    }
    foreach (['DROP DATABASE blitz_dev_test','UPDATE mysql.user SET x=1','SELECT * FROM another.be_users','USE mysql','SET GLOBAL read_only=0','REPAIR TABLE mysql.db'] as $sql) {
        try { LocalTestPDO::guard($sql); throw new LogicException('Unsafe SQL accepted'); }
        catch (RuntimeException) { check(true,'local SQL firewall denies unsafe/cross-schema SQL'); }
    }
    $safeTest=$values+['TEST_DATABASE_ONLY'=>true,'TEST_DB_ACCOUNT'=>'blitz_test_runner@localhost','TEST_SERVER_HOSTNAME'=>'isolated-unit-host','UPLOAD_PATH'=>$private];
    $safeTest['DB_HOST']='127.0.0.1'; $safeTest['DB_NAME']='blitz_elements_test'; $safeTest['DB_USERNAME']='blitz_test_runner';
    isolatedValues($safeTest); check(true,'valid isolated configuration without database connection');
    $ownerApprovedTest=$safeTest; $ownerApprovedTest['DB_NAME']='blitztesting'; $ownerApprovedTest['DB_USERNAME']='blitz_test';
    isolatedValues($ownerApprovedTest); check(true,'owner-approved XAMPP target accepted without database connection');
    if (PHP_OS_FAMILY==='Windows') {
        $priorLocal=getenv('BLITZ_LOCAL_XAMPP_TEST'); putenv('BLITZ_LOCAL_XAMPP_TEST=1');
        try {
            $local=$safeTest; $local['LOCAL_XAMPP_TEST']=true; $local['DB_NAME']='blitz_dev_test'; $local['DB_USERNAME']='root'; $local['DB_PASSWORD']='';
            isolatedValues($local); check(true,'exact local root exception validates without connection');
            foreach (['DB_HOST'=>'localhost','DB_PORT'=>'3307','DB_NAME'=>'blitz-auth','DB_USERNAME'=>'other','DB_PASSWORD'=>'unexpected','APP_ENV'=>'production','TEST_DATABASE_ONLY'=>false] as $key=>$value) {
                $badLocal=$local; $badLocal[$key]=$value;
                try { isolatedValues($badLocal); throw new LogicException('Unsafe root exception accepted'); }
                catch (RuntimeException) { check(true,'root exception rejects changed boundary '.$key); }
            }
            putenv('BLITZ_LOCAL_XAMPP_TEST');
            try { isolatedValues($local); throw new LogicException('Implicit local opt-in accepted'); }
            catch (RuntimeException) { check(true,'local root exception requires explicit opt-in'); }
        } finally { $priorLocal===false ? putenv('BLITZ_LOCAL_XAMPP_TEST') : putenv('BLITZ_LOCAL_XAMPP_TEST='.$priorLocal); }
    }
    foreach (['APP_ENV'=>'production','DB_HOST'=>'remote.example','DB_NAME'=>'customer_live','DB_USERNAME'=>'root','TEST_DATABASE_ONLY'=>false,'MAIL_TRANSPORT'=>'smtp','PAYMENT_PROVIDER'=>'khalti','TEST_DB_ACCOUNT'=>''] as $key=>$value) {
        $unsafe=$safeTest; $unsafe[$key]=$value;
        try { isolatedValues($unsafe); throw new LogicException('Unsafe test target accepted'); }
        catch (RuntimeException $e) { check(!($e instanceof LogicException),'unsafe integration target rejected'); }
    }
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
    foreach (['/api/v1/products/task-manager/businesses/1/tasks','/api/v1/products/whatsapp-ai-chatbot/businesses/1/dashboard','/api/v1/orders','/api/v1/orders/1/reconcile','/api/v1/webhooks/whatsapp','/api/v1/businesses','/api/v1/invitations/accept'] as $path) {
        rejects(fn()=>\Blitz\Security\FoundationBoundary::enforce($path),503,'foundation release denies '.$path);
    }
    rejects(fn()=>\Blitz\Security\FoundationBoundary::enforce('/api/v1/auth/register'),403,'public registration closed');
    \Blitz\Security\FoundationBoundary::enforce('/api/v1/auth/login');
    check(true,'central login remains reachable');
    $router=new Application();
    check(count(\Blitz\Services\ProductCatalog::ids())===4,'four canonical product IDs');
    check(count(array_merge(...array_values(\Blitz\Services\ProductCatalog::contract()['features'])))===29,'feature contract count');
    check($router->route('/api/v1/businesses/1/features/whatsapp.access','GET')['action']==='featureEligibility','feature eligibility route');
    check($router->route('/api/v1/catalog/all-in-one','GET')['action']==='productAvailability','registered bundle availability route');
    rejects(fn()=>$router->route('/api/v1/catalog/unknown','GET'),404,'unknown product route');
    foreach ([['/api/v1/auth/login','POST','login'],['/api/v1/auth/session','GET','session'],['/api/v1/products/task-manager/businesses/1/tasks/2','PATCH','updateTask'],['/api/v1/products/whatsapp-ai-chatbot/businesses/2/dashboard','GET','chatbot'],['/api/v1/admin','GET','admin'],['/api/v1/products/task-manager/businesses/1/tasks/2/dependencies','POST','dependency']] as [$path,$method,$action]) check($router->route($path,$method)['action']===$action,'route '.$action);
    rejects(fn()=>$router->route('/api/v1/unknown','GET'),404,'unknown api'); rejects(fn()=>$router->route('/api/v1/auth/login','GET'),405,'method mismatch'); rejects(fn()=>$router->route('/api/v1/products/task-manager/businesses/1/projects/2/comments','POST'),404,'invalid subroute');
    $_SERVER['HTTP_ORIGIN']='http://127.0.0.1:8081'; $session=new Session(new Config($values)); $csrf=$session->csrf(); check(strlen($csrf)===64,'csrf random');
    $_SERVER['HTTP_X_CSRF_TOKEN']='wrong'; rejects(fn()=>$session->verifyCsrf(),403,'csrf reject');
    $_SERVER['HTTP_X_CSRF_TOKEN']=$csrf; $session->verifyCsrf(); check(true,'csrf valid');
    $_SERVER['HTTP_ORIGIN']='https://evil.invalid'; rejects(fn()=>$session->verifyCsrf(),403,'origin rejection');
    $id=session_id(); $session->login(['id'=>'isolated-unit-user','session_version'=>1]); check(session_id()!==$id,'login session rotation'); $session->logout(); check(!isset($_SESSION['user_id']),'logout principal'); check($session->csrf()!==$csrf,'logout csrf rotation'); session_write_close();
    (new Mail(new Config($values)))->send('test@example.invalid','Test only','Unit test message'); check(count(glob($private.'/*.json'))===1,'private development spool');
    $bad=$values; $bad['APP_ENV']='production'; rejects(fn()=>(new Mail(new Config($bad)))->send('test@example.invalid','Test','No delivery'),503,'production spool disabled');
    foreach (Migrator::files() as $file) { $sql=file_get_contents($file); foreach(Migrator::statements($sql)as$statement)check(Migrator::safeStatement($statement),'additive migration or reviewed observation trigger'); check(count(Migrator::statements($sql))>0,'migration statement plan'); }
    foreach(['DROP TABLE be_users','TRUNCATE TABLE be_users','DELETE FROM be_users',"CREATE TRIGGER be_trust_unsafe AFTER DELETE ON be_platform_roles FOR EACH ROW UPDATE be_trusted_devices SET display_name='DELETE'",'CREATE TRIGGER be_trust_unsafe AFTER DELETE ON be_platform_roles FOR EACH ROW DELETE FROM be_users']as$unsafe)check(!Migrator::safeStatement($unsafe),'destructive migration rejected');
    echo "Passed $count PHP unit/security checks. No database or provider connections attempted.\n";
} finally { foreach (glob($private.'/*') as $file) unlink($file); rmdir($private); }
