import { act, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { buildTour, FeatureGuide, GuideButton, pageTopic } from "./feature-guide";
import { topics } from "./topics";

const { drive, destroy } = vi.hoisted(() => ({ drive: vi.fn(), destroy: vi.fn() }));
vi.mock("driver.js", () => ({ driver: () => ({ drive, destroy, isActive: () => false }) }));
vi.mock("next/navigation", () => ({ usePathname: () => "/admin/s/fern" }));

afterEach(() => {
  vi.restoreAllMocks();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

function setup() {
  vi.useFakeTimers();
  const data = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => data.get(key),
    setItem: (key: string, value: string) => data.set(key, value),
  });
  vi.spyOn(HTMLElement.prototype, "getClientRects").mockReturnValue([new DOMRect()] as unknown as DOMRectList);
}

it("uses valid selectors and matches the most specific route", () => {
  expect(new Set(topics.map(t => t.path)).size).toBe(topics.length);
  for (const topic of topics) {
    for (const [, , selector] of topic.steps) if (selector) document.querySelector(selector);
  }
  expect(pageTopic("/admin/products/123")?.path).toBe("/admin/products");
  expect(pageTopic("/admin/products/inventory/123")?.path).toBe("/admin/products/inventory");
  expect(pageTopic("/admin/settings/payments")?.path).toBe("/admin/payments");
  expect(pageTopic("/admin/unrelated")).toBeUndefined();
});

it("waits for setup, plays once per shop, and can replay from either button", () => {
  setup();
  const mount = (key: string) => render(<FeatureGuide storageKey={key} />);
  const first = mount("fern");
  act(() => vi.advanceTimersByTime(900));
  expect(drive).not.toHaveBeenCalled();
  render(<section className="jk-guide"><div className="jk-guide-progress" /><GuideButton home /><GuideButton /></section>);
  act(() => vi.advanceTimersByTime(500));
  expect(drive).toHaveBeenCalledTimes(1);
  first.unmount();
  expect(destroy).toHaveBeenCalledOnce();
  const second = mount("fern");
  act(() => vi.advanceTimersByTime(1000));
  expect(drive).toHaveBeenCalledTimes(1);
  screen.getByRole("button", { name: "Tour this page" }).click();
  screen.getByRole("button", { name: "Take a quick tour" }).click();
  expect(drive).toHaveBeenCalledTimes(3);
  second.unmount();
  mount("oak");
  act(() => vi.advanceTimersByTime(1000));
  expect(drive).toHaveBeenCalledTimes(4);
});

it("does not interrupt a merchant already working", () => {
  setup();
  render(<><FeatureGuide storageKey="fern" /><section className="jk-guide"><div className="jk-guide-progress" /></section></>);
  window.dispatchEvent(new Event("pointerdown"));
  act(() => vi.advanceTimersByTime(1500));
  expect(drive).not.toHaveBeenCalled();
});

it("skips hidden or missing fields instead of placing a tip over empty space", () => {
  setup();
  render(<><input id="store-name" hidden /><input id="store-email" /></>);
  const tour = buildTour(pageTopic("/admin/settings/general")!.steps);
  expect(tour).toHaveLength(1);
  expect(tour[0].element).toBe(screen.getByRole("textbox"));
});