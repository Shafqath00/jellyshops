import { render, screen } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";

let guided: string | null = null;
let first: "loading" | "yes" | "no" = "loading";
vi.mock("next/navigation", () => ({ useSearchParams: () => ({ get: () => guided }) }));
vi.mock("./use-first-product", () => ({ useFirstProduct: () => first }));
vi.mock("./guided/guided-product-builder", () => ({ GuidedProductBuilder: () => <p>guided steps</p> }));
vi.mock("./product-builder", () => ({ ProductBuilder: () => <p>one page</p> }));
vi.mock("@/components/admin/loading", () => ({ ProductSkeleton: () => <p>loading</p> }));
const { ProductBuilderPage } = await import("./product-builder-page");

beforeEach(() => { guided = null; first = "loading"; });

it("waits for the product count, then guides a first product and gives later ones the one page", () => {
  const { rerender } = render(<ProductBuilderPage />);
  expect(screen.getByText("loading")).toBeTruthy();
  first = "yes"; rerender(<ProductBuilderPage />);
  expect(screen.getByText("guided steps")).toBeTruthy();
  first = "no"; rerender(<ProductBuilderPage />);
  expect(screen.getByText("one page")).toBeTruthy();
});

it("lets the address force either style", () => {
  first = "no"; guided = "1";
  const { rerender } = render(<ProductBuilderPage />);
  expect(screen.getByText("guided steps")).toBeTruthy();
  first = "yes"; guided = "0"; rerender(<ProductBuilderPage />);
  expect(screen.getByText("one page")).toBeTruthy();
});
