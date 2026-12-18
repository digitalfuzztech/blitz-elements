<?php
declare(strict_types=1);
// Deliberately invoked loopback owner development probe, never included in release packages.
if(PHP_SAPI!=='cli'||PHP_OS_FAMILY!=='Windows'||!in_array('--send-owner-alias-probe',$argv,true))exit(2);
require dirname(__DIR__).'/bootstrap.php';
try{
 $root=getenv('LOCALAPPDATA').'/BlitzElements/foundation';putenv('BLITZ_FOUNDATION_LOCAL=1');putenv('BLITZ_CONFIG_FILE='.$root.'/owner.php');if(is_file($root.'/owner-mail.php'))putenv('BLITZ_MAIL_CONFIG_FILE='.$root.'/owner-mail.php');if(is_file($root.'/backend.env'))putenv('BLITZ_ENV_FILE='.$root.'/backend.env');$loaded=Blitz\Config\Config::load();
 if($loaded->get('DB_NAME')!=='blitz-new-dev-testing'||$loaded->get('APP_ENV')!=='development'||$loaded->get('APP_URL')!=='http://localhost:3001')throw new RuntimeException('Owner development boundary mismatch.');
 foreach(['MAIL_HOST'=>'smtp.hostinger.com','MAIL_PORT'=>'465','MAIL_ENCRYPTION'=>'ssl','MAIL_USERNAME'=>'products@blitzelement.com','MAIL_FROM'=>'registration@blitzelement.com','MAIL_REPLY_TO'=>'products@blitzelement.com']as$key=>$expected)if($loaded->get($key)!==$expected)throw new RuntimeException('Approved alias probe configuration mismatch.');
 if($loaded->get('MAIL_PASSWORD')===''){echo "SMTP probe blocked: enter the real Products mailbox password privately in backend.env MAIL_PASSWORD or the retained owner-mail.php. Capture remains enabled. No SMTP message sent.\n";exit(3);}
 putenv('MAIL_TRANSPORT=smtp');$c=Blitz\Config\Config::load();$c->validate();$mailer=new Blitz\Services\Mail($c);$id=bin2hex(random_bytes(12));
 foreach(['admin@blitzelement.com','products@blitzelement.com']as$recipient)$mailer->send($recipient,'Blitz Elements authorized alias verification '.$id,'This is an owner-authorized SMTP alias test. Please confirm the visible From name and address, Reply-To, rendering and Authentication-Results (SPF/DKIM/DMARC). SMTP acceptance alone does not establish mailbox receipt. Reference: '.$id);
 file_put_contents($root.'/smtp-alias-probe-result.json',json_encode(['reference'=>$id,'smtpAccepted'=>true,'receiptVerified'=>false,'timestamp'=>gmdate('c')]));
 echo "SMTP accepted both owner-only probe messages using TLS validation. Mailbox receipt, exact From/Reply-To and authentication headers still require owner confirmation. No delivery claim made.\n";
}catch(Throwable){fwrite(STDERR,"SMTP alias probe failed. No sender substitution or TLS downgrade attempted. Check private configuration and provider sender authorization; no credentials logged.\n");exit(1);}
