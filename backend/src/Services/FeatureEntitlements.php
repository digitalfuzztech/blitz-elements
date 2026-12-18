<?php
declare(strict_types=1);
namespace Blitz\Services;
use Blitz\Database\Database;
use Blitz\Http\ApiError;
use Blitz\Security\Policy;
final class FeatureEntitlements {
    public function __construct(private Database $db,private Identity $identity) {}
    private function business(string $business): array {
        $user=$this->identity->user();
        if (!$this->db->one("SELECT m.id FROM be_product_memberships m JOIN be_business_products bp ON bp.business_id=m.business_id AND bp.product_code=m.product_code WHERE m.user_id=? AND m.business_id=? AND m.status='active'",[$user['id'],$business])) throw new ApiError(403,'business_access_denied','Active business membership is required.');
        return $user;
    }
    public function evaluate(string $business,string $feature,string $operation='read'): array {
        $user=$this->business($business);
        if (!in_array($operation,['read','write'],true)) throw new ApiError(422,'invalid_operation','Use read or write.');
        $result=['feature'=>$feature,'businessId'=>$business,'eligible'=>false,'operational'=>false,'reason'=>'not_entitled','limits'=>array_fill_keys(ProductCatalog::contract()['limits'],['state'=>'unconfigured','value'=>null])];
        $definition=$this->db->one('SELECT * FROM be_features WHERE code=?',[$feature]);
        if (!$definition) return array_replace($result,['reason'=>'unknown_feature']);
        $catalog=new ProductCatalog($this->db); $module=$catalog->product($definition['module_product']);
        if ($definition['implementation']==='disabled' || !(bool)$module['enabled'] || $module['lifecycle']==='disabled') return array_replace($result,['reason'=>'disabled']);
        $sources=$this->db->all("SELECT e.*,m.role,m.id AS membership_id,bp.owner_membership_id,s.feature_set_id FROM be_entitlements e JOIN be_products p ON p.code=e.product_code JOIN be_product_lifecycle l ON l.product_code=p.code JOIN be_product_memberships m ON m.business_id=e.business_id AND m.product_code=e.product_code AND m.user_id=? JOIN be_business_products bp ON bp.business_id=m.business_id AND bp.product_code=m.product_code LEFT JOIN be_entitlement_feature_sets s ON s.entitlement_id=e.id WHERE e.business_id=? AND m.status='active' AND e.status='active' AND e.expires_at>UTC_TIMESTAMP() AND p.enabled=1 AND l.lifecycle<>'disabled'",[$user['id'],$business]);
        $contributors=[]; $authorized=false;
        foreach ($sources as $source) {
            if (!$this->db->one('SELECT product_code FROM be_product_features WHERE product_code=? AND feature_code=?',[$source['product_code'],$feature])) continue;
            $set=$source['feature_set_id'];
            if ($set) {
                // Snapshot must be published and belong to the original order's exact plan/product.
                if (!$this->db->one("SELECT fs.id FROM be_plan_feature_sets fs JOIN be_orders o ON o.plan_id=fs.plan_id WHERE fs.id=? AND fs.status='published' AND o.id=? AND o.product_code=?",[$set,$source['order_id'],$source['product_code']])) continue;
                if (!$this->db->one('SELECT feature_code FROM be_plan_features WHERE feature_set_id=? AND feature_code=?',[$set,$feature])) continue;
            } else {
                if (!in_array($source['product_code'],['task-manager','whatsapp-ai-chatbot'],true)) continue;
                if ($source['order_id'] && $this->db->one('SELECT order_id FROM be_order_feature_sets WHERE order_id=?',[$source['order_id']])) continue;
            }
            $contributors[]=$source;
            $role=Policy::effectiveRole(['id'=>$source['membership_id'],'role'=>$source['role']],$source);
            // Bundle membership cannot yet stand in for component authority. Phase 4 dependency.
            if ($source['product_code']!=='all-in-one' && in_array($role,$operation==='read' ? ['owner','manager','member','viewer'] : ['owner','manager','member'],true)) $authorized=true;
        }
        if (!$contributors) return $result;
        $result['eligible']=true;
        foreach (ProductCatalog::contract()['limits'] as $code) {
            $values=[];
            foreach ($contributors as $source) {
                $row=$source['feature_set_id'] ? $this->db->one('SELECT limit_state AS state,limit_value AS value FROM be_plan_limits WHERE feature_set_id=? AND limit_code=?',[$source['feature_set_id'],$code]) : null;
                $values[]=$row ? ['state'=>$row['state'],'value'=>$row['value']===null ? null : (string)$row['value']] : ['state'=>'unconfigured','value'=>null];
            }
            $result['limits'][$code]=count($values)===1 ? $values[0] : ['state'=>'conflict','value'=>null];
        }
        $result['operational']=$authorized && $module['operational'] && in_array($module['lifecycle'],['pilot','available'],true) && $definition['implementation']==='available';
        $result['reason']=$result['operational'] ? 'allowed' : (!$authorized ? 'membership_authority_required' : 'not_implemented');
        return $result;
    }
    public function requireFeature(string $business,string $feature,string $operation='read',?string $limit=null): array {
        $result=$this->evaluate($business,$feature,$operation);
        if (!$result['operational']) throw new ApiError(403,'feature_unavailable','This feature is not available for this operation.');
        if ($limit!==null && (!isset($result['limits'][$limit]) || !in_array($result['limits'][$limit]['state'],['limited','unlimited'],true) || ($result['limits'][$limit]['state']==='limited' && (int)$result['limits'][$limit]['value']===0))) throw new ApiError(403,'limit_unconfigured','A configured unambiguous limit is required.');
        return $result; // This is configuration gating only. Metering is Phase 5.
    }
    public function summary(string $business): array {
        $this->business($business); $features=[];
        foreach ($this->db->all('SELECT code FROM be_features ORDER BY code') as $row) $features[]=$this->evaluate($business,$row['code']);
        return ['businessId'=>$business,'features'=>$features];
    }
}
