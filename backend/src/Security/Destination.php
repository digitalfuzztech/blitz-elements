<?php
declare(strict_types=1);
namespace Blitz\Security;
final class Destination {
 public static function resolve(string $role):string {
  return match($role){'internal_admin'=>'/admin/internal','products_admin'=>'/admin/products','main_owner','co_owner','manager','staff'=>'/account/verify/'.$role,default=>'/login'};
 }
}
