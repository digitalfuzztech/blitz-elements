// Private local operator. No HTTP route may import this command.
import assert from "node:assert/strict";
import { loadNativeEnvironment } from "./native-environment.mjs";
import { configuration } from "../src/backend/config.ts";
import { database } from "../src/backend/database.ts";
import { PurchaseOnboarding } from "../src/backend/purchase-onboarding.ts";
import { developmentDeliveryTransport } from "../src/backend/phase3-mail-policy.ts";
import type { RowDataPacket } from "mysql2/promise";

async function main() {
  loadNativeEnvironment();
  const config = configuration();
  assert.ok(config.localXampp && config.database === "blitz-new-dev-testing");
  assert.ok(!process.env["BLITZ_TEST_CONFIG_FILE"]);
  const checkoutId = process.argv
    .find((v) => v.startsWith("--checkout="))
    ?.slice(11);
  assert.ok(checkoutId);
  assert.match(checkoutId, /^[a-f0-9]{32}$/);
  const db = database(config);
  try {
    const c = await db.connection();
    try {
      const [rows] = await c.execute<RowDataPacket[]>(
        "SELECT mc.*,u.id AS user_id FROM be_mock_checkouts mc JOIN be_orders o ON o.id=mc.order_id AND o.status='paid' JOIN be_users u ON u.id=o.user_id WHERE mc.id=? AND mc.status='paid'",
        [checkoutId],
      );
      const quote = rows[0];
      assert.ok(quote, "Completed purchase required.");
      const service = new PurchaseOnboarding(c, config);
      if (process.argv.includes("--resend")) {
        assert.ok(
          process.argv.includes("--allow-write") &&
            process.argv.includes("--database=blitz-new-dev-testing"),
        );
        if (developmentDeliveryTransport(String(quote["email"])) !== "smtp") {
          console.error(
            "Recipient is not approved for external development delivery. No messages or credentials changed.",
          );
          console.error(
            `Approve privately: node --import tsx scripts/authorize-development-recipient.ts --owner-approved --recipient='${String(quote["email"]).replaceAll("'", "''")}'`,
          );
          console.error(
            "Restart npm run dev to reload the same private mail configuration, then rerun this command.",
          );
          process.exitCode = 1;
          return;
        }
        const result = await service.resend(
          { checkoutId },
          String(quote["browser_key"]),
        );
        console.log(
          result.message +
            " The supervised worker will process these messages; this is not SMTP acceptance.",
        );
      }
      const order = await service.order(
        checkoutId!,
        String(quote["browser_key"]),
      );
      console.log(
        JSON.stringify(
          {
            checkoutId,
            orderId: quote["order_id"],
            recipient: quote["email"],
            currentTransport: developmentDeliveryTransport(
              String(quote["email"]),
            ),
            communications: order.communications,
            delivery: order.delivery,
          },
          null,
          2,
        ),
      );
    } finally {
      c.release();
    }
  } finally {
    await db.close();
  }
}
main().catch(() => {
  console.error(
    "Checkout mail operation failed or is cooling down. No credentials or mail contents are printed. Check the target and retry after 60 seconds.",
  );
  process.exitCode = 1;
});
