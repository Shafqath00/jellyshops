import { UsersRound, Bell, Braces, CreditCard, KeyRound, Percent, ReceiptText, SlidersHorizontal, Store, Truck, UserRound, type LucideIcon } from "lucide-react";

export type SettingsLink = { label: string; href: string; description: string; icon: LucideIcon; /** Shown only with "Show advanced options". */ advanced?: boolean };
export type SettingsGroup = { label: string; items: SettingsLink[] };

/** Settings pages, grouped the way the settings index and its side list show them. */
export const SETTINGS_GROUPS: SettingsGroup[] = [
  { label: "Store", items: [
    { label: "General", href: "/admin/settings/general", description: "Store name, contact email, store address and time zone.", icon: Store },
    { label: "Site preferences", href: "/admin/settings/preferences", description: "Branding, search, policies, store password and privacy.", icon: SlidersHorizontal },
    { label: "Plan and billing", href: "/admin/settings/billing", description: "Your plan, your free trial and how much of it this shop uses.", icon: ReceiptText },
  ] },
  { label: "Selling", items: [
    { label: "Payments", href: "/admin/settings/payments", description: "How customers pay you and when you get paid.", icon: CreditCard },
    { label: "Shipping and delivery", href: "/admin/settings/shipping", description: "What customers pay for delivery and what they read about it.", icon: Truck },
    { label: "Taxes and VAT", href: "/admin/settings/taxes", description: "Whether you charge VAT, your VAT number and the rate on receipts.", icon: Percent },
  ] },
  { label: "Customers", items: [
    { label: "Customer accounts", href: "/admin/settings/customer-accounts", description: "Sign-in options and guest checkout.", icon: UsersRound },
    { label: "Notifications", href: "/admin/settings/notifications", description: "The emails customers get about their orders.", icon: Bell },
  ] },
  { label: "Account", items: [
    { label: "Your profile", href: "/admin/settings/profile", description: "Your Jelly Shops name, bio and private photo.", icon: UserRound },
  ] },
  { label: "Advanced", items: [
    { label: "Extra fields", href: "/admin/settings/custom-data", description: "Add your own fields to products, collections and pages.", icon: Braces, advanced: true },
    { label: "Developer access", href: "/admin/settings/developers", description: "Tokens that let a developer upload themes for this store.", icon: KeyRound, advanced: true },
  ] },
];

/** The groups to show; a group left with no items disappears. */
export function settingsGroupsFor(advanced: boolean): SettingsGroup[] {
  return SETTINGS_GROUPS.map((group) => ({ ...group, items: advanced ? group.items : group.items.filter((item) => !item.advanced) })).filter((group) => group.items.length > 0);
}
