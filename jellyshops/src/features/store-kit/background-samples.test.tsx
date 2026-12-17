import { render, screen, waitFor } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { BackgroundSamples } from "./background-samples";
import type { StoreKitApi } from "./api";

vi.mock("@/features/auth/providers/auth-provider", () => ({ useAuth: () => ({ activeStore: { id: "store-1" } }), authApiOrigin: () => "" }));
const toast = vi.fn();
vi.mock("@/components/admin", () => ({ useToast: () => toast }));

const zero = { products: 0, collections: 0, pages: 0, reviews: 0, photos: 0 };
function makeApi(samples = zero): StoreKitApi {
  return {
    status: vi.fn().mockResolvedValue({ available: true, packs: [{ themeId: "jelly-halo", products: 7, collections: 6, pages: 4, photos: 9 }], currentThemeId: "jelly-halo", samples, installedFrom: [] }),
    install: vi.fn().mockImplementation(async (themeId: string, onProgress?: (c: typeof zero) => void) => {
      onProgress?.({ ...zero, products: 3 });
      return { themeId, done: true, added: { ...zero, products: 7, collections: 6 }, problems: [] };
    }),
    archiveSamples: vi.fn(),
  };
}
beforeEach(() => { window.sessionStorage.clear(); toast.mockClear(); window.history.pushState({}, "", "/admin/s/x"); });

it("fills a new shop after onboarding and says so when done", async () => {
  window.history.pushState({}, "", "/admin/s/x?welcome=1");
  const api = makeApi();
  render(<BackgroundSamples api={api} />);
  await waitFor(() => expect(api.install).toHaveBeenCalledWith("jelly-halo", expect.any(Function)));
  await waitFor(() => expect(toast).toHaveBeenCalledWith(expect.stringContaining("7 products")));
  expect(screen.queryByRole("status")).toBeNull();
  expect(window.sessionStorage.getItem("jelly-samples-run:store-1")).toBeNull();
});

it("does nothing for an ordinary visit", async () => {
  const api = makeApi();
  render(<BackgroundSamples api={api} />);
  await new Promise((r) => setTimeout(r, 20));
  expect(api.status).not.toHaveBeenCalled();
});

it("leaves a shop that already holds samples alone", async () => {
  window.history.pushState({}, "", "/admin/s/x?welcome=1");
  const api = makeApi({ ...zero, products: 7 });
  render(<BackgroundSamples api={api} />);
  await waitFor(() => expect(api.status).toHaveBeenCalled());
  expect(api.install).not.toHaveBeenCalled();
});

it("carries on after a reload", async () => {
  window.sessionStorage.setItem("jelly-samples-run:store-1", "1");
  const api = makeApi({ ...zero, products: 3 });
  render(<BackgroundSamples api={api} />);
  await waitFor(() => expect(api.install).toHaveBeenCalled());
});

it("stays quiet when the install fails", async () => {
  window.history.pushState({}, "", "/admin/s/x?welcome=1");
  const api = makeApi();
  (api.install as ReturnType<typeof vi.fn>).mockRejectedValue(new Error("boom"));
  render(<BackgroundSamples api={api} />);
  await waitFor(() => expect(window.sessionStorage.getItem("jelly-samples-run:store-1")).toBeNull());
  expect(toast).not.toHaveBeenCalled();
});
