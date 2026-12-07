import { test } from "node:test";
import assert from "node:assert/strict";
import {
  getAccessDecision,
  guardRoute,
  type AccessContext,
  type ProductEntitlement,
} from "../src/lib/route-access.ts";

// Synthetic policy fixtures only. Never imported by application routes/UI.
type Customer = Extract<AccessContext, { status: "authenticated" }>;
function customer(overrides: Partial<Customer> = {}): Customer {
  return {
    status: "authenticated",
    userId: "test-user",
    entitlements: [],
    memberships: [],
    selectedBusinesses: {},
    ...overrides,
  };
}
function taskOwner(): Customer {
  return customer({
    entitlements: [
      {
        productId: "task-manager",
        businessId: "test-business",
        status: "active",
      },
    ],
    memberships: [
      { productId: "task-manager", businessId: "test-business", role: "owner" },
    ],
    selectedBusinesses: { "task-manager": "test-business" },
  });
}

test("unconfigured areas expose foundation UI, never verified access", () => {
  for (const area of [
    "portal",
    "business",
    "owner-setup",
    "platform-admin",
  ] as const)
    assert.equal(
      getAccessDecision({ status: "unconfigured" }, area, "task-manager"),
      "foundation",
    );
});
test("anonymous visitors enter central login for all private areas", () => {
  for (const area of [
    "portal",
    "business",
    "owner-setup",
    "platform-admin",
  ] as const) {
    assert.equal(
      getAccessDecision({ status: "anonymous" }, area, "task-manager"),
      "login",
    );
    assert.throws(
      () => guardRoute({ status: "anonymous" }, area, "task-manager"),
      (error: unknown) =>
        typeof error === "object" &&
        error !== null &&
        "options" in error &&
        (error.options as { to: string }).to === "/login",
    );
  }
});
test("central portal requires identity, not a purchased product", () => {
  assert.equal(getAccessDecision(customer(), "portal"), "allow");
  assert.equal(
    getAccessDecision(customer(), "business", "task-manager"),
    "denied",
  );
});
test("Task Manager purchase and ownership never grant chatbot access", () => {
  const account = taskOwner();
  assert.equal(getAccessDecision(account, "business", "task-manager"), "allow");
  assert.equal(
    getAccessDecision(account, "business", "whatsapp-ai-chatbot"),
    "denied",
  );
});
test("one identity can have different roles in two licensed products", () => {
  const owner = taskOwner();
  const account = customer({
    ...owner,
    entitlements: [
      ...owner.entitlements,
      {
        productId: "whatsapp-ai-chatbot",
        businessId: "test-business",
        status: "active",
      },
    ],
    memberships: [
      ...owner.memberships,
      {
        productId: "whatsapp-ai-chatbot",
        businessId: "test-business",
        role: "viewer",
      },
    ],
    selectedBusinesses: {
      ...owner.selectedBusinesses,
      "whatsapp-ai-chatbot": "test-business",
    },
  });
  assert.equal(getAccessDecision(account, "business", "task-manager"), "allow");
  assert.equal(
    getAccessDecision(account, "business", "whatsapp-ai-chatbot"),
    "allow",
  );
  assert.equal(
    getAccessDecision(account, "owner-setup", "task-manager"),
    "allow",
  );
  assert.equal(
    getAccessDecision(account, "owner-setup", "whatsapp-ai-chatbot"),
    "denied",
  );
});
test("grant and membership must match the selected business", () => {
  const owner = taskOwner();
  assert.equal(
    getAccessDecision(
      { ...owner, selectedBusinesses: { "task-manager": "other-business" } },
      "business",
      "task-manager",
    ),
    "denied",
  );
  assert.equal(
    getAccessDecision(
      {
        ...owner,
        memberships: [
          {
            productId: "task-manager",
            businessId: "other-business",
            role: "owner",
          },
        ],
      },
      "business",
      "task-manager",
    ),
    "denied",
  );
});
test("membership alone and entitlement alone cannot open a product", () => {
  assert.equal(
    getAccessDecision(
      { ...taskOwner(), entitlements: [] },
      "business",
      "task-manager",
    ),
    "denied",
  );
  assert.equal(
    getAccessDecision(
      { ...taskOwner(), memberships: [] },
      "business",
      "task-manager",
    ),
    "denied",
  );
  assert.equal(getAccessDecision(taskOwner(), "business"), "denied");
});
test("inactive licenses cannot grant product access or owner setup", () => {
  for (const status of [
    "pending",
    "expired",
    "suspended",
    "revoked",
  ] as const) {
    const entitlements: ProductEntitlement[] = [
      { productId: "task-manager", businessId: "test-business", status },
    ];
    for (const area of ["business", "owner-setup"] as const)
      assert.equal(
        getAccessDecision(
          { ...taskOwner(), entitlements },
          area,
          "task-manager",
        ),
        "denied",
      );
  }
});
test("unallocated active purchase can enter only its own product setup", () => {
  const account = customer({
    entitlements: [
      { productId: "task-manager", businessId: null, status: "active" },
    ],
  });
  assert.equal(
    getAccessDecision(account, "owner-setup", "task-manager"),
    "allow",
  );
  assert.equal(getAccessDecision(account, "business", "task-manager"), "setup");
  assert.equal(
    getAccessDecision(account, "owner-setup", "whatsapp-ai-chatbot"),
    "denied",
  );
  assert.throws(
    () => guardRoute(account, "business", "task-manager"),
    (error: unknown) =>
      typeof error === "object" &&
      error !== null &&
      "options" in error &&
      (error.options as { to: string }).to === "/app/task-manager/setup",
  );
});
test("purchases and ownership cannot elevate customer to platform staff", () => {
  assert.equal(getAccessDecision(taskOwner(), "platform-admin"), "denied");
  const staff: AccessContext = {
    status: "platform-staff",
    administratorId: "test-staff",
  };
  assert.equal(getAccessDecision(staff, "platform-admin"), "allow");
  assert.equal(getAccessDecision(staff, "business", "task-manager"), "denied");
  assert.equal(getAccessDecision(staff, "portal"), "denied");
});
