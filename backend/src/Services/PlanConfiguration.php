<?php
declare(strict_types=1);
namespace Blitz\Services;
use Blitz\Database\Database;
use Blitz\Http\ApiError;
final class PlanConfiguration {
    public function __construct(private Database $db) {}
    // Trusted CLI only. Published sets are append-only; prior orders keep their snapshot.
    public function publish(string $plan,array $data): string {
        $features=$data['features'] ?? null; $limits=$data['limits'] ?? [];
        $unit=$data['intervalUnit'] ?? 'custom'; $count=$data['intervalCount'] ?? null; $availability=$data['availability'] ?? 'draft';
        if (!is_array($features) || !array_is_list($features) || count($features)!==count(array_unique($features,SORT_REGULAR)) || !is_array($limits)
            || !in_array($unit,['day','month','year','custom'],true) || ($unit!=='custom' && (!is_int($count) || $count<1))
            || ($unit==='custom' && $count!==null) || !in_array($availability,['draft','available','disabled'],true)) throw new ApiError(422,'invalid_plan_configuration','Invalid plan definition.');
        return $this->db->transaction(function() use ($plan,$features,$limits,$unit,$count,$availability) {
            $p=$this->db->one('SELECT * FROM be_plans WHERE id=? FOR UPDATE',[$plan]);
            if (!$p) throw new ApiError(404,'not_found','Plan not found.');
            if ($availability==='available' && !(new ProductCatalog($this->db))->product($p['product_code'])['purchasable']) throw new ApiError(422,'product_unavailable','This product cannot be sold.');
            foreach ($features as $feature) if (!is_string($feature) || !$this->db->one('SELECT feature_code FROM be_product_features WHERE product_code=? AND feature_code=?',[$p['product_code'],$feature])) throw new ApiError(422,'invalid_feature','Feature does not belong to this product.');
            foreach ($limits as $code=>$limit) {
                if (!in_array($code,ProductCatalog::contract()['limits'],true) || !is_array($limit) || !in_array($limit['state'] ?? '',['unconfigured','disabled','limited','unlimited'],true)
                    || (($limit['state'] ?? '')==='limited' ? (!is_int($limit['value'] ?? null) || $limit['value']<0) : (($limit['value'] ?? null)!==null))) throw new ApiError(422,'invalid_limit','Invalid limit configuration.');
            }
            $last=$this->db->one('SELECT MAX(version_number) AS version FROM be_plan_feature_sets WHERE plan_id=?',[$plan]);
            $this->db->query("INSERT INTO be_plan_feature_sets(plan_id,version_number,status) VALUES (?,?,'published')",[$plan,(int)$last['version']+1]); $set=$this->db->id();
            foreach ($features as $feature) $this->db->query('INSERT INTO be_plan_features(feature_set_id,feature_code) VALUES (?,?)',[$set,$feature]);
            foreach ($limits as $code=>$limit) $this->db->query('INSERT INTO be_plan_limits(feature_set_id,limit_code,limit_state,limit_value) VALUES (?,?,?,?)',[$set,$code,$limit['state'],$limit['value'] ?? null]);
            if ($this->db->one('SELECT plan_id FROM be_plan_settings WHERE plan_id=?',[$plan])) $this->db->query('UPDATE be_plan_settings SET availability=?,interval_unit=?,interval_count=?,active_feature_set_id=? WHERE plan_id=?',[$availability,$unit,$count,$set,$plan]);
            else $this->db->query('INSERT INTO be_plan_settings(plan_id,availability,interval_unit,interval_count,active_feature_set_id) VALUES (?,?,?,?,?)',[$plan,$availability,$unit,$count,$set]);
            $this->db->query("INSERT INTO be_audit_events(event,product_code,resource_id) VALUES ('plan_definition_cli_published',?,?)",[$p['product_code'],$plan]);
            return $set;
        });
    }
}
