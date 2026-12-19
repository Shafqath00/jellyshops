"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { ProductSkeleton } from "@/components/admin/loading";
import { GuidedProductBuilder } from "./guided/guided-product-builder";
import { ProductBuilder } from "./product-builder";
import { useFirstProduct } from "./use-first-product";

/**
 * "Add product". A shop's first product gets the guided, step-by-step flow, which teaches what a product is. Every
 * later product opens the one-page editor (photos, name, description, price, stock and options on one page), which is
 * much faster for the second to the two-hundredth. `?guided=1` forces the steps, `?guided=0` the one page.
 * Saved products open in the guided summary (see `product-builder-edit.tsx`).
 */
export function ProductBuilderPage() { return <Suspense fallback={<ProductSkeleton />}><Chooser /></Suspense>; }

function Chooser() {
  const forced = useSearchParams()?.get("guided");
  const first = useFirstProduct();
  if (forced === "1") return <GuidedProductBuilder />;
  if (forced === "0") return <ProductBuilder />;
  if (first === "loading") return <ProductSkeleton />;
  return first === "yes" ? <GuidedProductBuilder /> : <ProductBuilder />;
}
