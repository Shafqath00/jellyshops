import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import axe from "axe-core";
import { afterEach, describe, expect, it, vi, type Mock } from "vitest";
import { ToastProvider } from "@/components/admin";
import { createStoreKitApi, describeSamples, type StoreKitApi, type StoreKitStatus } from "./api";
import { SampleContentNotice } from "./sample-content-notice";

vi.mock("@/features/auth/providers/auth-provider", () => ({ useAuth: () => ({}), authApiOrigin: () => "" }));
afterEach(cleanup);

const none = { products: 0, collections: 0, pages: 0, reviews: 0, photos: 0 };
const status = (extra: Partial<StoreKitStatus> = {}): StoreKitStatus => ({
  available: true, currentThemeId: "jelly-resthaven", installedFrom: [], samples: none,
  packs: [{ themeId: "jelly-resthaven", products: 24, collections: 6, pages: 4, photos: 27 }], ...extra,
});
type Mocks = { status: Mock; install: Mock; archiveSamples: Mock };
const fakeApi = (found: StoreKitStatus): StoreKitApi & Mocks => ({
  status: vi.fn(async () => found),
  install: vi.fn(async (_themeId: string, onProgress?: (added: typeof none) => void) => { onProgress?.({ ...none, photos: 3 }); return { themeId: "jelly-resthaven", done: true, added: { ...none, products: 24, photos: 27 }, problems: [] }; }),
  archiveSamples: vi.fn(async () => ({ products: 24, reviews: 12 })),
}) as never;
const show = (api: StoreKitApi | null, props: Partial<Parameters<typeof SampleContentNotice>[0]> = {}) => {
  const onChanged = vi.fn();
  render(<ToastProvider><SampleContentNotice storeIsEmpty revision={0} onChanged={onChanged} api={api} {...props} /></ToastProvider>);
  return { onChanged };
};
const axeClean = async (node: Element) => (await axe.run(node, { rules: { "color-contrast": { enabled: false }, region: { enabled: false } } })).violations.map((violation) => violation.id);

describe("sample content on the Products page", () => {
  it("offers an empty shop its design's samples and adds them", async () => {
    const api = fakeApi(status());
    const { onChanged } = show(api);
    expect(await screen.findByText("See your shop with products in it")).toBeTruthy();
    expect(screen.getByText(/24 products, 6 collections and 27 photos/)).toBeTruthy();
    expect(await axeClean(document.body)).toEqual([]);
    await userEvent.click(screen.getByRole("button", { name: "Add sample products" }));
    expect(api.install).toHaveBeenCalledWith("jelly-resthaven", expect.any(Function));
    await waitFor(() => expect(onChanged).toHaveBeenCalled());
    expect(await screen.findByText("Added 24 products and 27 photos")).toBeTruthy();
  });

  it("says nothing to a shop that already has its own products, or whose design has no samples", async () => {
    const api = fakeApi(status());
    show(api, { storeIsEmpty: false });
    await waitFor(() => expect(api.status).toHaveBeenCalled());
    expect(screen.queryByRole("button")).toBeNull();
    cleanup();
    const other = fakeApi(status({ currentThemeId: "jelly-avenue" }));
    show(other);
    await waitFor(() => expect(other.status).toHaveBeenCalled());
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("stays quiet when the backend has no sample content", async () => {
    const api = fakeApi(status({ available: false }));
    show(api);
    await waitFor(() => expect(api.status).toHaveBeenCalled());
    expect(screen.queryByText(/sample/i)).toBeNull();
  });

  it("tells a shop holding samples and removes them after a confirmation", async () => {
    const api = fakeApi(status({ samples: { ...none, products: 24 }, installedFrom: ["jelly-resthaven"] }));
    const { onChanged } = show(api, { storeIsEmpty: false });
    expect(await screen.findByText("24 sample products from your design")).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Remove sample products" }));
    expect(screen.getByText(/bring any of them back from the Archived tab/)).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Remove samples" }));
    await waitFor(() => expect(api.archiveSamples).toHaveBeenCalled());
    expect(onChanged).toHaveBeenCalled();
  });

  it("shows what was left out", async () => {
    const api = fakeApi(status());
    api.install.mockResolvedValue({ themeId: "jelly-resthaven", done: true, added: none, problems: ['The photo "hero.webp" could not be found, so it was left out.'] });
    show(api);
    await userEvent.click(await screen.findByRole("button", { name: "Add sample products" }));
    expect(await screen.findByText(/hero\.webp/)).toBeTruthy();
  });
});

describe("store kit API", () => {
  it("keeps calling install until everything is in, adding up the totals", async () => {
    const replies = [
      { themeId: "t", done: false, added: { ...none, photos: 10 }, problems: ["a"] },
      { themeId: "t", done: true, added: { ...none, photos: 5, products: 3 }, problems: ["a", "b"] },
    ];
    const fetcher = vi.fn(async () => new Response(JSON.stringify(replies.shift()), { status: 200 }));
    const api = createStoreKitApi("https://api.test", "store-a", "token", fetcher as unknown as typeof fetch);
    const progress = vi.fn();
    const result = await api.install("t", progress);
    expect(result).toEqual({ themeId: "t", done: true, added: { ...none, photos: 15, products: 3 }, problems: ["a", "b"] });
    expect(progress).toHaveBeenCalledTimes(2);
    expect(fetcher).toHaveBeenCalledWith("https://api.test/api/stores/store-a/store-kit/install", expect.objectContaining({ method: "POST", body: JSON.stringify({ themeId: "t" }) }));
  });

  it("passes the server's message on", async () => {
    const fetcher = vi.fn(async () => new Response(JSON.stringify({ error: { message: "This design has no sample content yet.", code: "STORE_KIT_NOT_FOUND" } }), { status: 404 }));
    await expect(createStoreKitApi("", "s", "t", fetcher as unknown as typeof fetch).install("x")).rejects.toMatchObject({ message: "This design has no sample content yet.", code: "STORE_KIT_NOT_FOUND" });
  });

  it("describes counts in plain words", () => {
    expect(describeSamples({ products: 1 })).toBe("1 product");
    expect(describeSamples({ products: 2, pages: 1, photos: 3 })).toBe("2 products, 1 page and 3 photos");
    expect(describeSamples({})).toBe("nothing");
  });
});
