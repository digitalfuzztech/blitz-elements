<?php
declare(strict_types=1);
namespace Blitz\Database;
use Blitz\Config\Config;
final class Database {
    private ?\PDO $connection = null;
    public function __construct(private Config $config) {}
    public function pdo(): \PDO {
        if ($this->connection) return $this->connection;
        $host = $this->config->require('DB_HOST'); $name = $this->config->get('DB_NAME', 'blitz-auth');
        $port = $this->config->require('DB_PORT');
        if (!ctype_digit($port) || (int)$port < 1 || (int)$port > 65535 || preg_match('/[;\x00-\x20]/', $host . $name)) throw new \RuntimeException('Invalid database configuration');
        $options = [\PDO::ATTR_ERRMODE => \PDO::ERRMODE_EXCEPTION, \PDO::ATTR_DEFAULT_FETCH_MODE => \PDO::FETCH_ASSOC, \PDO::ATTR_EMULATE_PREPARES => false, \PDO::ATTR_TIMEOUT => 5];
        if ($ca = $this->config->get('DB_TLS_CA')) { $options[\PDO::MYSQL_ATTR_SSL_CA] = $ca; $options[\PDO::MYSQL_ATTR_SSL_VERIFY_SERVER_CERT] = true; }
        $this->connection = new \PDO("mysql:host=$host;port=$port;dbname=$name;charset=utf8mb4", $this->config->require('DB_USERNAME'), $this->config->require('DB_PASSWORD'), $options);
        $this->connection->exec("SET time_zone = '+00:00'");
        return $this->connection;
    }
    public function query(string $sql, array $values = []): \PDOStatement { $s = $this->pdo()->prepare($sql); $s->execute($values); return $s; }
    public function one(string $sql, array $values = []): ?array { return $this->query($sql, $values)->fetch() ?: null; }
    public function all(string $sql, array $values = []): array { return $this->query($sql, $values)->fetchAll(); }
    public function transaction(callable $work): mixed {
        $pdo = $this->pdo(); $pdo->beginTransaction();
        try { $result = $work(); $pdo->commit(); return $result; } catch (\Throwable $e) { if ($pdo->inTransaction()) $pdo->rollBack(); throw $e; }
    }
    public function id(): string { return (string)$this->pdo()->lastInsertId(); }
}
