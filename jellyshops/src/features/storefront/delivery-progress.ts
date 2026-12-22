import { freeDeliveryShortfall } from "@jelly/storefront-schema";
import { addressWording, storeDeliveryRates } from "@/features/checkout/checkout-model";
import { formatMoney, type Store } from "@/lib/domain";
import { englishWord, type WordLookup } from "@jelly/storefront-schema";

export function deliveryProgress(store: Store, subtotal: number, legacyThreshold?: number | null, word: WordLookup = englishWord) {
  const rates = storeDeliveryRates(store);
  // Only older themes without a store policy need the theme's own threshold.
  if (store.freeShippingOverMinor === undefined) rates.freeOverMinor = legacyThreshold ?? null;
  const threshold = rates.freeOverMinor;
  if (!threshold || !rates.domesticMinor) return null;
  const left = freeDeliveryShortfall(rates, subtotal);
  const destination = addressWording(rates.country).countryName;
  const message = left
    ? word("delivery.spendMore", { amount: formatMoney(left, store.currency), place: destination })
    : word("delivery.qualifies", { place: destination });
  return { message, threshold };
}
