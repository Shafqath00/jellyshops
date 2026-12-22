"use client";

import { deliveryProgress } from "@/features/storefront/delivery-progress";
import { useInitialStorefrontPublication } from "@/features/storefront/storefront-bootstrap";

import { useParams } from "next/navigation";
import { useMemo } from "react";
import { useThemePresentation } from "@/features/storefront/components/storefront-shell";
import { useShop } from "@/contexts/shop-context";
import { formatMoney } from "@/lib/domain";
import { cartProductImage } from "@/lib/product-media";
import { PublishedRuntimeStorefront } from "@/features/storefront/storefront-page";
import { buildStorefrontRoute, deserializeRouteValues } from "@/features/storefront/resource-loader";
import { StorefrontPageLoading } from "@/features/storefront/components/storefront-page-loading";
import { cartLineKey, personalisationLabels } from "@/features/storefront/personalisation-display";
import { canIncreaseCartQuantity, nextCartQuantity } from "@/features/storefront/cart-quantity";
import { storePath } from "@jelly/storefront-schema";
import { bagItems, checkoutLines } from "@/features/checkout/checkout-model";
import { useBagDiscounts } from "@/features/checkout/use-bag-discounts";
import { useWords } from "@jelly/storefront-renderer";

export default function CartPage({ routeValues }: { routeValues?: Array<[string, unknown]> }) {
  const word = useWords();
  const { storeSlug } = useParams<{ storeSlug: string }>();
  const { repository, state, hydrated } = useShop();
  const { shell, settings } = useThemePresentation();
  const store = repository.getStoreBySlug(storeSlug);
  // The published design arrives with the page from the server; the bag itself is saved in the shopper's browser.
  const publication = useInitialStorefrontPublication();
  const values = useMemo(() => deserializeRouteValues(routeValues), [routeValues]);
  const resolvedRoute = publication?.kind === "v4" ? buildStorefrontRoute(publication.snapshot, { type: "cart" }, null, values) : null;
  // The shop's automatic discounts on this bag, worked out by the server (codes are added at checkout).
  const bagCart = hydrated ? repository.getCartForStore(storeSlug) : undefined;
  const bagLines = useMemo(() => checkoutLines(bagCart, state.products), [bagCart, state.products]);
  const items = useMemo(() => bagItems(bagLines), [bagLines]);
  const { preview } = useBagDiscounts({ storeId: store?.id, currency: store?.currency, items, code: null });
  if (!store) return null;
  if (!hydrated) {
    // The server cannot see the bag, so the themed page arrives with a loading line in the bag section
    // (rather than briefly saying the bag is empty).
    if (publication?.kind === "v4" && resolvedRoute?.status === "ready") {
      const route = { ...resolvedRoute, context: { pageType: "cart" as const, resource: null, data: { pending: true, shopHref: storePath(store.slug, "/shop") } } };
      return <PublishedRuntimeStorefront snapshot={publication.snapshot} route={route} storeSlug={store.slug} currency={store.currency} products={state.products.filter((product) => product.published && !product.archived)} />;
    }
    return <StorefrontPageLoading label={word("cart.loading")} />;
  }
  const cart = repository.getCartForStore(storeSlug);
  const lines = (cart?.items ?? []).map((item) => {
    const product = state.products.find((entry) => entry.variants.some((variant) => variant.id === item.variantId));
    const variant = product?.variants.find((entry) => entry.id === item.variantId);
    if (!product || !variant) return null;
    const options = (item.configurationSelections ?? []).flatMap((selection) => {
      const option = product.options?.find((entry) => entry.id === selection.optionId);
      const value = option?.values.find((entry) => entry.id === selection.valueId);
      return option && value ? [`${option.name}: ${value.label}`] : [];
    }).concat(personalisationLabels(product, item, word));
    const unitPrice = item.unitPriceMinor ?? variant.priceMinor;
    return { physical: product.fulfillmentType !== "DIGITAL", id: cartLineKey(variant.id, item), productName: product.name, variantName: variant.name, imageUrl: cartProductImage(product, variant, item.configurationSelections), quantity: item.quantity, unitPrice: formatMoney(unitPrice, store.currency), lineTotal: formatMoney(unitPrice * item.quantity, store.currency), lineTotalMinor: unitPrice * item.quantity, canIncrease: canIncreaseCartQuantity(product, variant, item.quantity), options, onUpdate: (quantity: number) => repository.updateCartItem(cart!.id, variant.id, nextCartQuantity(product, variant, item.quantity, quantity), item.configurationSelections, item.unitPriceMinor, item.personalisation) };
  }).filter((line): line is NonNullable<typeof line> => Boolean(line));
  const Cart = shell.CartPage;
  const subtotal = lines.reduce((sum, line) => sum + line.lineTotalMinor, 0);
  const progress = lines.some(line => line.physical) && !(preview?.subtotalMinor === subtotal && preview.discounts?.some(line => line.shippingMinor > 0))
    ? deliveryProgress(store, subtotal, undefined, word) : null;
  if (publication?.kind === "v4" && resolvedRoute?.status === "ready") {
    // Only trusted while the server priced the same bag the page shows.
    const priced = preview && preview.subtotalMinor === subtotal ? preview : null;
    const discounts = (priced?.discounts ?? []).map((line) => ({ title: line.title, amount: line.amountMinor > 0 ? `−${formatMoney(line.amountMinor, store.currency)}` : word("cart.freeDelivery") }));
    const route = { ...resolvedRoute, context: { pageType: "cart" as const, resource: null, data: { discounts, total: priced ? formatMoney(priced.subtotalMinor - priced.discountMinor, store.currency) : undefined, lines: lines.map((line) => ({ id: line.id, name: `${line.productName} · ${line.variantName}`, productName: line.productName, variantName: line.variantName, imageUrl: line.imageUrl, options: line.options, quantity: line.quantity, unitPrice: line.unitPrice, total: line.lineTotal, canIncrease: line.canIncrease, onDecrease: () => line.onUpdate(line.quantity - 1), onIncrease: () => line.onUpdate(line.quantity + 1), onRemove: () => line.onUpdate(0) })), subtotal: formatMoney(subtotal, store.currency), shippingNote: [progress?.message, store.shippingCopy].filter(Boolean).join(" ") || "Shipping is calculated at checkout.", checkoutHref: storePath(store.slug, "/checkout"), shopHref: storePath(store.slug, "/shop") } } };
    return <PublishedRuntimeStorefront snapshot={publication.snapshot} route={route} storeSlug={store.slug} currency={store.currency} products={state.products.filter((product) => product.published && !product.archived)} />;
  }
  return <>{progress && <p role="status">{progress.message}</p>}<Cart store={{ name: store.name, slug: store.slug, tagline: store.tagline, logoUrl: store.logoUrl }} settings={settings} lines={lines} subtotal={formatMoney(subtotal, store.currency)} shopHref={storePath(store.slug, "/shop")} checkoutHref={storePath(store.slug, "/checkout")} onDecrease={(id) => { const line = lines.find((entry) => entry.id === id); if (line) line.onUpdate(line.quantity - 1); }} onIncrease={(id) => { const line = lines.find((entry) => entry.id === id); if (line) line.onUpdate(line.quantity + 1); }} /></>;
}
