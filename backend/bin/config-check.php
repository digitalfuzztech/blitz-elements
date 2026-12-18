<?php
declare(strict_types=1);
if(PHP_SAPI!=='cli'||!in_array('--check-private-config',$argv,true))exit(2);
require dirname(__DIR__).'/bootstrap.php';
try{$c=Blitz\Config\Config::load();$c->validate();$ready=[];foreach(['DB_PASSWORD','MFA_ENCRYPTION_KEY','MAIL_PASSWORD']as$key)$ready[$key.'_configured']=$c->get($key)!=='';echo json_encode(['valid'=>true,'environment'=>$c->get('APP_ENV','production'),'dotenv_selected'=>(bool)getenv('BLITZ_ENV_FILE'),'smtp_selected'=>$c->get('MAIL_TRANSPORT')==='smtp','queue_configured'=>$c->get('MAIL_QUEUE_ENABLED')==='1','secrets'=>$ready],JSON_PRETTY_PRINT)."\n";}catch(Throwable){fwrite(STDERR,"Private configuration validation failed. Inspect required fields; no values or parser diagnostics logged.\n");exit(1);}
