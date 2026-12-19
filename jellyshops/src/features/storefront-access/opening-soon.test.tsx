import { render, screen } from "@testing-library/react";
import axe from "axe-core";
import { expect, it, vi } from "vitest";
import { exchangePreviewToken, loadAccessStatus } from "./access-api";
import { StorefrontPasswordPage } from "./password-page";
import { shopPreviewAddress } from "@/features/launch/shop-preview";

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

it("shows 'Opening soon' with no password box and a way in for the owner", async () => {
  const { container } = render(<StorefrontPasswordPage storeSlug="oak" storeName="Oak & Co" message="" opening ownerHref="https://admin.example.test/admin" />);
  expect(screen.getByRole("heading", { name: "Oak & Co" })).toBeTruthy();
  expect(screen.getByText(/Opening soon/)).toBeTruthy();
  expect(screen.queryByLabelText("Password")).toBeNull();
  expect(screen.getByRole("link", { name: "Open it from your admin" }).getAttribute("href")).toBe("https://admin.example.test/admin");
  const results = await axe.run(container, { rules: { "color-contrast": { enabled: false } } });
  expect(results.violations).toEqual([]);
});

it("passes the backend's 'opening' flag through, and only when it is set", async () => {
  await expect(loadAccessStatus("s", undefined, vi.fn().mockResolvedValue(json({ protected: true, unlocked: false, message: "", opening: true })) as never)).resolves.toEqual({ protected: true, unlocked: false, message: "", opening: true });
  await expect(loadAccessStatus("s", undefined, vi.fn().mockResolvedValue(json({ protected: true, unlocked: false, message: "x" })) as never)).resolves.toEqual({ protected: true, unlocked: false, message: "x" });
});

it("swaps a preview link for a preview token, and gives null for a wrong or old link", async () => {
  const fetcher = vi.fn().mockResolvedValueOnce(json({ token: "session.1.abc" })).mockResolvedValueOnce(json({ error: { code: "PREVIEW_EXPIRED" } }, 401)).mockRejectedValueOnce(new Error("offline"));
  await expect(exchangePreviewToken("store-1", "link.1.x", fetcher as never)).resolves.toBe("session.1.abc");
  expect(fetcher.mock.calls[0][0]).toContain("/api/public/stores/store-1/storefront/access/preview");
  expect(JSON.parse(fetcher.mock.calls[0][1].body)).toEqual({ token: "link.1.x" });
  await expect(exchangePreviewToken("store-1", "bad", fetcher as never)).resolves.toBeNull();
  await expect(exchangePreviewToken("store-1", "bad", fetcher as never)).resolves.toBeNull();
});

it("sends the admin's 'View your shop' through a preview link, or straight to the shop when none can be made", async () => {
  const input = { apiOrigin: "http://api.test", storeId: "store-1", slug: "oak", token: "merchant", here: "http://shop.test/admin/s/oak" };
  const withLink = await shopPreviewAddress(input, vi.fn().mockResolvedValue(json({ token: "link.9.sig", published: true })) as never);
  expect(withLink.published).toBe(true);
  const url = new URL(withLink.address);
  expect(url.pathname).toBe("/api/storefront-preview");
  expect(Object.fromEntries(url.searchParams)).toEqual({ store: "oak", token: "link.9.sig", next: "/" });
  expect(await shopPreviewAddress(input, vi.fn().mockResolvedValue(json({ token: null })) as never)).toEqual({ address: "http://shop.test/oak", published: true });
  expect(await shopPreviewAddress(input, vi.fn().mockRejectedValue(new Error("offline")) as never)).toEqual({ address: "http://shop.test/oak", published: true });
  expect((await shopPreviewAddress(input, vi.fn().mockResolvedValue(json({ token: "link.9.sig", published: false })) as never)).published).toBe(false);
});
