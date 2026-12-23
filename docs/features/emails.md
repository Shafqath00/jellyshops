# Emails

Every email Jellyshop sends uses one design, in `backend/src/emails/layout.ts`. Shop owners cannot change the design. They can set their shop's name, logo, colour and reply address, and the wording of order emails, in Settings > Notifications.

- `jellyshopEmail()`: emails from Jellyshop (to owners, and about accounts). Logo, a poster colour, a mascot picture.
- `shopEmail()`: emails to shoppers. The shop's logo or name and colour come first; the footer says "Shop made with Jellyshop". The sender's name is the shop's; the address stays ours.
- `parts`: the pieces under the poster (order lines, facts, note, delivery steps). They escape their text, so pass plain text.

| Email | Made in |
| --- | --- |
| Order emails to shoppers (15) | `src/commerce/notifications.ts` |
| Back in stock | `src/back-in-stock/service.ts` |
| New order, order waiting for payment | `src/order-alerts/owner-alerts.ts` |
| Trial, payment, shop closed, deletion | `src/billing/billing-jobs.ts` |
| Discount ending | `src/discounts/end-reminders.ts` |
| Your shop is live (first Go live only) | `src/launch/live-email.ts` |
| Confirm email, reset password | `src/emails/auth-emails.ts` |

## Pictures

The logo and mascot pictures are PNG files in `jellyshops/public/images/email`, loaded from `https://jellyshop.io/images/email` (`EMAIL_PICTURES_BASE` changes that). **Deploy the website before the backend**, or emails go out with missing pictures. Keep them PNG or JPG: classic Outlook does not show WebP.

## Sign-up and password emails

Supabase sends these from its own copy. After changing them, run `npx tsx scripts/build-auth-emails.ts` in `backend/` and paste both files from `backend/supabase/email-templates` into Supabase (Authentication > Emails). Shoppers with an account get the same two emails, so keep the words neutral.

## Looking at them

`npx tsx scripts/preview-emails.ts <folder>` in `backend/` writes every email with sample details and sends nothing.
