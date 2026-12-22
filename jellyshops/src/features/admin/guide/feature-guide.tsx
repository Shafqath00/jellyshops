"use client";

import { driver, type DriveStep } from "driver.js";
import "driver.js/dist/driver.css";
import { CirclePlay } from "lucide-react";
import { useEffect } from "react";
import { useAdminPathname } from "@/features/admin/admin-routing";
import { flatMascotMarkup } from "@/features/mascot/flat-art";
import { topics, type GuideStep } from "./topics";
import "./feature-guide.css";

const replay = "jelly:play-page-tour";

export function GuideButton({ home = false }: { home?: boolean }) {
  return <button type="button" className={home ? "jk-button" : "admin-topbar-button js-guide-trigger"}
    aria-label={home ? "Take a quick tour" : "Tour this page"} title="Tour this page"
    onClick={() => window.dispatchEvent(new Event(replay))}>
    <CirclePlay size={16} aria-hidden="true" />
    {home ? "Take a quick tour" : <span className="admin-topbar-label">Tour</span>}
  </button>;
}

const setup: GuideStep[] = [
  ["Welcome to Jellyshop", "These are the steps to open your shop. Each tick appears when you finish a task. You can leave and come back anytime.", ".jk-guide-progress"],
  ["Choose your design", "Preview a theme, then open the editor to add your logo, colours and photos.", "[data-task=design] .jk-button"],
  ["List your first product", "Open your draft or start a new product. Add a name, photo and price, then put it on sale when it’s ready.", "[data-task=product] .jk-button"],
  ["Get paid", "Connect your Stripe account and check that card payments and payouts are ready.", "[data-task=payments] .jk-button"],
  ["Tell customers about your shop", "Add your contact details and business address. Then review and publish your refund, privacy, terms and delivery policies.", "[data-task=about] .jk-task-copy"],
  ["Check your plan", "Review your trial and the cost of your plan before subscribing.", "[data-task=plan] .jk-button"],
  ["Preview before opening", "Check your shop as a customer. Look for sample photos, incorrect prices and missing links.", ".jk-page-actions a"],
  ["Review the final checks", "Go live opens a review. Your shop stays private until you confirm that you’re ready.", "[data-task=launch] button"],
  ["Replay a tour anytime", "Select Tour on the page you’re working on to see its tips again.", ".js-guide-trigger"],
  ["Start here", "This is your next unfinished task. Select the highlighted button after this tour to get started.", ".jk-guide [aria-current=step] .jk-button"],
];

const navigation: GuideStep[] = [
  ["Find a page", "Search by name to open products, orders or settings.", ".admin-finder-field input"],
  ["Explore the shop", "Open the menu to switch between sections of your shop.", ".admin-menu-button, #admin-sidebar nav"],
  ["Replay the tour", "Use Tour for help on the page you’re viewing.", ".js-guide-trigger"],
];

export function pageTopic(path: string) {
  if (path === "/admin/settings/payments") path = "/admin/payments";
  return topics.find(item => item.path === path) ?? topics
    .filter(item => item.path !== "/admin" && path.startsWith(item.path + "/"))
    .sort((a, b) => b.path.length - a.path.length)[0];
}

function visible(selector?: string) {
  if (!selector) return;
  return Array.from(document.querySelectorAll<HTMLElement>(selector))
    .find(node => node.getClientRects().length && !node.closest("[inert], [hidden]") && getComputedStyle(node).visibility !== "hidden");
}

export function buildTour(steps: GuideStep[]) {
  const result: DriveStep[] = [];
  let anchor: HTMLElement | undefined;
  for (const [title, description, selector] of steps) {
    const element = visible(selector);
    if (selector && !element) continue;
    anchor = element ?? anchor ?? visible(".admin-content h1");
    if (anchor) result.push({ element: anchor, popover: { title, description } });
  }
  return result;
}

