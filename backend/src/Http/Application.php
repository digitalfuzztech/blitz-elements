<?php
declare(strict_types=1);
namespace Blitz\Http;
use Blitz\Config\Config;
use Blitz\Database\Database;
use Blitz\Security\Session;
use Blitz\Services\{Identity,Platform,Payments,TaskManager,WhatsApp};
final class Application {
    private string $requestId;
    public function run(): void {
        $this->requestId=bin2hex(random_bytes(12));
        ini_set('display_errors','0'); header('Content-Type: application/json; charset=utf-8'); header('Cache-Control: no-store'); header('X-Content-Type-Options: nosniff'); header('Referrer-Policy: no-referrer'); header('X-Frame-Options: DENY'); header('X-Request-ID: '.$this->requestId);
        try {
            $request=new Request(); $route=$this->route($request->path,$request->method);
            $config=Config::load(); $config->validate(); $db=new Database($config);
            if ($route['action']==='whatsappWebhook') { $wa=new WhatsApp($config); if ($request->method==='GET') $wa->challenge(); $this->respond($wa->webhook()); return; }
            $session=new Session($config); $identity=new Identity($db,$config,$session); $platform=new Platform($db,$identity,$config); $tasks=new TaskManager($db,$platform,$identity,$config); $payments=new Payments($db,$identity,$config);
            if (!in_array($request->method,['GET','HEAD'],true)) $session->verifyCsrf();
            $action=$route['action']; $args=$route['args']; $data=[];
            if (!in_array($request->method,['GET','HEAD'],true) && $action!=='upload') $data=$request->json();
            $result=match ($action) {
                'session'=>$this->sessionData($identity,$platform,$session),
                'catalog'=>$platform->catalog(),
                'register'=>$identity->register($data), 'login'=>$identity->login($data), 'staffLogin'=>$identity->login($data,true),
                'forgot'=>$identity->forgot($data), 'reset'=>$identity->consume($data,'reset'), 'verify'=>$identity->consume($data,'verify'),
                'logout'=>$this->logout($session), 'portal'=>$platform->portal(), 'setup'=>$platform->setup($data),
                'profile'=>$identity->profile($data), 'password'=>$identity->changePassword($data),
                'accept'=>$platform->accept($data), 'checkout'=>$payments->create($data), 'reconcile'=>$payments->reconcile($args[0]),
                'settings'=>$platform->settings($args[0],$args[1]), 'updateSettings'=>$platform->updateSettings($args[0],$args[1],$data),
                'invite'=>$platform->invite($args[0],$args[1],$data), 'revoke'=>$platform->revoke($args[0],$args[1],$args[2]),
                'member'=>$platform->member($args[0],$args[1],$args[2],$data), 'transfer'=>$platform->transfer($args[0],$args[1],$data), 'typeRequest'=>$platform->typeRequest($args[0],$args[1],$data),
                'projects'=>$tasks->projects($args[0]), 'newProject'=>$tasks->saveProject($args[0],$data), 'project'=>$tasks->saveProject($args[0],$data,$args[1]), 'projectMember'=>$tasks->projectMember($args[0],$args[1],$data),
                'tasks'=>$tasks->tasks($args[0]), 'newTask'=>$tasks->saveTask($args[0],$data), 'task'=>$tasks->detail($args[0],$args[1]), 'updateTask'=>$tasks->saveTask($args[0],$data,$args[1]),
                'comment'=>$tasks->comment($args[0],$args[1],$data), 'summary'=>$tasks->summary($args[0]), 'upload'=>$tasks->upload($args[0],$args[1]), 'download'=>$tasks->download($args[0],$args[1]),
                'dependency'=>$tasks->dependency($args[0],$args[1],$data),
                'chatbot'=>$this->chatbot($platform,$args[0]), 'admin'=>$platform->admin(), 'review'=>$platform->review($args[0],$data),
                default=>throw new ApiError(404,'not_found','Endpoint not found.')
            };
            $this->respond($result);
        } catch (ApiError $e) { if ($e->status===429) header('Retry-After: 900'); $this->respond(['error'=>['code'=>$e->errorCode,'message'=>$e->getMessage(),'fields'=>(object)$e->fields]],$e->status); }
        catch (\Throwable $e) {
            // Class and correlation only, never exception text, request body or tokens.
            error_log('Blitz request '.$this->requestId.' failed: '.get_class($e));
            $this->respond(['error'=>['code'=>'service_unavailable','message'=>'The service is unavailable. Please retry later.']],503);
        }
    }
    private function respond(array $body,int $status=200): void { http_response_code($status); echo json_encode($body+['requestId'=>$this->requestId],JSON_UNESCAPED_SLASHES|JSON_THROW_ON_ERROR); }
    private function logout(Session $s): array { $s->logout(); return ['message'=>'Signed out.']; }
    private function sessionData(Identity $i,Platform $p,Session $s): array {
        if (!isset($_SESSION['user_id'])) return ['access'=>['status'=>'anonymous'],'user'=>null,'csrfToken'=>$s->csrf()];
        $staff=($_SESSION['principal'] ?? '')==='staff'; $user=$i->user($staff);
        return ['access'=>$staff ? ['status'=>'platform-staff','administratorId'=>(string)$user['id']] : $p->access($user),'user'=>$user,'csrfToken'=>$s->csrf()];
    }
    private function chatbot(Platform $p,string $business): array { $a=$p->authorize('whatsapp-ai-chatbot',$business); return ['role'=>$a['role'],'integrationStatus'=>'unconfigured','message'=>'WhatsApp provider accounts and phone-to-business mapping must be configured before messaging is enabled.']; }
    public function route(string $path,string $method): array {
        $fixed=[
            '/auth/session'=>['GET'=>'session'], '/catalog'=>['GET'=>'catalog'], '/auth/register'=>['POST'=>'register'],
            '/auth/login'=>['POST'=>'login'], '/auth/staff-login'=>['POST'=>'staffLogin'], '/auth/logout'=>['POST'=>'logout'],
            '/auth/forgot-password'=>['POST'=>'forgot'], '/auth/reset-password'=>['POST'=>'reset'], '/auth/verify-email'=>['POST'=>'verify'],
            '/portal'=>['GET'=>'portal'], '/businesses'=>['POST'=>'setup'], '/invitations/accept'=>['POST'=>'accept'], '/orders'=>['POST'=>'checkout'],
            '/account/profile'=>['PATCH'=>'profile'], '/account/password'=>['POST'=>'password'],
            '/admin'=>['GET'=>'admin'], '/webhooks/whatsapp'=>['GET'=>'whatsappWebhook','POST'=>'whatsappWebhook']
        ];
        if (!str_starts_with($path,'/api/v1/')) throw new ApiError(404,'not_found','Endpoint not found.'); $relative=substr($path,7);
        $routes=$fixed[$relative] ?? null; $args=[];
        if (!$routes && preg_match('#^/orders/(\d+)/reconcile$#',$relative,$m)) { $routes=['POST'=>'reconcile']; $args=[$m[1]]; }
        if (!$routes && preg_match('#^/admin/requests/(\d+)$#',$relative,$m)) { $routes=['PATCH'=>'review']; $args=[$m[1]]; }
        if (!$routes && preg_match('#^/products/(task-manager|whatsapp-ai-chatbot)/businesses/(\d+)/(settings|invitations|transfer-owner|type-request)(?:/(\d+))?$#',$relative,$m)) {
            $args=[$m[1],$m[2]]; if (isset($m[4])) $args[]=$m[4];
            $routes=match ($m[3]) { 'settings'=>['GET'=>'settings','PATCH'=>'updateSettings'], 'invitations'=>isset($m[4]) ? ['DELETE'=>'revoke'] : ['POST'=>'invite'], 'transfer-owner'=>['POST'=>'transfer'], 'type-request'=>['POST'=>'typeRequest'] };
        }
        if (!$routes && preg_match('#^/products/(task-manager|whatsapp-ai-chatbot)/businesses/(\d+)/members/(\d+)$#',$relative,$m)) { $args=[$m[1],$m[2],$m[3]]; $routes=['PATCH'=>'member']; }
        if (!$routes && preg_match('#^/products/whatsapp-ai-chatbot/businesses/(\d+)/dashboard$#',$relative,$m)) { $args=[$m[1]]; $routes=['GET'=>'chatbot']; }
        if (!$routes && preg_match('#^/products/task-manager/businesses/(\d+)/(projects|tasks|summary|attachments)(?:/(\d+))?(?:/(comments|attachments|members|dependencies))?$#',$relative,$m)) {
            $args=[$m[1]]; if (isset($m[3]) && $m[3]!=='') $args[]=$m[3];
            $routes=match ($m[2]) { 'summary'=>['GET'=>'summary'],'attachments'=>isset($m[3]) ? ['GET'=>'download'] : [],'projects'=>isset($m[4]) ? ($m[4]==='members' ? ['POST'=>'projectMember'] : []) : (isset($m[3]) ? ['PATCH'=>'project'] : ['GET'=>'projects','POST'=>'newProject']), 'tasks'=>isset($m[4]) ? match ($m[4]) { 'comments'=>['POST'=>'comment'],'attachments'=>['POST'=>'upload'],'dependencies'=>['POST'=>'dependency'],default=>[] } : (isset($m[3]) ? ['GET'=>'task','PATCH'=>'updateTask'] : ['GET'=>'tasks','POST'=>'newTask']) };
        }
        if (!$routes) throw new ApiError(404,'not_found','Endpoint not found.');
        if (!isset($routes[$method])) { header('Allow: '.implode(', ',array_keys($routes))); throw new ApiError(405,'method_not_allowed','HTTP method is not supported.'); }
        return ['action'=>$routes[$method],'args'=>$args];
    }
}
