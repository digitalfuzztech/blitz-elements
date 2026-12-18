<?php
declare(strict_types=1);
namespace Blitz\Http;
use Blitz\Config\Config;
use Blitz\Database\Database;
use Blitz\Security\Session;
use Blitz\Services\{CentralAuth,ProductCatalog};
final class CentralApplication {
    public function __construct(private Database $db,private Config $config,private Session $session,private ?string $correlationId=null) {}
    public function handle(Request $request): array {
        $routes=[
            '/auth/verify-contact'=>['POST'=>'verifyContact'], '/account/email-verification'=>['POST'=>'requestContactVerification'], '/account/trusted-devices'=>['POST'=>'manageTrustedDevices'],'/auth/logout-forget'=>['POST'=>'logoutForget'],'/auth/session'=>['GET'=>'status'], '/auth/login'=>['POST'=>'login'], '/auth/staff-login'=>['POST'=>'login'],
            '/auth/logout'=>['POST'=>'logout'], '/auth/activate'=>['POST'=>'activate'],
            '/auth/forgot-password'=>['POST'=>'forgot'], '/auth/reset-password'=>['POST'=>'reset'],
            '/auth/mfa/enroll'=>['POST'=>'enroll'], '/auth/mfa/verify'=>['POST'=>'verify'],
            '/account/context'=>['GET'=>'context'], '/account/security'=>['GET'=>'security'],
            '/account/reauthenticate'=>['POST'=>'reauthenticate'], '/account/sessions/revoke'=>['POST'=>'revoke'],
            '/account/mfa/reset'=>['POST'=>'resetMfa'], '/account/recovery-codes'=>['POST'=>'recoveryCodes'], '/account/password'=>['POST'=>'changePassword'],
            '/catalog'=>['GET'=>'catalog']
        ];
        if(!str_starts_with($request->path,'/api/v1/')) throw new ApiError(404,'not_found','Endpoint not found.');
        $path=substr($request->path,7);$role=null;
        if(str_starts_with($path,'/administration/')) {
            if(!in_array($request->method,['GET','POST'],true))throw new ApiError(405,'method_not_allowed','Method not supported.');
            if($request->method==='POST')$this->session->verifyCsrf();
            $data=$request->method==='POST'?$request->json():null;
            return (new AdministrationApplication(new \Blitz\Services\Administration($this->db,$this->config,new CentralAuth($this->db,$this->config,$this->session,$this->correlationId),$this->correlationId??bin2hex(random_bytes(12)))))->handle($path,$data);
        }
        if(preg_match('#^/account/verify/(internal_admin|products_admin|main_owner|co_owner|manager|staff)$#D',$path,$m)){$role=$m[1];$routes[$path]=['GET'=>'context'];}
        if(!isset($routes[$path]))throw new ApiError(404,'not_found','Endpoint not available.');
        if(!isset($routes[$path][$request->method]))throw new ApiError(405,'method_not_allowed','HTTP method is not supported.');
        if($request->method!=='GET')$this->session->verifyCsrf();
        $data=$request->method==='GET'?[]:$request->json();
        $auth=new CentralAuth($this->db,$this->config,$this->session,$this->correlationId);
        $action=$routes[$path][$request->method];
        if($action==='catalog')return ['products'=>(new ProductCatalog($this->db))->all(),'plans'=>[]];
        if($action==='status')return $auth->status()+['access'=>['status'=>'anonymous'],'user'=>null];
        if($action==='context')return $auth->context($role);
        return match($action){
            'manageTrustedDevices'=>$auth->manageTrustedDevices($data),'logoutForget'=>$auth->logoutForget(),'verifyContact'=>$auth->verifyContact($data),'requestContactVerification'=>$auth->requestContactVerification(),'login'=>$auth->login($data),'logout'=>$auth->logout(),'activate'=>$auth->activate($data),
            'forgot'=>$auth->forgot($data),'reset'=>$auth->reset($data),'enroll'=>$auth->enroll(),'verify'=>$auth->verify($data),
            'security'=>$auth->security(),'reauthenticate'=>$auth->reauthenticate($data),'revoke'=>$auth->revoke($data),
            'resetMfa'=>$auth->resetMfa(),'recoveryCodes'=>$auth->recoveryCodes(),'changePassword'=>$auth->changePassword($data)
        };
    }
}
