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
  draftProductId?: string; publication?: boolean; design?: boolean; products?: boolean; business?: boolean; policies?: boolean; payments?: boolean;
}

/** The first three tasks form the illustrated row on Home. */
export function buildSetupSteps(setup: SetupFlags | undefined, launch: LaunchStatus | null): GuidedStep[] {
  const check = (id: string) => launch?.checks.find((item) => item.id === id);
  const products = check("products")?.done ?? Boolean(setup?.products);
  const draft = !products && setup?.draftProductId;
  const business = Boolean(setup?.business ?? check("business")?.done);
  const policies = Boolean(setup?.policies ?? check("policies")?.done);
  const payments = Boolean(setup?.payments ?? check("payments")?.done);
  const plan = check("plan")?.done ?? true;
  const live = launch?.state === "live";
  return [
    { id: "design", title: "Choose your shop design", action: "Customise design", href: "/admin/online-store",
      why: "Choose a theme, then add your logo, colours and photos.", doneNote: "Preview your storefront and fine-tune the design.",
      done: Boolean(setup?.design ?? setup?.publication) || live },
    draft ? { id: "product", title: "Finish your first product", action: "Edit draft",
      href: `/admin/products/${encodeURIComponent(draft)}`,
      why: "Review your saved draft, add a photo and put it on sale when it’s ready.", done: false }
    : { id: "product", title: "Add your first product", action: "Add a product", href: products ? "/admin/products" : "/admin/products/new",
      why: "Add a name, price and photo. Put the product on sale when it’s ready.", doneNote: "Your first listing is on sale. You can edit it or add more products.",
      done: products },
    { id: "payments", title: "Set up payments", action: "Connect payments", href: "/admin/payments",
      why: "Connect Stripe so customers can pay by card at checkout.", doneNote: "Your payment account is connected.",
      done: payments },
    { id: "about", title: "Tell shoppers who you are", action: business ? "Review your policies" : "Add business details",
      href: business ? "/admin/settings/preferences/policies" : "/admin/settings/general",
      why: "Add your contact details and publish your shop policies.",
      done: business && policies,
      subtasks: [
        { label: "Business address and email", href: "/admin/settings/general", action: "Add details", done: business },
        { label: "Refund, privacy, terms and delivery policies", href: "/admin/settings/preferences/policies", action: "Review and publish", done: policies },
      ] },
    { id: "plan", title: "Choose a plan", action: "Choose a plan", href: "/admin/settings/billing",
      why: "Your shop needs a plan to take orders once the free trial ends.",
      done: plan, doneNote: plan && launch?.state !== "live" ? "Your plan or free trial covers you for now." : undefined },
    { id: "launch", title: "Go live", action: "Go live",
      why: "Review the final checks before opening your shop to customers.",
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
