const heading = (text: string) => ({ type: "heading", attrs: { level: 2 }, content: [{ type: "text", text }] });
const paragraph = (text: string) => ({ type: "paragraph", content: [{ type: "text", text }] });
const STARTER_PAGE_COPY: Record<string, Array<[string, string]>> = {
  about: [["Our story", "Tell customers who you are, what you make or sell, and why you started."], ["What we care about", "Share the values behind your products, such as quality, materials or service."]],
  faq: [["How long does delivery take?", "Add your usual dispatch and delivery times here."], ["Can I return an item?", "Explain your return window and how to start a return."], ["How can I contact you?", "Point customers to your contact page or support email."]],
  shipping: [["Where we ship", "List the regions you deliver to."], ["Delivery times and costs", "Explain dispatch times, delivery estimates and shipping charges."]],
  returns: [["Returns", "Explain how long customers have to return an item and what condition it must be in."], ["Refunds", "Explain when and how refunds are issued."]],
  privacy: [["What we collect", "Describe the personal information you collect and why."], ["How we use it", "Describe how data is used, stored and shared, and how customers can contact you about it."]],
  contact: [["Get in touch", "Add the email address and phone number customers can use, and when you reply."], ["Visit or write to us", "Add your business address if customers can visit or send returns, or remove this part."]],
  terms: [["Using this store", "Describe the terms that apply when customers place orders."], ["Orders and payment", "Describe pricing, payment, cancellations and liability."]],
};
/** Editable starter copy for the draft information pages. Merchants must review and complete it before publishing; it is not legal advice. */
export function starterPageContent(handle: string) {
  const sections = STARTER_PAGE_COPY[handle] ?? [];
  return { type: "doc", content: sections.length ? sections.flatMap(([title, body]) => [heading(title), paragraph(body)]) : [{ type: "paragraph" }] };
}


/** The draft information pages every design starts with. */
export const STARTER_PAGES = [{ handle: "about", title: "About" }, { handle: "faq", title: "Frequently asked questions" }, { handle: "shipping", title: "Shipping information" }, { handle: "returns", title: "Returns information" }, { handle: "privacy", title: "Privacy policy" }, { handle: "terms", title: "Terms of service" }, { handle: "contact", title: "Contact us" }] as const;
