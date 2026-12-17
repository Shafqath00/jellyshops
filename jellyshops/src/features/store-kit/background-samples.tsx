"use client";
import { useEffect, useState } from "react";
import "./background-samples.css";
import { useToast } from "@/components/admin";
import { useAuth } from "@/features/auth/providers/auth-provider";
import { describeSamples, useStoreKitApi, type SampleCounts, type StoreKitApi } from "./api";

const keyFor = (storeId: string) => `jelly-samples-run:${storeId}`;
/** Stores being filled right now in this tab, so a double mount never runs two installs (they would clash). */
const running = new Set<string>();

/**
 * Fills a brand-new shop with its design's sample products while the owner gets on with setting up.
 * Starts when the owner arrives from onboarding (`?welcome=1`), keeps going while they move between pages, and
 * picks up again after a reload (a note in sessionStorage). Stops quietly if anything fails: the Products page
 * still offers "Add sample products", and the installer is safe to repeat.
 */
export function BackgroundSamples({ api: given }: { api?: StoreKitApi | null }) {
  const fromAuth = useStoreKitApi();
  const api = given === undefined ? fromAuth : given;
  const { activeStore } = useAuth();
  const storeId = activeStore?.id;
  const toast = useToast();
  const [progress, setProgress] = useState<SampleCounts | null>(null);

  useEffect(() => {
    if (!api || !storeId || running.has(storeId)) return;
    const resuming = window.sessionStorage.getItem(keyFor(storeId)) !== null;
    const arrived = new URLSearchParams(window.location.search).get("welcome") === "1";
    if (!resuming && !arrived) return;
    running.add(storeId);
    window.sessionStorage.setItem(keyFor(storeId), "1");
    void (async () => {
      try {
        const status = await api.status();
        const pack = status.available ? status.packs.find((entry) => entry.themeId === status.currentThemeId) : undefined;
        // Samples already in place (a finished earlier run), or no pack for this design: nothing to do.
        if (!pack || (!resuming && status.samples.products > 0)) return;
        setProgress({ products: 0, collections: 0, pages: 0, reviews: 0, photos: 0 });
        const result = await api.install(pack.themeId, setProgress);
        if (result.done) toast(`Added ${describeSamples(result.added)} to show your shop with products in it`);
      } catch {
        // Leave it to the Products page.
      } finally {
        window.sessionStorage.removeItem(keyFor(storeId));
        running.delete(storeId);
        setProgress(null);
      }
    })();
  }, [api, storeId, toast]);

  if (!progress) return null;
  return (
    <div role="status" className="jk-samples-chip">
      Adding sample products so your shop isn&rsquo;t empty{progress.products > 0 ? ` (${progress.products} so far)` : ""}. You can keep working.
    </div>
  );
}
