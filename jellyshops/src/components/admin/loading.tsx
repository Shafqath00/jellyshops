import type { ReactNode } from "react";
import { LoadingMascot, MascotOutline } from "@/features/mascot/mascot-loader";

/** A grey outline of what is coming, with the busy mascot over it. `shown` is the wording under the mascot. */
function Status({ label, shown = label, size, children }: { label: string; shown?: string; size?: "small" | "page" | "screen"; children: ReactNode }) {
  return <div role="status" aria-label={label} className="jelly-loading">
    <span className="sr-only">{label}</span>
    <div aria-hidden="true"><MascotOutline>{children}</MascotOutline></div>
    <LoadingMascot label={shown} size={size} />
  </div>;
}

function Lines({ count = 3 }: { count?: number }) {
  return <div className="grid gap-4">
    {Array.from({ length: count }, (_, i) => <div key={i} className="flex items-center gap-3">
      <span className="jk-skeleton size-8 shrink-0" />
      <span className="jk-skeleton h-3" style={{ width: ["54%", "40%", "62%"][i % 3] }} />
    </div>)}
  </div>;
}

export function ChartSkeleton() {
  return <Status label="Loading chart" size="small">
    <div className="jk-chart-skeleton flex items-end gap-2 py-4 sm:gap-4">
      {[35, 52, 43, 69, 55, 76, 46, 60, 81, 58, 72, 90].map(height =>
        <span key={height} className="jk-skeleton flex-1" style={{ height: height + "%" }} />)}
    </div>
  </Status>;
}

function Overview() {
  return <div className="jk-page">
    <div className="jk-page-header jk-welcome min-h-[209px] md:min-h-[162px]">
      <div className="grid w-full max-w-sm gap-3 opacity-30">
        <span className="jk-skeleton h-3 w-1/3" />
        <span className="jk-skeleton h-9 w-2/3" />
        <span className="jk-skeleton h-3" />
      </div>
      <div className="flex gap-2 opacity-30"><span className="jk-skeleton h-9 w-24" /><span className="jk-skeleton h-9 w-24" /></div>
    </div>
    <SetupSkeleton />
    <div className="jk-quick">
      {[106, 232, 125, 210, 160].map(width => <span key={width} style={{ width }} className="jk-skeleton h-[34px] shrink-0" />)}
    </div>
    <div className="jk-dash-toolbar"><span className="jk-skeleton h-5 w-28" /><span className="jk-skeleton h-9 w-32" /></div>
    <div className="jk-kpis">
      {[0,1,2,3].map(i => <div className="jk-kpi" key={i}>
        <div className="jk-kpi-head"><span className="jk-skeleton size-8" /><span className="jk-skeleton h-3 w-1/2" /></div>
        <span className="jk-skeleton mt-1.5 h-7 w-1/2" />
        <span className="jk-skeleton mt-2 h-3 w-3/4" />
      </div>)}
    </div>
    <div className="jk-card"><div className="grid h-16 content-start gap-3"><span className="jk-skeleton h-4 w-32" /><span className="jk-skeleton h-3 w-1/2" /></div><ChartSkeleton /></div>
    <div className="jk-home-grid"><div className="jk-card"><Lines /></div><div className="jk-card"><Lines /></div></div>
  </div>;
}

export function SetupSkeleton() {
  return <div className="jk-card flex min-h-[89px] items-start gap-3 md:min-h-[69px]" aria-hidden="true">
    <span className="jk-skeleton size-5" />
    <div className="grid flex-1 gap-2"><span className="jk-skeleton h-4 w-1/3" /><span className="jk-skeleton h-3 w-4/5" /></div>
  </div>;
}

