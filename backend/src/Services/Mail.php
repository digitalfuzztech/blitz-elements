<?php
declare(strict_types=1);
namespace Blitz\Services;
use Blitz\Config\Config;
use Blitz\Http\ApiError;
final class Mail {
    public function __construct(private Config $config) {}
    public function send(string $email, string $subject, string $body): void {
        $transport = $this->config->get('MAIL_TRANSPORT');
        if ($transport === 'spool' && !$this->config->production()) {
            $dir = $this->config->privateDirectory('MAIL_SPOOL_PATH');
            $file = $dir . '/' . bin2hex(random_bytes(16)) . '.json';
            if (file_put_contents($file,json_encode(['to'=>$email,'subject'=>$subject,'body'=>$body],JSON_THROW_ON_ERROR),LOCK_EX) === false) throw new ApiError(503,'mail_unavailable','Email is unavailable.');
            chmod($file,0600); return;
        }
        if ($transport === 'smtp' && class_exists(\PHPMailer\PHPMailer\PHPMailer::class)) {
            $mail = new \PHPMailer\PHPMailer\PHPMailer(true);
            try {
                $mail->isSMTP(); $mail->Host = $this->config->require('MAIL_HOST'); $mail->Port = (int)$this->config->require('MAIL_PORT');
                $mail->SMTPAuth = true; $mail->Username = $this->config->require('MAIL_USERNAME'); $mail->Password = $this->config->require('MAIL_PASSWORD');
                $mode = $this->config->require('MAIL_ENCRYPTION'); if (!in_array($mode,['tls','ssl'],true)) throw new \RuntimeException('TLS required');
                $mail->SMTPSecure = $mode; $mail->Timeout = 15; $mail->setFrom($this->config->require('MAIL_FROM'),'Blitz Elements');
                $mail->addAddress($email); $mail->Subject = $subject; $mail->Body = $body; $mail->send(); return;
            } catch (\Throwable) { throw new ApiError(503,'mail_unavailable','Email is unavailable.'); }
        }
        throw new ApiError(503,'mail_unavailable','Email is not configured.');
    }
}
