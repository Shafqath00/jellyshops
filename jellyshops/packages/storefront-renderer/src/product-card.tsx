import { createContext, useContext, useState, useSyncExternalStore } from "react";
import { StorefrontProductCard } from "@jelly/storefront-ui";
import type { PublicProduct, StorefrontCartAccess, StorefrontCompareAccess } from "./types";
import { CardQuickViewContext, QuickViewButton } from "./quick-view";
import { isPlaceholderProduct } from "./placeholder-products";
import { useWords } from "./words";

/** The shopper's cart for quick add; provided per section by RegistrySectionRenderer (not in the editor). */
export const CardCartContext = createContext<StorefrontCartAccess | undefined>(undefined);
/** Star ratings by product id; provided per section by RegistrySectionRenderer. */
export const CardRatingsContext = createContext<Record<string, { average: number; count: number }> | undefined>(undefined);
/** The shopper's compare list; provided per section by RegistrySectionRenderer when the theme lets shoppers compare. */
export const CardCompareContext = createContext<StorefrontCompareAccess | undefined>(undefined);
const NO_IDS: readonly string[] = [];

/**
 * "Compare" tick on a product card (signature of the electronics template): adds the product to the shopper's
 * compare list, up to the list's maximum. Drawn only when the theme turns comparing on.
 */
export function CompareToggle({ product, compare }: { product: PublicProduct; compare: StorefrontCompareAccess }) {
  const word = useWords();
  const ids = useSyncExternalStore(compare.subscribe, compare.ids, () => NO_IDS);
  const [message, setMessage] = useState("");
  const checked = ids.includes(product.id);
  return <div className="jelly-compare-toggle">
    <label>
      <input type="checkbox" aria-label={word("compare.compareProduct", { name: product.name })} checked={checked} onChange={() => { const result = compare.toggle(product.id); setMessage(result.ok ? "" : result.message ?? ""); }} />
      <span aria-hidden="true">{word("compare.compare")}</span>
    </label>
    {message && <p className="jelly-compare-toggle-message" role="alert">{message}</p>}
  </div>;
}

/**
 * Quick add (template programme card archetype C3): "Add", then a − 1 + stepper showing how many are in the bag.
 * Only for products that can go straight into the cart (one variant, no options, in stock). Drawn for every such
 * card; storefront-base.css shows it only with the "Quick add" card style.
 */
export function QuickAdd({ product, cart }: { product: PublicProduct & { quickAdd: NonNullable<PublicProduct["quickAdd"]> }; cart: StorefrontCartAccess }) {
  const word = useWords();
  const { variantId, max } = product.quickAdd;
  const [pending, setPending] = useState<number | null>(null);
  const [message, setMessage] = useState("");
  const quantity = pending ?? cart.quantity(variantId);
  const change = async (next: number) => {
    const target = Math.max(0, Math.min(max, next));
    setPending(target);
    setMessage("");
    const result = await cart.setQuantity(variantId, target).catch(() => ({ ok: false, message: undefined }));
    setPending(null);
    if (!result.ok) setMessage(result.message ?? word("card.updateFailed"));
    else if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent("jelly:cart-changed"));
  };
  return <div className="jelly-quick-add" data-in-bag={quantity > 0 ? "true" : undefined}>
    {quantity === 0
      ? <button type="button" className="jelly-quick-add-button" onClick={() => void change(1)} aria-label={word("card.addProduct", { name: product.name })}>{word("card.add")}</button>
      : <div className="jelly-quick-add-stepper" role="group" aria-label={word("card.inBag", { name: product.name })}>
        <button type="button" onClick={() => void change(quantity - 1)} aria-label={word(quantity === 1 ? "card.remove" : "card.oneFewer", { name: product.name })}>−</button>
        <span aria-live="polite">{quantity}</span>
        <button type="button" onClick={() => void change(quantity + 1)} disabled={quantity >= max} aria-label={word("card.oneMore", { name: product.name })}>+</button>
      </div>}
    {message && <p className="jelly-quick-add-message" role="alert">{message}</p>}
  </div>;
}

/** The product card used by every renderer product list: the shared card plus quick add when the cart allows it. */
export function ProductCard({ product, editorProps, priority }: { product: PublicProduct; editorProps?: Record<string, string>; /** One of the first cards on screen: its photo loads at once. */ priority?: boolean }) {
  const cart = useContext(CardCartContext);
  const ratings = useContext(CardRatingsContext);
  const rating = product.rating ?? ratings?.[product.id];
  if (rating && !product.rating) product = { ...product, rating };
  const compare = useContext(CardCompareContext);
  const quickView = useContext(CardQuickViewContext);
  const quickAdd = cart && product.quickAdd && product.available !== false ? product.quickAdd : undefined;
  // Example cards for an empty store have nothing to add, view or compare.
  if (isPlaceholderProduct(product)) return <StorefrontProductCard product={product} editorProps={editorProps} priority={priority} />;
  const actions = (cart && quickAdd) || compare || quickView
    ? <>{quickView && <QuickViewButton product={product} quickView={quickView} cart={cart} />}{cart && quickAdd && <QuickAdd product={{ ...product, quickAdd }} cart={cart} />}{compare && <CompareToggle product={product} compare={compare} />}</>
    : undefined;
  return <StorefrontProductCard product={product} editorProps={editorProps} actions={actions} priority={priority} />;
}
