import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";
const { useAuth, replace, retry } = vi.hoisted(() => ({ useAuth: vi.fn(), replace: vi.fn(), retry: vi.fn(async () => {}) }));
vi.mock("@/features/auth/providers/auth-provider", () => ({ useAuth }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace }), usePathname: () => "/admin", useParams: () => ({}) }));
import { AdminAuthGate } from "./admin-auth-gate";
beforeEach(() => { vi.clearAllMocks(); });
it("shows a retry after merchant loading fails instead of redirecting to onboarding", async () => {
  useAuth.mockReturnValue({ configured: true, loading: false, merchantLoading: false, merchantStatus: "error", merchantError: "Failed to fetch", refreshMerchant: retry, session: {}, stores: [] });
  render(<AdminAuthGate>studio</AdminAuthGate>);
  expect(screen.getByRole("alert")).toHaveTextContent("Could not load your stores");
  expect(screen.queryByText(/Failed to fetch/)).not.toBeInTheDocument();
  expect(replace).not.toHaveBeenCalled();
  await userEvent.setup().click(screen.getByRole("button", { name: /retry/i }));
  expect(retry).toHaveBeenCalled();
});
it("redirects only a successfully loaded empty store list", async () => {
  useAuth.mockReturnValue({ configured: true, loading: false, merchantLoading: false, merchantStatus: "ready", merchantError: null, refreshMerchant: retry, session: {}, stores: [] });
  render(<AdminAuthGate>studio</AdminAuthGate>);
  await waitFor(() => expect(replace).toHaveBeenCalledWith("/onboarding"));
});

it("keeps retry feedback visible and prevents duplicate requests", () => {
  useAuth.mockReturnValue({ configured: true, loading: false, merchantLoading: true, merchantStatus: "loading", merchantError: "Failed to fetch", session: {}, stores: [] });
  render(<AdminAuthGate>studio</AdminAuthGate>);
  expect(screen.getByRole("status")).toHaveTextContent("Reconnecting");
  expect(screen.getByRole("button", { name: /retrying/i })).toBeDisabled();
  expect(replace).not.toHaveBeenCalled();
});
