"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "@/features/admin/admin-routing";
import { useAdminRouter as useRouter } from "@/features/admin/admin-routing";
import { ArrowRight, Check, ExternalLink, Eye, Loader2, Palette, Pencil, RefreshCw } from "lucide-react";
import { listOfferedStarterPacks } from "@jelly/storefront-themes";
import { AdminPage, Banner, buttonClass } from "@/components/admin";
import { StoreDesignDialogs } from "@/features/store-editor/components/store-design-dialogs";
import { galleryTemplate, templateDisplayName, type GalleryTemplate } from "@/features/store-editor/template-gallery";
import { LoadingMascot } from "@/features/mascot/mascot-loader";
import { useAuth } from "@/features/auth/providers/auth-provider";
import { ThemeUpgradePanel } from "@/features/theme-upgrade/theme-upgrade-panel";
import { ShopVisibilityCard } from "@/features/launch/shop-visibility-card";
import { LayoutUpgradePanel } from "@/features/theme-upgrade/layout-upgrade-panel";
import { EDITOR_HREF, templatePreviewHref, useStoreDesigns } from "@/features/store-editor/hooks/use-store-designs";
import { storeUrl } from "@jelly/storefront-schema";
import { storeAddressLabel } from "@/lib/store-address-label";

const gallery = listOfferedStarterPacks().map(galleryTemplate);
const editorHref = EDITOR_HREF;
const surface = "rounded-2xl bg-[var(--jk-surface)] shadow-[var(--jk-shadow)]";
const subdued = "text-[var(--jk-text-subdued)]";
const primary = buttonClass("primary", "large");
const secondary = buttonClass("secondary", "large");

export default function OnlineStorePage() {
  const { activeStore } = useAuth();
  return <StoreDesignLibrary key={activeStore?.id ?? "loading"} />;
}

/** The template's cover photograph, with a calm tinted fallback when it is missing or fails to load. */
function TemplateCover({ template, sizes, priority = false, wide = false }: { template: GalleryTemplate; sizes: string; priority?: boolean; wide?: boolean }) {
  const [failed, setFailed] = useState(false);
  return <div className={`relative overflow-hidden bg-[var(--jk-surface-subdued)] ${wide ? "aspect-[3/2] sm:aspect-[2/1] lg:aspect-[12/5]" : "aspect-[3/2]"}`}>
    {template.cover && !failed
      ? <Image src={template.cover} alt="" fill sizes={sizes} priority={priority} className="object-cover transition duration-500 ease-out group-hover:scale-[1.02] motion-reduce:transition-none motion-reduce:group-hover:scale-100" onError={() => setFailed(true)} />
      : <div className="grid h-full place-items-center"><span className={`text-2xl font-semibold tracking-tight ${subdued}`}>{template.name}</span></div>}
  </div>;
}

/**
 * Store designs, laid out like Shopify's Online Store > Themes page: the design the store uses now,
 * large, with Customise and Preview; then every other design as a picture, a name and one action.
 */
