import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";
import { StoreEditorApiError } from "@/features/store-editor/api/types";

const { api, useAuth, router } = vi.hoisted(() => ({
  api: {
    installStarterPack: vi.fn(), listThemeCatalog: vi.fn(), getThemeConfiguration: vi.fn(), saveThemeConfiguration: vi.fn(), publish: vi.fn(), listTemplates: vi.fn(), listGlobalSections: vi.fn(), listMenus: vi.fn(),
  },
  useAuth: vi.fn(),
  router: { push: vi.fn() },
}));

vi.mock("@/features/auth/providers/auth-provider", () => ({ useAuth, authApiOrigin: () => "http://api.test" }));
vi.mock("@/features/store-editor/api/client", () => ({ createStoreEditorApi: () => api }));
vi.mock("next/navigation", () => ({ useRouter: () => router, useParams: () => ({}) }));

import OnlineStorePage from "./page";

const catalog = [
  { id: "api-one", name: "API One", version: "2.0.0", description: "Loaded from catalog", previewAsset: "/themes/api-one/preview.svg", available: true },
  { id: "api-two", name: "API Two", version: "3.0.0", description: "Another catalog theme", available: true },
];

beforeEach(() => {
  vi.clearAllMocks();
  // The Theme updates panel asks whether the draft's uploaded theme has newer versions: here it has none.
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ offer: null }), { status: 200, headers: { "content-type": "application/json" } })));
  useAuth.mockReturnValue({ session: { access_token: "token" }, activeStore: { id: "store-a", slug: "store-a" } });
  api.listThemeCatalog.mockResolvedValue(catalog);
  api.listTemplates.mockResolvedValue([]);
  api.listGlobalSections.mockResolvedValue([]);
  api.listMenus.mockResolvedValue([]);
  api.installStarterPack.mockResolvedValue({ storeId: "store-a", starterPackId: "fresh-market", starterPackVersion: "1.0.0", generation: 1, installed: true });
  api.getThemeConfiguration.mockResolvedValue({ storeId: "store-a", revision: 4, themeId: "api-one", themeVersion: "2.0.0", settings: { colors: { accent: "#123456" } }, draftArtifactId: "artifact-a" });
  api.saveThemeConfiguration.mockResolvedValue({ theme: { storeId: "store-a", revision: 5, themeId: "api-two", themeVersion: "3.0.0", settings: { colors: { accent: "#123456" } }, draftArtifactId: "artifact-a" }, generation: 9 });
});
it("installs the chosen starter before opening the editor without saving a theme separately", async () => {
  api.getThemeConfiguration.mockResolvedValue(null);
  const user = userEvent.setup();
  render(<OnlineStorePage />);
  await screen.findByRole("link", { name: "Preview Fresh Market" });
  await user.click(within(screen.getByRole("article", { name: "Fresh Market" })).getByRole("button", { name: "Start with this design" }));
  await waitFor(() => expect(api.installStarterPack).toHaveBeenCalledWith("store-a", "fresh-market"));
  const ready = await screen.findByRole("dialog", { name: "Fresh Market is ready" });
  expect(router.push).not.toHaveBeenCalled();
  await user.click(within(ready).getByRole("button", { name: "Customize" }));
  expect(router.push).toHaveBeenCalledWith("/admin/online-store/editor");
  expect(api.saveThemeConfiguration).not.toHaveBeenCalled();
});

it("shows a recoverable starter installation conflict and remains on the chooser", async () => {
  api.getThemeConfiguration.mockResolvedValue(null);
  const user = userEvent.setup();
  api.installStarterPack.mockRejectedValueOnce(new StoreEditorApiError(409, "STARTER_INSTALL_CONFLICT", "This store already has a custom workspace."));
  render(<OnlineStorePage />);
  await screen.findByRole("link", { name: "Preview Fresh Market" });
  const button = screen.getAllByRole("button", { name: "Start with this design" })[0];
  await user.click(button);
  expect(await screen.findByRole("alert")).toHaveTextContent("already has a custom workspace");
  expect(button).toBeEnabled();
  expect(router.push).not.toHaveBeenCalled();
});

it("shows the current design with Customise and lists only the other designs", async () => {
  api.getThemeConfiguration.mockResolvedValue({ storeId: "store-a", revision: 4, themeId: "fresh-market", themeVersion: "1.0.0", settings: {}, draftArtifactId: null });
  api.listThemeCatalog.mockResolvedValue([...catalog, { id: "fresh-market", name: "Fresh Market", version: "1.0.0", description: "", available: true }]);
  render(<OnlineStorePage />);
  expect(await screen.findByRole("heading", { name: "Fresh Market" })).toBeVisible();
  expect(screen.getByRole("link", { name: "Customise" })).toHaveAttribute("href", "/admin/online-store/editor");
  expect(screen.queryByRole("article", { name: "Fresh Market" })).not.toBeInTheDocument();
  expect(screen.getByRole("article", { name: "Avenue" })).toBeVisible();
});

it("no longer offers the old theme-only switch list", async () => {
  render(<OnlineStorePage />);
  await screen.findByRole("heading", { name: "More designs" });
  expect(screen.queryByText(/keep your pages/i)).toBeNull();
  expect(screen.queryByRole("button", { name: "Use API Two" })).toBeNull();
  expect(screen.queryByRole("group", { name: "Filter by shop type" })).toBeNull();
});

it("warns when the current design is no longer available, without saving on load", async () => {
  api.getThemeConfiguration.mockResolvedValue({ storeId: "store-a", revision: 4, themeId: "removed-theme", themeVersion: "1.0.0", settings: {}, draftArtifactId: null });
  render(<OnlineStorePage />);
  expect(await screen.findByText("Your design is no longer available")).toBeVisible();
  expect(screen.queryByText(/removed-theme/)).toBeNull();
  expect(api.saveThemeConfiguration).not.toHaveBeenCalled();
});

it("asks before switching an existing store to another design", async () => {
  const user = userEvent.setup();
  render(<OnlineStorePage />);
  await user.click(within(await screen.findByRole("article", { name: "Avenue" })).getByRole("button", { name: "Use this design" }));
  expect(await screen.findByRole("dialog", { name: "Switch to Avenue?" })).toBeVisible();
  expect(api.installStarterPack).not.toHaveBeenCalled();
});

it("surfaces catalog failures", async () => {
  api.listThemeCatalog.mockRejectedValueOnce(new Error("catalog offline"));
  render(<OnlineStorePage />);
  expect(await screen.findByRole("alert")).toHaveTextContent("catalog offline");
});
