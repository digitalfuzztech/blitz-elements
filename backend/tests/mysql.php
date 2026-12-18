<?php
declare(strict_types=1);
// Opt-in integration checks only against an explicitly provisioned test schema.
require dirname(__DIR__).'/bootstrap.php';
use Blitz\Config\Config;
use Blitz\Database\Database;
use Blitz\Security\Session;
use Blitz\Services\{Identity,Platform,TaskManager,Payments};
use Blitz\Http\ApiError;
require __DIR__.'/isolated.php';
try {
    [$config,$db]=isolatedDatabase($argv);
    if (in_array('--initialize-empty', $argv, true)) {
        if ((new \Blitz\Database\Migrator($db))->inventory() !== []) throw new RuntimeException('Fresh initialization requires an empty schema.');
        ob_start(); (new \Blitz\Database\Migrator($db))->apply(); ob_end_clean();
    }
    if (!in_array('be_schema_migrations',array_column((new \Blitz\Database\Migrator($db))->inventory(),'TABLE_NAME'),true)) throw new RuntimeException('Initialize an explicitly empty test schema first.');
    // Rerun verifies checksum/ordering behavior; never resets or drops tables.
    ob_start(); (new \Blitz\Database\Migrator($db))->apply(); ob_end_clean();
    $session=new Session($config); $identity=new Identity($db,$config,$session); $platform=new Platform($db,$identity,$config); $tasks=new TaskManager($db,$platform,$identity,$config);
} catch (Throwable $e) { fwrite(STDERR,"Isolated database prerequisites failed; no production fallback.\n"); if (getenv('BLITZ_LOCAL_XAMPP_TEST')==='1') fwrite(STDERR,$e->getMessage()."\n"); exit(1); }
$count=0;
function verify(bool $ok,string $label): void { global $count; if (!$ok) throw new RuntimeException($label); $count++; }
function denied(callable $work,int $status): void { try { $work(); } catch (ApiError $e) { verify($e->status===$status,'expected status'); return; } throw new RuntimeException('Expected access denial'); }
try {
    $_SERVER['REMOTE_ADDR']='isolated-run-'.bin2hex(random_bytes(12));
    require __DIR__.'/schema-regressions.php'; schemaRegressions($db);
    // Unique test identities are explicit fixtures, never application defaults.
    $email='integration-'.bin2hex(random_bytes(8)).'@example.invalid'; $password=bin2hex(random_bytes(16));
    $identity->register(['email'=>$email,'name'=>'Isolated integration test','password'=>$password]);
    $user=$db->one('SELECT * FROM be_users WHERE email=?',[$email]); verify($user['status']==='pending','registration pending'); verify(password_verify($password,$user['password_hash']),'stored hash');
    denied(fn()=>$identity->login(['email'=>$email,'password'=>$password]),401);
    $spool=$config->privateDirectory('MAIL_SPOOL_PATH'); $token=null;
    foreach (glob($spool.'/*.json') as $file) { $mail=json_decode(file_get_contents($file),true); if (($mail['to'] ?? '')===$email) { parse_str(parse_url($mail['body'],PHP_URL_QUERY),$query); $token=$query['token'] ?? null; } }
    verify(is_string($token),'verification spool'); $identity->consume(['token'=>$token],'verify'); denied(fn()=>$identity->consume(['token'=>$token],'verify'),400);
    $before=session_id(); $identity->login(['email'=>$email,'password'=>$password]); verify(session_id()!==$before,'session rotation'); verify($identity->user()['email']===$email,'authenticated identity');
    denied(fn()=>$identity->user(true),403); denied(fn()=>$platform->authorize('task-manager','99999999'),403);
    denied(fn()=>$platform->setup(['product'=>'task-manager','name'=>'Test','businessType'=>'Test','currency'=>'NPR','annualAmountMinor'=>0,'staffCount'=>1,'timezone'=>'UTC']),403);
    // Isolated DB-only fixture grant; payment verification is tested separately and never bypassed in production.
    $db->query("INSERT INTO be_entitlements (user_id,product_code,expires_at) VALUES (?,'task-manager',?)",[$user['id'],gmdate('Y-m-d H:i:s',time()+86400)]);
    $business=$platform->setup(['product'=>'task-manager','name'=>'Isolated test business','businessType'=>'Test','currency'=>'NPR','annualAmountMinor'=>0,'staffCount'=>1,'timezone'=>'UTC'])['businessId'];
    verify($platform->settings('task-manager',$business)['role']==='owner','scoped owner'); denied(fn()=>$platform->authorize('whatsapp-ai-chatbot',$business),403);
    denied(fn()=>$platform->updateSettings('task-manager',$business,['businessType'=>'tampered']),422);
    $project=$tasks->saveProject($business,['name'=>'Isolated project','description'=>'','status'=>'active'])['id'];
    $task=$tasks->saveTask($business,['projectId'=>$project,'title'=>'Isolated task','description'=>'','status'=>'todo','priority'=>'normal','estimateHours'=>2])['id'];
    verify($tasks->detail($business,$task)['task']['title']==='Isolated task','task persisted'); $tasks->comment($business,$task,['body'=>'Isolated comment']); verify(count($tasks->detail($business,$task)['comments'])===1,'comment persisted');
    require __DIR__.'/platform-regressions.php';
    platformRegressions($db,$config,$session,$identity,$platform,$tasks,$user,$business,$project,$task);
    require __DIR__.'/feature-regressions.php';
    featureRegressions($db,$config,$session,$identity,$platform,$business);
    $db->query("UPDATE be_entitlements SET status='revoked' WHERE user_id=?",[$user['id']]); denied(fn()=>$tasks->detail($business,$task),403);
    $session->logout(); denied(fn()=>$identity->user(),401);
    echo "Passed $count dedicated MySQL integration checks. Unique fixtures retained for inspection; no tables/data reset or dropped.\n";
} catch (Throwable $e) { fwrite(STDERR,'Integration failed: '.($e instanceof ApiError ? $e->errorCode : get_class($e)).". Inspect private test configuration and schema.\n"); if (getenv('BLITZ_LOCAL_XAMPP_TEST')==='1') fwrite(STDERR,$e->getMessage()."\n"); exit(1); }
