import { describe, expect, it } from "vitest";
import { remainingShipmentQuantities } from "./shipment-quantities";

describe("remainingShipmentQuantities", () => {
  const items = [
    { id: "i1", variantId: "v1", quantity: 3 },
    { id: "i2", variantId: "v2", quantity: 2 },
    { id: "i4", variantId: "v2", configurationKey: "gift", quantity: 1 },
    { id: "i3", variantId: "v3", quantity: 1, fulfillmentType: "DIGITAL" },
  ];

  it("starts with everything when nothing has been sent", () => {
    expect(remainingShipmentQuantities(items)).toEqual([3, 2, 1, 0]);
  });

  it("leaves out what earlier shipments hold, but not cancelled ones", () => {
    expect(remainingShipmentQuantities(items, [
      { id: "f1", status: "SHIPPED", items: [{ orderItemId: "i1", quantity: 2 }, { variantId: "v2", quantity: 2 }] },
      { id: "f2", status: "CANCELLED", items: [{ orderItemId: "i1", quantity: 1 }] },
    ])).toEqual([1, 0, 1, 0]);
  });
});
