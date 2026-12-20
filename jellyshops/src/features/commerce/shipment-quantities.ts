import type { OrderFulfilment } from "./api/types";

interface ShipmentLine { id?: string; variantId: string; configurationKey?: string | null; quantity: number; fulfillmentType?: string; fulfilmentType?: string }

/**
 * What "Create shipment" starts with: everything not yet sent. Each item's ordered quantity minus what earlier
 * shipments already hold (matched by order item, else by variant and its choices); digital items start at 0 because they are never
 * shipped. The merchant can still lower any number before saving.
 */
export function remainingShipmentQuantities(items: readonly ShipmentLine[], fulfilments: readonly OrderFulfilment[] = []): number[] {
  const shipped = items.map(() => 0);
  for (const fulfilment of fulfilments) {
    if (/^CANCEL/i.test(fulfilment.status ?? "")) continue;
    for (const line of (fulfilment.items ?? []) as Array<{ orderItemId?: string; variantId?: string; configurationKey?: string | null; quantity: number }>) {
      const index = line.orderItemId
        ? items.findIndex((item) => item.id === line.orderItemId)
        : items.findIndex((item) => item.variantId === line.variantId && (item.configurationKey ?? "") === (line.configurationKey ?? ""));
      if (index >= 0) shipped[index] += Math.max(0, Number(line.quantity) || 0);
    }
  }
  return items.map((item, index) => ((item.fulfillmentType ?? item.fulfilmentType) === "DIGITAL" ? 0 : Math.max(0, item.quantity - shipped[index])));
}
