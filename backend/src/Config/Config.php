<?php
declare(strict_types=1);
namespace Blitz\Config;
use Blitz\Http\ApiError;
final class Config {
    public function __construct(private array $values) {}
    public static function load(): self {
        $values = [];
        $path = getenv('BLITZ_CONFIG_FILE') ?: (is_file(dirname(__DIR__,2).'/config/private.php') ? dirname(__DIR__,2).'/config/private.php' : false);
        if ($path) {
            $real = realpath($path);
            $webroot = realpath($_SERVER['DOCUMENT_ROOT'] ?? '');
            if (!$real || ($webroot && str_starts_with($real, $webroot . DIRECTORY_SEPARATOR))) throw new ApiError(503, 'configuration_unavailable', 'Private configuration is unavailable.');
            $values = require $real;
            if (!is_array($values)) throw new ApiError(503, 'configuration_unavailable', 'Private configuration is invalid.');
        }
        if($mailPath=getenv('BLITZ_MAIL_CONFIG_FILE')) {
            $mailReal=realpath($mailPath);$webroot=realpath($_SERVER['DOCUMENT_ROOT']??'');
            if(!$mailReal || ($webroot && str_starts_with($mailReal,$webroot.DIRECTORY_SEPARATOR)))throw new ApiError(503,'mail_configuration_unavailable','Private mail configuration unavailable.');
            $mailValues=require $mailReal;if(!is_array($mailValues))throw new ApiError(503,'mail_configuration_unavailable','Invalid private mail configuration.');
            $values=array_replace($values,array_intersect_key($mailValues,array_flip(['MAIL_TIMEOUT','MAIL_REPLY_TO_NAME','MAIL_MAX_ATTEMPTS','MAIL_RETRY_DELAY_SECONDS','MAIL_QUEUE_ENABLED','MAIL_TRANSPORT','MAIL_HOST','MAIL_PORT','MAIL_USERNAME','MAIL_PASSWORD','MAIL_ENCRYPTION','MAIL_FROM','MAIL_FROM_NAME','MAIL_REPLY_TO','MAIL_SENDER_CONFIRMED','APP_PUBLIC_URL','APP_DEVELOPMENT_URL'])));
        }
        $isolatedName=($values['FOUNDATION_ISOLATED']??false)?($values['DB_NAME']??''):null;
        $isolatedEnvironment=$values['APP_ENV']??null;
        $ownerRuntime=($values['DB_NAME']??'')==='blitz-new-dev-testing';
        $supported=self::environmentKeys();
        if($envPath=getenv('BLITZ_ENV_FILE')) {
            $real=realpath($envPath);$webroot=realpath($_SERVER['DOCUMENT_ROOT']??'');
            if(!$real || !is_file($real) || ($webroot && ($real===$webroot || str_starts_with($real,$webroot.DIRECTORY_SEPARATOR))))throw new ApiError(503,'configuration_unavailable','Private environment file unavailable.');
            try{$dotenv=\Dotenv\Dotenv::parse(file_get_contents($real));}catch(\Throwable){throw new ApiError(503,'configuration_unavailable','Private environment file invalid.');}
            if(array_diff(array_keys($dotenv),$supported))throw new ApiError(503,'configuration_unavailable','Unsupported private environment fields.');
            // Empty template entries preserve existing private credentials; use process env for deliberate empty overrides.
            foreach($dotenv as$key=>$value)if($value!=='')$values[$key]=$value;
        }
        foreach($supported as$key){$value=getenv($key);if($value!==false)$values[$key]=$value;}
        foreach(['MAIL_QUEUE_ENABLED','MAIL_SENDER_CONFIRMED','TRUST_ADMIN_ENABLED']as$key)if(isset($values[$key]))$values[$key]=in_array(strtolower((string)$values[$key]),['1','true'],true)?'1':(in_array(strtolower((string)$values[$key]),['0','false'],true)?'0':$values[$key]);
        if($ownerRuntime && (($values['DB_NAME']??'')!=='blitz-new-dev-testing'||($values['APP_ENV']??'')!=='development'||($values['APP_URL']??'')!=='http://localhost:3001'))throw new ApiError(503,'configuration_unavailable','Owner environment isolation mismatch.');
        if($isolatedName!==null && (($values['DB_NAME']??'')!==$isolatedName||($values['APP_ENV']??'')!==$isolatedEnvironment||($values['DB_HOST']??'')!=='127.0.0.1'))throw new ApiError(503,'configuration_unavailable','Isolated environment mismatch.');
        $config=new self($values);
        if (getenv('BLITZ_LOCAL_RUNTIME')==='1' && !$config->localXamppRuntime()) throw new ApiError(503,'configuration_unavailable','Local runtime configuration does not match the authorized database boundary.');
        return $config;
    }
    public static function environmentKeys():array{return ['MAIL_TIMEOUT','MAIL_REPLY_TO_NAME','MAIL_MAX_ATTEMPTS','MAIL_RETRY_DELAY_SECONDS','TRUST_ADMIN_ENABLED','TRUST_ADMIN_DAYS','TRUST_SUBSCRIBER_DAYS','REMEMBER_IDLE_SECONDS','REMEMBER_ABSOLUTE_SECONDS','ADMIN_REMEMBER_IDLE_SECONDS','ADMIN_REMEMBER_ABSOLUTE_SECONDS','MAIL_QUEUE_ENABLED','MAIL_FROM_NAME','MAIL_REPLY_TO','APP_PUBLIC_URL','APP_DEVELOPMENT_URL','MAIL_SENDER_CONFIRMED','MFA_ENCRYPTION_KEY','APP_ENV','APP_URL','APP_TIMEZONE','DB_HOST','DB_PORT','DB_NAME','DB_USERNAME','DB_PASSWORD','DB_TLS_CA','SESSION_PATH','SESSION_IDLE_SECONDS','SESSION_ABSOLUTE_SECONDS','MAIL_TRANSPORT','MAIL_FROM','MAIL_HOST','MAIL_PORT','MAIL_USERNAME','MAIL_PASSWORD','MAIL_ENCRYPTION','MAIL_SPOOL_PATH','PAYMENT_PROVIDER','KHALTI_SECRET_KEY','KHALTI_MODE','WHATSAPP_VERIFY_TOKEN','WHATSAPP_APP_SECRET','WHATSAPP_ACCESS_TOKEN','WHATSAPP_PHONE_ID','UPLOAD_PATH','LOG_PATH'];}
    public function get(string $key, string $default = ''): string { return (string)($this->values[$key] ?? $default); }
    public function require(string $key): string {
        $value = $this->get($key); if ($value === '') throw new ApiError(503, 'configuration_unavailable', 'Required server configuration is missing.'); return $value;
    }
    public function production(): bool { return $this->get('APP_ENV', 'production') === 'production'; }
    public function localXamppRuntime(): bool {
        return PHP_OS_FAMILY==='Windows' && in_array(PHP_SAPI,['cli','cli-server'],true)
            && getenv('BLITZ_LOCAL_RUNTIME')==='1' && $this->get('LOCAL_XAMPP_RUNTIME')==='1'
            && $this->get('APP_ENV')==='development' && preg_match('#^http://localhost:[0-9]{2,5}$#D',$this->get('APP_URL'))===1
            && $this->get('DB_HOST')==='127.0.0.1' && $this->get('DB_PORT')==='3306'
            && $this->get('DB_NAME')==='blitz_dev_test' && $this->get('DB_USERNAME')==='root' && $this->get('DB_PASSWORD')==='';
    }
    public function foundationLocal(): bool {
        return PHP_OS_FAMILY==='Windows' && in_array(PHP_SAPI,['cli','cli-server'],true)
            && getenv('BLITZ_FOUNDATION_LOCAL')==='1' && $this->get('FOUNDATION_LOCAL_XAMPP')==='1'
            && in_array($this->get('APP_ENV'),['development','test'],true)
            && preg_match('#^http://localhost:[0-9]{2,5}$#D',$this->get('APP_URL'))===1
            && $this->get('DB_HOST')==='127.0.0.1' && $this->get('DB_PORT')==='3306'
            && in_array($this->get('DB_NAME'),['blitz_foundation_test','blitz_foundation_dev','blitz_foundation_legacy','blitz-new-dev-testing','blitz_foundation_phase2_test'],true)
            && ($this->get('DB_NAME')!=='blitz-new-dev-testing' || $this->get('APP_ENV')==='development')
            && $this->get('DB_USERNAME')==='root' && $this->get('DB_PASSWORD')==='';
    }
    public function validate(): void {
        if(defined('BLITZ_DEPLOYMENT_ARTIFACT') && BLITZ_DEPLOYMENT_ARTIFACT && !$this->production())throw new ApiError(503,'configuration_unavailable','Deployment artifacts require production configuration.');
        $url = $this->require('APP_URL');
        if (!filter_var($url, FILTER_VALIDATE_URL) || parse_url($url, PHP_URL_USER) || parse_url($url, PHP_URL_QUERY) || parse_url($url, PHP_URL_FRAGMENT) || !in_array(parse_url($url, PHP_URL_PATH), [null,'','/'], true) || !in_array(parse_url($url, PHP_URL_SCHEME), ['https','http'], true)) throw new ApiError(503, 'configuration_unavailable', 'Invalid application origin.');
        if ($this->production() && parse_url($url, PHP_URL_SCHEME) !== 'https') throw new ApiError(503, 'configuration_unavailable', 'Production requires HTTPS.');
        if (!in_array($this->get('APP_ENV', 'production'), ['production','development','test'], true)) throw new ApiError(503, 'configuration_unavailable', 'Invalid environment.');
        if (!in_array($this->get('APP_TIMEZONE', 'UTC'), \DateTimeZone::listIdentifiers(), true)) throw new ApiError(503, 'configuration_unavailable', 'Invalid timezone.');
        foreach(['MAIL_TIMEOUT'=>[5,120],'MAIL_MAX_ATTEMPTS'=>[1,20],'MAIL_RETRY_DELAY_SECONDS'=>[30,3600],'TRUST_ADMIN_DAYS'=>[0,365],'TRUST_SUBSCRIBER_DAYS'=>[0,365]]as$key=>[$min,$max])if($this->get($key)!=='' && (filter_var($this->get($key),FILTER_VALIDATE_INT)===false || (int)$this->get($key)<$min || (int)$this->get($key)>$max))throw new ApiError(503,'configuration_unavailable','Invalid security or mail policy.');
        if($this->get('MAIL_TRANSPORT')==='smtp'){
            foreach(['MAIL_HOST','MAIL_PORT','MAIL_USERNAME','MAIL_PASSWORD','MAIL_FROM']as$key)$this->require($key);
            if(!in_array($this->get('MAIL_ENCRYPTION'),['ssl','tls'],true)||($this->get('MAIL_PORT')==='465'&&$this->get('MAIL_ENCRYPTION')!=='ssl')||($this->get('MAIL_PORT')==='587'&&$this->get('MAIL_ENCRYPTION')!=='tls'))throw new ApiError(503,'configuration_unavailable','Invalid SMTP TLS configuration.');
        }
        if($this->production() && ($this->get('DB_USERNAME')==='root'||$this->get('MAIL_TRANSPORT')!=='smtp'||$this->get('MAIL_SENDER_CONFIRMED')!=='1'))throw new ApiError(503,'configuration_unavailable','Production requires restricted database access and approved SMTP.');
        if($this->production()){ $this->require('DB_NAME'); $key=base64_decode($this->require('MFA_ENCRYPTION_KEY'),true);if($key===false||strlen($key)!==32)throw new ApiError(503,'configuration_unavailable','A valid private encryption key is required.'); }
        foreach (['DB_HOST','DB_PORT','DB_USERNAME','SESSION_PATH'] as $key) $this->require($key);
        if (!$this->localXamppRuntime() && !$this->foundationLocal()) $this->require('DB_PASSWORD');
    }
    public function privateDirectory(string $key): string {
        $path = realpath($this->require($key)); $root = realpath($_SERVER['DOCUMENT_ROOT'] ?? '');
        if (!$path || !is_dir($path) || !is_writable($path) || ($root && ($path === $root || str_starts_with($path, $root . DIRECTORY_SEPARATOR)))) throw new ApiError(503, 'configuration_unavailable', 'Private writable storage is required.');
        return $path;
    }
}
