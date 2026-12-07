<?php
declare(strict_types=1);
namespace Blitz\Services;
use Blitz\Config\Config;
use Blitz\Http\ApiError;
interface PaymentProvider {
    public function initiate(array $order): array;
    public function lookup(string $reference): array;
}
final class Khalti implements PaymentProvider {
    public function __construct(private Config $config) {}
    private function request(string $path,array $data): array {
        if ($this->config->get('PAYMENT_PROVIDER')!=='khalti') throw new ApiError(503,'payments_unavailable','Payments are not configured.');
        $mode=$this->config->get('KHALTI_MODE'); if (!in_array($mode,['sandbox','live'],true)) throw new ApiError(503,'payments_unavailable','Payment mode is not configured.');
        $base=$mode==='live' ? 'https://khalti.com/api/v2/' : 'https://dev.khalti.com/api/v2/';
        $c=curl_init($base.$path); curl_setopt_array($c,[CURLOPT_POST=>true,CURLOPT_POSTFIELDS=>json_encode($data,JSON_THROW_ON_ERROR),CURLOPT_HTTPHEADER=>['Content-Type: application/json','Authorization: Key '.$this->config->require('KHALTI_SECRET_KEY')],CURLOPT_RETURNTRANSFER=>true,CURLOPT_TIMEOUT=>20,CURLOPT_CONNECTTIMEOUT=>5,CURLOPT_FOLLOWLOCATION=>false,CURLOPT_PROTOCOLS=>CURLPROTO_HTTPS]);
        $body=curl_exec($c); $code=curl_getinfo($c,CURLINFO_RESPONSE_CODE); curl_close($c);
        if ($body===false || $code<200 || $code>=300) throw new ApiError(502,'payment_provider_error','Payment provider is temporarily unavailable.');
        $result=json_decode($body,true); if (!is_array($result)) throw new ApiError(502,'payment_provider_error','Invalid payment provider response.'); return $result;
    }
    public function initiate(array $order): array {
        if ($order['currency']!=='NPR') throw new ApiError(422,'unsupported_currency','Khalti checkout requires an NPR plan.');
        $r=$this->request('epayment/initiate/',['return_url'=>rtrim($this->config->require('APP_URL'),'/').'/portal','website_url'=>$this->config->require('APP_URL'),'amount'=>(int)$order['amount_minor'],'purchase_order_id'=>(string)$order['id'],'purchase_order_name'=>'Blitz Elements '.$order['product_code']]);
        if (!isset($r['pidx'],$r['payment_url']) || !str_starts_with($r['payment_url'],'https://') || !in_array(parse_url($r['payment_url'],PHP_URL_HOST),['pay.khalti.com','test-pay.khalti.com'],true)) throw new ApiError(502,'payment_provider_error','Invalid checkout response.');
        return ['reference'=>$r['pidx'],'url'=>$r['payment_url']];
    }
    public function lookup(string $reference): array { return $this->request('epayment/lookup/',['pidx'=>$reference]); }
    public static function verified(array $result,array $order,string $reference): bool {
        return ($result['pidx'] ?? null)===$reference && ($result['status'] ?? null)==='Completed' && (string)($result['total_amount'] ?? '')===(string)$order['amount_minor'] && $order['currency']==='NPR' && is_string($result['transaction_id'] ?? null) && $result['transaction_id']!=='';
    }
}
