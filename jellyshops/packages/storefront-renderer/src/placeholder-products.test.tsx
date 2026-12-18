import { render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { SectionNode } from "@jelly/storefront-schema";
import { ProductGridSection } from "./sections/product-grid";
import type { CommerceDataProvider, PublicProduct } from "./types";

const section = (settings: Record<string, unknown> = {}): SectionNode => ({ id: "grid", type: "product-grid", enabled: true, settings: { heading: "Best sellers", limit: 8, columns: 4, ...settings }, blocks: [] });
const commerce = (products: PublicProduct[]): CommerceDataProvider => ({ getProducts: async () => products }) as CommerceDataProvider;

describe("product lists in a store with no products", () => {
  it("show example product cards, one row, linking to the shop", async () => {
    render(<ProductGridSection commerce={commerce([])} section={section()} storeSlug="fern" />);
    await waitFor(() => expect(screen.getAllByText("Example product")).toHaveLength(4));
    expect(screen.queryByText(/Products will appear here/)).not.toBeInTheDocument();
    expect(screen.getAllByRole("link").some((link) => link.getAttribute("href")?.endsWith("/shop"))).toBe(true);
  });

  it("keep the empty message for a chosen collection that has nothing in it", async () => {
    render(<ProductGridSection commerce={commerce([])} section={section({ collectionId: "c1" })} storeSlug="fern" />);
    expect(await screen.findByText(/Products will appear here/)).toBeInTheDocument();
    expect(screen.queryByText("Example product")).not.toBeInTheDocument();
  });

  it("show the store's own products once it has some", async () => {
    render(<ProductGridSection commerce={commerce([{ id: "p1", name: "Oak bed", href: "/p", imageUrl: "/x.jpg", price: "£499.00" }])} section={section()} storeSlug="fern" />);
    expect(await screen.findByText("Oak bed")).toBeInTheDocument();
    expect(screen.queryByText("Example product")).not.toBeInTheDocument();
  });
});
