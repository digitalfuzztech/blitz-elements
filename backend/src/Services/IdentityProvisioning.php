<?php
declare(strict_types=1);
namespace Blitz\Services;
use Blitz\Config\Config;
use Blitz\Database\Database;
use Blitz\Http\{ApiError,Request};
final class IdentityProvisioning {
    public function __construct(private Database $db,private Config $config) {}
    /** Controlled CLI provisioning only; no public role selection endpoint. */
    public function invite(array $data): array {
        if(PHP_SAPI!=='cli')throw new ApiError(403,'forbidden','Controlled provisioning only.');
        if(!$this->config->get('MAIL_TRANSPORT'))throw new ApiError(503,'mail_unavailable','Email is not configured.');
        $role=Request::text($data,'role',30);
        if(!in_array($role,['internal_admin','products_admin','main_owner','co_owner','manager','staff'],true))throw new ApiError(422,'invalid_role','Invalid role.');
        $contact=Request::email(['email'=>$data['contactEmail']??'']);
        if($this->db->one("SELECT id FROM be_login_identifiers WHERE identifier=? AND kind='business'",[$contact]))throw new ApiError(422,'invalid_contact','Use a real contact email, not a business login identifier.');
        $name=Request::text($data,'name',120);$raw=bin2hex(random_bytes(32));
        $requestKey=hash('sha256',json_encode([$role,$contact,$name,$data['businessId']??null,$data['businessName']??null,$data['requestId']??null]));
        $result=$this->db->retryTransaction(function()use($data,$role,$contact,$name,$raw,$requestKey){
            $insert=$this->db->query('INSERT IGNORE INTO be_invitation_requests(request_key) VALUES (?)',[$requestKey]);
            $request=$this->db->one('SELECT invitation_id FROM be_invitation_requests WHERE request_key=? FOR UPDATE',[$requestKey]);
            if($insert->rowCount()===0 && $request['invitation_id']) {
                $existing=$this->db->one('SELECT i.id AS invitationId,i.user_id AS userId,i.membership_id AS membershipId,m.business_id AS businessId,l.identifier FROM be_identity_invitations i LEFT JOIN be_memberships m ON m.id=i.membership_id JOIN be_login_identifiers l ON l.id=i.identifier_id WHERE i.id=?',[$request['invitation_id']]);
                foreach(['userId','businessId','membershipId']as$key)if($existing[$key]!==null)$existing[$key]=(string)$existing[$key];
                return $existing+['reused'=>true];
            }

            $email=in_array($role,['main_owner','internal_admin','products_admin'],true)?$contact:bin2hex(random_bytes(16)).'@identity.invalid';
            $this->db->query("INSERT INTO be_users(email,name,password_hash,status) VALUES (?,?,?,'pending')",[$email,$name,CentralAuth::hash(bin2hex(random_bytes(32)))]);$user=$this->db->id();
            $this->db->query('INSERT INTO be_contacts(user_id,email,phone) VALUES (?,?,?)',[$user,$contact,isset($data['phone'])?Request::text($data,'phone',40,false):null]);
            $ids=new Identifiers($this->db);$membership=null;$business=null;
            if(in_array($role,['internal_admin','products_admin'],true)){
                $this->db->query('INSERT INTO be_platform_roles(user_id,role) VALUES (?,?)',[$user,$role]);
                $identifier=$ids->reserve($user,'email',$contact);
            }else{
                if($role==='main_owner'){
                    $businessName=Request::text($data,'businessName',120);
                    $this->db->query("INSERT INTO be_businesses(name,business_type,currency,staff_count,timezone) VALUES (?,'Pending onboarding','NPR',1,'Asia/Kathmandu')",[$businessName]);$business=$this->db->id();$ids->namespace($business,$businessName);
                }else{
                    $business=Request::text($data,'businessId',20);
                    if(!$this->db->one("SELECT business_id FROM be_business_identity WHERE business_id=? AND status='active' FOR UPDATE",[$business]))throw new ApiError(403,'forbidden','Business unavailable.');
                }
                $this->db->query('INSERT INTO be_memberships(user_id,business_id,role) VALUES (?,?,?)',[$user,$business,$role]);$membership=$this->db->id();
                if($role==='main_owner'){$this->db->query('INSERT INTO be_ownership(business_id,membership_id) VALUES (?,?)',[$business,$membership]);$identifier=$ids->reserve($user,'email',$contact);}
                else $identifier=$ids->member($user,$membership,$name);
            }
            $invitation=bin2hex(random_bytes(16));
            $this->db->query('INSERT INTO be_identity_invitations(id,user_id,identifier_id,membership_id,recipient,role,issuer_id,token_hash,expires_at) VALUES (?,?,?,?,?,?,?,?,?)',[$invitation,$user,$identifier,$membership,$contact,$role,$data['issuerId']??null,hash('sha256',$raw),time()+86400]);
            $this->db->query("INSERT INTO be_security_events(id,user_id,business_id,event,result,correlation_id) VALUES (?,?,?,'invitation_created','success',?)",[bin2hex(random_bytes(16)),$user,$business,bin2hex(random_bytes(12))]);
            $this->db->query('UPDATE be_invitation_requests SET invitation_id=? WHERE request_key=?',[$invitation,$requestKey]);
            return ['userId'=>$user,'businessId'=>$business,'membershipId'=>$membership,'invitationId'=>$invitation,'identifier'=>$this->db->query('SELECT identifier FROM be_login_identifiers WHERE id=?',[$identifier])->fetchColumn()];
        });
        if($result['reused']??false)return $result;
        (new Mail($this->config))->send($contact,'Blitz Elements account invitation',rtrim($this->config->require('APP_URL'),'/').'/activate-account#token='.$raw);
        return $result;
    }
    public function resend(string $id): void {
        if(PHP_SAPI!=='cli')throw new ApiError(403,'forbidden','Controlled provisioning only.');
        $raw=bin2hex(random_bytes(32));
        $recipient=$this->db->transaction(function()use($id,$raw){
            $i=$this->db->one('SELECT i.*,u.status AS user_status FROM be_identity_invitations i JOIN be_users u ON u.id=i.user_id WHERE i.id=? FOR UPDATE',[$id]);
            if(!$i || $i['accepted_at'] || $i['revoked_at'] || $i['user_status']!=='pending')throw new ApiError(409,'invitation_unavailable','Invitation unavailable.');
            $this->db->query('UPDATE be_identity_invitations SET token_hash=?,expires_at=? WHERE id=?',[hash('sha256',$raw),time()+86400,$id]);
            $this->db->query("INSERT INTO be_security_events(id,user_id,event,result,correlation_id) VALUES (?,?,'invitation_resent','success',?)",[bin2hex(random_bytes(16)),$i['user_id'],bin2hex(random_bytes(12))]);
            return $i['recipient'];
        });
        (new Mail($this->config))->send($recipient,'Blitz Elements account invitation',rtrim($this->config->require('APP_URL'),'/').'/activate-account#token='.$raw);
    }
    public function revoke(string $id): void {
        if(PHP_SAPI!=='cli')throw new ApiError(403,'forbidden','Controlled provisioning only.');
        $this->db->transaction(function()use($id){
            $i=$this->db->one('SELECT user_id FROM be_identity_invitations WHERE id=? FOR UPDATE',[$id]);
            if(!$i)throw new ApiError(404,'not_found','Invitation unavailable.');
            $this->db->query('UPDATE be_identity_invitations SET revoked_at=? WHERE id=? AND accepted_at IS NULL',[time(),$id]);
            $this->db->query("INSERT INTO be_security_events(id,user_id,event,result,correlation_id) VALUES (?,?,'invitation_revoked','success',?)",[bin2hex(random_bytes(16)),$i['user_id'],bin2hex(random_bytes(12))]);
        });
    }
}
