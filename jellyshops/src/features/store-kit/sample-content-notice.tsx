"use client";
import { useEffect, useState } from "react";
import { Banner, Button, ConfirmDialog, useToast } from "@/components/admin";
import { describeSamples, useStoreKitApi, type SampleCounts, type StoreKitApi, type StoreKitStatus } from "./api";

/**
 * Sample content on the Products page (store kit, phase 1 of docs/plans/2026-12-16-simple-launch-architecture.md).
 * An empty shop is offered its design's sample products; a shop holding samples is told so, with one way to remove
 * them. Shows nothing when the backend has no sample content or the request fails: it is a help, never a blocker.
 */
export function SampleContentNotice({ storeIsEmpty, revision, onChanged, api: given }: {
  /** True when the shop has no products at all (not just none matching a search). */
  storeIsEmpty: boolean;
  /** Changes whenever the product list reloads, so the counts stay right. */
  revision: number;
  onChanged: () => void;
  /** For tests; the signed-in merchant's API otherwise. */
  api?: StoreKitApi | null;
}) {
  const fromAuth = useStoreKitApi();
  const api = given === undefined ? fromAuth : given;
  const toast = useToast();
  const [status, setStatus] = useState<StoreKitStatus | null>(null);
  const [adding, setAdding] = useState<SampleCounts | null>(null);
  const [problems, setProblems] = useState<string[]>([]);
  const [failure, setFailure] = useState("");
  const [confirming, setConfirming] = useState(false);

  useEffect(() => {
    let active = true;
    if (!api) return;
    api.status().then((found) => { if (active) setStatus(found); }).catch(() => { if (active) setStatus(null); });
    return () => { active = false; };
  }, [api, revision]);

  if (!api || !status?.available) return null;

  const pack = status.packs.find((entry) => entry.themeId === status.currentThemeId);
  const sampleProducts = status.samples.products;

  async function add() {
    if (!api || !pack) return;
    setFailure(""); setProblems([]);
    setAdding({ products: 0, collections: 0, pages: 0, reviews: 0, photos: 0 });
    try {
      const result = await api.install(pack.themeId, setAdding);
      setProblems(result.problems);
      if (!result.done) setFailure("Some of the samples are still missing. Try again to add the rest.");
      toast(`Added ${describeSamples(result.added)}`);
      onChanged();
    } catch (error) {
      setFailure(error instanceof Error ? error.message : "The samples could not be added.");
    } finally {
      setAdding(null);
    }
  }

  async function remove() {
    if (!api) return;
    const removed = await api.archiveSamples();
    toast(`${removed.products} sample ${removed.products === 1 ? "product" : "products"} removed`);
    onChanged();
  }

  const messages = <>
    {failure && <Banner tone="critical" title="Samples not added" onDismiss={() => setFailure("")}>{failure}</Banner>}
    {problems.length > 0 && <Banner tone="warning" title="A few samples were left out" onDismiss={() => setProblems([])}><ul>{problems.map((problem) => <li key={problem}>{problem}</li>)}</ul></Banner>}
  </>;

  if (sampleProducts > 0) {
    return <>
      {messages}
      <Banner tone="info" title={`${sampleProducts} sample ${sampleProducts === 1 ? "product" : "products"} from your design`}
        action={<Button variant="secondary" size="small" onClick={() => setConfirming(true)}>Remove sample products</Button>}>
        They show how your shop will look and are marked Sample below. Change any of them into your own product, or remove them when you are ready.
      </Banner>
      <ConfirmDialog open={confirming} onOpenChange={setConfirming}
        title={`Remove ${sampleProducts} sample ${sampleProducts === 1 ? "product" : "products"}?`}
        description="They will be archived, so you can bring any of them back from the Archived tab. Sample collections, pages and photos stay, in case you have used them."
        confirmLabel="Remove samples" destructive onConfirm={remove} />
    </>;
  }

  if (!storeIsEmpty || !pack) return messages;
  return <>
    {messages}
    <Banner tone="info" title="See your shop with products in it"
      action={<Button variant="secondary" size="small" loading={adding !== null} loadingLabel="Adding samples…" onClick={() => void add()}>Add sample products</Button>}>
      {adding
        ? <span role="status">Adding {describeSamples(adding) === "nothing" ? "the samples" : describeSamples(adding)} so far. This can take a minute.</span>
        : <>Your design comes with {describeSamples({ products: pack.products, collections: pack.collections, photos: pack.photos })}. They are marked Sample, and you can remove them all in one step.</>}
    </Banner>
  </>;
}
