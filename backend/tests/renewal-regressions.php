<?php
function renewalRegressions($db,$config,$identity,$owner,$business): void {
    $db->query("INSERT INTO be_plans(product_code,name,amount_minor,currency,duration_days) VALUES ('task-manager','Isolated renewal',1000,'NPR',30)"); $plan=$db->id();
    $orders=[];
    foreach ([1,2] as $index) {
        $db->query("INSERT INTO be_orders(user_id,plan_id,product_code,business_id,amount_minor,currency,duration_days,request_key) VALUES (?,?,'task-manager',?,1000,'NPR',30,?)",[$owner['id'],$plan,$business,'isolated-'.bin2hex(random_bytes(8))]); $id=$db->id();
        $reference='isolated-'.bin2hex(random_bytes(12));
        $db->query("INSERT INTO be_payments(order_id,provider,provider_reference,status) VALUES (?,'khalti',?,'pending')",[$id,$reference]);
        $orders[]=$db->one('SELECT o.*,p.provider_reference FROM be_orders o JOIN be_payments p ON p.order_id=o.id WHERE o.id=?',[$id]);
    }
    $before=strtotime($db->one("SELECT MAX(expires_at) AS expiry FROM be_entitlements WHERE business_id=? AND product_code='task-manager' AND status='active'",[$business])['expiry'].' UTC');
    $runConcurrent = function(array $concurrentOrders) use ($db,$business): void {
    $workers=[];
    $db->pdo()->beginTransaction();
    $db->one("SELECT business_id FROM be_business_products WHERE business_id=? AND product_code='task-manager' FOR UPDATE",[$business]);
    try {
        foreach ($concurrentOrders as $order) {
            $pipes=[];
            $process=proc_open([PHP_BINARY,__DIR__.'/renewal-worker.php',(string)$order['id'],'--isolated-data-approved'],[0=>['pipe','r'],1=>['pipe','w'],2=>['pipe','w']],$pipes);
            if (!is_resource($process)) throw new RuntimeException('Worker unavailable');
            fclose($pipes[0]); stream_set_timeout($pipes[1],10);
            $workers[]=[$process,$pipes];
            verify(trim((string)fgets($pipes[1]))==='READY','independent renewal worker ready');
        }
        $db->pdo()->commit();
        foreach ($workers as [$process,$pipes]) {
            stream_get_contents($pipes[1]); fclose($pipes[1]); stream_get_contents($pipes[2]); fclose($pipes[2]);
            verify(proc_close($process)===0,'concurrent renewal completed');
        }
        $workers=[];
    } finally {
        if ($db->pdo()->inTransaction()) $db->pdo()->rollBack();
        foreach ($workers as [$process,$pipes]) { if (is_resource($process)) { proc_terminate($process); foreach ($pipes as $pipe) if (is_resource($pipe)) fclose($pipe); proc_close($process); } }
    }
    };
    $runConcurrent($orders);
    $after=strtotime($db->one("SELECT MAX(expires_at) AS expiry FROM be_entitlements WHERE business_id=? AND product_code='task-manager' AND status='active'",[$business])['expiry'].' UTC');
    verify($after===$before+60*86400,'concurrent distinct renewals preserve both durations');
    $payments=new \Blitz\Services\Payments($db,$identity,$config); $order=$orders[0];
    $result=['pidx'=>$order['provider_reference'],'status'=>'Completed','total_amount'=>1000,'transaction_id'=>'isolated-tx-'.$order['id']];
    $payments->apply($order,$result); $payments->apply($order,$result);
    verify((int)$db->one('SELECT COUNT(*) AS n FROM be_entitlements WHERE order_id=?',[$order['id']])['n']===1,'payment replay grants once');
    $newOrder=function() use ($db,$owner,$plan,$business): array {
        $db->query("INSERT INTO be_orders(user_id,plan_id,product_code,business_id,amount_minor,currency,duration_days,request_key) VALUES (?,?,'task-manager',?,1000,'NPR',30,?)",[$owner['id'],$plan,$business,'isolated-'.bin2hex(random_bytes(8))]); $id=$db->id();
        $db->query("INSERT INTO be_payments(order_id,provider,provider_reference,status) VALUES (?,'khalti',?,'pending')",[$id,'isolated-'.bin2hex(random_bytes(12))]);
        return $db->one('SELECT o.*,p.provider_reference FROM be_orders o JOIN be_payments p ON p.order_id=o.id WHERE o.id=?',[$id]);
    };
    $same=$newOrder(); $runConcurrent([$same,$same]);
    verify((int)$db->one('SELECT COUNT(*) AS n FROM be_entitlements WHERE order_id=?',[$same['id']])['n']===1,'same-order concurrent grant unique');
    $sameExpiry=strtotime($db->one('SELECT expires_at FROM be_entitlements WHERE order_id=?',[$same['id']])['expires_at'].' UTC');
    verify($sameExpiry===$after+30*86400,'same-order concurrent duration extends once');
    $failed=$newOrder();
    try { $payments->apply($failed,['pidx'=>$failed['provider_reference'],'status'=>'Completed','total_amount'=>1000,'transaction_id'=>$result['transaction_id']]); throw new RuntimeException('Expected transaction uniqueness conflict'); }
    catch (\PDOException $e) { verify($e->getCode()==='23000','duplicate provider transaction rejected'); }
    verify($db->one('SELECT status FROM be_orders WHERE id=?',[$failed['id']])['status']==='pending','failed reconciliation rolls back paid order');
    verify($db->one('SELECT status FROM be_payments WHERE order_id=?',[$failed['id']])['status']==='pending','failed reconciliation rolls back payment');
    verify((int)$db->one('SELECT COUNT(*) AS n FROM be_entitlements WHERE order_id=?',[$failed['id']])['n']===0,'failed reconciliation grants nothing');
    $payments->apply($order,['pidx'=>$order['provider_reference'],'status'=>'Refunded']);
    denied(fn()=>$payments->apply($order,$result),409);
    verify($db->one('SELECT status FROM be_entitlements WHERE order_id=?',[$order['id']])['status']==='revoked','refund replay remains revoked');
}
