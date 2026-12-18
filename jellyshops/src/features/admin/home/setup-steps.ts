import type { LaunchStatus } from "@/features/launch/api";

export type SetupStepId = "design" | "product" | "about" | "payments" | "plan" | "launch";

/** A smaller task inside a step (business details and policies share one step). */
export interface SetupSubtask { label: string; href: string; action: string; done: boolean }

export interface GuidedStep {
  id: SetupStepId;
  title: string;
  /** One sentence on why it matters, in plain words. */
  why: string;
  /** What the main button says and where it goes. The launch step opens the Go live dialog instead. */
  action: string;
  href?: string;
  done: boolean;
  /** Said under a done step ("You're on the free trial"). */
  doneNote?: string;
  subtasks?: SetupSubtask[];
}

/** The Home summary's setup flags (see backend admin/service.ts). */
export interface SetupFlags {
  publication?: boolean; design?: boolean; products?: boolean; business?: boolean; policies?: boolean; payments?: boolean;
}

/**
 * The order a new shop is set up in. Design first, so the owner sees the shop take shape while adding things; then a
 * product, then who they are (business details and policies), then the two things that let shoppers pay (payments,
 * plan), then Go live. Shopify, Big Cartel and Wix guides use the same shape: one list, one next step, launch last.
 */
export function buildSetupSteps(setup: SetupFlags | undefined, launch: LaunchStatus | null): GuidedStep[] {
  const check = (id: string) => launch?.checks.find((item) => item.id === id);
  const products = check("products")?.done ?? Boolean(setup?.products);
  const business = Boolean(setup?.business ?? check("business")?.done);
  const policies = Boolean(setup?.policies ?? check("policies")?.done);
  const payments = Boolean(setup?.payments ?? check("payments")?.done);
  const plan = check("plan")?.done ?? true;
  const live = launch?.state === "live";
  return [
    { id: "design", title: "Make your shop look like yours", action: "Customise your design", href: "/admin/online-store",
      why: "Start here so you can see your shop take shape. It begins with the Minimal design: add your name, words and photos, or pick a different design.",
      done: Boolean(setup?.design ?? setup?.publication) || live },
    { id: "product", title: "Add your first product", action: "Add a product", href: "/admin/products/new",
      why: "Shoppers need something to buy. A name, a photo and a price are enough to start; you can add more any time.",
      done: products },
    { id: "about", title: "Tell shoppers who you are", action: business ? "Review your policies" : "Add business details",
      href: business ? "/admin/settings/preferences/policies" : "/admin/settings/general",
      why: "UK rules expect shoppers to see who they're buying from, and to read your refund, privacy, terms and delivery policies. Ready-made policies are waiting for you to check.",
      done: business && policies,
      subtasks: [
        { label: "Business address and email", href: "/admin/settings/general", action: "Add details", done: business },
        { label: "Refund, privacy, terms and delivery policies", href: "/admin/settings/preferences/policies", action: "Review and publish", done: policies },
      ] },
    { id: "payments", title: "Set up payments", action: "Connect payments", href: "/admin/payments",
      why: "Connect Stripe so shoppers can pay by card. The money goes to your own bank account.",
      done: payments },
    { id: "plan", title: "Choose a plan", action: "Choose a plan", href: "/admin/settings/billing",
      why: "Your shop needs a plan to take orders once the free trial ends.",
      done: plan, doneNote: plan && launch?.state !== "live" ? "Nothing to do while your free trial runs. We'll remind you before it ends." : undefined },
    { id: "launch", title: "Go live", action: "Go live",
      why: "Open your shop to shoppers. Your design and pages are published and the password page is switched off.",
      done: live },
  ];
}

/**
 * The step to show in the "Your next step" card: the first one not done and not skipped. Go live is never skipped,
 * so once only skipped steps are left it offers Go live; skipped steps stay marked "Skipped" in the list.
 */
export function nextStep(steps: GuidedStep[], skipped: ReadonlySet<SetupStepId>): GuidedStep {
  return steps.find((step) => !step.done && !skipped.has(step.id))
    ?? steps.find((step) => !step.done)
    ?? steps[steps.length - 1];
}

export const SKIPPABLE: ReadonlySet<SetupStepId> = new Set(["design", "product", "about"]);
