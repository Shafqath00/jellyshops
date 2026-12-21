import { act, renderHook, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { StoreEditorApi } from "./api/client";
import { announceDesignName, useActiveDesignName } from "./active-design-name";

describe("useActiveDesignName", () => {
  it("loads the open design's name and follows renames", async () => {
    const api = { listDesigns: vi.fn().mockResolvedValue({ activeName: "Resthaven custom", designs: [] }) } as unknown as StoreEditorApi;
    const { result } = renderHook(() => useActiveDesignName(api, "store-1", 3));
    await waitFor(() => expect(result.current).toBe("Resthaven custom"));
    act(() => announceDesignName({ activeName: "Summer sale", designs: [] }));
    expect(result.current).toBe("Summer sale");
  });

  it("stays empty when the backend has no design copies or the request fails", async () => {
    const { result } = renderHook(() => useActiveDesignName({} as StoreEditorApi, "store-1", 1));
    expect(result.current).toBeUndefined();
    const failing = { listDesigns: vi.fn().mockRejectedValue(new Error("no")) } as unknown as StoreEditorApi;
    const second = renderHook(() => useActiveDesignName(failing, "store-1", 1));
    await waitFor(() => expect(failing.listDesigns).toHaveBeenCalled());
    expect(second.result.current).toBeUndefined();
  });
});
