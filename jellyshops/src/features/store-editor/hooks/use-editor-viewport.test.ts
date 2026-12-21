import { act, renderHook } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { useEditorViewport } from "./use-editor-viewport";

it("starts in phone mode and follows breakpoints until a manual preview is chosen", () => {
  vi.stubGlobal("innerWidth", 390);
  try {
    const { result } = renderHook(useEditorViewport);
    expect(result.current[0]).toBe("mobile");
    const resize = (width: number) => act(() => {
      vi.stubGlobal("innerWidth", width);
      window.dispatchEvent(new Event("resize"));
    });
    resize(768);
    expect(result.current[0]).toBe("tablet");
    resize(1024);
    expect(result.current[0]).toBe("desktop");
    act(() => result.current[1]("mobile"));
    resize(820);
    expect(result.current[0]).toBe("mobile");
  } finally {
    vi.unstubAllGlobals();
  }
});
