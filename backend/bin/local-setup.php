<?php
declare(strict_types=1);
// Explicit developer command only; not a production seed or HTTP endpoint.
if (PHP_SAPI!=='cli' || PHP_OS_FAMILY!=='Windows' || getenv('BLITZ_LOCAL_RUNTIME')!=='1') { fwrite(STDERR,"Windows local-runtime opt-in required.\n"); exit(1); }
require dirname(__DIR__).'/bootstrap.php';
use Blitz\Config\Config;
use Blitz\Database\{Database,Migrator};
use Blitz\Security\Session;
use Blitz\Services\{Identity,Platform,ProductCatalog};
try {
    $port=$argv[1] ?? '3000'; if (!ctype_digit($port) || (int)$port<1024 || (int)$port>65535) throw new RuntimeException('Invalid local frontend port.');
    $root=getenv('LOCALAPPDATA').'/BlitzElements/local-runtime';
    foreach (['','/sessions','/mail','/uploads','/logs'] as $suffix) if (!is_dir($root.$suffix)) mkdir($root.$suffix,0700,true);
    $values=['LOCAL_XAMPP_RUNTIME'=>'1','APP_ENV'=>'development','APP_URL'=>'http://localhost:'.$port,'APP_TIMEZONE'=>'UTC',
        'DB_HOST'=>'127.0.0.1','DB_PORT'=>'3306','DB_NAME'=>'blitz_dev_test','DB_USERNAME'=>'root','DB_PASSWORD'=>'','DB_TLS_CA'=>'',
        'SESSION_PATH'=>$root.'/sessions','SESSION_IDLE_SECONDS'=>'1800','SESSION_ABSOLUTE_SECONDS'=>'43200','UPLOAD_PATH'=>$root.'/uploads','LOG_PATH'=>$root.'/logs',
        'MAIL_TRANSPORT'=>'spool','MAIL_FROM'=>'local@blitz.test','MAIL_SPOOL_PATH'=>$root.'/mail','PAYMENT_PROVIDER'=>'','KHALTI_MODE'=>'','KHALTI_SECRET_KEY'=>'',
        'WHATSAPP_VERIFY_TOKEN'=>'','WHATSAPP_APP_SECRET'=>'','WHATSAPP_ACCESS_TOKEN'=>'','WHATSAPP_PHONE_ID'=>''];
    $config=new Config($values); $config->validate(); $db=new Database($config);
    // Connection identity verified before any write. No migration application/cleanup here.
    $db->pdo(); $inventory=(new Migrator($db))->inventory();
    if (count($inventory)!==33) throw new RuntimeException('Expected 33 migrated tables; no automatic migration or reset performed.');
    $expected=['be_schema_migrations'];
    foreach (Migrator::files() as $file) {
        $ledger=$db->one('SELECT * FROM be_schema_migrations WHERE version=?',[basename($file)]);
        if (!$ledger || !$ledger['completed_at'] || !hash_equals($ledger['checksum'],hash_file('sha256',$file))) throw new RuntimeException('Migration completion/checksum mismatch.');
        foreach (Migrator::statements(file_get_contents($file)) as $statement) {
            if (!preg_match('/^CREATE TABLE (be_[a-z_]+)/',$statement,$match)) continue;
            $table=$match[1]; $expected[]=$table; $create=$db->one('SHOW CREATE TABLE '.$table)['Create Table'];
            if (!str_contains($create,'ENGINE=InnoDB') || !str_contains($create,'utf8mb4')) throw new RuntimeException('Unexpected table engine/charset.');
            $canonical=fn($s)=>strtolower(preg_replace('/[\s`]+/','',$s));
            preg_match_all('/FOREIGN KEY\s*\([^)]+\)\s*REFERENCES\s+be_[a-z_]+\s*\([^)]+\)/i',$statement,$foreign);
            foreach ($foreign[0] as $key) if (!str_contains($canonical($create),$canonical($key))) throw new RuntimeException('Expected foreign key missing.');
            $actual=[];
            foreach ($db->all('SHOW INDEX FROM '.$table) as $index) { $actual[$index['Key_name']]['columns'][(int)$index['Seq_in_index']]=$index['Column_name']; $actual[$index['Key_name']]['unique']=(int)$index['Non_unique']===0; }
            preg_match_all('/\b(UNIQUE|INDEX|PRIMARY KEY)\s*\(([^)]+)\)/i',$statement,$indexes,PREG_SET_ORDER);
            foreach ($indexes as $index) {
                $found=false; foreach ($actual as $definition) if (array_values($definition['columns'])===array_map('trim',explode(',',$index[2])) && (strtoupper($index[1])==='INDEX' || $definition['unique'])) $found=true;
                if (!$found) throw new RuntimeException('Expected index missing.');
            }
        }
    }
    $actualTables=array_column($inventory,'TABLE_NAME'); sort($actualTables); sort($expected);
    if ($actualTables!==$expected) throw new RuntimeException('Unexpected application table inventory.');
    $ids=ProductCatalog::ids(); sort($ids);
    if (array_column($db->all('SELECT code FROM be_products ORDER BY code'),'code')!==$ids || count($db->all('SELECT code FROM be_features'))!==29) throw new RuntimeException('Catalog schema mismatch.');
    foreach (ProductCatalog::contract()['features'] as $product=>$features) {
        if ($product==='all-in-one') $features=array_merge($features,ProductCatalog::contract()['features']['whatsapp-ai-chatbot'],ProductCatalog::contract()['features']['ai-powered-crm']);
        sort($features);
        if (array_column($db->all('SELECT feature_code FROM be_product_features WHERE product_code=? ORDER BY feature_code',[$product]),'feature_code')!==$features) throw new RuntimeException('Unexpected product feature mapping.');
    }
    $configFile=$root.'/runtime.php'; $encoded="<?php\nreturn ".var_export($values,true).";\n";
    if (is_file($configFile) && file_get_contents($configFile)!==$encoded) copy($configFile,$configFile.'.backup-'.date('Ymd-His'));
    file_put_contents($configFile,$encoded,LOCK_EX); chmod($configFile,0600);
    putenv('BLITZ_CONFIG_FILE='.$configFile);
    $session=new Session($config); $identity=new Identity($db,$config,$session); $platform=new Platform($db,$identity,$config);
    $credentialsFile=$root.'/login-credentials.json';
    if (is_file($credentialsFile)) {
        $credentials=json_decode(file_get_contents($credentialsFile),true,32,JSON_THROW_ON_ERROR);
        foreach (['customer','administrator'] as $role) {
            $account=$credentials[$role]; $row=$db->one('SELECT * FROM be_users WHERE id=? AND email=?',[$account['id'],$account['email']]);
            if (!$row || !password_verify($account['password'],$row['password_hash']) || $row['status']!=='active' || !$row['email_verified_at']) throw new RuntimeException('Existing local account changed. No password reset or elevation attempted.');
        }
    } else {
        $credentials=[];
        foreach (['customer'=>'customer@blitz.test','administrator'=>'admin@blitz.test'] as $role=>$preferred) {
            $email=$preferred;
            while ($db->one('SELECT id FROM be_users WHERE email=?',[$email])) $email=str_replace('@','+'.bin2hex(random_bytes(4)).'@',$preferred);
            $password=rtrim(strtr(base64_encode(random_bytes(24)),'+/','-_'),'=');
            $identity->register(['email'=>$email,'name'=>$role==='customer' ? 'Local Development Customer' : 'Local Development Administrator','password'=>$password]);
            $token=null;
            foreach (glob($root.'/mail/*.json') as $mailFile) {
                $mail=json_decode(file_get_contents($mailFile),true);
                if (($mail['to'] ?? '')===$email) { parse_str(parse_url($mail['body'],PHP_URL_QUERY),$query); $token=$query['token'] ?? null; }
            }
            if (!$token) throw new RuntimeException('Private verification mail missing.');
            $identity->consume(['token'=>$token],'verify');
            $row=$db->one('SELECT id FROM be_users WHERE email=?',[$email]);
            $credentials[$role]=['id'=>(string)$row['id'],'email'=>$email,'password'=>$password];
        }
        file_put_contents($credentialsFile,json_encode($credentials,JSON_PRETTY_PRINT|JSON_THROW_ON_ERROR),LOCK_EX); chmod($credentialsFile,0600);
        $pipes=[]; $admin=proc_open([PHP_BINARY,__DIR__.'/console.php','admin:bootstrap',$credentials['administrator']['email'],'--allow-write'],[0=>['pipe','r'],1=>['pipe','w'],2=>['pipe','w']],$pipes);
        if (!is_resource($admin)) throw new RuntimeException('Admin bootstrap unavailable.');
        fclose($pipes[0]); $out=stream_get_contents($pipes[1]); fclose($pipes[1]); $err=stream_get_contents($pipes[2]); fclose($pipes[2]);
        if (proc_close($admin)!==0) throw new RuntimeException('Existing admin provisioning command failed.');
        // Explicitly owner-authorized local demo grant, never a paid order or payment success.
        $identity->login(['email'=>$credentials['customer']['email'],'password'=>$credentials['customer']['password']]);
        $db->query("INSERT INTO be_entitlements(user_id,product_code,expires_at) VALUES (?,'task-manager',?)",[$credentials['customer']['id'],gmdate('Y-m-d H:i:s',time()+30*86400)]);
        $identity->audit('local_development_grant',$credentials['customer']['id'],null,'task-manager');
        $credentials['businessId']=$platform->setup(['product'=>'task-manager','name'=>'Local Development Workspace','businessType'=>'Local development','currency'=>'NPR','annualAmountMinor'=>0,'staffCount'=>1,'timezone'=>'Asia/Kathmandu'])['businessId'];
        file_put_contents($credentialsFile,json_encode($credentials,JSON_PRETTY_PRINT|JSON_THROW_ON_ERROR),LOCK_EX);
        $session->logout();
    }
    if (!$db->one('SELECT user_id FROM be_platform_administrators WHERE user_id=? AND enabled=1',[$credentials['administrator']['id']])) throw new RuntimeException('Local administrator authority missing; no implicit elevation.');
    if ($db->one('SELECT user_id FROM be_platform_administrators WHERE user_id=?',[$credentials['customer']['id']])) throw new RuntimeException('Customer must not be platform staff.');
    session_write_close();
    echo "Local runtime configured; 33 tables and migration checksums verified.\nPrivate configuration: $configFile\nPrivate login file: $credentialsFile\n";
} catch (Throwable $e) { fwrite(STDERR,'Local setup failed: '.$e->getMessage()."\n"); exit(1); }
