import { jellyshopEmail, parts } from "../emails/layout.js";

export interface LiveEmailShop { storeId: string; storeName: string; storeSlug: string; ownerEmail: string | null }
interface Sql { query<T = Record<string, unknown>>(text: string, values?: unknown[]): Promise<{ rows: T[] }> }
export interface LiveMailer { send(message: { id: string; to: string; subject: string; html: string; text: string }): Promise<unknown> }

/** "Your shop is live": sent once, when the owner presses Go live for the first time. */
export function liveEmail(shop: LiveEmailShop, publicBaseUrl: string) {
  const address = `${publicBaseUrl.replace(/\/$/, "")}/${encodeURIComponent(shop.storeSlug)}`;
  const name = shop.storeName.replace(/[\r\n]/g, " ");
  const subject = `${name} is open`;
  const text = [`${name} is open.`, "Your shop is live, and anyone with the link can buy from it.", `See your shop: ${address}`,
    "To get your first order, share your link and make a discount for early shoppers. We'll email you when you sell.", "Jellyshop"].join("\n\n");
  const html = jellyshopEmail({
    subject, preheader: "Your shop is live. Here's how to get the first order.", poster: "lime", picture: "open", shop: name,
    headline: `${name} is open.`, sentence: "Your shop is live, and anyone with the link can buy from it.",
    action: { label: "See your shop", href: address },
    body: parts.title("Get your first order") + parts.gap(4) + parts.facts([
      ["Share your link", address.replace(/^https?:\/\//, "")], ["Reward early shoppers", "Make a discount"], ["Know when you sell", "We'll email you"],
    ]),
    footer: [`You get this email because you own ${name} on Jellyshop.`, "Jellyshop, jellyshop.io"],
  });
  return { subject, text, html };
}

/** Sends it to the shop's first owner; does nothing without an email sender or a public address. */
export async function announceLive(sql: Sql, mailer: LiveMailer | undefined, publicBaseUrl: string | undefined, storeId: string): Promise<void> {
  if (!mailer || !publicBaseUrl) return;
  const { rows } = await sql.query<LiveEmailShop>(
    `SELECT s."id" AS "storeId", s."name" AS "storeName", s."slug" AS "storeSlug",
       (SELECT u."email" FROM "StoreMembership" m JOIN "User" u ON u."id" = m."userId"
        WHERE m."storeId" = s."id" AND m."role" = 'OWNER' ORDER BY m."createdAt" LIMIT 1) AS "ownerEmail"
     FROM "Store" s WHERE s."id" = $1`, [storeId]);
  const shop = rows[0];
  if (!shop?.ownerEmail) return;
  await mailer.send({ id: `shop-live-${shop.storeId}`, to: shop.ownerEmail, ...liveEmail(shop, publicBaseUrl) });
}
