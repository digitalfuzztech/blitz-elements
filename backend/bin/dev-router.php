<?php
// Local-only PHP built-in-server router. Not an Apache validation or production server.
declare(strict_types=1);
$path=parse_url($_SERVER['REQUEST_URI'] ?? '/',PHP_URL_PATH) ?: '/';
if ($path==='/api' || str_starts_with($path,'/api/')) { require dirname(__DIR__).'/public/index.php'; return true; }
$root=realpath(dirname(__DIR__,2).'/dist/shared-hosting');
if (!$root) { http_response_code(503); echo 'Build shared-hosting frontend first.'; return true; }
$decoded=rawurldecode($path);
if (preg_match('#(^|/)\.(?!well-known)|^/(backend|config|vendor|logs|sessions|migrations|src|node_modules)(/|$)|\.(env|sql|log|map|bak|ini|ts|tsx|mjs|php)$#i',$decoded)) { http_response_code(403); return true; }
$file=realpath($root.$decoded); if ($file && str_starts_with($file,$root.DIRECTORY_SEPARATOR) && is_file($file)) return false;
$redirects=['/app'=>'/portal','/app/setup'=>'/app/task-manager/setup','/app/projects'=>'/app/task-manager/projects','/app/tasks'=>'/app/task-manager/tasks','/app/reports'=>'/app/task-manager/reports','/app/settings'=>'/app/task-manager/settings'];
$normalized=rtrim($path,'/') ?: '/';
if (isset($redirects[$normalized])) { header('Location: '.$redirects[$normalized].(isset($_SERVER['QUERY_STRING']) && $_SERVER['QUERY_STRING']!=='' ? '?'.$_SERVER['QUERY_STRING'] : ''),true,307); return true; }
$page=realpath($root.$normalized.'/index.html');
if ($page && str_starts_with($page,$root.DIRECTORY_SEPARATOR)) { header('Content-Type: text/html'); readfile($page); return true; }
if (preg_match('#^/(verify-contact|activate-account|security/verify|account/security|account/verify/(?:internal_admin|products_admin|main_owner|co_owner|manager|staff)|login|forgot-password|reset-password|auth/complete|portal|admin(?:/(?:internal|products))?|app/task-manager(?:/(setup|projects|tasks|reports|settings))?|app/whatsapp-ai-chatbot)$#',$normalized)) { header('Content-Type: text/html'); readfile($root.'/_shell.html'); return true; }
http_response_code(404); header('Content-Type: text/html'); readfile($root.'/404.html'); return true;
