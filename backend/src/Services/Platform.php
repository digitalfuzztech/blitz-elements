<?php
declare(strict_types=1);
namespace Blitz\Services;
use Blitz\Database\Database;
use Blitz\Config\Config;
use Blitz\Http\ApiError;
use Blitz\Http\Request;
use Blitz\Security\Policy;
final class Platform {
    public function __construct(private Database $db, private Identity $identity, private Config $config) {}
    public function catalog(): array { $catalog=new ProductCatalog($this->db); return ['products'=>$catalog->all(),'plans'=>$catalog->plans()]; }
    public function access(array $user): array {
        $memberships=$this->db->all("SELECT m.id,m.business_id,m.product_code,m.role,b.name,bp.owner_membership_id FROM be_product_memberships m JOIN be_business_products bp ON bp.business_id=m.business_id AND bp.product_code=m.product_code JOIN be_businesses b ON b.id=m.business_id WHERE m.user_id=? AND m.status='active'",[$user['id']]);
        $owned=$this->db->all('SELECT product_code,business_id,status,expires_at FROM be_entitlements WHERE user_id=?',[$user['id']]);
        $entitlements=[]; $selected=[]; $mapped=[];
        foreach ($owned as $grant) { $grant['status'] = Policy::active($grant) ? 'active' : ($grant['status']==='active' ? 'expired' : $grant['status']); $entitlements[]=['productId'=>$grant['product_code'],'businessId'=>$grant['business_id']===null ? null : (string)$grant['business_id'],'status'=>$grant['status']]; }
        foreach ($memberships as $m) {
            $grant=$this->db->one("SELECT status,expires_at FROM be_entitlements WHERE business_id=? AND product_code=? AND status='active' AND expires_at>UTC_TIMESTAMP() LIMIT 1",[$m['business_id'],$m['product_code']]);
            $mapped[]=['productId'=>$m['product_code'],'businessId'=>(string)$m['business_id'],'businessName'=>$m['name'],'role'=>Policy::effectiveRole($m,$m)];
            if ($grant) { $entitlements[]=['productId'=>$m['product_code'],'businessId'=>(string)$m['business_id'],'status'=>'active']; $selected[$m['product_code']] ??= (string)$m['business_id']; }
        }
        return ['status'=>'authenticated','userId'=>(string)$user['id'],'entitlements'=>$entitlements,'memberships'=>$mapped,'selectedBusinesses'=>(object)$selected];
    }
    public function authorize(string $product, string $business, array $roles = []): array {
        $user=$this->identity->user();
        $definition=(new ProductCatalog($this->db))->product($product);
        if (!(bool)$definition['enabled'] || $definition['lifecycle']==='disabled' || !in_array($product,['task-manager','whatsapp-ai-chatbot'],true)) throw new ApiError(403,'product_access_denied','Product workspace access is unavailable.');
        $membership=$this->db->one("SELECT m.*,bp.owner_membership_id FROM be_product_memberships m JOIN be_business_products bp ON bp.business_id=m.business_id AND bp.product_code=m.product_code WHERE m.user_id=? AND m.business_id=? AND m.product_code=? AND m.status='active'",[$user['id'],$business,$product]);
        $grant=$this->db->one("SELECT id FROM be_entitlements e JOIN be_products p ON p.code=e.product_code WHERE e.business_id=? AND e.product_code=? AND e.status='active' AND e.expires_at>UTC_TIMESTAMP() AND p.enabled=1 LIMIT 1",[$business,$product]);
        if (!$membership || !$grant) throw new ApiError(403,'product_access_denied','Active product access and matching business membership are required.');
        $role=Policy::effectiveRole($membership,$membership); if ($roles) Policy::requireRole($role,$roles);
        if ($product==='task-manager') (new FeatureEntitlements($this->db,$this->identity))->requireFeature($business,'task_manager.access');
        return ['user'=>$user,'role'=>$role,'membership'=>$membership];
    }
    public function portal(): array {
        $user=$this->identity->user(); return $this->catalog()+['user'=>$user,'access'=>$this->access($user), 'orders'=>$this->db->all('SELECT id,product_code,amount_minor,currency,status,created_at FROM be_orders WHERE user_id=? ORDER BY id DESC LIMIT 100',[$user['id']])];
    }
    public function setup(array $data): array {
        $user=$this->identity->user(); $product=Request::choice($data,'product',ProductCatalog::ids());
        if (!in_array($product,['task-manager','whatsapp-ai-chatbot'],true)) throw new ApiError(403,'setup_unavailable','This product workspace is not available yet.');
        $definition=(new ProductCatalog($this->db))->product($product);
        if (!(bool)$definition['enabled'] || $definition['lifecycle']==='disabled') throw new ApiError(403,'setup_unavailable','This product is disabled.');
        $name=Request::text($data,'name',120); $type=Request::text($data,'businessType',80); $currency=Request::text($data,'currency',3);
        if (!preg_match('/^[A-Z]{3}$/',$currency)) throw new ApiError(422,'validation_failed','Use a three-letter currency code.');
        $amount=Request::integer($data,'annualAmountMinor',0,PHP_INT_MAX); $staff=Request::integer($data,'staffCount',1,100000); $timezone=Request::text($data,'timezone',80);
        if (!in_array($timezone,\DateTimeZone::listIdentifiers(),true)) throw new ApiError(422,'validation_failed','Select a valid timezone.');
        return $this->db->transaction(function () use ($user,$product,$name,$type,$currency,$amount,$staff,$timezone) {
            $grant=$this->db->one("SELECT * FROM be_entitlements WHERE user_id=? AND product_code=? AND business_id IS NULL AND status='active' AND expires_at>UTC_TIMESTAMP() ORDER BY id LIMIT 1 FOR UPDATE",[$user['id'],$product]);
            if (!$grant) throw new ApiError(403,'setup_not_eligible','An active unallocated entitlement is required.');
            $this->db->query('INSERT INTO be_businesses (name,business_type,annual_amount_minor,currency,staff_count,timezone) VALUES (?,?,?,?,?,?)',[$name,$type,$amount,$currency,$staff,$timezone]); $business=$this->db->id();
            $this->db->query("INSERT INTO be_product_memberships (user_id,business_id,product_code,role) VALUES (?,?,?,'member')",[$user['id'],$business,$product]); $owner=$this->db->id();
            $this->db->query('INSERT INTO be_business_products (business_id,product_code,owner_membership_id) VALUES (?,?,?)',[$business,$product,$owner]);
            $this->db->query('UPDATE be_entitlements SET business_id=? WHERE id=?',[$business,$grant['id']]); $this->identity->audit('business_created',(string)$user['id'],$business,$product);
            return ['businessId'=>$business];
        });
    }
    public function settings(string $product, string $business): array {
        $access=$this->authorize($product,$business); $result=$this->db->one('SELECT * FROM be_businesses WHERE id=?',[$business]);
        $result['role']=$access['role']; $result['members']=$this->db->all("SELECT m.id,m.user_id,u.name,u.email,m.role,m.status,bp.owner_membership_id FROM be_product_memberships m JOIN be_users u ON u.id=m.user_id JOIN be_business_products bp ON bp.business_id=m.business_id AND bp.product_code=m.product_code WHERE m.business_id=? AND m.product_code=?",[$business,$product]);
        foreach ($result['members'] as &$m) $m['role']=Policy::effectiveRole($m,$m);
        if (in_array($access['role'],['owner','manager'],true)) $result['invitations']=$this->db->all('SELECT id,email,role,expires_at,accepted_at,revoked_at FROM be_invitations WHERE business_id=? AND product_code=? ORDER BY id DESC LIMIT 100',[$business,$product]);
        return $result;
    }
    public function updateSettings(string $product,string $business,array $data): array {
        $a=$this->authorize($product,$business,['owner','manager']); if (array_key_exists('businessType',$data)) throw new ApiError(422,'business_type_locked','Request a platform-admin review to change business type.');
        $name=Request::text($data,'name',120); $staff=Request::integer($data,'staffCount',1,100000); $amount=Request::integer($data,'annualAmountMinor',0,PHP_INT_MAX); $currency=Request::text($data,'currency',3);
        if (!preg_match('/^[A-Z]{3}$/',$currency)) throw new ApiError(422,'validation_failed','Invalid currency.');
        $this->db->query('UPDATE be_businesses SET name=?,staff_count=?,annual_amount_minor=?,currency=? WHERE id=?',[$name,$staff,$amount,$currency,$business]); $this->identity->audit('business_updated',(string)$a['user']['id'],$business,$product); return ['message'=>'Business updated.'];
    }
    public function invite(string $product,string $business,array $data): array {
        $a=$this->authorize($product,$business,['owner','manager']); $this->identity->throttle('invitation'); $email=Request::email($data); $role=Request::choice($data,'role',['manager','member','viewer']); Policy::invitationRole($a['role'],$role); $token=bin2hex(random_bytes(32));
        $this->db->query('INSERT INTO be_invitations (business_id,product_code,email,role,inviter_id,token_hash,expires_at) VALUES (?,?,?,?,?,?,?)',[$business,$product,$email,$role,$a['user']['id'],hash('sha256',$token),gmdate('Y-m-d H:i:s',time()+86400*3)]); $id=$this->db->id();
        try { (new Mail($this->config))->send($email,'Blitz Elements team invitation',rtrim($this->config->require('APP_URL'),'/').'/auth/complete?kind=invite&token='.$token); }
        catch (\Throwable $e) { $this->db->query('UPDATE be_invitations SET revoked_at=UTC_TIMESTAMP() WHERE id=?',[$id]); throw $e; }
        $this->identity->audit('invitation_created',(string)$a['user']['id'],$business,$product,$id); return ['message'=>'Invitation sent to the mail transport.','id'=>$id];
    }
    public function accept(array $data): array {
        $user=$this->identity->user(); $token=Request::text($data,'token',64);
        return $this->db->transaction(function () use ($user,$token) {
            $i=$this->db->one('SELECT * FROM be_invitations WHERE token_hash=? FOR UPDATE',[hash('sha256',$token)]);
            if (!$i || $i['accepted_at'] || $i['revoked_at'] || strtotime($i['expires_at'].' UTC')<=time() || $i['email']!==$user['email']) throw new ApiError(400,'invalid_invitation','Invitation is invalid, expired or belongs to another account.');
            // Recheck inviter authority/license at acceptance, not only issuance.
            $actor=$this->db->one("SELECT m.*,bp.owner_membership_id FROM be_product_memberships m JOIN be_business_products bp ON bp.business_id=m.business_id AND bp.product_code=m.product_code WHERE m.user_id=? AND m.business_id=? AND m.product_code=? AND m.status='active'",[$i['inviter_id'],$i['business_id'],$i['product_code']]);
            if (!$actor || !$this->db->one("SELECT id FROM be_entitlements WHERE business_id=? AND product_code=? AND status='active' AND expires_at>UTC_TIMESTAMP()",[$i['business_id'],$i['product_code']])) throw new ApiError(403,'invitation_unavailable','Invitation can no longer grant access.');
            Policy::invitationRole(Policy::effectiveRole($actor,$actor),$i['role']);
            if ($this->db->one('SELECT id FROM be_product_memberships WHERE user_id=? AND business_id=? AND product_code=?',[$user['id'],$i['business_id'],$i['product_code']])) throw new ApiError(409,'membership_exists','Ask the owner to review existing membership.');
            $this->db->query('INSERT INTO be_product_memberships (user_id,business_id,product_code,role) VALUES (?,?,?,?)',[$user['id'],$i['business_id'],$i['product_code'],$i['role']]);
            $this->db->query('UPDATE be_invitations SET accepted_at=UTC_TIMESTAMP() WHERE id=?',[$i['id']]); $this->identity->audit('invitation_accepted',(string)$user['id'],(string)$i['business_id'],$i['product_code']); return ['message'=>'Invitation accepted.'];
        });
    }
    public function revoke(string $product,string $business,string $id): array {
        $a=$this->authorize($product,$business,['owner','manager']);
        $i=$this->db->one('SELECT role FROM be_invitations WHERE id=? AND business_id=? AND product_code=?',[$id,$business,$product]);
        if (!$i) throw new ApiError(404,'not_found','Invitation not found.'); Policy::invitationRole($a['role'],$i['role']);
        $this->db->query('UPDATE be_invitations SET revoked_at=UTC_TIMESTAMP() WHERE id=?',[$id]); return ['message'=>'Invitation revoked.'];
    }
    public function member(string $product,string $business,string $id,array $data): array {
        $a=$this->authorize($product,$business,['owner']);
        return $this->db->transaction(function () use ($a,$product,$business,$id,$data) {
            $bp=$this->db->one('SELECT * FROM be_business_products WHERE business_id=? AND product_code=? FOR UPDATE',[$business,$product]);
            if ((string)$bp['owner_membership_id']!==(string)$a['membership']['id']) throw new ApiError(409,'ownership_changed','Ownership changed. Refresh first.');
            if ((string)$bp['owner_membership_id']===$id) throw new ApiError(409,'owner_transfer_required','Transfer ownership before changing this membership.');
            $role=Request::choice($data,'role',['manager','member','viewer']); $status=Request::choice($data,'status',['active','disabled']);
            $this->db->query('UPDATE be_product_memberships SET role=?,status=? WHERE id=? AND business_id=? AND product_code=?',[$role,$status,$id,$business,$product]); $this->identity->audit('membership_updated',(string)$a['user']['id'],$business,$product,$id); return ['message'=>'Membership updated.'];
        });
    }
    public function transfer(string $product,string $business,array $data): array {
        $a=$this->authorize($product,$business,['owner']); $id=Request::text($data,'membershipId',20);
        return $this->db->transaction(function () use ($a,$product,$business,$id) {
            $bp=$this->db->one('SELECT * FROM be_business_products WHERE business_id=? AND product_code=? FOR UPDATE',[$business,$product]);
            if ((string)$bp['owner_membership_id']!==(string)$a['membership']['id']) throw new ApiError(409,'ownership_changed','Ownership changed. Refresh first.');
            if (!$this->db->one("SELECT id FROM be_product_memberships WHERE id=? AND business_id=? AND product_code=? AND status='active'",[$id,$business,$product])) throw new ApiError(422,'invalid_owner','Select an active member of this business/product.');
            $this->db->query('UPDATE be_business_products SET owner_membership_id=? WHERE business_id=? AND product_code=?',[$id,$business,$product]); $this->identity->audit('ownership_transferred',(string)$a['user']['id'],$business,$product,$id); return ['message'=>'Ownership transferred.'];
        });
    }
    public function typeRequest(string $product,string $business,array $data): array { $a=$this->authorize($product,$business,['owner']); $type=Request::text($data,'businessType',80); $this->db->query('INSERT INTO be_change_requests (business_id,user_id,requested_type) VALUES (?,?,?)',[$business,$a['user']['id'],$type]); return ['message'=>'Change request submitted.']; }
    public function admin(): array { $this->identity->user(true); return ['requests'=>$this->db->all("SELECT r.*,b.name FROM be_change_requests r JOIN be_businesses b ON b.id=r.business_id WHERE r.status='pending' ORDER BY r.id LIMIT 100"),'audit'=>$this->db->all('SELECT * FROM be_audit_events ORDER BY id DESC LIMIT 100'),'plans'=>$this->db->all('SELECT * FROM be_plans')]; }
    public function review(string $id,array $data): array {
        $user=$this->identity->user(true); $status=Request::choice($data,'status',['approved','rejected']);
        return $this->db->transaction(function () use ($id,$status,$user) {
            $r=$this->db->one("SELECT * FROM be_change_requests WHERE id=? AND status='pending' FOR UPDATE",[$id]); if (!$r) throw new ApiError(404,'not_found','Request not found.');
            if ($status==='approved') $this->db->query('UPDATE be_businesses SET business_type=? WHERE id=?',[$r['requested_type'],$r['business_id']]);
            $this->db->query('UPDATE be_change_requests SET status=? WHERE id=?',[$status,$id]); $this->identity->audit('business_type_'.$status,(string)$user['id'],(string)$r['business_id'],null,$id); return ['message'=>'Request reviewed.'];
        });
    }
}
