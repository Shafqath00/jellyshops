"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { ProductSkeleton } from "@/components/admin/loading";
import { GuidedProductBuilder } from "./guided/guided-product-builder";
import { ProductBuilder } from "./product-builder";
import { AddProduct } from "./simple/add-product";

/**
 * "Add a product". Everyone gets the one simple page, where only a name and a price are needed. The two earlier
 * screens stay reachable: `?guided=1` for the step-by-step flow, `?guided=0` for the page with every setting.
 * Saved products open in the guided summary (see `product-builder-edit.tsx`).
 */
export function ProductBuilderPage() { return <Suspense fallback={<ProductSkeleton />}><Chooser /></Suspense>; }

function Chooser() {
  const forced = useSearchParams()?.get("guided");
  if (forced === "1") return <GuidedProductBuilder />;
  if (forced === "0") return <ProductBuilder />;
  return <AddProduct />;
}
