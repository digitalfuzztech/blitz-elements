<?php
declare(strict_types=1);
namespace Blitz\Services;
use Blitz\Config\Config;
use Blitz\Database\Database;
use Blitz\Security\SecretVault;
final class RecoveryDelivery {
    public function __construct(private Database $db,private Config $config) {}
    public function send(string $recipient,string $subject,string $body): void {
        // Production SMTP runs outside public recovery requests to avoid account-existence timing disclosure.
        if($this->config->get('MAIL_TRANSPORT')==='smtp' || $this->config->get('MAIL_QUEUE_ENABLED')==='1')$this->enqueue($recipient,$subject,$body);
        else (new Mail($this->config))->send($recipient,$subject,$body);
    }
    public function enqueue(string $recipient,string $subject,string $body): string {
        $id=bin2hex(random_bytes(16));
        $cipher=(new SecretVault($this->config))->seal(json_encode(['to'=>$recipient,'subject'=>$subject,'body'=>$body],JSON_THROW_ON_ERROR));
        $this->db->query('INSERT INTO be_security_outbox(id,payload_cipher,available_at,expires_at) VALUES (?,?,?,?)',[$id,$cipher,time(),time()+1800]);return $id;
    }
    public function deliverOne(): bool {
        $job=$this->db->transaction(function(){
            $this->db->query("UPDATE be_security_outbox SET status='expired',payload_cipher=NULL WHERE expires_at<=? AND status IN ('pending','processing')",[time()]);
            $r=$this->db->one("SELECT * FROM be_security_outbox WHERE status IN ('pending','processing') AND available_at<=? AND expires_at>? ORDER BY available_at,id LIMIT 1 FOR UPDATE",[time(),time()]);
            if(!$r)return null;
            $this->db->query("UPDATE be_security_outbox SET status='processing',attempts=attempts+1,available_at=? WHERE id=?",[time()+300,$r['id']]);return $r;
        });
        if(!$job)return false;
        try{
            $mail=json_decode((new SecretVault($this->config))->open($job['payload_cipher']),true,512,JSON_THROW_ON_ERROR);
            (new Mail($this->config))->send($mail['to'],$mail['subject'],$mail['body'],$job['id']);
            $this->db->query("INSERT INTO be_mail_attempts(outbox_id,outcome) VALUES (?,'delivered')",[$job['id']]);
            $this->db->query("UPDATE be_security_outbox SET status='delivered',payload_cipher=NULL WHERE id=?",[$job['id']]);
        }catch(\Throwable $failure){
            $this->db->query("INSERT INTO be_mail_attempts(outbox_id,outcome,error_code) VALUES (?,'failed',?)",[$job['id'],get_class($failure)]);
            if((int)$job['attempts']+1>=(int)$this->config->get('MAIL_MAX_ATTEMPTS','5'))$this->db->query("UPDATE be_security_outbox SET status='expired',payload_cipher=NULL WHERE id=?",[$job['id']]);else $this->db->query("UPDATE be_security_outbox SET status='pending',available_at=? WHERE id=?",[time()+(int)$this->config->get('MAIL_RETRY_DELAY_SECONDS','300'),$job['id']]);
            error_log('Blitz recovery delivery retry required');
        }
        return true;
    }
}
