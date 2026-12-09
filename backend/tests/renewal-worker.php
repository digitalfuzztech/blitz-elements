<?php
declare(strict_types=1);
require dirname(__DIR__).'/bootstrap.php';
require __DIR__.'/isolated.php';
try {
    [$config,$db]=isolatedDatabase($argv);
    $db->query('SET SESSION innodb_lock_wait_timeout=10');
    $id=$argv[1] ?? ''; if (!ctype_digit($id)) throw new RuntimeException('Invalid fixture order');
    $order=$db->one('SELECT o.*,p.provider_reference FROM be_orders o JOIN be_payments p ON p.order_id=o.id WHERE o.id=?',[$id]);
    if (!$order || !str_starts_with($order['provider_reference'],'isolated-')) throw new RuntimeException('Fixture required');
    fwrite(STDOUT,"READY\n"); fflush(STDOUT);
    (new \Blitz\Services\Payments($db,new \Blitz\Services\Identity($db,$config,null),$config))->apply($order,[
        'pidx'=>$order['provider_reference'],'status'=>'Completed','total_amount'=>$order['amount_minor'],'transaction_id'=>'isolated-tx-'.$id,
    ]);
    exit(0);
} catch (Throwable) { fwrite(STDERR,"Isolated renewal worker failed.\n"); exit(1); }
