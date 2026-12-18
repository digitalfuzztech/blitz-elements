<?php
declare(strict_types=1);
if(PHP_SAPI!=='cli' || !in_array('--local-owner-loop',$argv,true))exit(2);
require dirname(__DIR__).'/bootstrap.php';
try{
 $c=Blitz\Config\Config::load();$c->validate();
 if(!$c->foundationLocal() || $c->get('DB_NAME')!=='blitz-new-dev-testing')throw new RuntimeException('Owner worker boundary invalid.');
 $queue=new Blitz\Services\RecoveryDelivery(new Blitz\Database\Database($c),$c);
 while(true){$queue->deliverOne();sleep(1);}
}catch(Throwable){fwrite(STDERR,"Local mail worker stopped; inspect private configuration.\n");exit(1);}
