<?php
declare(strict_types=1);
namespace Blitz\Services;
use Blitz\Database\Database;
use Blitz\Http\ApiError;
final class ProductCatalog {
    public function __construct(private Database $db) {}
    public static function contract(): array { return json_decode(file_get_contents(dirname(__DIR__,2).'/resources/product-catalog.json'),true,512,JSON_THROW_ON_ERROR); }
    public static function ids(): array { return array_column(self::contract()['products'],'id'); }
    public static function known(string $code): bool { return in_array($code,self::ids(),true); }
    public function product(string $code): array {
        if (!self::known($code)) throw new ApiError(404,'unknown_product','Unknown product.');
        $row=$this->db->one('SELECT p.code,l.display_name AS name,p.description,p.enabled,l.lifecycle,l.operational FROM be_products p JOIN be_product_lifecycle l ON l.product_code=p.code WHERE p.code=?',[$code]);
        if (!$row) throw new ApiError(503,'catalog_unavailable','Product configuration is unavailable.');
        // Foundation release: persisted legacy flags cannot launch a product.
        $row['operational']=false;
        $row['purchasable']=false;
        $row['lifecycle']='planned';
        return $row;
    }
    public function all(): array { return array_map(fn($id)=>$this->product($id),self::ids()); }
    public function purchasablePlan(string $id): array {
        throw new ApiError(503,'not_launched','Purchases are not available.');
    }
    public function plans(): array { return []; }
}