function StoreDesignLibrary() {
  const router = useRouter();
  const designs = useStoreDesigns();
  const { api, activeStore, themes, configuration, hasWorkspace, loading, saving, error, reload, chooseStarter } = designs;
  const storeId = designs.storeId;
  const token = designs.token;

  const selectedTheme = themes.find((theme) => theme.id === configuration?.themeId);
  const current = gallery.find((template) => template.id === configuration?.themeId);
  const unavailable = Boolean(configuration && (!selectedTheme || !selectedTheme.available));
  const currentName = current?.name ?? (selectedTheme ? templateDisplayName(selectedTheme.name) : "Your design");
  const others = hasWorkspace && current ? gallery.filter((template) => template.id !== current.id) : gallery;

  return (
    <main className="min-h-full bg-[var(--jk-surface-subdued)] px-4 py-6 text-[var(--jk-text)] sm:px-6 lg:px-10 lg:py-8">
      <div className="mx-auto max-w-[1200px]">
        <AdminPage
          title="Store designs"
          description="Choose how your online store looks, then customise it. Nothing changes for shoppers until you publish."
          secondaryActions={activeStore ? [{ label: "View store", href: storeUrl(activeStore.slug) }] : []}
        >
          {error && <Banner tone="critical" action={<button type="button" onClick={reload} className="jk-button"><RefreshCw size={14} aria-hidden="true" />Try again</button>}>{error}</Banner>}

          {loading ? <div role="status" aria-label="Loading store designs" className="jelly-loading flex flex-col gap-10 pt-2">
            <span className="sr-only">Loading your storefront designs…</span>
            <LoadingMascot label="Loading store designs" />
            <div className={`${surface} overflow-hidden`}>
              <div className="jk-skeleton aspect-[3/2] sm:aspect-[2/1] lg:aspect-[12/5]" />
            </div>
            <div className="grid gap-5">
              <span className="jk-skeleton h-6 w-48" />
              <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
                {[0, 1, 2].map(key => <div key={key} className={surface}>
                  <div className="jk-skeleton aspect-[3/2]" />
                  <div className="grid gap-3 p-5"><span className="jk-skeleton h-5 w-1/2" /><span className="jk-skeleton h-3 w-5/6" /></div>
                </div>)}
              </div>
            </div>
          </div> : error && themes.length === 0 ? null : <div className="flex flex-col gap-8 pt-2">

            {hasWorkspace && <section aria-labelledby="current-design" className={`${surface} group relative overflow-hidden`}>
              {current
                ? <TemplateCover template={current} sizes="(max-width: 1200px) 100vw, 1200px" priority wide />
                : <div className="grid aspect-[3/2] place-items-center bg-[var(--jk-surface-hover)] sm:aspect-[2/1] lg:aspect-[12/5]"><Palette size={36} className={subdued} aria-hidden="true" /></div>}
              <div className="pointer-events-none absolute inset-0 hidden bg-gradient-to-t from-black/80 via-black/25 to-transparent sm:block" aria-hidden="true" />
              <div className="flex flex-col gap-4 p-5 sm:absolute sm:inset-x-0 sm:bottom-0 sm:flex-row sm:items-end sm:justify-between sm:p-7">
                <div className="min-w-0">
                  <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-[var(--jk-success-bg)] px-2.5 py-0.5 text-xs font-semibold text-[var(--jk-success-text)]"><span className="size-1.5 rounded-full bg-[var(--jk-success-dot)]" aria-hidden="true" />Current design</span>
                  <h2 id="current-design" className="mt-2 text-2xl! font-semibold tracking-tight sm:text-3xl! sm:text-white">{currentName}</h2>
                  {activeStore && <a href={storeUrl(activeStore.slug)} target="_blank" rel="noreferrer" className={`mt-1 inline-flex items-center gap-1 text-sm hover:underline sm:text-white/85 ${subdued}`}>{storeAddressLabel(activeStore.slug)}<ExternalLink size={13} aria-hidden="true" /><span className="sr-only">(opens your store in a new tab)</span></a>}
                </div>
                <div className="flex shrink-0 flex-wrap gap-2">
                  {current && <Link href={templatePreviewHref(current.id)} className={secondary}><Eye size={15} aria-hidden="true" />Preview</Link>}
                  <Link href={editorHref} className={primary}><Pencil size={15} aria-hidden="true" />Customise</Link>
                </div>
              </div>
            </section>}

            {unavailable && <Banner tone="warning" title="Your design is no longer available">Pick one of the designs below to carry on.</Banner>}

            {hasWorkspace && <ShopVisibilityCard />}
            {/* Only drafts on an uploaded theme (they carry its version id) can be upgraded. */}
            {hasWorkspace && configuration?.draftArtifactId && storeId && token && <ThemeUpgradePanel storeId={storeId} token={token} />}
            {/* Drafts on a Jelly design built from an earlier page layout can move to the current one. */}
            {hasWorkspace && !configuration?.draftArtifactId && storeId && token && <LayoutUpgradePanel storeId={storeId} token={token} />}

            <section aria-labelledby="template-gallery" className="flex flex-col gap-5">
              <div>
                <h2 id="template-gallery" className="text-xl! font-semibold tracking-tight">{hasWorkspace ? "More designs" : "Choose your starting point"}</h2>
                <p className={`mt-1 max-w-2xl text-sm leading-6 ${subdued}`}>{hasWorkspace
                  ? "Using a design saves it as a draft. Your products and orders stay as they are, and shoppers keep seeing your current store until you publish."
                  : "Every design includes all the pages a shop needs. Add your photos, words and products, then publish when you’re ready."}</p>
              </div>

              <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">{others.map((template, index) => {
                const busy = saving === `starter:${template.id}`;
                return <article key={template.id} aria-label={template.name} className={`${surface} group flex flex-col overflow-hidden transition duration-200 hover:shadow-[var(--jk-shadow-raised)]`}>
                  <Link href={templatePreviewHref(template.id)} tabIndex={-1} aria-hidden="true" className="relative block">
                    <TemplateCover template={template} sizes="(max-width: 640px) 100vw, (max-width: 1280px) 50vw, 400px" priority={index < 3} />
                    <span className="absolute bottom-3 right-3 inline-flex items-center gap-1.5 rounded-full bg-white/95 px-3 py-1.5 text-xs font-semibold text-[#1f1f1f] shadow-sm opacity-0 transition group-hover:opacity-100 motion-reduce:transition-none"><Eye size={13} />Preview</span>
                  </Link>
                  <div className="flex flex-1 flex-col p-5">
                    <div className="flex items-baseline justify-between gap-3">
                      <h3 className="text-lg! font-semibold tracking-tight">{template.name}</h3>
                      {template.category && <span className={`shrink-0 text-xs ${subdued}`}>{template.category}</span>}
                    </div>
                    <p className={`mt-1 line-clamp-2 text-sm leading-6 ${subdued}`}>{template.summary}</p>
                    <div className="mt-auto flex flex-wrap items-center gap-2 pt-4">
                      <button type="button" disabled={!api || Boolean(saving)} onClick={() => chooseStarter(template.id)} className={`${hasWorkspace ? secondary : primary} flex-1`}>
                        {busy
                          ? <><Loader2 size={15} className="animate-spin motion-reduce:animate-none" aria-hidden="true" />{hasWorkspace ? "Switching…" : "Preparing your store…"}</>
                          : hasWorkspace ? <><Check size={15} aria-hidden="true" />Use this design</> : <>Start with this design<ArrowRight size={15} aria-hidden="true" /></>}
                      </button>
                      <Link href={templatePreviewHref(template.id)} className={secondary} aria-label={`Preview ${template.name}`}><Eye size={15} aria-hidden="true" />Preview</Link>
                    </div>
                  </div>
                </article>;
              })}</div>
            </section>
          </div>}
        </AdminPage>
      </div>
      <StoreDesignDialogs designs={designs} onCustomize={() => router.push(editorHref)} />
    </main>
  );
}
