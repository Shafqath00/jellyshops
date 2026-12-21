import { freeDeliveryShortfall } from "@jelly/storefront-schema";
import { addressWording, storeDeliveryRates } from "@/features/checkout/checkout-model";
import { formatMoney, type Store } from "@/lib/domain";

export function deliveryProgress(store: Store, subtotal: number, legacyThreshold?: number | null) {
  const rates = storeDeliveryRates(store);
  // Only older themes without a store policy need the theme's own threshold.
  if (store.freeShippingOverMinor === undefined) rates.freeOverMinor = legacyThreshold ?? null;
  const threshold = rates.freeOverMinor;
  if (!threshold || !rates.domesticMinor) return null;
  const left = freeDeliveryShortfall(rates, subtotal);
  const destination = addressWording(rates.country).countryName;
  const message = left
    ? `Spend ${formatMoney(left, store.currency)} more for free delivery (${destination}).`
    : `Your order qualifies for free delivery (${destination}).`;
  return { message, threshold };
}
