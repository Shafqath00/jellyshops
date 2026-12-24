import { render, screen } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";

let guided: string | null = null;
vi.mock("next/navigation", () => ({ useSearchParams: () => ({ get: () => guided }) }));
vi.mock("./guided/guided-product-builder", () => ({ GuidedProductBuilder: () => <p>guided steps</p> }));
vi.mock("./product-builder", () => ({ ProductBuilder: () => <p>every setting</p> }));
vi.mock("./simple/add-product", () => ({ AddProduct: () => <p>one simple page</p> }));
vi.mock("@/components/admin/loading", () => ({ ProductSkeleton: () => <p>loading</p> }));
const { ProductBuilderPage } = await import("./product-builder-page");

beforeEach(() => { guided = null; });

it("opens the one simple page", () => {
  render(<ProductBuilderPage />);
  expect(screen.getByText("one simple page")).toBeTruthy();
});

it("keeps the two earlier screens reachable by address", () => {
  guided = "1";
  const { rerender } = render(<ProductBuilderPage />);
  expect(screen.getByText("guided steps")).toBeTruthy();
  guided = "0"; rerender(<ProductBuilderPage />);
  expect(screen.getByText("every setting")).toBeTruthy();
});
