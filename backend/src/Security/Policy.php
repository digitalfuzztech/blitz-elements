<?php
declare(strict_types=1);
namespace Blitz\Security;
use Blitz\Http\ApiError;
final class Policy {
    public static function requireRole(string $role, array $allowed): void { if (!in_array($role,$allowed,true)) throw new ApiError(403,'forbidden','This action is not permitted.'); }
    public static function effectiveRole(array $membership, ?array $association): string { return $association && (string)$association['owner_membership_id'] === (string)$membership['id'] ? 'owner' : $membership['role']; }
    public static function invitationRole(string $actor, string $target): void {
        self::requireRole($actor,['owner','manager']);
        if (!in_array($target,$actor === 'owner' ? ['manager','member','viewer'] : ['member','viewer'],true)) throw new ApiError(403,'role_escalation','This role cannot be granted.');
    }
    public static function active(array $entitlement, ?int $now = null): bool { return $entitlement['status'] === 'active' && strtotime($entitlement['expires_at'].' UTC') > ($now ?? time()); }
    public static function token(array $row, string $kind): void { if ($row['kind'] !== $kind || $row['consumed_at'] !== null || strtotime($row['expires_at'].' UTC') <= time()) throw new ApiError(400,'invalid_token','This link is invalid or expired.'); }
}