function OpeningPage({ path }: { path: string }) {
  if (path === "/admin" || path === "/admin/") return <Overview />;
  if (/^\/admin\/orders\/[^/]+$/.test(path)) return <OrderSkeleton />;
  if (/^\/admin\/products\/[^/]+$/.test(path) && !/\/(new|inventory|collections|photos|reviews|import)$/.test(path)) return <ProductSkeleton />;
  const settings = path.startsWith("/admin/settings");
  return <div className={settings ? "jk-page jk-page-narrow" : "jk-page"}>
    <div className="jk-page-header">
      <div className="grid w-1/2 gap-3"><span className="jk-skeleton h-7 w-1/2" /><span className="jk-skeleton h-3" /></div>
      <span className="jk-skeleton h-9 w-24" />
    </div>
    {settings ? <SettingsSkeleton label="Loading settings" groups={[3, 2]} /> :
      <div className="jk-card space-y-6"><span className="jk-skeleton h-9 w-1/2" /><Lines count={6} /></div>}
  </div>;
}

export function DashboardSkeleton({ shell = false, path = "/admin" }: { shell?: boolean; path?: string }) {
  if (path === "/admin/online-store/editor") {
    return <div className="jk-opening"><EditorSkeleton label="Loading Online Store editor…" /></div>;
  }
  return <Status label="Opening your merchant studio" shown="Opening your shop" size={shell ? "screen" : "page"}>
    {shell ? <div className="jk-opening admin-shell">
      <div className="admin-sidebar"><div className="grid gap-6 p-2">
        <span className="jk-skeleton h-9 w-32" /><span className="jk-skeleton h-12" /><Lines count={9} />
      </div></div>
      <div className="admin-workspace">
        <div className="admin-topbar"><div className="admin-topbar-start"><span className="jk-skeleton h-9 w-20" /></div><span className="jk-skeleton h-9 w-full md:w-1/2" /><span className="jk-skeleton ml-auto size-9" /></div>
        <div className="admin-content"><OpeningPage path={path} /></div>
      </div>
    </div> : <Overview />}
  </Status>;
}

function Fields({ count }: { count: number }) {
  return <div className="grid gap-4">
    {Array.from({ length: count }, (_, i) => <div key={i} className="space-y-2">
      <span className="jk-skeleton h-5 w-1/4" /><span className="jk-skeleton h-10" />
    </div>)}
  </div>;
}

export function FieldsSkeleton({ label, count = 1 }: { label: string; count?: number }) {
  return <Status label={label} size="small"><Fields count={count} /></Status>;
}

export function SettingsSkeleton({ label, groups }: { label: string; groups: number[] }) {
  return <Status label={label}><div className="grid gap-4">
    {groups.map((count, index) => <div key={index} className="jk-card space-y-5">
      <span className="jk-skeleton h-5 w-1/3" /><Fields count={count} />
    </div>)}
  </div></Status>;
}

export function ProductSkeleton() {
  return <Status label="Loading product…">
    <div className="mx-auto max-w-[1120px]">
      <div className="flex h-[60px] items-center gap-3 px-1"><span className="jk-skeleton size-10" /><span className="jk-skeleton h-5 w-1/3" /><span className="jk-skeleton ml-auto h-9 w-20" /></div>
      <div className="pt-6 md:pt-10">
        <div className="grid gap-7">
          <div className="grid h-[209px] content-start md:h-44 gap-4">
            <span className="jk-skeleton size-14" /><span className="jk-skeleton h-3 w-28" />
            <span className="jk-skeleton h-9 w-1/2" /><span className="jk-skeleton h-4 w-48" />
          </div>
          <div className="jk-product-loading grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
            <div className="grid min-w-0 gap-2.5">
              {Array.from({ length: 7 }, (_, i) => <div key={i} className="jk-card flex min-h-[90px] items-center gap-3 md:min-h-[82px]">
                <span className="jk-skeleton size-10" />
                <div className="grid flex-1 gap-2"><span className="jk-skeleton h-3 w-1/4" /><span className="jk-skeleton h-4 w-2/3" /></div>
                <span className="jk-skeleton h-8 w-20" />
              </div>)}
            </div>
            <div className="jk-card"><Lines count={6} /></div>
          </div>
        </div>
      </div>
    </div>
  </Status>;
}

