import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import axe from "axe-core";
import { afterEach, expect, it, vi } from "vitest";

vi.mock("@/features/auth/providers/auth-provider", () => ({
  authApiOrigin: () => "http://api.test",
  useOptionalAuth: () => ({ activeStore: { id: "s1" }, session: { access_token: "t" } }),
}));
const { StockPhotoPicker } = await import("./stock-photo-picker");
afterEach(() => vi.unstubAllGlobals());
const page = (available: boolean, photos: unknown[] = []) => new Response(JSON.stringify({ available, photos, hasMore: false }));

it("searches, then saves the chosen photo and hands it back", async () => {
  const photo = { id: "77", alt: "A bed", thumbnailUrl: "https://images.pexels.com/m.jpg", photographer: "Sam" };
  const fetchMock = vi.fn()
    .mockResolvedValueOnce(page(true, [photo]))
    .mockResolvedValueOnce(new Response(JSON.stringify({ media: { id: "m1", url: "/api/public/media/s1/m1" }, credit: { photographer: "Sam", alt: "A bed" } }), { status: 201 }));
  vi.stubGlobal("fetch", fetchMock);
  const onChosen = vi.fn();
  render(<StockPhotoPicker onChosen={onChosen} />);
  await userEvent.click(screen.getByRole("button", { name: "Choose from free photos" }));
  const choice = await screen.findByRole("button", { name: /Use photo by Sam: A bed/ });
  expect((await axe.run(document.body, { rules: { "color-contrast": { enabled: false } } })).violations).toEqual([]);
  await userEvent.click(choice);
  await waitFor(() => expect(onChosen).toHaveBeenCalledWith(expect.objectContaining({ media: expect.objectContaining({ id: "m1" }) })));
  expect(fetchMock.mock.calls[1][0]).toBe("http://api.test/api/stores/s1/stock-photos/import");
  expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toEqual({ id: "77" });
});

it("says free photos are not switched on when the server has no key", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(page(false)));
  render(<StockPhotoPicker onChosen={() => {}} />);
  await userEvent.click(screen.getByRole("button", { name: "Choose from free photos" }));
  expect(await screen.findByText(/not switched on yet/)).toBeTruthy();
});
