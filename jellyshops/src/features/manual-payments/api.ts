"use client";
import { useMemo } from "react";
import { authApiOrigin, useAuth } from "@/features/auth/providers/auth-provider";

/** Mirrors backend/src/payments/manual-methods.ts. */
export const MANUAL_METHODS = ["bank_transfer", "cash_on_delivery", "pay_in_store"] as const;
export type ManualMethod = (typeof MANUAL_METHODS)[number];

export interface ManualMethodSetting {
  enabled: boolean;
  label: string;
  instructions: string;
  holdDays?: number;
  feeMinor?: number;
  maxOrderMinor?: number | null;
}
export type ManualPayments = Record<ManualMethod, ManualMethodSetting>;
export interface ManualPaymentsState { methods: ManualPayments; available: boolean }

export class ManualPaymentsError extends Error {
  constructor(message: string, public status: number, public code?: string) { super(message); }
}

export interface ManualPaymentsApi {
  get(): Promise<ManualPaymentsState>;
  save(methods: ManualPayments): Promise<ManualPaymentsState>;
}

export function createManualPaymentsApi(origin: string, storeId: string, token: string, fetcher: typeof fetch = fetch): ManualPaymentsApi {
  const url = `${origin}/api/stores/${encodeURIComponent(storeId)}/manual-payments`;
  const auth = { Authorization: `Bearer ${token}` };
  async function read(response: Response): Promise<ManualPaymentsState> {
    const body = await response.json().catch(() => ({})) as ManualPaymentsState & { error?: { message?: string; code?: string } };
    if (!response.ok) throw new ManualPaymentsError(body.error?.message ?? "Something went wrong. Check your connection and try again.", response.status, body.error?.code);
    return body;
  }
  return {
    get: () => fetcher(url, { headers: auth }).then(read),
    save: (methods) => fetcher(url, { method: "PUT", headers: { ...auth, "Content-Type": "application/json" }, body: JSON.stringify(methods) }).then(read),
  };
}

export function useManualPaymentsApi(): ManualPaymentsApi | null {
  const { activeStore, session } = useAuth();
  const storeId = activeStore?.id, token = session?.access_token;
  return useMemo(() => storeId && token ? createManualPaymentsApi(authApiOrigin(), storeId, token) : null, [storeId, token]);
}

export const METHOD_COPY: Record<ManualMethod, { name: string; summary: string }> = {
  bank_transfer: { name: "Bank transfer", summary: "Shoppers send the money to your bank. You mark the order paid when it arrives." },
  cash_on_delivery: { name: "Cash on delivery", summary: "Shoppers pay the courier in cash when the order arrives." },
  pay_in_store: { name: "Pay in store", summary: "Shoppers pay when they collect the order from you." },
};

export function defaultManualPayments(): ManualPayments {
  return {
    bank_transfer: { enabled: false, label: METHOD_COPY.bank_transfer.name, instructions: "", holdDays: 5 },
    cash_on_delivery: { enabled: false, label: METHOD_COPY.cash_on_delivery.name, instructions: "Pay the courier in cash when your order arrives.", feeMinor: 0, maxOrderMinor: null },
    pay_in_store: { enabled: false, label: METHOD_COPY.pay_in_store.name, instructions: "Pay when you collect your order from us." },
  };
}

/** The first problem in what the owner typed, in plain words (the server checks again). */
export function manualPaymentsProblem(methods: ManualPayments): { method: ManualMethod; field: string; message: string } | null {
  for (const method of MANUAL_METHODS) {
    const setting = methods[method];
    if (!setting.label.trim()) return { method, field: "label", message: "Give the method a name shoppers will recognise." };
  }
  if (methods.bank_transfer.enabled && !methods.bank_transfer.instructions.trim()) return { method: "bank_transfer", field: "instructions", message: "Add your bank details so shoppers know where to send the money." };
  const days = methods.bank_transfer.holdDays ?? 5;
  if (!Number.isInteger(days) || days < 1 || days > 30) return { method: "bank_transfer", field: "holdDays", message: "Hold the stock for between 1 and 30 days." };
  return null;
}
