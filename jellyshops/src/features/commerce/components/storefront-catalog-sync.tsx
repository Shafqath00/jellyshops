"use client";

import {
  createContext,
  useContext,
  useEffect,
  useState,
} from "react";
import { AlertCircle } from "lucide-react";
import { usePathname } from "next/navigation";
import { useShop } from "@/contexts/shop-context";
import { createCommerceApi } from "@/features/commerce/api/client";
import type { Store } from "@/lib/domain";

type CatalogStatus = "loading" | "ready" | "error";

const API_URL =
  process.env.NEXT_PUBLIC_STORE_EDITOR_API_URL ?? "http://localhost:3001";

const FALLBACK_BANNER =
  "https://images.unsplash.com/photo-1556742049-0cfed4f6a45d?auto=format&fit=crop&w=1800&q=85";

const DEFAULT_THEME: Store["theme"] = {
  accent: "#172a1b",
  accentSoft: "#e8f3d6",
  background: "#fffdf8",
  surface: "#ffffff",
  text: "#172a1b",
  displayFont: "serif",
};

const CatalogStatusContext =
  createContext<CatalogStatus>("loading");

interface StorefrontCatalogSyncProps {
  storeSlug: string;
  initialReady?: boolean;
  children?: React.ReactNode;
}

export function StorefrontCatalogSync({
  storeSlug,
  initialReady = false,
  children,
}: StorefrontCatalogSyncProps) {
  const { repository } = useShop();
  const [status, setStatus] =
    useState<CatalogStatus>(initialReady ? "ready" : "loading");

  // An order page only shows the order (from its own request); it never needs the whole catalogue.
  const orderPage = (usePathname() ?? "").includes("/order/");

  useEffect(() => {
    // Store pages already carry the published catalogue from the server (`initialReady`). Downloading it all again in
    // every shopper's browser cost a backend round trip per product page and grew with the catalogue, so only pages
    // without server data fetch it here.
    if (orderPage || initialReady) return;
    let cancelled = false;

    async function syncCatalog() {
      if (!initialReady) setStatus("loading");

      try {
        const api = createCommerceApi({ baseUrl: API_URL });
        const details = await api.getPublicStoreBySlug(storeSlug);
        const storeId = details.store.id;
        const [products, collections] = await Promise.all([
          api.getPublicCatalog(storeId),
          api.getPublicCollections(storeId),
        ]);

        if (cancelled) return;

        const existingStore = repository.getStoreBySlug(storeSlug);

        const store: Store =
          existingStore ??
          ({
            id: storeId,
            businessId: storeId,
            name: details.store.name,
            slug: details.store.slug,
            tagline: details.store.name,
            description: `Welcome to ${details.store.name}.`,
            currency:
              details.store.currency.toUpperCase() as Store["currency"],
            published: true,
            bannerUrl: FALLBACK_BANNER,
            shippingMinor: details.store.shippingMinor ?? 0,
            shippingCopy: details.store.shippingCopy ?? "",
            theme: DEFAULT_THEME,
          } satisfies Store);

        repository.saveStore({
          ...store,
          id: storeId,
          name: details.store.name,
          slug: details.store.slug,
          country: details.store.country, accountMode: details.store.accountMode ?? "optional",
          freeShippingOverMinor: details.store.freeShippingOverMinor ?? null,
          internationalShippingMinor: details.store.internationalShippingMinor ?? null,
          deliveryCountries: details.store.deliveryCountries ?? [],
          shippingMinor: details.store.shippingMinor ?? 0,
          shippingCopy: details.store.shippingCopy ?? "",
          currency:
            details.store.currency.toUpperCase() as Store["currency"],
        });

        repository.replaceCatalog(
          storeId,
          products.map((product) => ({
            ...product,
            storeId,
          }))
        );
        repository.replaceCollections(storeId, collections);

        setStatus("ready");
      } catch {
        if (!cancelled) {
          setStatus("error");
        }
      }
    }

    syncCatalog();

    return () => {
      cancelled = true;
    };
  }, [repository, storeSlug, initialReady, orderPage]);

  return (
    <CatalogStatusContext.Provider value={status}>
      {status === "error" && (
        <div
          role="status"
          className="mx-auto mb-5 flex max-w-6xl items-start gap-2.5 rounded-2xl border border-[#edcbd2] bg-[#fff5f7] px-4 py-3 text-[11px] font-semibold leading-5 text-[#914f60]"
        >
          <AlertCircle size={15} className="mt-0.5 shrink-0" />
          <span>
            We couldn’t refresh the catalog. Please try again shortly.
          </span>
        </div>
      )}

      {children}
    </CatalogStatusContext.Provider>
  );
}

export function useStorefrontCatalogStatus() {
  return useContext(CatalogStatusContext);
}
