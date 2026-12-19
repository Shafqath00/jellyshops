import { renderHook, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vitest";

const listProducts = vi.fn();
vi.mock("@/features/auth/providers/auth-provider", () => ({ useAuth: () => ({ session: { access_token: "t" }, activeStore: { id: "s1" } }) }));
vi.mock("@/features/store-editor/api/client", () => ({ createStoreEditorApi: () => ({ listProducts }) }));
const { useFirstProduct } = await import("./use-first-product");

const node = (status: string, sampleOf: string | null = null) => ({ id: status + sampleOf, status, sampleOf });

it("is 'yes' for an empty shop, and ignores samples and archived products", async () => {
  listProducts.mockResolvedValue({ nodes: [node("ACTIVE", "jelly-halo"), node("ARCHIVED")], nextCursor: null });
  const { result } = renderHook(() => useFirstProduct());
  expect(result.current).toBe("loading");
  await waitFor(() => expect(result.current).toBe("yes"));
});

it("is 'no' once the shop has its own product, or more than one page of them, or the list fails", async () => {
  listProducts.mockResolvedValue({ nodes: [node("DRAFT")], nextCursor: null });
  const own = renderHook(() => useFirstProduct());
  await waitFor(() => expect(own.result.current).toBe("no"));
  listProducts.mockResolvedValue({ nodes: [], nextCursor: "next" });
  const paged = renderHook(() => useFirstProduct());
  await waitFor(() => expect(paged.result.current).toBe("no"));
  listProducts.mockRejectedValue(new Error("offline"));
  const failed = renderHook(() => useFirstProduct());
  await waitFor(() => expect(failed.result.current).toBe("no"));
});
