"use client";

import { useParams } from "next/navigation";
import { useShop } from "@/contexts/shop-context";
import { MAX_COMPARE, useCompareList } from "../compare-list";
import { compareItem } from "../compare-table";
import { ComparePageView } from "./compare-view";
import { StorefrontPageLoading } from "./storefront-page-loading";
import { storePath } from "@jelly/storefront-schema";
import { useWords } from "@jelly/storefront-renderer";

/** /[store]/compare: the products in the shopper's compare list side by side. */
export function ComparePage() {
  const word = useWords();
  const { storeSlug } = useParams<{ storeSlug: string }>();
  const { repository, state, hydrated } = useShop();
  const { access, ids } = useCompareList(storeSlug);
  const store = repository.getStoreBySlug(storeSlug);
  if (!store) return null;
  if (!hydrated) return <StorefrontPageLoading label={word("compare.loading")} />;
  const items = ids.flatMap((id) => {
    const product = state.products.find((item) => item.id === id && item.published && !item.archived);
    return product ? [compareItem(product, storeSlug, store.currency)] : [];
  });
  return <ComparePageView items={items} max={MAX_COMPARE} shopHref={storePath(storeSlug, "/shop")} onRemove={(id) => access.remove(id)} />;
}
