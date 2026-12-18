<?php
declare(strict_types=1);
namespace Blitz\Services;
interface PaymentProvider {
    public function initiate(array $order): array;
    public function lookup(string $reference): array;
}
