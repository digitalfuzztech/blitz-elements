<?php
// Included only after isolatedDatabase() verifies target identity and restricted grants.
// Unique fixtures are retained. No reset/delete/drop and no external provider calls.
function platformRegressions($db, $config, $session, $identity, $platform, $tasks, $owner, $business, $project, $task): void {
    $userId = (string)$owner['id'];
    $identity->register(['email'=>$owner['email'],'name'=>'Duplicate','password'=>bin2hex(random_bytes(16))]);
    verify((int)$db->one('SELECT COUNT(*) AS n FROM be_users WHERE email=?',[$owner['email']])['n']===1,'duplicate registration does not duplicate identity');
    denied(fn()=>$identity->login(['email'=>$owner['email'],'password'=>'invalid-password']),401);
    $identity->forgot(['email'=>$owner['email']]);
    $reset = null;
    foreach (glob($config->privateDirectory('MAIL_SPOOL_PATH').'/*.json') as $file) {
        $mail=json_decode(file_get_contents($file),true);
        if (($mail['to'] ?? '')===$owner['email'] && str_contains($mail['body'],'/reset-password')) {
            parse_str(parse_url($mail['body'],PHP_URL_QUERY),$query); $reset=$query['token'];
        }
    }
    verify(is_string($reset),'password reset uses private spool');
    $newPassword=bin2hex(random_bytes(16));
    $identity->consume(['token'=>$reset,'password'=>$newPassword],'reset');
    denied(fn()=>$identity->user(),401);
    denied(fn()=>$identity->consume(['token'=>$reset,'password'=>$newPassword],'reset'),400);
    $expired=bin2hex(random_bytes(32));
    $db->query("INSERT INTO be_tokens(user_id,kind,token_hash,expires_at) VALUES (?,'reset',?,'2000-01-01')",[$userId,hash('sha256',$expired)]);
    denied(fn()=>$identity->consume(['token'=>$expired,'password'=>$newPassword],'reset'),400);
    $identity->login(['email'=>$owner['email'],'password'=>$newPassword]);
    $owner=$identity->user(); // Password reset incremented the session version.
    $db->query("UPDATE be_users SET status='disabled' WHERE id=?",[$userId]);
    denied(fn()=>$identity->user(),401);
    $db->query("UPDATE be_users SET status='active' WHERE id=?",[$userId]);
    $identity->login(['email'=>$owner['email'],'password'=>$newPassword]);

    // Separate users and businesses, plus member/viewer roles in business A.
    $actors=[];
    foreach (['other','member','viewer'] as $role) {
        $email=$role.'-'.bin2hex(random_bytes(8)).'@example.invalid';
        $db->query("INSERT INTO be_users(email,name,password_hash,status,email_verified_at) VALUES (?,?,?,'active',UTC_TIMESTAMP())",[$email,$role,password_hash(bin2hex(random_bytes(16)),PASSWORD_DEFAULT)]);
        $actors[$role]=['id'=>$db->id(),'session_version'=>1,'email'=>$email];
    }
    $session->login($actors['other']);
    $db->query("INSERT INTO be_entitlements(user_id,product_code,expires_at) VALUES (?,'task-manager',?)",[$actors['other']['id'],gmdate('Y-m-d H:i:s',time()+86400)]);
    $otherBusiness=$platform->setup(['product'=>'task-manager','name'=>'Isolated B','businessType'=>'Test','currency'=>'NPR','annualAmountMinor'=>0,'staffCount'=>1,'timezone'=>'UTC'])['businessId'];
    $otherProject=$tasks->saveProject($otherBusiness,['name'=>'B','description'=>'','status'=>'active'])['id'];
    denied(fn()=>$tasks->detail($business,$task),403);
    $session->login($owner);
    denied(fn()=>$tasks->projects($otherBusiness),403);
    denied(fn()=>$tasks->saveTask($business,['projectId'=>$otherProject]),404);
    foreach (['member','viewer'] as $role) {
        $platform->invite('task-manager',$business,['email'=>$actors[$role]['email'],'role'=>$role]);
        $invite=null;
        foreach (glob($config->privateDirectory('MAIL_SPOOL_PATH').'/*.json') as $file) {
            $mail=json_decode(file_get_contents($file),true);
            if (($mail['to'] ?? '')===$actors[$role]['email']) { parse_str(parse_url($mail['body'],PHP_URL_QUERY),$query); $invite=$query['token']; }
        }
        $session->login($actors[$role]); $platform->accept(['token'=>$invite]);
        denied(fn()=>$platform->accept(['token'=>$invite]),400);
        denied(fn()=>$tasks->detail($business,$task),403); // Not yet a project member
        $session->login($owner); $tasks->projectMember($business,$project,['userId'=>$actors[$role]['id']]);
        $session->login($actors[$role]); verify((string)$tasks->detail($business,$task)['task']['id']===(string)$task,'authorized project reader');
        denied(fn()=>$tasks->saveProject($business,[]),403);
        denied(fn()=>$platform->updateSettings('task-manager',$business,[]),403);
        if ($role==='viewer') denied(fn()=>$tasks->comment($business,$task,['body'=>'denied']),403);
        else $tasks->comment($business,$task,['body'=>'allowed member comment']);
        $session->login($owner);
    }
    $assignment=['projectId'=>$project,'title'=>'Assigned task','description'=>'','status'=>'in_progress','priority'=>'high','estimateHours'=>2,'assigneeId'=>$actors['member']['id']];
    $assigned=$tasks->saveTask($business,$assignment)['id'];
    verify((string)$tasks->detail($business,$assigned)['task']['assignee_id']===(string)$actors['member']['id'],'active project member assignment');
    $foreignAssignment=$assignment; $foreignAssignment['assigneeId']=$actors['other']['id'];
    denied(fn()=>$tasks->saveTask($business,$foreignAssignment),422);
    $_GET=['status'=>'in_progress','assigneeId'=>$actors['member']['id'],'projectId'=>$project];
    verify(count($tasks->tasks($business)['tasks'])===1,'task status/project/assignee filtering'); $_GET=[];
    $session->login($actors['other']);
    denied(fn()=>$platform->settings('task-manager',$business),403);
    denied(fn()=>$platform->invite('task-manager',$business,['email'=>'x@example.invalid','role'=>'viewer']),403);
    denied(fn()=>$platform->member('task-manager',$business,'1',['role'=>'manager','status'=>'active']),403);
    denied(fn()=>$tasks->saveTask($business,$assignment,$assigned),403);
    $session->login($owner);
    $expiredInvite=bin2hex(random_bytes(32));
    $db->query("INSERT INTO be_invitations(business_id,product_code,email,role,inviter_id,token_hash,expires_at) VALUES (?,'task-manager',?,'viewer',?,?,'2000-01-01')",[$business,$actors['other']['email'],$userId,hash('sha256',$expiredInvite)]);
    $session->login($actors['other']); denied(fn()=>$platform->accept(['token'=>$expiredInvite]),400);
    $session->login($actors['member']);
    $db->query("UPDATE be_product_memberships SET status='disabled' WHERE user_id=? AND business_id=?",[$actors['member']['id'],$business]);
    denied(fn()=>$tasks->detail($business,$task),403);
    $session->login($owner); denied(fn()=>$platform->admin(),403);
    $db->query('INSERT INTO be_platform_administrators(user_id) VALUES (?)',[$userId]);
    $session->login($owner,'staff'); verify(is_array($platform->admin()['plans']),'separate platform staff authority');
    denied(fn()=>$platform->authorize('task-manager',$business),403);
    $session->login($owner);

    verify(array_column($db->all('SELECT code FROM be_products ORDER BY code'),'code')===['task-manager','whatsapp-ai-chatbot'],'legacy product seeds only');
    verify(count($db->all("SELECT * FROM information_schema.REFERENTIAL_CONSTRAINTS WHERE CONSTRAINT_SCHEMA=DATABASE() AND TABLE_NAME='be_tasks'"))>=4,'task foreign keys exist');
    verify(count($db->all("SHOW INDEX FROM be_entitlements WHERE Key_name='order_id' AND Non_unique=0"))>0,'order entitlement uniqueness');
    require_once __DIR__.'/renewal-regressions.php';
    renewalRegressions($db,$config,$identity,$owner,$business);
}
