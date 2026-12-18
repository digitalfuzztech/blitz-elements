<?php
declare(strict_types=1);
if (PHP_SAPI!=='cli') { http_response_code(404); exit; }
require dirname(__DIR__).'/bootstrap.php';
use Blitz\Config\Config;
use Blitz\Database\{Database,Migrator};
try {
    $command=$argv[1] ?? 'help';
    if ($command==='migrations:plan') {
        foreach (Migrator::files() as $file) { echo basename($file).' checksum '.hash_file('sha256',$file)."\n"; echo file_get_contents($file)."\n"; } exit;
    }
    if ($command==='help') { echo "Commands: config:check db:check migrations:status migrations:plan migrations:apply catalog:inspect admin:bootstrap plan:create plan:configure payments:reconcile\nWrite commands require --allow-write; migrations require --backup-confirmed. Configure privately.\n"; exit; }
    $config=Config::load(); $config->validate(); $db=new Database($config);
    if ($command==='config:check') { $config->privateDirectory('SESSION_PATH'); echo "Required configuration valid (no database connection tested).\n"; exit; }
    if ($command==='db:check') { $row=$db->one('SELECT DATABASE() AS db,VERSION() AS version'); echo 'Database connection verified; selected database: '.$row['db'].'; server: '.$row['version']."\n"; exit; }
    if ($command==='migrations:status') { echo json_encode((new Migrator($db))->inventory(),JSON_PRETTY_PRINT)."\n"; exit; }
    if ($command==='catalog:inspect') { echo json_encode(['products'=>(new \Blitz\Services\ProductCatalog($db))->all(),'features'=>$db->all('SELECT * FROM be_features'),'plans'=>$db->all('SELECT * FROM be_plans')],JSON_PRETTY_PRINT)."\n"; exit; }
    if (!in_array('--allow-write',$argv,true)) throw new \RuntimeException('Write command requires --allow-write');
    if ($command==='migrations:apply') {
        if (!in_array('--backup-confirmed',$argv,true)) throw new \RuntimeException('Verify a restorable backup and pass --backup-confirmed');
        if ($config->get('DB_NAME','blitz-auth')!=='blitz-auth' && !in_array('--isolated-test-database',$argv,true)) throw new \RuntimeException('Unexpected target database');
        (new Migrator($db))->apply(); exit;
    }
    if ($command==='admin:bootstrap') {
        $email=$argv[2] ?? ''; if (!filter_var($email,FILTER_VALIDATE_EMAIL)) throw new \RuntimeException('Supply an existing verified account email');
        $user=$db->one("SELECT id FROM be_users WHERE email=? AND status='active' AND email_verified_at IS NOT NULL",[strtolower($email)]);
        if (!$user) throw new \RuntimeException('Verified active account not found');
        $db->transaction(function () use ($db,$user) { $db->query('INSERT INTO be_platform_administrators (user_id) VALUES (?)',[$user['id']]); $db->query("INSERT INTO be_audit_events (event,actor_id) VALUES ('staff_cli_provisioned',?)",[$user['id']]); }); echo "Staff authority provisioned; use the separate staff sign-in mode.\n"; exit;
    }
    if ($command==='plan:create') {
        [$product,$name,$amount,$currency,$days]=array_slice($argv,2,5)+['','','','',''];
        if (!\Blitz\Services\ProductCatalog::known($product) || $name==='' || !ctype_digit($amount) || (int)$amount<1 || !preg_match('/^[A-Z]{3}$/',$currency) || !ctype_digit($days) || (int)$days<1 || (int)$days>3650) throw new \RuntimeException('Usage: plan:create product name amount_minor currency duration_days --allow-write');
        $available=(new \Blitz\Services\ProductCatalog($db))->product($product)['purchasable'];
        $db->query('INSERT INTO be_plans (product_code,name,amount_minor,currency,duration_days,enabled) VALUES (?,?,?,?,?,?)',[$product,$name,$amount,$currency,$days,$available ? 1 : 0]); echo $available ? "Approved plan added; no entitlements created.\n" : "Draft disabled plan added; product is unavailable. No entitlements created.\n"; exit;
    }
    if ($command==='plan:configure') {
        $plan=$argv[2] ?? ''; $file=$argv[3] ?? '';
        if (!ctype_digit($plan) || !is_file($file)) throw new \RuntimeException('Usage: plan:configure plan_id definition.json --allow-write');
        $data=json_decode(file_get_contents($file),true,32,JSON_THROW_ON_ERROR);
        $set=(new \Blitz\Services\PlanConfiguration($db))->publish($plan,$data);
        echo 'Published append-only feature set '.$set.". Existing orders/grants unchanged.\n"; exit;
    }
    if ($command==='payments:reconcile') {
        // Bounded host cron work: provider lookup, never browser-supplied success.
        $orders=$db->all("SELECT o.*,p.provider_reference FROM be_orders o JOIN be_payments p ON p.order_id=o.id WHERE o.status IN ('pending','paid') AND p.provider_reference IS NOT NULL ORDER BY p.updated_at LIMIT 50");
        $identity=new \Blitz\Services\Identity($db,$config,null); $payments=new \Blitz\Services\Payments($db,$identity,$config);
        foreach ($orders as $order) $payments->apply($order,(new \Blitz\Services\Khalti($config))->lookup($order['provider_reference'])); echo "Reconciliation batch complete.\n"; exit;
    }
    throw new \RuntimeException('Unknown command');
} catch (\Throwable $e) { fwrite(STDERR,'Command failed: '.($e instanceof \Blitz\Http\ApiError ? $e->getMessage() : 'Check configuration, prerequisites and private database state. No secrets are printed.')."\n"); exit(1); }