export function OrderSkeleton() {
  return <Status label="Loading order…">
    <div className="jk-page jk-page-detail">
      <div className="jk-page-header min-h-32 md:min-h-[55px]">
        <div className="grid w-60 gap-3"><span className="jk-skeleton h-7 w-2/3" /><span className="jk-skeleton h-3" /></div>
        <div className="flex gap-2"><span className="jk-skeleton h-9 w-24" /><span className="jk-skeleton h-9 w-24" /></div>
      </div>
      <div className="jk-detail">
        <div className="jk-detail-main">
          <div className="jk-card space-y-5"><span className="jk-skeleton h-5 w-1/3" /><Lines count={1} /></div>
          <div className="jk-card"><Lines count={2} /></div>
          <div className="jk-card grid gap-5">
            <span className="jk-skeleton h-5 w-1/3" />
            {Array.from({ length: 6 }, (_, i) => <div className="flex justify-between" key={i}><span className="jk-skeleton h-3 w-1/4" /><span className="jk-skeleton h-3 w-16" /></div>)}
          </div>
          <div className="jk-card"><Lines count={5} /></div>
        </div>
        <div className="jk-detail-side"><div className="jk-card"><Lines count={6} /></div><div className="jk-card"><Fields count={1} /></div><div className="jk-card"><Lines count={3} /></div></div>
      </div>
    </div>
  </Status>;
}

export function PhotoTiles() {
  return <>{Array.from({ length: 6 }, (_, i) => <span key={i} aria-hidden="true" className="jk-skeleton aspect-square" />)}</>;
}

export function PhotoSkeleton() {
  return <Status label="Loading photos…" size="small"><div className="mt-4 grid grid-cols-3 gap-3">
    {Array.from({ length: 6 }, (_, i) => <div key={i} className="grid gap-2 p-2">
      <span className="jk-skeleton aspect-square" /><span className="jk-skeleton h-3" /><span className="jk-skeleton h-3 w-2/3" />
    </div>)}
  </div></Status>;
}

export function HistorySkeleton() {
  return <Status label="Loading publish history" size="small"><div className="grid gap-1">
    {[0, 1, 2].map(i => <div className="flex items-center justify-between rounded-lg border border-border px-3 py-2" key={i}>
      <span className="jk-skeleton h-3 w-1/2" /><span className="jk-skeleton h-6 w-16" />
    </div>)}
  </div></Status>;
}

export function EditorSkeleton({ label }: { label: string }) {
  return <Status label={label} size="screen">
    <div className="admin-store-editor fixed inset-0 z-[61] flex h-dvh flex-col overflow-hidden bg-card">
      <div className="flex h-14 shrink-0 items-center justify-between border-b border-border px-3">
        <span className="jk-skeleton h-8 w-1/5" /><span className="jk-skeleton h-8 w-1/4" /><span className="jk-skeleton h-8 w-1/6" />
      </div>
      <div className="grid shrink-0 grid-cols-2 gap-1 border-b border-border p-1 lg:hidden"><span className="jk-skeleton h-9" /><span className="jk-skeleton h-9" /></div>
      <div className="grid min-h-0 flex-1 grid-cols-1 grid-rows-1 gap-1 bg-muted/50 p-1 lg:grid-cols-[264px_minmax(0,1fr)_316px] xl:grid-cols-[280px_minmax(0,1fr)_340px]">
        <div className="space-y-6 overflow-hidden rounded-xl bg-card p-4"><span className="jk-skeleton h-5 w-1/2" /><span className="jk-skeleton h-9" /><Lines count={3} /><Lines count={3} /><Lines count={2} /></div>
        <div className="hidden space-y-5 overflow-hidden rounded-xl bg-card p-5 lg:block">
          <span className="jk-skeleton mx-auto h-6 w-1/4" /><span className="jk-skeleton h-[36vh]" />
          <div className="grid grid-cols-3 gap-3"><PhotoTiles /></div>
        </div>
        <div className="hidden overflow-hidden rounded-xl bg-card p-4 lg:block"><div className="grid justify-items-center gap-4 py-8"><span className="jk-skeleton size-16" /><span className="jk-skeleton h-5 w-1/2" /><span className="jk-skeleton h-3 w-3/4" /><span className="jk-skeleton h-9 w-28" /></div><Lines count={2} /></div>
      </div>
    </div>
  </Status>;
}
