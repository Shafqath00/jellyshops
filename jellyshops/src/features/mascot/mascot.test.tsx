import { readFileSync } from "node:fs";
import { render, screen } from "@testing-library/react";
import axe from "axe-core";
import Link from "next/link";
import { beforeEach, expect, it, vi } from "vitest";
import { LiveLogo } from "@/components/layout/live-logo";
import { JellyShopLogo } from "@/features/brand/logo";
import { iconMarkup } from "./flat-art";
import { FlatMascot, MascotLoader } from "./flat-mascot";
import { Mascot3D } from "./mascot-3d";
import { EMERGE, GESTURES, SCENES, SMALL_SHOW, WIDE_SHOW } from "./mascot-moves";
import { LOGO_WIDTH } from "./wordmark.generated";

const { createMascotEngine } = vi.hoisted(() => ({ createMascotEngine: vi.fn() }));
vi.mock("./mascot-engine", () => ({ createMascotEngine }));

beforeEach(() => { createMascotEngine.mockReset(); });

it("keeps the flat mascot, and never loads 3D, when there is no graphics card", async () => {
  const ready = vi.fn();
  const { container } = render(<Mascot3D onReady={ready} />);
  await vi.waitFor(() => expect(ready).toHaveBeenCalledWith(false));
  expect(container.querySelector(".jelly-mascot")).not.toBeNull();
  expect(createMascotEngine).not.toHaveBeenCalled();
});

it("shows the app icon while the logo version waits", () => {
  const { container } = render(<Mascot3D logo />);
  expect(container.querySelector("svg rect")).not.toBeNull();
  expect(container.querySelector(".jelly-mascot")).toBeNull();
});

it("draws several mascots on one page without sharing ids", () => {
  const { container } = render(<><FlatMascot /><FlatMascot state="oops" /><JellyShopLogo /><LiveLogo /></>);
  const ids = [...container.querySelectorAll("[id]")].map((element) => element.id);
  expect(ids.length).toBeGreaterThan(3);
  expect(new Set(ids).size).toBe(ids.length);
});

it("names the logo and the loader, and hides the drawings from screen readers", async () => {
  const { container } = render(<main><Link href="/admin" aria-label="Jellyshop home"><LiveLogo /></Link><JellyShopLogo /><MascotLoader label="Opening your shop…" note="Just a moment" /></main>);
  expect(screen.getByRole("link", { name: "Jellyshop home" })).toBeInTheDocument();
  expect(screen.getByRole("img", { name: "Jellyshop" })).toBeInTheDocument();
  expect(screen.getByRole("status")).toHaveTextContent("Opening your shop…");
  const result = await axe.run(container, { rules: { "color-contrast": { enabled: false }, region: { enabled: false }, "page-has-heading-one": { enabled: false } } });
  expect(result.violations.map((item) => item.id)).toEqual([]);
});

it("keeps every scene's moves inside its length", () => {
  for (const [name, scene] of [...Object.entries(SCENES), ["emerge", EMERGE] as const]) {
    for (const [start, length] of scene.hops) expect(start + length, name).toBeLessThanOrEqual(scene.length);
    const times = scene.look.map(([time]) => time);
    expect([...times].sort((a, b) => a - b), name).toEqual(times);
  }
  expect([...WIDE_SHOW, ...SMALL_SHOW].every((name) => name in SCENES)).toBe(true);
  expect(Object.values(GESTURES).every((length) => length > 0)).toBe(true);
});

it("ships logo and icon files that match the drawing in code", () => {
  expect(readFileSync("public/favicon.svg", "utf8")).toContain(iconMarkup("x").match(/ d="[^"]+"/)![0]);
  for (const file of ["jellyshop", "jellyshop-dark"]) expect(readFileSync(`public/brand/${file}.svg`, "utf8")).toContain(`viewBox="0 0 ${LOGO_WIDTH} 72"`);
});
