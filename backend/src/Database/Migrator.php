<?php
declare(strict_types=1);
namespace Blitz\Database;
final class Migrator {
    public function __construct(private Database $db) {}
    public static function files(): array { return glob(dirname(__DIR__,2).'/migrations/*.sql') ?: []; }
    public static function statements(string $sql): array { return array_values(array_filter(array_map('trim',explode(';',$sql)),fn($s)=>$s!=='')); }
    public static function safeStatement(string $sql):bool {
        $inspection=$sql;
        // Reviewed security triggers observe row removal; their bodies cannot remove data.
        if(preg_match('/^CREATE TRIGGER be_trust_[a-z_]+ AFTER DELETE ON be_(?:platform_roles|platform_permission_overrides) FOR EACH ROW UPDATE be_trusted_devices /D',$sql))$inspection=preg_replace('/ AFTER DELETE ON /',' AFTER EVENT ON ',$sql,1);
        return !preg_match('/\b(DROP|TRUNCATE|DELETE|ALTER)\b/i',$inspection);
    }
    public function inventory(): array { return $this->db->all('SELECT TABLE_NAME,ENGINE,TABLE_COLLATION FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() ORDER BY TABLE_NAME'); }
    public function apply(?array $files = null): void {
        if ((int)$this->db->query("SELECT GET_LOCK('blitz_schema_migrations',5)")->fetchColumn()!==1) throw new \RuntimeException('Migration lock unavailable');
        try {
            $tables=array_column($this->inventory(),'TABLE_NAME');
            if (!in_array('be_schema_migrations',$tables,true)) $this->db->query('CREATE TABLE be_schema_migrations (version VARCHAR(100) PRIMARY KEY, checksum CHAR(64) NOT NULL, completed_steps INT NOT NULL DEFAULT 0, completed_at DATETIME NULL) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4');
            else {
                $columns=array_column($this->db->all('SHOW COLUMNS FROM be_schema_migrations'),'Field');
                if ($columns!==['version','checksum','completed_steps','completed_at']) throw new \RuntimeException('Unknown migration ledger structure. Stop and reconcile.');
            }
            foreach ($files ?? self::files() as $file) {
                $version=basename($file); $sql=file_get_contents($file); $hash=hash('sha256',$sql);
                $existing=$this->db->one('SELECT * FROM be_schema_migrations WHERE version=?',[$version]);
                if ($existing && !hash_equals($hash,$existing['checksum'])) throw new \RuntimeException('Applied migration checksum changed');
                if ($existing && $existing['completed_at']) continue;
                if ($existing && (int)$existing['completed_steps']>0) throw new \RuntimeException('Partial migration exists. Review schema and forward recovery; no automatic retry.');
                $tables=array_column($this->inventory(),'TABLE_NAME');
                preg_match_all('/CREATE TABLE\s+(be_[a-z_]+)/i',$sql,$matches);
                foreach ($matches[1] as $table) if (in_array($table,$tables,true)) throw new \RuntimeException('Table collision detected. Stop and reconcile.');
                if (!$existing) $this->db->query('INSERT INTO be_schema_migrations (version,checksum) VALUES (?,?)',[$version,$hash]);
                foreach (self::statements($sql) as $index=>$statement) {
                    if (!self::safeStatement($statement)) throw new \RuntimeException('Destructive or altering statements require a separately reviewed migration runner');
                    $this->db->query($statement); $this->db->query('UPDATE be_schema_migrations SET completed_steps=? WHERE version=?',[$index+1,$version]);
                }
                $this->db->query('UPDATE be_schema_migrations SET completed_at=UTC_TIMESTAMP() WHERE version=?',[$version]); echo "Applied $version\n";
            }
        } finally { $this->db->query("SELECT RELEASE_LOCK('blitz_schema_migrations')"); }
    }
}
