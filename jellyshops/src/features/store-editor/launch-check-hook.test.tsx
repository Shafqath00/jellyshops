import { act, renderHook } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import type { LaunchStatus } from "@/features/launch/api";

const status = vi.fn<() => Promise<LaunchStatus>>();
vi.mock("@/features/launch/api", () => ({ useLaunchApi: () => ({ status, goLive: vi.fn() }) }));
vi.mock("next/navigation", () => ({ useParams: () => ({ shop: "oak" }), useRouter: () => ({ push: vi.fn(), replace: vi.fn() }), usePathname: () => "/admin/s/oak" }));
const { useLaunchCheck } = await import("./components/launch-checklist-dialog");

const missing = [{ id: "payments" as const, label: "Connect payments", why: "So shoppers can pay.", href: "/admin/payments", action: "Set up", done: false, blocking: false }];

it("publishes straight away while the shop has not gone live (visitors still see Opening soon)", async () => {
  status.mockResolvedValue({ state: "setting-up", launchedAt: null, checks: missing, ready: false });
  const { result } = renderHook(() => useLaunchCheck());
  await act(async () => { expect(await result.current.beforePublish()).toBe(true); });
});

it("still asks first on a live shop with something missing", async () => {
  status.mockResolvedValue({ state: "live", launchedAt: "2026-12-01T00:00:00Z", checks: missing, ready: false });
  const { result } = renderHook(() => useLaunchCheck());
  let settled = false;
  act(() => { void result.current.beforePublish().then(() => { settled = true; }); });
  await act(async () => { await Promise.resolve(); });
  expect(settled).toBe(false);
});
