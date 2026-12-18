<?php
declare(strict_types=1);
namespace Blitz\Services;
use Blitz\Database\Database;
use Blitz\Config\Config;
use Blitz\Http\ApiError;
use Blitz\Http\Request;
final class Payments {
    public function __construct(private Database $db, private Identity $identity, private Config $config,private ?PaymentProvider $provider=null) {}
    public function create(array $data): array {
        $user=$this->identity->user(); $plan=Request::text($data,'planId',20); $key=Request::text($data,'requestKey',80); $business=Request::text($data,'businessId',20,false) ?: null; $this->identity->throttle('checkout');
        (new ProductCatalog($this->db))->purchasablePlan($plan);
        // Provider and approved catalog must exist; clients supply neither amounts nor currency.
        if ($this->config->get('PAYMENT_PROVIDER')!=='khalti') throw new ApiError(503,'payments_unavailable','Payments are not configured.');
        $order=$this->db->transaction(function () use ($user,$plan,$key,$business) {
            $existing=$this->db->one('SELECT * FROM be_orders WHERE user_id=? AND request_key=? FOR UPDATE',[$user['id'],$key]);
            if ($existing) { if ((string)$existing['plan_id']!==$plan || ($existing['business_id']===null ? null : (string)$existing['business_id'])!==$business) throw new ApiError(409,'idempotency_conflict','This checkout key belongs to another purchase.'); return $existing; }
            $p=$this->db->one('SELECT p.* FROM be_plans p JOIN be_products c ON c.code=p.product_code WHERE p.id=? AND p.enabled=1 AND c.enabled=1 FOR UPDATE',[$plan]);
            $purchasePlan=(new ProductCatalog($this->db))->purchasablePlan($plan);
            if (!$p || (int)$p['amount_minor']<1 || (int)$p['duration_days']<1) throw new ApiError(422,'invalid_plan','Select an approved purchasable plan.');
            // Owners may renew an expired license, but purchase never creates membership.
            if ($business && !$this->db->one("SELECT m.id FROM be_business_products bp JOIN be_product_memberships m ON m.id=bp.owner_membership_id WHERE bp.business_id=? AND bp.product_code=? AND m.user_id=? AND m.status='active' FOR UPDATE",[$business,$p['product_code'],$user['id']])) throw new ApiError(403,'renewal_denied','Only the product business owner may purchase its renewal.');
            $this->db->query('INSERT INTO be_orders (user_id,plan_id,product_code,business_id,amount_minor,currency,duration_days,request_key) VALUES (?,?,?,?,?,?,?,?)',[$user['id'],$plan,$p['product_code'],$business,$p['amount_minor'],$p['currency'],$p['duration_days'],$key]); $id=$this->db->id();
            if ($purchasePlan['active_feature_set_id']) $this->db->query('INSERT INTO be_order_feature_sets (order_id,feature_set_id) VALUES (?,?)',[$id,$purchasePlan['active_feature_set_id']]);
            $this->db->query("INSERT INTO be_payments (order_id,provider) VALUES (?,'khalti')",[$id]); return $this->db->one('SELECT * FROM be_orders WHERE id=?',[$id]);
        });
        $payment=$this->db->one('SELECT * FROM be_payments WHERE order_id=?',[$order['id']]);
        if ($payment['provider_reference']) return ['orderId'=>(string)$order['id'],'url'=>$payment['payment_url']];
        // Never blindly retry a network-uncertain initiation. Private reconciliation is required.
        $claimed=$this->db->query("UPDATE be_payments SET status='sending' WHERE order_id=? AND status='initiating'",[$order['id']])->rowCount();
        if (!$claimed) throw new ApiError(409,'checkout_pending','Checkout initiation requires reconciliation. Do not pay twice.');
        $result=($this->provider ?? new Khalti($this->config))->initiate($order);
        $this->db->query("UPDATE be_payments SET provider_reference=?,payment_url=?,status='pending' WHERE order_id=?",[$result['reference'],$result['url'],$order['id']]); return ['orderId'=>(string)$order['id'],'url'=>$result['url']];
    }
    public function reconcile(string $id): array {
        $user=$this->identity->user(); $order=$this->db->one('SELECT o.*,p.provider_reference FROM be_orders o JOIN be_payments p ON p.order_id=o.id WHERE o.id=? AND o.user_id=?',[$id,$user['id']]);
        if (!$order || !$order['provider_reference']) throw new ApiError(404,'not_found','Order or provider reference not found.');
        $this->identity->throttle('payment-lookup'); $result=($this->provider ?? new Khalti($this->config))->lookup($order['provider_reference']);
        return $this->apply($order,$result);
    }
    public function apply(array $order,array $result): array {
        return $this->db->transaction(function () use ($order,$result) {
            $locked=$this->db->one('SELECT * FROM be_orders WHERE id=? FOR UPDATE',[$order['id']]);
            if (Khalti::verified($result,$locked,$order['provider_reference'])) {
                // Refund/dispute/revocation is terminal until reviewed, never undone by a replay.
                if (!in_array($locked['status'],['pending','paid'],true)) throw new ApiError(409,'payment_state_conflict','This payment requires review.');
                if ($locked['status']!=='paid') {
                    $this->db->query("UPDATE be_orders SET status='paid' WHERE id=?",[$order['id']]);
                    $this->db->query("UPDATE be_payments SET status='completed',transaction_reference=?,updated_at=UTC_TIMESTAMP() WHERE order_id=?",[$result['transaction_id'],$order['id']]);
                    $from=time();
                    if ($locked['business_id']) {
                        // Distinct orders renewing the same business/product must serialize.
                        // A locking read below sees the latest committed expiry, even under
                        // MySQL REPEATABLE READ; a snapshot MAX() could miss another renewal.
                        $this->db->one('SELECT business_id FROM be_business_products WHERE business_id=? AND product_code=? FOR UPDATE',[$locked['business_id'],$locked['product_code']]);
                        $current=$this->db->one("SELECT expires_at FROM be_entitlements WHERE business_id=? AND product_code=? AND status='active' ORDER BY expires_at DESC LIMIT 1 FOR UPDATE",[$locked['business_id'],$locked['product_code']]);
                        if ($current) $from=max($from,strtotime($current['expires_at'].' UTC'));
                    }
                    $this->db->query('INSERT INTO be_entitlements (user_id,product_code,business_id,order_id,expires_at) VALUES (?,?,?,?,?)',[$locked['user_id'],$locked['product_code'],$locked['business_id'],$locked['id'],gmdate('Y-m-d H:i:s',$from+86400*(int)$locked['duration_days'])]);
                    $entitlement=$this->db->id();
                    $snapshot=$this->db->one("SELECT s.feature_set_id FROM be_order_feature_sets s JOIN be_plan_feature_sets fs ON fs.id=s.feature_set_id WHERE s.order_id=? AND fs.plan_id=? AND fs.status='published'",[$locked['id'],$locked['plan_id']]);
                    if ($snapshot) $this->db->query('INSERT INTO be_entitlement_feature_sets (entitlement_id,feature_set_id) VALUES (?,?)',[$entitlement,$snapshot['feature_set_id']]);
                    $this->identity->audit('payment_verified',(string)$locked['user_id'],null,$locked['product_code'],(string)$locked['id']);
                }
                $this->db->query('UPDATE be_payments SET updated_at=UTC_TIMESTAMP() WHERE order_id=?',[$locked['id']]);
                return ['status'=>'paid'];
            }
            $status=$result['status'] ?? '';
            if (($result['pidx'] ?? '')!==$order['provider_reference']) throw new ApiError(502,'payment_mismatch','Provider reference mismatch.');
            if (in_array($status,['Refunded','Partially refunded','User canceled','Expired'],true)) {
                $new=in_array($status,['Refunded','Partially refunded'],true) ? 'refunded' : 'canceled';
                $this->db->query('UPDATE be_orders SET status=? WHERE id=?',[$new,$locked['id']]);
                $this->db->query("UPDATE be_entitlements SET status='revoked' WHERE order_id=?",[$locked['id']]);
                $this->db->query('UPDATE be_payments SET status=?,updated_at=UTC_TIMESTAMP() WHERE order_id=?',[$new,$locked['id']]);
                return ['status'=>$new];
            }
            if ($status==='Completed') throw new ApiError(409,'payment_mismatch','Payment amount or currency does not match.');
            $this->db->query('UPDATE be_payments SET updated_at=UTC_TIMESTAMP() WHERE order_id=?',[$locked['id']]);
            return ['status'=>'pending'];
        });
    }
}
