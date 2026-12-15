import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ShopProvider } from "@/contexts/shop-context";
import { GuidedProductBuilder } from "./guided-product-builder";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn(), prefetch: vi.fn(), refresh: vi.fn(), forward: vi.fn() }), useParams: () => ({}), usePathname: () => "/admin/products/new" }));
vi.mock("@/features/auth/providers/auth-provider", () => {
  const activeStore = { id: "store-demo", currency: "GBP", country: "GB", name: "Demo", slug: "demo" };
  const session = { access_token: "jelly-demo-merchant" };
  return { authApiOrigin: () => "http://localhost:3001", useAuth: () => ({ activeStore, session }) };
});
vi.setConfig({ testTimeout: 20_000 });

const cat = (id: string, name: string, parentId: string | null = null) => ({ id, storeId: "store-demo", parentId, name, slug: name.toLowerCase(), position: 0, source: "platform" as const });

beforeEach(() => {
  window.localStorage.clear();
  vi.stubGlobal("fetch", vi.fn(async (url: string) => {
    const address = String(url);
    if (address.includes("/taxonomy/categories")) return new Response(JSON.stringify({ categories: [cat("men", "Men"), cat("tees", "T-Shirts", "men"), cat("mugs", "Mugs")], templates: [] }));
    if (address.includes("/catalog/collections")) return new Response(JSON.stringify({ nodes: [], nextCursor: null }));
    if (address.includes("/custom-data")) return new Response(JSON.stringify([]));
    return new Response(JSON.stringify({ nodes: [] }));
  }));
});
afterEach(() => vi.unstubAllGlobals());

describe("category suggestions on the first step", () => {
  it("offers a category from the name and picks it with one click", async () => {
    const user = userEvent.setup();
    render(<ShopProvider><GuidedProductBuilder /></ShopProvider>);
    expect(screen.queryByRole("group", { name: "Suggested categories" })).not.toBeInTheDocument();
    await user.type(screen.getByLabelText(/product name/i), "Organic cotton t-shirt");
    const group = await screen.findByRole("group", { name: "Suggested categories" });
    await user.click(await screen.findByRole("button", { name: /Men › T-Shirts/ }));
    expect(screen.getByText("Men › T-Shirts", { selector: "strong" })).toBeInTheDocument();
    expect(group).not.toBeInTheDocument();
  });

  it("stays quiet when nothing matches", async () => {
    const user = userEvent.setup();
    render(<ShopProvider><GuidedProductBuilder /></ShopProvider>);
    await user.type(screen.getByLabelText(/product name/i), "Zorbulator 3000");
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(screen.queryByRole("group", { name: "Suggested categories" })).not.toBeInTheDocument();
  });
});
