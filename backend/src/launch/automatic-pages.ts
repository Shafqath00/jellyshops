/**
 * The privacy policy and contact page a shop gets when it goes live, if its owner left the starter prompts in them
 * (Shopify publishes an automatic privacy policy the same way). Written from what the platform itself does with
 * shoppers' details, and from the shop's own name, email and address. Owners can change or replace either page
 * at any time in Content > Pages. Plain wording; not legal advice.
 */
export interface ShopFacts {
  name: string;
  country: string;
  contactEmail: string | null;
  /** One line per part of the business address, already trimmed; empty when none is saved. */
  address: string[];
}

type Node = Record<string, unknown>;
const text = (value: string): Node => ({ type: "text", text: value });
const heading = (value: string): Node => ({ type: "heading", attrs: { level: 2 }, content: [text(value)] });
const paragraph = (value: string): Node => ({ type: "paragraph", content: [text(value)] });
const list = (items: string[]): Node => ({ type: "bulletList", content: items.map((item) => ({ type: "listItem", content: [paragraph(item)] })) });

const LAWS: Readonly<Record<string, string>> = {
  GB: "UK data protection law (the UK GDPR and the Data Protection Act 2018)",
  IN: "India's Digital Personal Data Protection Act 2023",
};
const REGULATOR: Readonly<Record<string, string>> = {
  GB: "If you are unhappy with how we have handled your details, you can also complain to the Information Commissioner's Office (ico.org.uk).",
};

function privacy(facts: ShopFacts): Node[] {
  const law = LAWS[facts.country] ?? "the data protection law that applies where you live";
  const contact = facts.contactEmail ? `email us at ${facts.contactEmail}` : "contact us through this website";
  return [
    paragraph(`This policy explains what ${facts.name} ("we") does with your personal details when you visit this shop or buy from us, and the choices you have. We look after your details in line with ${law}.`),
    heading("What we collect"),
    list([
      "Your name, email address, phone number and delivery address when you place an order or contact us.",
      "What you ordered, what you paid and the delivery of your order.",
      "Your email address if you sign up to hear from us.",
      "What is in your bag, kept in your own browser so it is still there when you come back.",
    ]),
    paragraph("Card payments are handled by our payment provider, Stripe. We never see or keep your full card number."),
    heading("How we use it"),
    list([
      "To take payment, pack and deliver your order, and tell you how it is going.",
      "To answer your questions, handle returns and refunds, and keep the records the law asks us to keep.",
      "To send you news and offers, but only if you asked for them. Every email has a link to stop them.",
      "To keep the shop safe, for example to stop fraud and misuse.",
    ]),
    heading("Who we share it with"),
    paragraph("We share only what each one needs: our payment provider, the people who deliver your order, and the companies that host this shop and send our emails. We never sell your details."),
    heading("Cookies"),
    paragraph("This shop uses what it needs to work, such as remembering your bag. If we use cookies to measure visits or advertising, we ask you first, and you can change your mind at any time."),
    heading("How long we keep it"),
    paragraph("We keep order records for as long as tax and consumer law require, usually six years, and everything else only for as long as we need it for the reasons above."),
    heading("Your rights"),
    paragraph(`You can ask for a copy of your details, ask us to correct or delete them, or object to how we use them. To do any of this, ${contact}. ${REGULATOR[facts.country] ?? ""}`.trim()),
  ];
}

function contact(facts: ShopFacts): Node[] | null {
  if (!facts.contactEmail) return null;
  return [
    heading("Get in touch"),
    paragraph(`Email us at ${facts.contactEmail} and we'll reply as soon as we can, usually within one working day.`),
    paragraph("If your message is about an order, please include your order number so we can help faster."),
    ...(facts.address.length ? [heading("Our address"), { type: "paragraph", content: facts.address.flatMap((line, index) => index ? [{ type: "hardBreak" }, text(line)] : [text(line)]) }] : []),
  ];
}

/** The automatic content for a starter page, or null when the shop has no automatic version of it (or not enough facts). */
export function automaticPageContent(handle: string, facts: ShopFacts): { type: "doc"; content: Node[] } | null {
  const content = handle === "privacy" ? privacy(facts) : handle === "contact" ? contact(facts) : null;
  return content ? { type: "doc", content } : null;
}

export const AUTOMATIC_PAGE_HANDLES = ["privacy", "contact"] as const;
