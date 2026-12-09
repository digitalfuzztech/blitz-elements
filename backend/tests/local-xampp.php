<?php
declare(strict_types=1);
// Local-only PDO firewall. Runtime/production configuration never imports this file.
final class LocalTestPDO extends PDO {
    public static function guard(string $sql): void {
        if (!preg_match('/^\s*(SELECT|SHOW\s+(CREATE TABLE|INDEX|COLUMNS)|CREATE TABLE|INSERT(?: IGNORE)? INTO|UPDATE|SET (?:SESSION innodb_lock_wait_timeout|time_zone))\b/i',$sql)) throw new RuntimeException('Local SQL operation not allowlisted.');
        if (preg_match('/;|\b(DROP|TRUNCATE|DELETE|GRANT|REVOKE|USE|ALTER|REPAIR|CREATE\s+(DATABASE|USER)|SET\s+GLOBAL|LOAD|OUTFILE)\b/i',$sql)) throw new RuntimeException('Forbidden local test SQL.');
        preg_match_all('/\b(?:FROM|JOIN|INTO|UPDATE|TABLE|REFERENCES)\s+([`a-zA-Z_][`a-zA-Z0-9_.]*)/i',$sql,$matches);
        foreach ($matches[1] as $table) {
            $table=str_replace('`','',$table);
            if (in_array(strtolower($table),['information_schema.tables','information_schema.referential_constraints'],true) && preg_match('/^\s*SELECT\b/i',$sql)) continue;
            if (!preg_match('/^be_[a-z_]+$/D',$table)) throw new RuntimeException('Cross-database or unknown table SQL refused.');
        }
    }
    public function prepare(string $query,array $options=[]): PDOStatement|false { $this->guard($query); return parent::prepare($query,$options); }
    public function exec(string $statement): int|false { $this->guard($statement); return parent::exec($statement); }
    public function query(string $query,?int $fetchMode=null,mixed ...$fetchModeArgs): PDOStatement|false { $this->guard($query); return $fetchMode===null ? parent::query($query) : parent::query($query,$fetchMode,...$fetchModeArgs); }
}
function localXamppDatabase(): array {
    if (PHP_OS_FAMILY!=='Windows' || getenv('BLITZ_LOCAL_XAMPP_TEST')!=='1') throw new RuntimeException('Explicit Windows local opt-in required.');
    $root=getenv('LOCALAPPDATA').'/BlitzElements/local-xampp-tests';
    foreach (['','/sessions','/spool','/uploads'] as $suffix) if (!is_dir($root.$suffix) && !mkdir($root.$suffix,0700,true)) throw new RuntimeException('Cannot prepare private local storage.');
    $pdo=new LocalTestPDO('mysql:host=127.0.0.1;port=3306;dbname=blitz_dev_test;charset=utf8mb4','root','',[
        PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,PDO::ATTR_DEFAULT_FETCH_MODE=>PDO::FETCH_ASSOC,PDO::ATTR_EMULATE_PREPARES=>false,PDO::ATTR_TIMEOUT=>5,
    ]);
    $actual=$pdo->query('SELECT DATABASE() AS db,CURRENT_USER() AS account,VERSION() AS version,@@basedir AS base,@@datadir AS data,@@hostname AS host,@@port AS port')->fetch();
    if ($actual['db']!=='blitz_dev_test' || $actual['account']!=='root@localhost' || (string)$actual['port']!=='3306'
        || $actual['version']!=='10.4.32-MariaDB' || strtolower(rtrim(str_replace('\\','/',$actual['base']),'/'))!=='c:/xampp/mysql'
        || strtolower(rtrim(str_replace('\\','/',$actual['data']),'/'))!=='c:/xampp/mysql/data') throw new RuntimeException('Local XAMPP server identity mismatch.');
    $tables=$pdo->query('SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE()')->fetchAll(PDO::FETCH_COLUMN);
    $marker=$root.'/schema-origin.json';
    if ($tables && (!is_file($marker) || json_decode(file_get_contents($marker),true)!==['database'=>'blitz_dev_test','origin'=>'verified-empty-xampp'])) throw new RuntimeException('Existing schema lacks verified fresh test origin.');
    $expected=['be_schema_migrations'];
    foreach (\Blitz\Database\Migrator::files() as $file) { preg_match_all('/CREATE TABLE\s+(be_[a-z_]+)/i',file_get_contents($file),$m); $expected=array_merge($expected,$m[1]); }
    if (array_diff($tables,$expected)) throw new RuntimeException('Unexpected tables in local schema.');
    if (in_array('be_users',$tables,true) && (int)$pdo->query("SELECT COUNT(*) FROM be_users WHERE email NOT LIKE '%@example.invalid'")->fetchColumn()>0) throw new RuntimeException('Non-test identities in local schema.');
    if (!$tables && file_put_contents($marker,json_encode(['database'=>'blitz_dev_test','origin'=>'verified-empty-xampp']),LOCK_EX)===false) throw new RuntimeException('Cannot record fresh test origin.');
    $values=['LOCAL_XAMPP_TEST'=>true,'TEST_DATABASE_ONLY'=>true,'TEST_DB_ACCOUNT'=>$actual['account'],'TEST_SERVER_HOSTNAME'=>$actual['host'],
        'APP_ENV'=>'test','APP_URL'=>'http://127.0.0.1:8081','DB_HOST'=>'127.0.0.1','DB_PORT'=>'3306','DB_NAME'=>'blitz_dev_test','DB_USERNAME'=>'root','DB_PASSWORD'=>'',
        'SESSION_PATH'=>$root.'/sessions','MAIL_TRANSPORT'=>'spool','MAIL_SPOOL_PATH'=>$root.'/spool','UPLOAD_PATH'=>$root.'/uploads','PAYMENT_PROVIDER'=>''];
    file_put_contents($root.'/test.php',"<?php\nreturn ".var_export($values,true).";\n",LOCK_EX);
    $config=isolatedValues($values); $pdo->exec("SET time_zone = '+00:00'");
    return [$config,new \Blitz\Database\Database($config,$pdo)];
}
