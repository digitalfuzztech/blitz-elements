<?php
declare(strict_types=1);
namespace Blitz\Security;

use Blitz\Http\ApiError;

/** HTTP release boundary. No environment switch may enable unfinished products. */
final class FoundationBoundary {
    public static function enforce(string $path): void {
        if ($path === '/api/v1/auth/register') {
            throw new ApiError(403, 'invitation_required', 'Registration is invitation-only.');
        }
        if (preg_match('#^/api/v1/(?:products|orders|webhooks)(?:/|$)#D', $path)) {
            throw new ApiError(503, 'not_launched', 'This service is not available.');
        }
        // Legacy setup requires a purchased product and permits owner transfer.
        // Keep this workflow closed until centralized invitation onboarding replaces it.
        if ($path === '/api/v1/businesses' || $path === '/api/v1/invitations/accept') {
            throw new ApiError(503, 'foundation_pending', 'This workflow is not available yet.');
        }
    }
}
