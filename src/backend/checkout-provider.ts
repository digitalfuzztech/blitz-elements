import type { configuration } from "./config.ts";
import { randomHex } from "./crypto.ts";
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
    !config.developmentCheckout ||
    config.paymentProvider !== "mock"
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
