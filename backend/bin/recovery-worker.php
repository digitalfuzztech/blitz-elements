<?php
declare(strict_types=1);
if(PHP_SAPI!=='cli')exit(2);
require dirname(__DIR__).'/bootstrap.php';
try{
 $c=Blitz\Config\Config::load();$c->validate();$queue=new Blitz\Services\RecoveryDelivery(new Blitz\Database\Database($c),$c);
 $count=0;while($count<10 && $queue->deliverOne())$count++;
 echo "Processed $count recovery mail jobs. No recipients or tokens logged.\n";
}catch(Throwable){fwrite(STDERR,"Recovery worker unavailable. Inspect private configuration.\n");exit(1);}
