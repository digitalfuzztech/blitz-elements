import type { configuration } from "./config.ts";
import { randomHex } from "./crypto.ts";
import { phase3FixtureDatabases } from "./development-policy.ts";
export type CheckoutOutcome = "success" | "pending" | "failed" | "cancelled";
export interface CheckoutProvider {
  readonly id: string;
  readonly chargesMoney: boolean;
  confirm(outcome: CheckoutOutcome): {
    outcome: CheckoutOutcome;
    reference: string;
  };
}
// Future charging adapters must verify their own server-side provider evidence;
// they cannot reuse this non-charging confirmation boundary.
export function nonChargingCheckout(
  config: ReturnType<typeof configuration>,
): CheckoutProvider {
  if (
    config.production ||
    !(
      (config.mode === "test" &&
        config.isolatedMigrationTest &&
        phase3FixtureDatabases.includes(config.database)) ||
      (config.mode === "development" &&
        config.developmentCheckout &&
        config.localXampp &&
        config.database === "blitz-new-dev-testing")
    )
  )
    throw Error("Non-charging checkout unavailable.");
  return {
    id: "mock-development",
    chargesMoney: false,
    confirm(outcome) {
      return { outcome, reference: "mock-" + randomHex(16) };
    },
  };
}
