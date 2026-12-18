<?php
function schemaRegressions($db): void {
    $expected=['be_schema_migrations'];
    foreach (\Blitz\Database\Migrator::files() as $file) {
        $ledger=$db->one('SELECT * FROM be_schema_migrations WHERE version=?',[basename($file)]);
        verify($ledger && $ledger['completed_at']!==null && hash_equals(hash_file('sha256',$file),$ledger['checksum']),'migration completion/checksum');
        foreach (\Blitz\Database\Migrator::statements(file_get_contents($file)) as $statement) {
            if (!preg_match('/^CREATE TABLE (be_[a-z_]+)/',$statement,$match)) continue;
            $table=$match[1]; $expected[]=$table;
            $create=$db->one('SHOW CREATE TABLE '.$table)['Create Table'];
            verify(str_contains($create,'ENGINE=InnoDB') && str_contains($create,'utf8mb4'),'table engine and charset '.$table);
            $canonical=fn($s)=>strtolower(preg_replace('/[\s`]+/','',$s));
            preg_match_all('/FOREIGN KEY\s*\([^)]+\)\s*REFERENCES\s+be_[a-z_]+\s*\([^)]+\)/i',$statement,$keys);
            foreach ($keys[0] as $foreign) verify(str_contains($canonical($create),$canonical($foreign)),'foreign key '.$table);
            $actual=[];
            foreach ($db->all('SHOW INDEX FROM '.$table) as $index) { $actual[$index['Key_name']]['columns'][(int)$index['Seq_in_index']]=$index['Column_name']; $actual[$index['Key_name']]['unique']=(int)$index['Non_unique']===0; }
            preg_match_all('/\b(UNIQUE|INDEX|PRIMARY KEY)\s*\(([^)]+)\)/i',$statement,$indexes,PREG_SET_ORDER);
            foreach ($indexes as $index) {
                $columns=array_map('trim',explode(',',$index[2])); $found=false;
                foreach ($actual as $definition) if (array_values($definition['columns'])===$columns && (strtoupper($index[1])==='INDEX' || $definition['unique'])) $found=true;
                verify($found,'declared index '.$table);
            }
        }
    }
    $actual=array_column((new \Blitz\Database\Migrator($db))->inventory(),'TABLE_NAME'); sort($actual); sort($expected);
    verify($actual===$expected,'exact expected schema tables');
    $ids=\Blitz\Services\ProductCatalog::ids(); sort($ids);
    verify(array_column($db->all('SELECT code FROM be_products ORDER BY code'),'code')===$ids,'registered product seeds');
    verify((int)$db->one("SELECT COUNT(*) AS n FROM be_plans WHERE enabled<>0 OR name<>'Isolated renewal'")['n']===0,'no production purchasable plans seeded');
}
