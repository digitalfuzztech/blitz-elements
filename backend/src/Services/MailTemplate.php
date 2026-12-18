<?php
declare(strict_types=1);
namespace Blitz\Services;
final class MailTemplate {
 public static function render(string $subject,string $body,string $publicUrl):array{
  $escape=fn(string $v)=>htmlspecialchars($v,ENT_QUOTES|ENT_SUBSTITUTE,'UTF-8');
  $link=null;if(preg_match('#https?://[^\s<>]+#',$body,$m))$link=$m[0];
  $content=$link?'Use the secure link below to continue. If you did not request this action, do not use the link.':$body;
  $expiry=str_contains(strtolower($subject),'invitation')?'Invitation links expire after 24 hours.':((str_contains(strtolower($subject),'recovery') || str_contains(strtolower($subject),'verification'))?'Recovery links expire after 30 minutes.':'Review your account security if this activity was unexpected.');
  $logo=rtrim($publicUrl,'/').'/portfolio/brand/blitz-new-logo.png';
  $html='<html><body style="margin:0;background:#f1f5f9;font-family:Arial,sans-serif;color:#101b33"><table role="presentation" width="100%"><tr><td align="center" style="padding:24px"><table role="presentation" width="560" style="width:100%;max-width:560px;background:#ffffff;border-radius:16px"><tr><td style="background:#101b33;padding:24px;color:#fff;border-radius:16px 16px 0 0"><img width="120" height="120" style="background:#ffffff;padding:12px 20px;object-fit:contain" alt="Blitz Elements" src="'.$escape($logo).'"/></td></tr><tr><td style="padding:28px"><h1 style="font-size:22px">'.$escape($subject).'</h1><p style="line-height:1.7">'.$escape($content).'</p>';
  if($link)$html.='<p style="padding:16px 0"><a style="background:#eb6513;color:#fff;padding:14px 20px;border-radius:8px;text-decoration:none" href="'.$escape($link).'">Continue securely</a></p><p style="font-size:12px;word-break:break-all">'.$escape($link).'</p>';
  $html.='<p style="font-size:13px;color:#64748b">'.$escape($expiry).' Never share passwords, authenticator setup keys or recovery codes.</p><p style="font-size:12px">Blitz Elements · Account security</p></td></tr></table></td></tr></table></body></html>';
  return ['html'=>$html,'text'=>$subject."\n\n".$body."\n\n".$expiry."\nNever share passwords or two-factor recovery codes."];
 }
}
