/** Sample blog posts for the previews' Blog and Article pages, shaped like the public page context the live store gets. */
export const SAMPLE_ARTICLES = [
  { id: "a1", title: "How to look after the things you wear most", handle: "care-guide", excerpt: "Three small habits that keep everyday pieces in good shape for years.", publishedAt: "2026-11-18T09:00:00Z" },
  { id: "a2", title: "A morning at the workshop", handle: "workshop", excerpt: "We followed one order from the cutting table to the parcel.", publishedAt: "2026-10-30T09:00:00Z" },
  { id: "a3", title: "Choosing a size without trying it on", handle: "size-help", excerpt: "All you need is a tape measure and something that already fits.", publishedAt: "2026-10-09T09:00:00Z" },
];

/** The sample posts with a theme's own photos as their featured images (none: posts without a photo). */
export const sampleArticles = (images: readonly string[] = []) => SAMPLE_ARTICLES.map((article, index) => ({ ...article, ...(images[index] ? { imageUrl: images[index] } : {}) }));

const paragraph = (text: string) => ({ type: "paragraph", content: [{ type: "text", text }] });

export const sampleArticle = {
  ...SAMPLE_ARTICLES[0], authorName: "Maya Green", tags: ["Care"],
  content: { type: "doc", content: [
    paragraph("The best way to make something last is to use it often and wash it a little less. Most pieces need air more than they need a machine."),
    { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "Wash cool, dry slowly" }] },
    paragraph("Cool water protects colour and stops fibres shrinking. Hang things up while they are damp and most creases drop out on their own."),
    { type: "bulletList", content: ["Turn dark colours inside out", "Close zips and buttons first", "Mend small holes early"].map((text) => ({ type: "listItem", content: [paragraph(text)] })) },
    paragraph("When something is finally worn out, cut it up for cloths. Good fabric is useful to the end."),
  ] },
};
