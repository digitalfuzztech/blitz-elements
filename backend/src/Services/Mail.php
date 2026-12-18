<?php
declare(strict_types=1);
namespace Blitz\Services;
use Blitz\Config\Config;
use Blitz\Http\ApiError;
final class Mail {
    public function __construct(private Config $config) {}
    public function send(string $email, string $subject, string $body,?string $deliveryId=null): void {
        $template=MailTemplate::render($subject,$body,$this->config->get('APP_PUBLIC_URL','https://blitzelement.com'));
        $transport = $this->config->get('MAIL_TRANSPORT');
        if ($transport === 'spool' && !$this->config->production()) {
            $dir = $this->config->privateDirectory('MAIL_SPOOL_PATH');
            $file = $dir . '/' . bin2hex(random_bytes(16)) . '.json';
            if (file_put_contents($file,json_encode(['to'=>$email,'subject'=>$subject,'body'=>$body,'html'=>$template['html'],'text'=>$template['text'],'deliveryId'=>$deliveryId],JSON_THROW_ON_ERROR),LOCK_EX) === false) throw new ApiError(503,'mail_unavailable','Email is unavailable.');
            chmod($file,0600); return;
        }
        if ($transport === 'smtp' && class_exists(\PHPMailer\PHPMailer\PHPMailer::class)) {
            $mail = new \PHPMailer\PHPMailer\PHPMailer(true);
            try {
                if($this->config->get('MAIL_SENDER_CONFIRMED')!=='1')throw new \RuntimeException('Approved SMTP sender required');
                $mail->isSMTP(); $mail->Host = $this->config->require('MAIL_HOST'); $mail->Port = (int)$this->config->require('MAIL_PORT');
                $mail->SMTPAuth = true; $mail->Username = $this->config->require('MAIL_USERNAME'); $mail->Password = $this->config->require('MAIL_PASSWORD');
                $mode = $this->config->require('MAIL_ENCRYPTION'); if (!in_array($mode,['tls','ssl'],true)) throw new \RuntimeException('TLS required');
                $mail->SMTPOptions=['ssl'=>['verify_peer'=>true,'verify_peer_name'=>true,'allow_self_signed'=>false]]; $mail->SMTPSecure = $mode; $mail->Timeout = (int)$this->config->get('MAIL_TIMEOUT','15'); $mail->setFrom($this->config->require('MAIL_FROM'),$this->config->get('MAIL_FROM_NAME','Blitz Elements'));
                $mail->addAddress($email); if($this->config->get('MAIL_REPLY_TO'))$mail->addReplyTo($this->config->get('MAIL_REPLY_TO'),$this->config->get('MAIL_REPLY_TO_NAME'));if($deliveryId)$mail->MessageID='<'.$deliveryId.'@'.substr(strrchr($this->config->require('MAIL_FROM'),'@'),1).'>'; $mail->Subject = $subject; $mail->isHTML(true); $mail->Body = $template['html'];$mail->AltBody=$template['text']; $mail->send(); return;
            } catch (\Throwable) { throw new ApiError(503,'mail_unavailable','Email is unavailable.'); }
        }
        throw new ApiError(503,'mail_unavailable','Email is not configured.');
    }
}
