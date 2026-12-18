/** One thing a shop should have before shoppers see it, in the owner's words. Mirrors the frontend list. */
export interface LaunchCheck {
  id: "payments" | "plan" | "products" | "samples" | "policies" | "business" | "shipping" | "offers";
  label: string;
  why: string;
  /** Admin page that fixes it (without the shop prefix). */
  href: string;
  action: string;
  done: boolean;
  /** True when Go live refuses until it is done (or the owner chooses to keep what is there). */
  blocking: boolean;
}

export interface LaunchFacts {
  payments: boolean;
  plan: boolean;
  /** Real products for sale (not samples). */
  realProducts: number;
  /** Sample products still for sale. */
  sampleProducts: number;
  policies: boolean;
  business: boolean;
  shipping: boolean;
  /** Offers from the design's starter text (free delivery, warranty...) still unchanged in the shop's design. */
  starterOffers?: string[];
}

/** The single list of launch checks (used by Home, the editor's Publish and Go live). Worst first. */
export function launchChecks(facts: LaunchFacts): LaunchCheck[] {
  return [
    { id: "samples", label: "Take the sample products off sale", why: `${facts.sampleProducts} sample product${facts.sampleProducts === 1 ? " is" : "s are"} still for sale. Shoppers could order things you don't sell.`, href: "/admin/products", action: "Review products", done: facts.sampleProducts === 0, blocking: true },
    { id: "payments", label: "Connect payments", why: "Without it, shoppers can fill their bag but cannot pay.", href: "/admin/payments", action: "Set up payments", done: facts.payments, blocking: false },
    { id: "plan", label: "Choose a plan", why: "Your free trial has ended or this shop has no plan, so it cannot take orders.", href: "/admin/settings/billing", action: "Choose a plan", done: facts.plan, blocking: false },
    { id: "products", label: "Put at least one of your own products on sale", why: "Shoppers will find an empty shop.", href: "/admin/products/new", action: "Add a product", done: facts.realProducts > 0, blocking: false },
    { id: "policies", label: "Publish your shop policies", why: "Shoppers expect to read your refund, privacy, terms and delivery policies before they buy.", href: "/admin/settings/preferences/policies", action: "Review policies", done: facts.policies, blocking: false },
    { id: "business", label: "Add your business address and email", why: "UK rules expect shoppers to be able to see who they are buying from.", href: "/admin/settings/general", action: "Add business details", done: facts.business, blocking: false },
    { id: "shipping", label: "Set your delivery charge", why: "Shoppers see the delivery charge and details at checkout.", href: "/admin/settings/shipping", action: "Set delivery", done: facts.shipping, blocking: false },
    { id: "offers", label: "Check the offers in your design", why: `Your design still says ${(facts.starterOffers ?? []).slice(0, 3).map((line) => `"${line}"`).join(", ")}${(facts.starterOffers ?? []).length > 3 ? " and more" : ""}. Make sure each one is true for your shop, or change it.`, href: "/admin/online-store/editor", action: "Open the designer", done: (facts.starterOffers ?? []).length === 0, blocking: false },
  ];
}
