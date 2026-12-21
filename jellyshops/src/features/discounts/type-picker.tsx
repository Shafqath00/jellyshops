"use client";

import * as DialogPrimitive from "@radix-ui/react-dialog";
import { ChevronRight, X } from "lucide-react";
import { DISCOUNT_TYPES, type DiscountMethod, type DiscountType } from "@jelly/storefront-schema";
import { DISCOUNT_TYPE_INFO } from "./discount-words";

/** Where a choice leads: the form, with the choice in the address. */
export function newDiscountHref(choice: { type: DiscountType; method: DiscountMethod } | { template: string }): string {
  const query = "template" in choice ? `template=${encodeURIComponent(choice.template)}` : `type=${choice.type}&method=${choice.method}`;
  return `/admin/discounts/new?${query}`;
}

/**
 * Step one of creating a discount: one question, four answers. Picking one opens the form straight away;
 * code or automatic, dates and limits are all chosen there.
 */
export function DiscountTypePicker({ open, onOpenChange, onChoose, initial }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onChoose: (href: string) => void;
  /** The current choice when changing the type of a new discount: it is marked, and its method is kept. */
  initial?: { type: DiscountType; method: DiscountMethod };
}) {
  const method = initial?.method ?? "code";
  return <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay className="jk-overlay" />
      <DialogPrimitive.Content className="jk-dialog jk-discount-picker" aria-describedby={undefined}>
        <div className="jk-discount-picker-head">
          <DialogPrimitive.Title className="jk-dialog-title">What do you want to offer?</DialogPrimitive.Title>
          <DialogPrimitive.Close className="jk-icon-button" aria-label="Close"><X size={18} aria-hidden="true" /></DialogPrimitive.Close>
        </div>
        <ul className="jk-discount-types" role="list">
          {DISCOUNT_TYPES.map((value) => {
            const info = DISCOUNT_TYPE_INFO[value];
            const Icon = info.icon;
            return <li key={value}>
              <button type="button" className="jk-discount-type" aria-current={initial?.type === value ? "true" : undefined}
                onClick={() => onChoose(newDiscountHref({ type: value, method }))}>
                <span className="jk-discount-type-icon" aria-hidden="true"><Icon size={18} /></span>
                <span className="jk-discount-type-text"><strong>{info.label}</strong><span>{info.example}</span></span>
                <ChevronRight size={16} aria-hidden="true" className="jk-discount-type-arrow" />
              </button>
            </li>;
          })}
        </ul>
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  </DialogPrimitive.Root>;
}
