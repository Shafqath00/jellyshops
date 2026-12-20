import { describe, expect, it, vi } from "vitest";
import { FulfilmentService } from "./fulfilment.js";

describe("fulfilment state machine", () => {
  it("advances only an authoritative paid order", async () => {
    const tx = { query: vi.fn(async (sql: string) => {
      if (sql.includes('"status" FROM "Order"')) return { rows: [{ status: "PAID" }] };
      if (sql.includes('FROM "Payment"')) return { rows: [{ status: "PAID" }] };
      return { rows: [{ status: "CONFIRMED" }] };
    }) };
    const repository = { transaction: vi.fn(async (work: any) => work(tx)) } as any;
    const result = await new FulfilmentService(repository).transition("store-1", "order-1", "CONFIRMED");
    expect(result.status).toBe("CONFIRMED");
  });

  it("rejects an unpaid order", async () => {
    const tx = { query: vi.fn(async (sql: string) => sql.includes('"status" FROM "Order"') ? { rows: [{ status: "PENDING_PAYMENT" }] } : { rows: [{ status: "PENDING" }] }) };
    const repository = { transaction: vi.fn(async (work: any) => work(tx)) } as any;
    await expect(new FulfilmentService(repository).transition("store-1", "order-1", "CONFIRMED")).rejects.toMatchObject({ code: "ORDER_TRANSITION_INVALID" });
  });

  const unpaid = (paymentMethod: string) => {
    const tx = { query: vi.fn(async (sql: string) => {
      if (sql.includes("SELECT *")) return { rows: [{ status: "AWAITING_PAYMENT", paymentMethod }] };
      if (sql.includes('FROM "Payment"')) return { rows: [{ status: "PENDING" }] };
      return { rows: [] };
    }) };
    return { tx, service: new FulfilmentService({ transaction: vi.fn(async (work: any) => work(tx)) } as any) };
  };

  it("lets a cash on delivery or pay in store order be confirmed before it is paid", async () => {
    for (const method of ["cash_on_delivery", "pay_in_store"]) {
      const { tx, service } = unpaid(method);
      await service.transition("store-1", "order-1", "CONFIRMED");
      expect(tx.query.mock.calls.some(([sql]) => String(sql).includes("UPDATE \"Order\""))).toBe(true);
    }
  });

  it("holds a bank transfer order until it is marked paid", async () => {
    const { service } = unpaid("bank_transfer");
    await expect(service.transition("store-1", "order-1", "CONFIRMED")).rejects.toMatchObject({ code: "ORDER_NOT_PAID" });
  });
});