export function FeatureGuide({ storageKey }: { storageKey: string }) {
  const path = useAdminPathname();
  useEffect(() => {
    let tour: ReturnType<typeof driver> | undefined;
    let timer: number | undefined;
    const topic = pageTopic(path);
    const home = path === "/admin";
    const product = topic?.path === "/admin/products" && path !== topic.path;
    const key = storageKey + ":" + (product ? "product-editor" : topic?.path ?? path);
    function has(name: string) {
      try { return localStorage.getItem(name) === "1"; } catch { return false; }
    }
    function mark(name: string) {
      try { localStorage.setItem(name, "1"); } catch { /* Tours still work without device storage. */ }
    }

    function play(auto: boolean) {
      window.clearTimeout(timer);
      if (tour?.isActive() || visible("[role=dialog], .driver-popover")) return;
      const onboarding = home && visible(".jk-guide");
      if (auto && home && !onboarding) return;
      const steps = onboarding ? setup : topic?.steps ?? navigation;
      let highlights = buildTour(steps);
      if (!highlights.length && auto) return;
      if (!highlights.length) highlights = buildTour(navigation);
      if (!highlights.length) return;
      if (onboarding) mark(storageKey);
      mark(key);
      tour = driver({
        steps: highlights,
        animate: !window.matchMedia?.("(prefers-reduced-motion: reduce)").matches,
        duration: 220,
        stageRadius: 12,
        stagePadding: 6,
        overlayColor: "#111524",
        overlayOpacity: 0.58,
        scrollIntoView: { block: "center", inline: "nearest" },
        disableActiveInteraction: true,
        popoverClass: "js-page-tour",
        showProgress: true,
        progressText: "{{current}} of {{total}}",
        prevBtnText: "Back",
        nextBtnText: "Next",
        doneBtnText: "Got it",
        closeBtnLabel: "Close tour",
        onPopoverRender(popover, { index }) {
          const label = document.createElement("div");
          label.className = "js-tour-label";
          label.textContent = onboarding ? "Shop setup" : topic?.title ?? "Jellyshop";
          const host = document.createElementNS("http://www.w3.org/2000/svg", "svg");
          host.setAttribute("class", "js-tour-host");
          host.setAttribute("viewBox", "110 190 780 720");
          host.setAttribute("aria-hidden", "true");
          host.innerHTML = flatMascotMarkup("js-tour");
          label.prepend(host);
          popover.wrapper.prepend(label);
          popover.wrapper.style.setProperty("--tour-progress", ((index ?? 0) + 1) / highlights.length * 100 + "%");
          if (auto && !index) {
            const skip = document.createElement("button");
            skip.type = "button";
            skip.className = "js-tour-skip";
            skip.textContent = "Turn off automatic tours";
            skip.onclick = () => { mark(storageKey + ":off"); tour?.destroy(); };
            popover.wrapper.append(skip);
          }
        },
      });
      tour.drive();
    }

    function start() { play(false); }
    window.addEventListener(replay, start);
    // Wait for real controls, not the route's loading skeleton. Never interrupt work already started.
    const cancel = () => window.clearTimeout(timer);
    if (topic && !has(key) && !has(storageKey + ":off") && (home || has(storageKey))) {
      const deadline = Date.now() + 12000;
      const ready = () => {
        const selector = home ? ".jk-guide-progress" : product ? ".gp-main, #pb-title" : topic.steps[0][2] ?? ".admin-content h1";
        const waitingForDetails = path === "/admin/settings/general" && !visible("#pref-business-address-country") && Date.now() < deadline;
        if (!waitingForDetails && visible(selector)) play(true);
        else if (Date.now() < deadline) timer = window.setTimeout(ready, 200);
      };
      timer = window.setTimeout(ready, 550);
      window.addEventListener("pointerdown", cancel, { once: true });
      window.addEventListener("keydown", cancel, { once: true });
    }
    return () => {
      cancel();
      window.removeEventListener("pointerdown", cancel);
      window.removeEventListener("keydown", cancel);
      window.removeEventListener(replay, start);
      tour?.destroy();
    };
  }, [path, storageKey]);
  return null;
}
