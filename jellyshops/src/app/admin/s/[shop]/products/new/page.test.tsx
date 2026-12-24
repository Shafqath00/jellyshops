import { render, screen } from "@testing-library/react";
import { ShopProvider } from "@/contexts/shop-context";
import NewProductPage from "./page";
import { afterEach, vi } from "vitest";
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }), useParams: () => ({}), useSearchParams: () => new URLSearchParams(), usePathname: () => "/admin/products/new" }));
vi.mock("@/features/auth/providers/auth-provider", () => {
  const activeStore = { id: "store-demo", currency: "INR", country: "IN" };
  const session = { access_token: "jelly-demo-merchant" };
  return { authApiOrigin: () => "http://localhost:3001", useAuth: () => ({ activeStore, session }) };
});
afterEach(() => vi.unstubAllGlobals());

it("opens the one-page Add a product screen at the new-product URL", async () => {
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ categories: [], templates: [] }))));
  render(<ShopProvider><NewProductPage /></ShopProvider>);

  expect(screen.getByRole("heading", { level: 1, name: "Add a product" })).toBeVisible();
  expect(screen.getByRole("heading", { name: "What are you selling?" })).toBeVisible();
  expect(screen.getByRole("button", { name: "Add to shop" })).toBeVisible();
});
