<?php
declare(strict_types=1);
namespace Blitz\Http;
use Blitz\Services\Administration;
final class AdministrationApplication {
 public function __construct(private Administration $admin){}
 public function handle(string $path,?array $data):array{
  try{return $this->dispatch($path,$data);}catch(ApiError $e){$this->admin->recordFailure($path,$e->status);throw $e;}
 }
 private function dispatch(string $path,?array $data):array{
  if($data===null){return match($path){
   '/administration/bootstrap'=>$this->admin->bootstrap(),'/administration/internal/overview'=>$this->admin->overview(true),'/administration/products/overview'=>$this->admin->overview(false),
   '/administration/subscribers'=>$this->admin->subscribers(),'/administration/businesses'=>$this->admin->businesses(),'/administration/members'=>$this->admin->members(),'/administration/invitations'=>$this->admin->invitations(),'/administration/catalogue'=>$this->admin->catalogue(),'/administration/security'=>$this->admin->securityEvents(),'/administration/legacy'=>$this->admin->legacy(),'/administration/audit'=>$this->admin->audits(),'/administration/activities'=>$this->admin->audits(true),'/administration/notifications'=>$this->admin->notifications(),'/administration/profile'=>$this->admin->profile(),
   default=>$this->detail($path)
  };}
  if($path==='/administration/invitations')return $this->admin->invitations(null,$data);
  if($path==='/administration/notifications')return $this->admin->notifications($data);
  if($path==='/administration/profile')return $this->admin->profile($data);
  if(preg_match('#^/administration/subscribers/(\d+)/(status|sessions)$#D',$path,$m))return $m[2]==='status'?$this->admin->statusChange('user',$m[1],$data):$this->admin->revokeSessions($m[1],$data);
  if(preg_match('#^/administration/businesses/(\d+)/status$#D',$path,$m))return $this->admin->statusChange('business',$m[1],$data);
  if(preg_match('#^/administration/invitations/([a-f0-9]{32})$#D',$path,$m))return $this->admin->invitations($m[1],$data);
  if(preg_match('#^/administration/catalogue/([a-z0-9-]+)$#D',$path,$m))return $this->admin->catalogue($m[1],$data);
  if(preg_match('#^/administration/legacy/(\d+)$#D',$path,$m))return $this->admin->legacy($m[1],$data);
  throw new ApiError(404,'not_found','Administrative endpoint unavailable.');
 }
 private function detail(string $path):array{if(preg_match('#^/administration/(subscribers|businesses)/(\d+)$#D',$path,$m))return $m[1]==='subscribers'?$this->admin->subscribers($m[2]):$this->admin->businesses($m[2]);throw new ApiError(404,'not_found','Administrative endpoint unavailable.');}
}
