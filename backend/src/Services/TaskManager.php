<?php
declare(strict_types=1);
namespace Blitz\Services;
use Blitz\Database\Database;
use Blitz\Config\Config;
use Blitz\Http\ApiError;
use Blitz\Http\Request;
use Blitz\Security\Policy;
final class TaskManager {
    public function __construct(private Database $db, private Platform $platform, private Identity $identity, private Config $config) {}
    private function project(string $business,string $id,bool $write=false): array {
        $a=$this->platform->authorize('task-manager',$business); $p=$this->db->one('SELECT * FROM be_projects WHERE id=? AND business_id=?',[$id,$business]);
        if (!$p) throw new ApiError(404,'not_found','Project not found.');
        if (!in_array($a['role'],['owner','manager'],true) && !$this->db->one('SELECT project_id FROM be_project_members WHERE project_id=? AND user_id=?',[$id,$a['user']['id']])) throw new ApiError(403,'project_access_denied','Project access is not permitted.');
        if ($write) Policy::requireRole($a['role'],['owner','manager','member']); return $a+['project'=>$p];
    }
    private function task(string $business,string $id,bool $write=false): array {
        $this->platform->authorize('task-manager',$business);
        $t=$this->db->one('SELECT * FROM be_tasks WHERE id=? AND business_id=?',[$id,$business]); if (!$t) throw new ApiError(404,'not_found','Task not found.'); return $this->project($business,(string)$t['project_id'],$write)+['task'=>$t];
    }
    private function date(array $data,string $key): ?string {
        $v=$data[$key] ?? null; if ($v===null || $v==='') return null;
        if (!is_string($v) || !preg_match('/^\d{4}-\d{2}-\d{2}$/',$v) || !($d=\DateTimeImmutable::createFromFormat('!Y-m-d',$v)) || $d->format('Y-m-d')!==$v) throw new ApiError(422,'validation_failed','Invalid date.',[$key=>'Invalid date.']); return $v;
    }
    public function projects(string $business): array {
        $a=$this->platform->authorize('task-manager',$business); $page=max(1,min(10000,(int)($_GET['page'] ?? 1))); $offset=($page-1)*50;
        $params=[$business]; $filter=''; if (!in_array($a['role'],['owner','manager'],true)) { $filter=' AND EXISTS (SELECT 1 FROM be_project_members pm WHERE pm.project_id=p.id AND pm.user_id=?)'; $params[]=$a['user']['id']; }
        return ['projects'=>$this->db->all("SELECT p.* FROM be_projects p WHERE p.business_id=?$filter ORDER BY p.id DESC LIMIT 50 OFFSET $offset",$params),'page'=>$page];
    }
    public function saveProject(string $business,array $data,?string $id=null): array {
        $a=$this->platform->authorize('task-manager',$business,['owner','manager']); if ($id) $this->project($business,$id,true);
        $name=Request::text($data,'name',160); $description=Request::text($data,'description',10000,false); $status=Request::choice($data,'status',['active','completed','archived']); $start=$this->date($data,'startDate'); $due=$this->date($data,'dueDate');
        if ($start && $due && $start>$due) throw new ApiError(422,'validation_failed','Start date must precede due date.');
        return $this->db->transaction(function () use ($a,$business,$name,$description,$status,$start,$due,$id) {
            if ($id) $this->db->query('UPDATE be_projects SET name=?,description=?,status=?,start_date=?,due_date=? WHERE id=? AND business_id=?',[$name,$description,$status,$start,$due,$id,$business]);
            else { $this->db->query('INSERT INTO be_projects (business_id,name,description,status,start_date,due_date,created_by) VALUES (?,?,?,?,?,?,?)',[$business,$name,$description,$status,$start,$due,$a['user']['id']]); $id=$this->db->id(); $this->db->query('INSERT INTO be_project_members (project_id,user_id) VALUES (?,?)',[$id,$a['user']['id']]); }
            $this->identity->audit('project_saved',(string)$a['user']['id'],$business,'task-manager',$id); return ['id'=>$id];
        });
    }
    public function projectMember(string $business,string $project,array $data): array {
        $a=$this->project($business,$project,true); Policy::requireRole($a['role'],['owner','manager']); $user=Request::text($data,'userId',20);
        if (!$this->db->one("SELECT id FROM be_product_memberships WHERE user_id=? AND business_id=? AND product_code='task-manager' AND status='active'",[$user,$business])) throw new ApiError(422,'invalid_assignee','Select an active product member.');
        $this->db->query('INSERT IGNORE INTO be_project_members (project_id,user_id) VALUES (?,?)',[$project,$user]); $this->identity->audit('project_member_added',(string)$a['user']['id'],$business,'task-manager',$project); return ['message'=>'Project member added.'];
    }
    public function tasks(string $business): array {
        $a=$this->platform->authorize('task-manager',$business); $params=[$business]; $where='t.business_id=?';
        if (!in_array($a['role'],['owner','manager'],true)) { $where.=' AND EXISTS (SELECT 1 FROM be_project_members pm WHERE pm.project_id=t.project_id AND pm.user_id=?)'; $params[]=$a['user']['id']; }
        foreach (['projectId'=>'project_id','status'=>'status','priority'=>'priority','assigneeId'=>'assignee_id'] as $key=>$column) if (isset($_GET[$key]) && $_GET[$key]!=='') { $where.=" AND t.$column=?"; $params[]=substr((string)$_GET[$key],0,40); }
        if (isset($_GET['search']) && $_GET['search']!=='') { $where.=' AND t.title LIKE ?'; $params[]='%'.substr((string)$_GET['search'],0,100).'%'; }
        $sort=match ($_GET['sort'] ?? '') { 'due'=>'t.due_date ASC,t.id DESC','priority'=>'t.priority ASC,t.id DESC',default=>'t.id DESC' };
        $page=max(1,min(10000,(int)($_GET['page'] ?? 1))); $offset=($page-1)*50;
        return ['tasks'=>$this->db->all("SELECT t.*,p.name AS project_name,u.name AS assignee_name FROM be_tasks t JOIN be_projects p ON p.id=t.project_id LEFT JOIN be_users u ON u.id=t.assignee_id WHERE $where ORDER BY $sort LIMIT 50 OFFSET $offset",$params),'page'=>$page];
    }
    public function detail(string $business,string $id): array {
        $a=$this->task($business,$id); $task=$a['task'];
        return ['task'=>$task,'comments'=>$this->db->all('SELECT c.id,c.body,c.created_at,u.name FROM be_comments c JOIN be_users u ON u.id=c.user_id WHERE c.task_id=? ORDER BY c.id LIMIT 200',[$id]),'attachments'=>$this->db->all('SELECT id,original_name,mime_type,size_bytes FROM be_attachments WHERE task_id=?',[$id]),'activity'=>$this->db->all("SELECT event,created_at FROM be_audit_events WHERE resource_id=? AND business_id=? AND product_code='task-manager' AND event LIKE 'task_%' ORDER BY id DESC LIMIT 100",[$id,$business]),'dependencies'=>$this->db->all('SELECT depends_on_id FROM be_task_dependencies WHERE task_id=?',[$id])];
    }
    public function saveTask(string $business,array $data,?string $id=null): array {
        $existing=$id ? $this->task($business,$id,true) : null; $project=$existing ? (string)$existing['task']['project_id'] : Request::text($data,'projectId',20); $a=$this->project($business,$project,true);
        if ($existing && !in_array($a['role'],['owner','manager'],true) && (string)$existing['task']['assignee_id']!==(string)$a['user']['id'] && (string)$existing['task']['created_by']!==(string)$a['user']['id']) throw new ApiError(403,'task_write_denied','Only assigned members or task creators may update this task.');
        $title=Request::text($data,'title',200); $description=Request::text($data,'description',10000,false); $status=Request::choice($data,'status',['todo','in_progress','blocked','done']); $priority=Request::choice($data,'priority',['low','normal','high','urgent']);
        $assignee=Request::text($data,'assigneeId',20,false) ?: null; $parent=Request::text($data,'parentId',20,false) ?: null; $hours=Request::integer($data,'estimateHours',0,100000); $start=$this->date($data,'startDate'); $due=$this->date($data,'dueDate');
        if ($start && $due && $start>$due) throw new ApiError(422,'validation_failed','Start date must precede due date.');
        if ($assignee && !$this->db->one("SELECT pm.user_id FROM be_project_members pm JOIN be_product_memberships m ON m.user_id=pm.user_id WHERE pm.project_id=? AND pm.user_id=? AND m.business_id=? AND m.product_code='task-manager' AND m.status='active'",[$project,$assignee,$business])) throw new ApiError(422,'invalid_assignee','Assignee must be an active project and product member.');
        if (!$existing && $assignee && !in_array($a['role'],['owner','manager'],true) && $assignee!==(string)$a['user']['id']) throw new ApiError(403,'task_assignment_denied','Managers assign tasks to other people.');
        if ($existing && !in_array($a['role'],['owner','manager'],true) && $assignee!==(string)$existing['task']['assignee_id'] && !($assignee===null && $existing['task']['assignee_id']===null)) throw new ApiError(403,'task_assignment_denied','Managers assign tasks.');
        if ($parent && ($parent===$id || !$this->db->one('SELECT id FROM be_tasks WHERE id=? AND project_id=? AND business_id=? AND parent_id IS NULL',[$parent,$project,$business]))) throw new ApiError(422,'invalid_parent','Select a root task in the same project.');
        if ($id && $parent && $this->db->one('SELECT id FROM be_tasks WHERE parent_id=? LIMIT 1',[$id])) throw new ApiError(422,'invalid_parent','A parent task cannot become a subtask.');
        return $this->db->transaction(function () use ($a,$id,$business,$project,$parent,$title,$description,$status,$priority,$assignee,$start,$due,$hours) {
            if ($id) $this->db->query('UPDATE be_tasks SET parent_id=?,title=?,description=?,status=?,priority=?,assignee_id=?,start_date=?,due_date=?,estimate_hours=?,updated_at=UTC_TIMESTAMP() WHERE id=? AND business_id=?',[$parent,$title,$description,$status,$priority,$assignee,$start,$due,$hours,$id,$business]);
            else { $this->db->query('INSERT INTO be_tasks (project_id,business_id,parent_id,title,description,status,priority,assignee_id,start_date,due_date,estimate_hours,created_by) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)',[$project,$business,$parent,$title,$description,$status,$priority,$assignee,$start,$due,$hours,$a['user']['id']]); $id=$this->db->id(); }
            $this->identity->audit('task_saved',(string)$a['user']['id'],$business,'task-manager',$id);
            if ($assignee) $this->db->query("INSERT INTO be_notifications (user_id,business_id,product_code,message) VALUES (?,?,'task-manager',?)",[$assignee,$business,'A task assigned to you was updated.']); return ['id'=>$id];
        });
    }
    public function comment(string $business,string $id,array $data): array { $a=$this->task($business,$id,true); $body=Request::text($data,'body',5000); $this->db->query('INSERT INTO be_comments (task_id,user_id,body) VALUES (?,?,?)',[$id,$a['user']['id'],$body]); $this->identity->audit('task_commented',(string)$a['user']['id'],$business,'task-manager',$id); return ['message'=>'Comment added.']; }
    public function summary(string $business): array {
        $a=$this->platform->authorize('task-manager',$business); $params=[$business]; $scope='';
        if (!in_array($a['role'],['owner','manager'],true)) { $scope=' AND EXISTS (SELECT 1 FROM be_project_members pm WHERE pm.project_id=t.project_id AND pm.user_id=?)'; $params[]=$a['user']['id']; }
        return ['statuses'=>$this->db->all("SELECT t.status,COUNT(*) AS count FROM be_tasks t WHERE t.business_id=?$scope GROUP BY t.status",$params),'workload'=>$this->db->all("SELECT u.name,COUNT(*) AS tasks,SUM(t.estimate_hours) AS hours FROM be_tasks t LEFT JOIN be_users u ON u.id=t.assignee_id WHERE t.business_id=? AND t.status<>'done'$scope GROUP BY t.assignee_id,u.name",$params),'timeline'=>$this->db->all("SELECT t.id,t.title,t.start_date,t.due_date,t.status FROM be_tasks t WHERE t.business_id=?$scope ORDER BY t.due_date LIMIT 200",$params),'notifications'=>$this->db->all("SELECT id,message,read_at,created_at FROM be_notifications WHERE user_id=? AND business_id=? AND product_code='task-manager' ORDER BY id DESC LIMIT 50",[$a['user']['id'],$business])];
    }
    public function upload(string $business,string $id): array {
        $a=$this->task($business,$id,true); $this->identity->throttle('upload'); $file=$_FILES['file'] ?? null;
        if (!$file || $file['error']!==UPLOAD_ERR_OK || $file['size']>5*1024*1024 || !is_uploaded_file($file['tmp_name'])) throw new ApiError(422,'invalid_upload','Upload a file no larger than 5 MB.');
        $mime=(new \finfo(FILEINFO_MIME_TYPE))->file($file['tmp_name']); if (!in_array($mime,['application/pdf','image/png','image/jpeg','text/plain'],true)) throw new ApiError(422,'invalid_upload','Only PDF, PNG, JPEG and plain text attachments are allowed.');
        $dir=$this->config->privateDirectory('UPLOAD_PATH'); $storage=bin2hex(random_bytes(32)); $name=substr(preg_replace('/[^\pL\pN ._-]/u','_',basename($file['name'])),0,160) ?: 'attachment';
        if (!move_uploaded_file($file['tmp_name'],$dir.'/'.$storage)) throw new ApiError(503,'storage_unavailable','Private upload storage is unavailable.'); chmod($dir.'/'.$storage,0600);
        try { $this->db->query('INSERT INTO be_attachments (task_id,user_id,original_name,storage_name,mime_type,size_bytes) VALUES (?,?,?,?,?,?)',[$id,$a['user']['id'],$name,$storage,$mime,$file['size']]); }
        catch (\Throwable $e) { unlink($dir.'/'.$storage); throw $e; } return ['message'=>'Attachment uploaded.'];
    }
    public function dependency(string $business,string $id,array $data): array {
        $a=$this->task($business,$id,true); Policy::requireRole($a['role'],['owner','manager']); $target=Request::text($data,'dependsOnId',20);
        $b=$this->task($business,$target);
        if ($id===$target || (string)$b['task']['project_id']!==(string)$a['task']['project_id']) throw new ApiError(422,'invalid_dependency','Choose another task in the same project.');
        return $this->db->transaction(function () use ($business,$id,$target,$a) {
            $this->db->one('SELECT id FROM be_projects WHERE id=? FOR UPDATE',[$a['task']['project_id']]);
            $edges=$this->db->all('SELECT d.task_id,d.depends_on_id FROM be_task_dependencies d JOIN be_tasks t ON t.id=d.task_id WHERE t.project_id=? LIMIT 2001',[$a['task']['project_id']]);
            if (count($edges)>2000) throw new ApiError(422,'dependency_limit','Project dependency limit reached.');
            $queue=[$target]; $seen=[];
            while ($queue) { $current=array_pop($queue); if ($current===$id) throw new ApiError(422,'dependency_cycle','This dependency would create a cycle.'); if (isset($seen[$current])) continue; $seen[$current]=true; foreach ($edges as $edge) if ((string)$edge['task_id']===$current) $queue[]=(string)$edge['depends_on_id']; }
            $this->db->query('INSERT IGNORE INTO be_task_dependencies (task_id,depends_on_id) VALUES (?,?)',[$id,$target]); $this->identity->audit('task_dependency_added',(string)$a['user']['id'],$business,'task-manager',$id); return ['message'=>'Dependency added.'];
        });
    }
    public function download(string $business,string $id): never {
        $this->platform->authorize('task-manager',$business);
        $file=$this->db->one('SELECT * FROM be_attachments WHERE id=?',[$id]); if (!$file) throw new ApiError(404,'not_found','Attachment not found.'); $this->task($business,(string)$file['task_id']);
        $path=$this->config->privateDirectory('UPLOAD_PATH').'/'.$file['storage_name']; if (!preg_match('/^[a-f0-9]{64}$/',$file['storage_name']) || !is_file($path)) throw new ApiError(404,'not_found','Attachment unavailable.');
        header('Content-Type: application/octet-stream'); header("Content-Disposition: attachment; filename*=UTF-8''".rawurlencode($file['original_name'])); header('Content-Length: '.filesize($path)); readfile($path); exit;
    }
}
