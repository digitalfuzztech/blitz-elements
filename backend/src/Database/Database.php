<?php
declare(strict_types=1);
namespace Blitz\Database;
use Blitz\Config\Config;
final class Database {
    public function __construct(private Config $config, private ?\PDO $connection = null) {}
    public function pdo(): \PDO {
        if ($this->connection) return $this->connection;
        $host = $this->config->require('DB_HOST'); $name = $this->config->get('DB_NAME', 'blitz-auth');
        $port = $this->config->require('DB_PORT');
        if (!ctype_digit($port) || (int)$port < 1 || (int)$port > 65535 || preg_match('/[;\x00-\x20]/', $host . $name)) throw new \RuntimeException('Invalid database configuration');
        $options = [\PDO::ATTR_ERRMODE => \PDO::ERRMODE_EXCEPTION, \PDO::ATTR_DEFAULT_FETCH_MODE => \PDO::FETCH_ASSOC, \PDO::ATTR_EMULATE_PREPARES => false, \PDO::ATTR_TIMEOUT => 5];
        if ($ca = $this->config->get('DB_TLS_CA')) { $options[\PDO::MYSQL_ATTR_SSL_CA] = $ca; $options[\PDO::MYSQL_ATTR_SSL_VERIFY_SERVER_CERT] = true; }
        $local=$this->config->localXamppRuntime() || $this->config->foundationLocal();
        $connection = new \PDO("mysql:host=$host;port=$port;dbname=$name;charset=utf8mb4", $this->config->require('DB_USERNAME'), $local ? '' : $this->config->require('DB_PASSWORD'), $options);
        if ($local) {
            $actual=$connection->query('SELECT DATABASE() AS db,CURRENT_USER() AS account,VERSION() AS version,@@basedir AS base,@@datadir AS data,@@port AS port')->fetch();
            if ($actual['db']!==$this->config->get('DB_NAME') || $actual['account']!=='root@localhost' || $actual['version']!=='10.4.32-MariaDB' || (string)$actual['port']!=='3306'
                || strtolower(rtrim(str_replace('\\','/',$actual['base']),'/'))!=='c:/xampp/mysql'
                || strtolower(rtrim(str_replace('\\','/',$actual['data']),'/'))!=='c:/xampp/mysql/data') throw new \RuntimeException('Local runtime database identity mismatch.');
        }
        $this->connection=$connection;
        $this->connection->exec("SET time_zone = '+00:00'");
        $this->connection->exec("SET SESSION sql_mode = 'STRICT_ALL_TABLES,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION'");
        return $this->connection;
    }
    public function query(string $sql, array $values = []): \PDOStatement {
        if ($this->config->foundationLocal()) {
            if (preg_match('/\b(?:DROP|TRUNCATE|GRANT|REVOKE|REPAIR|USE|ALTER|mysql\.|performance_schema\.|sys\.|blitz_dev_test)\b/i',$sql)
                || preg_match('/\bCREATE\s+(?:DATABASE|USER)\b/i',$sql)) throw new \RuntimeException('Operation outside foundation local query boundary.');
        }
        $s = $this->pdo()->prepare($sql); $s->execute($values); return $s; }
    public function one(string $sql, array $values = []): ?array { return $this->query($sql, $values)->fetch() ?: null; }
    public function all(string $sql, array $values = []): array { return $this->query($sql, $values)->fetchAll(); }
    public function transaction(callable $work): mixed {
        $pdo = $this->pdo(); $pdo->beginTransaction();
        try { $result = $work(); $pdo->commit(); return $result; } catch (\Throwable $e) { if ($pdo->inTransaction()) $pdo->rollBack(); throw $e; }
    }
    /** Retry only rollback-safe allocation work. Do not include mail or session rotation. */
    public function retryTransaction(callable $work,int $attempts=5): mixed {
        for($attempt=0;;$attempt++) {
            try{return $this->transaction($work);}catch(\PDOException $e){
                if($attempt>=$attempts-1 || !in_array($e->errorInfo[1]??null,[1205,1213],true))throw $e;
                usleep(random_int(10000,50000));
            }
        }
    }
    public function id(): string { return (string)$this->pdo()->lastInsertId(); }
}
