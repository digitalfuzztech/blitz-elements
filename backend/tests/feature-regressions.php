<?php
function featureRegressions($db,$config,$session,$identity,$platform,$business): void {
    $user=$identity->user(); $catalog=new \Blitz\Services\ProductCatalog($db); $engine=new \Blitz\Services\FeatureEntitlements($db,$identity);
    $contract=\Blitz\Services\ProductCatalog::contract();
    foreach ($contract['products'] as $product) {
        $actual=$catalog->product($product['id']);
        verify($actual['name']===$product['name'] && $actual['lifecycle']===$product['lifecycle'] && $actual['operational']===$product['operational'],'frontend/backend catalog contract '.$product['id']);
        verify($actual['purchasable']===($product['id']==='task-manager'),'commercial availability '.$product['id']);
    }
    denied(fn()=>$catalog->product('unknown'),404);
    $expected=array_merge(...array_values($contract['features'])); sort($expected);
    verify(array_column($db->all('SELECT code FROM be_features ORDER BY code'),'code')===$expected,'shared feature registry contract');
    foreach ($contract['products'] as $product) {
        $expected=$product['id']==='all-in-one' ? array_merge($contract['features']['whatsapp-ai-chatbot'],$contract['features']['ai-powered-crm'],$contract['features']['all-in-one']) : $contract['features'][$product['id']]; sort($expected);
        verify(array_column($db->all('SELECT feature_code FROM be_product_features WHERE product_code=? ORDER BY feature_code',[$product['id']]),'feature_code')===$expected,'product feature mapping '.$product['id']);
    }
    $db->pdo()->beginTransaction();
    try {
        verify($engine->requireFeature($business,'task_manager.access')['operational'],'existing Task Manager feature remains operational');
        denied(fn()=>$engine->requireFeature($business,'task_manager.access','read','team_members'),403);
        $db->query("UPDATE be_features SET implementation='disabled' WHERE code='task_manager.access'");
        denied(fn()=>$platform->authorize('task-manager',$business),403);
        $db->query("UPDATE be_features SET implementation='available' WHERE code='task_manager.access'");
        // Isolated, rolled-back plan snapshots. No real checkout/price/usage policy seeded.
        $grant=function(string $product,array $features) use ($db,$user,$business): array {
            if (!$db->one('SELECT business_id FROM be_business_products WHERE business_id=? AND product_code=?',[$business,$product])) {
                $db->query("INSERT INTO be_product_memberships(user_id,business_id,product_code,role) VALUES (?,?,?,'member')",[$user['id'],$business,$product]); $membership=$db->id();
                $db->query('INSERT INTO be_business_products(business_id,product_code,owner_membership_id) VALUES (?,?,?)',[$business,$product,$membership]);
            }
            $db->query("INSERT INTO be_plans(product_code,name,amount_minor,currency,duration_days) VALUES (?,'Isolated renewal',1000,'NPR',30)",[$product]); $plan=$db->id();
            $db->query("INSERT INTO be_plan_feature_sets(plan_id,version_number,status) VALUES (?,1,'published')",[$plan]); $set=$db->id();
            foreach ($features as $feature) $db->query('INSERT INTO be_plan_features(feature_set_id,feature_code) VALUES (?,?)',[$set,$feature]);
            $db->query("INSERT INTO be_orders(user_id,plan_id,product_code,business_id,amount_minor,currency,duration_days,request_key,status) VALUES (?,?,?,?,1000,'NPR',30,?,'paid')",[$user['id'],$plan,$product,$business,'isolated-feature-'.bin2hex(random_bytes(8))]); $order=$db->id();
            $db->query('INSERT INTO be_order_feature_sets(order_id,feature_set_id) VALUES (?,?)',[$order,$set]);
            $db->query('INSERT INTO be_entitlements(user_id,product_code,business_id,order_id,expires_at) VALUES (?,?,?,?,?)',[$user['id'],$product,$business,$order,gmdate('Y-m-d H:i:s',time()+86400)]); $entitlement=$db->id();
            $db->query('INSERT INTO be_entitlement_feature_sets(entitlement_id,feature_set_id) VALUES (?,?)',[$entitlement,$set]);
            return ['plan'=>$plan,'set'=>$set,'entitlement'=>$entitlement];
        };
        $wa=$grant('whatsapp-ai-chatbot',$contract['features']['whatsapp-ai-chatbot']);
        foreach ($contract['features']['whatsapp-ai-chatbot'] as $feature) { $r=$engine->evaluate($business,$feature); verify($r['eligible'] && !$r['operational'],'WhatsApp commercial-only '.$feature); }
        verify(!$engine->evaluate($business,'crm.contacts')['eligible'],'WhatsApp does not grant CRM');
        $db->query("UPDATE be_plan_feature_sets SET status='draft' WHERE id=?",[$wa['set']]);
        verify(!$engine->evaluate($business,'whatsapp.access')['eligible'],'unpublished set fails closed');
        $db->query("UPDATE be_plan_feature_sets SET status='published' WHERE id=?",[$wa['set']]);
        $db->query("INSERT INTO be_plan_feature_sets(plan_id,version_number,status) VALUES (?,2,'published')",[$wa['plan']]); $subset=$db->id();
        $db->query("INSERT INTO be_plan_features(feature_set_id,feature_code) VALUES (?,'whatsapp.access')",[$subset]);
        $db->query('UPDATE be_entitlement_feature_sets SET feature_set_id=? WHERE entitlement_id=?',[$subset,$wa['entitlement']]);
        verify($engine->evaluate($business,'whatsapp.access')['eligible'] && !$engine->evaluate($business,'whatsapp.ai_chatbot')['eligible'],'plan subset controls feature eligibility');
        $db->query('UPDATE be_entitlement_feature_sets SET feature_set_id=? WHERE entitlement_id=?',[$wa['set'],$wa['entitlement']]);
        $crm=$grant('ai-powered-crm',$contract['features']['ai-powered-crm']);
        foreach ($contract['features']['ai-powered-crm'] as $feature) verify($engine->evaluate($business,$feature)['eligible'],'CRM feature '.$feature);
        $db->query("UPDATE be_entitlements SET status='revoked' WHERE id=?",[$wa['entitlement']]);
        verify(!$engine->evaluate($business,'whatsapp.access')['eligible'],'CRM alone does not grant WhatsApp');
        $db->query("UPDATE be_entitlements SET status='active' WHERE id=?",[$wa['entitlement']]);
        $db->query('UPDATE be_entitlement_feature_sets SET feature_set_id=? WHERE entitlement_id=?',[$crm['set'],$wa['entitlement']]);
        verify(!$engine->evaluate($business,'whatsapp.access')['eligible'],'foreign-plan snapshot cannot grant features');
        $db->query('UPDATE be_entitlement_feature_sets SET feature_set_id=? WHERE entitlement_id=?',[$wa['set'],$wa['entitlement']]);
        verify(!$engine->evaluate($business,'integration.access')['eligible'],'standalone combination has no integration');
        $bundleFeatures=array_merge($contract['features']['whatsapp-ai-chatbot'],$contract['features']['ai-powered-crm'],$contract['features']['all-in-one']);
        $bundle=$grant('all-in-one',$bundleFeatures);
        $db->query("UPDATE be_entitlements SET status='revoked' WHERE id IN (?,?)",[$wa['entitlement'],$crm['entitlement']]);
        foreach ($bundleFeatures as $feature) { $r=$engine->evaluate($business,$feature); verify($r['eligible'] && !$r['operational'],'bundle eligibility without operation '.$feature); }
        $db->query("UPDATE be_entitlements SET status='revoked' WHERE business_id=? AND product_code='task-manager'",[$business]);
        verify(!$engine->evaluate($business,'task_manager.access')['eligible'],'bundle excludes Task Manager');
        $db->query("UPDATE be_entitlements SET status='revoked' WHERE id=?",[$bundle['entitlement']]);
        verify(!$engine->evaluate($business,'whatsapp.access')['eligible'],'CRM does not replace WhatsApp');
        foreach (['expired','disabled','revoked','suspended'] as $status) {
            $db->query('UPDATE be_entitlements SET status=? WHERE id=?',[$status,$wa['entitlement']]);
            verify(!$engine->evaluate($business,'whatsapp.access')['eligible'],'inactive entitlement '.$status);
        }
        $db->query("UPDATE be_entitlements SET status='active',expires_at='2000-01-01' WHERE id=?",[$wa['entitlement']]);
        verify(!$engine->evaluate($business,'whatsapp.access')['eligible'],'expired time denied');
        $db->query('UPDATE be_entitlements SET expires_at=? WHERE id=?',[gmdate('Y-m-d H:i:s',time()+86400),$wa['entitlement']]);
        foreach (['limited'=>25,'unlimited'=>null,'disabled'=>null,'unconfigured'=>null] as $state=>$value) {
            if ($db->one('SELECT limit_code FROM be_plan_limits WHERE feature_set_id=? AND limit_code=?',[$wa['set'],'messages'])) $db->query('UPDATE be_plan_limits SET limit_state=?,limit_value=? WHERE feature_set_id=? AND limit_code=?',[$state,$value,$wa['set'],'messages']);
            else $db->query('INSERT INTO be_plan_limits(feature_set_id,limit_code,limit_state,limit_value) VALUES (?,?,?,?)',[$wa['set'],'messages',$state,$value]);
            verify($engine->evaluate($business,'whatsapp.access')['limits']['messages']['state']===$state,'limit representation '.$state);
        }
        $db->query("UPDATE be_entitlements SET status='active' WHERE id=?",[$bundle['entitlement']]);
        verify($engine->evaluate($business,'whatsapp.access')['limits']['messages']['state']==='conflict','overlap has no invented quota aggregation');
        verify($engine->evaluate($business,'missing.feature')['reason']==='unknown_feature','unknown feature denied');
        denied(fn()=>$engine->requireFeature($business,'whatsapp.access'),403);
        denied(fn()=>$engine->summary('999999999'),403);
        $db->query("INSERT INTO be_users(email,name,password_hash,status,email_verified_at) VALUES (?,'Isolated feature outsider',?,'active',UTC_TIMESTAMP())",['feature-'.bin2hex(random_bytes(8)).'@example.invalid',password_hash(bin2hex(random_bytes(16)),PASSWORD_DEFAULT)]);
        $outsider=['id'=>$db->id(),'session_version'=>1]; $session->login($outsider);
        denied(fn()=>$engine->summary($business),403); $session->login($user);
        $db->query("UPDATE be_entitlements SET status='active' WHERE business_id=? AND product_code='task-manager'",[$business]);
        $db->query("INSERT INTO be_product_memberships(user_id,business_id,product_code,role) VALUES (?,?,'task-manager','viewer')",[$outsider['id'],$business]);
        $session->login($outsider);
        verify($engine->evaluate($business,'task_manager.access')['operational'],'viewer may read entitled Task Manager');
        denied(fn()=>$engine->requireFeature($business,'task_manager.access','write'),403); $session->login($user);
        $db->query("UPDATE be_product_lifecycle SET operational=0 WHERE product_code='task-manager'");
        verify(!$engine->evaluate($business,'task_manager.access')['operational'],'operational state cannot be bypassed');
        $db->query("UPDATE be_product_lifecycle SET lifecycle='disabled' WHERE product_code='all-in-one'");
        verify(!$engine->evaluate($business,'integration.access')['eligible'],'disabled source lifecycle');
        $db->query("UPDATE be_features SET implementation='disabled' WHERE code='whatsapp.access'");
        verify(!$engine->evaluate($business,'whatsapp.access')['eligible'],'disabled feature');
        $db->query("UPDATE be_features SET implementation='planned' WHERE code='whatsapp.access'");
        $db->query("UPDATE be_products SET enabled=0 WHERE code='whatsapp-ai-chatbot'");
        verify(!$engine->evaluate($business,'whatsapp.access')['eligible'],'disabled module product');
        $db->query("UPDATE be_products SET enabled=1 WHERE code='whatsapp-ai-chatbot'");
        $db->query("UPDATE be_product_memberships SET status='disabled' WHERE business_id=? AND product_code='whatsapp-ai-chatbot'",[$business]);
        verify(!$engine->evaluate($business,'whatsapp.access')['eligible'],'revoked product membership');
        try { $db->query("INSERT INTO be_product_features(product_code,feature_code) VALUES ('all-in-one','crm.access')"); throw new RuntimeException('Duplicate mapping accepted'); }
        catch (\PDOException $e) { verify($e->getCode()==='23000','mapping uniqueness'); }
        // Sale gating is tested even if an operator accidentally enables a future plan.
        foreach ([$wa,$crm,$bundle] as $fixture) { $db->query('UPDATE be_plans SET enabled=1 WHERE id=?',[$fixture['plan']]); denied(fn()=>$catalog->purchasablePlan($fixture['plan']),422); }
        $session->logout(); denied(fn()=>$engine->summary($business),401); $session->login($user);
    } finally { $db->pdo()->rollBack(); $session->login($user); }
    // Actual checkout/reconciliation service with a narrow injected test provider.
    $db->query("INSERT INTO be_plans(product_code,name,amount_minor,currency,duration_days,enabled) VALUES ('task-manager','Isolated renewal',1000,'NPR',30,1)"); $plan=$db->id();
    $provider=new class implements \Blitz\Services\PaymentProvider {
        public int $initiations=0;
        public function initiate(array $order): array { $this->initiations++; return ['reference'=>'isolated-checkout-'.$order['id'],'url'=>'https://test-pay.khalti.com/isolated']; }
        public function lookup(string $reference): array { return ['pidx'=>$reference,'status'=>'Completed','total_amount'=>1000,'transaction_id'=>'isolated-tx-'.$reference]; }
    };
    $payments=new \Blitz\Services\Payments($db,$identity,new \Blitz\Config\Config(['PAYMENT_PROVIDER'=>'khalti']),$provider);
    try {
        $definitions=new \Blitz\Services\PlanConfiguration($db);
        denied(fn()=>$definitions->publish($plan,['features'=>['crm.contacts']]),422);
        denied(fn()=>$definitions->publish($plan,['features'=>['task_manager.access'],'limits'=>['messages'=>['state'=>'limited','value'=>-1]]]),422);
        $version=$definitions->publish($plan,['features'=>['task_manager.access'],'availability'=>'available','intervalUnit'=>'month','intervalCount'=>1,'limits'=>['team_members'=>['state'=>'limited','value'=>3]]]);
        $request=['planId'=>$plan,'businessId'=>$business,'requestKey'=>'isolated-checkout-'.bin2hex(random_bytes(8))];
        $checkout=$payments->create($request); $again=$payments->create($request);
        verify($checkout===$again && $provider->initiations===1,'existing checkout retry stays idempotent for numeric business ID');
        $definitions->publish($plan,['features'=>[],'availability'=>'available']);
        verify($payments->reconcile($checkout['orderId'])['status']==='paid','verified test-provider reconciliation');
        $snapshot=$db->one('SELECT s.feature_set_id FROM be_entitlement_feature_sets s JOIN be_entitlements e ON e.id=s.entitlement_id WHERE e.order_id=?',[$checkout['orderId']]);
        verify((string)$snapshot['feature_set_id']===$version,'paid grant uses checkout version after plan changes');
        $payments->reconcile($checkout['orderId']);
        verify((int)$db->one('SELECT COUNT(*) AS n FROM be_entitlements WHERE order_id=?',[$checkout['orderId']])['n']===1,'reconcile replay one entitlement');
        foreach (['draft','disabled'] as $availability) {
            $db->query('UPDATE be_plan_settings SET availability=? WHERE plan_id=?',[$availability,$plan]);
            denied(fn()=>$payments->create(['planId'=>$plan,'requestKey'=>'isolated-plan-blocked-'.bin2hex(random_bytes(8))]),422);
        }
        $db->query("UPDATE be_plan_settings SET availability='available' WHERE plan_id=?",[$plan]);
        foreach (['whatsapp-ai-chatbot','ai-powered-crm','all-in-one'] as $unavailable) {
            $db->query("INSERT INTO be_plans(product_code,name,amount_minor,currency,duration_days,enabled) VALUES (?,'Isolated renewal',1000,'NPR',30,1)",[$unavailable]); $blocked=$db->id();
            try { denied(fn()=>$payments->create(['planId'=>$blocked,'requestKey'=>'isolated-blocked-'.bin2hex(random_bytes(8))]),422); }
            finally { $db->query('UPDATE be_plans SET enabled=0 WHERE id=?',[$blocked]); }
        }
        verify($provider->initiations===1,'unavailable products never reach provider initiation');
    } finally { $db->query('UPDATE be_plans SET enabled=0 WHERE id=?',[$plan]); }
}
