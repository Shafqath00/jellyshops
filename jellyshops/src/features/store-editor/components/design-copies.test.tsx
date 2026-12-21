import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import type { StoreEditorApi } from "../api/client";
import { DesignCopies } from "./design-copies";

it("flushes edits before copying, lists the new draft and leaves it inactive", async () => {
  const flush = vi.fn(async () => true);
  const library = { activeName: "Original", designs: [] };
  const api = {
    listDesigns: vi.fn().mockResolvedValueOnce(library).mockResolvedValue({ ...library, designs: [{ id: "copy", name: "Summer", templateCount: 12 }] }),
    duplicateDesign: vi.fn(async () => ({ id: "copy" })),
    openDesign: vi.fn(),
  };
  render(<DesignCopies storeId="a" generation={8} disabled={false} api={api as unknown as StoreEditorApi} flush={flush} />);
  fireEvent.click(screen.getByText("Duplicate design"));
  fireEvent.change(await screen.findByLabelText("Copy name"), { target: { value: "Summer" } });
  fireEvent.click(screen.getByRole("button", { name: "Duplicate design" }));
  await waitFor(() => expect(api.duplicateDesign).toHaveBeenCalledWith("a", "Summer", 8));
  expect(flush.mock.invocationCallOrder[0]).toBeLessThan(api.duplicateDesign.mock.invocationCallOrder[0]);
  expect(await screen.findByRole("button", { name: "Open Summer" })).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Open Summer" }));
  expect(screen.getByRole("group", { name: "Confirm design switch" }).textContent).toContain("Original");
  fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
  expect(screen.queryByRole("button", { name: "Open for editing" })).toBeNull();
  expect(api.openDesign).not.toHaveBeenCalled();
});

it("renames and deletes a copy after asking", async () => {
  const confirm = vi.spyOn(window, "confirm").mockReturnValue(true);
  const summer = { id: "copy", name: "Summer", themeId: "jelly-resthaven", templateCount: 12, updatedAt: "" };
  const api = {
    listDesigns: vi.fn().mockResolvedValueOnce({ activeName: "Original", designs: [summer] })
      .mockResolvedValueOnce({ activeName: "Original", designs: [{ ...summer, name: "Winter" }] })
      .mockResolvedValue({ activeName: "Original", designs: [] }),
    duplicateDesign: vi.fn(), openDesign: vi.fn(),
    renameDesign: vi.fn(async (_s: string, _i: string, name: string) => ({ name })),
    deleteDesign: vi.fn(async () => ({ removed: true })),
  };
  render(<DesignCopies storeId="a" generation={8} disabled={false} api={api as unknown as StoreEditorApi} flush={async () => true} />);
  fireEvent.click(screen.getByText("Duplicate design"));
  fireEvent.click(await screen.findByRole("button", { name: "Rename Summer" }));
  fireEvent.change(screen.getByLabelText("New name for Summer"), { target: { value: "Winter" } });
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  await waitFor(() => expect(api.renameDesign).toHaveBeenCalledWith("a", "copy", "Winter"));
  fireEvent.click(await screen.findByRole("button", { name: "Delete Winter" }));
  await waitFor(() => expect(api.deleteDesign).toHaveBeenCalledWith("a", "copy"));
  expect(await screen.findByText("Deleted “Winter”.")).toBeTruthy();
  confirm.mockRestore();
});
