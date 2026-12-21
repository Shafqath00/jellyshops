# Jelly Shops store setup plan

Proposed first release. Preserve existing shops' rates, account access, URLs and order history.

## 1. Help a merchant finish setup

Add a dismissible “Finish setting up your shop” list to Settings. Each row opens the existing editor and shows a saved summary. A new shop might see “Delivery · Review free delivery in the UK” and “Customer accounts · Optional”. Never treat a default zero fee as a deliberate choice. Track confirmation separately for new shops. Skip delivery for digital-only catalogs and show it when the first physical item is added.

| Step | Destination | Merchant checks |
| --- | --- | --- |
| Store details | General | Store name, contact, selling currency, home country and time zone |
| Prepare to sell | Payments, Taxes and VAT | Payment readiness and tax settings |
| Delivery | Shipping and delivery | Destinations, cost and arrival estimate |
| Customer access | Customer accounts | Whether customers can buy as guests |
| Website | Site preferences | Visibility, branding, search preview, policies and privacy |
| Preview | Storefront | Check the mobile storefront and try checkout before opening |

Keep the current settings groups in `jellyshops/src/features/admin/settings-sections.ts`. Rename Account profile to Your profile. Add Customer accounts under Customers alongside Notifications. Link to it from Site preferences. Keep the shared store password under site visibility with the explanation “One password for everyone visiting your shop.” A private preview and a personal customer login serve different purposes. Leave advanced tools collapsed.

## 2. Delivery pricing

In the existing shipping page, lead with the home country. Offer **Free delivery** or **Fixed fee per order**. Show the fee field only for a fixed fee. Under it offer **Make delivery free on orders of [amount] or more**. Use the shop currency, validate positive amounts, and hide inactive fields. Save free delivery as a zero fee and no threshold. A blank threshold means the fixed fee always applies. Display a plain-language summary before saving.

Collapse **Deliver to other countries** by default for new shops. When enabled, require selected destinations and one nonnegative fee. State that the domestic threshold applies only at home. Keep the existing delivery note for estimated arrival times. Show saved countries and rates when reopening. Warn before removing destinations or changing home country.

### Calculation and preview

Use the existing shared functions in `jellyshops/packages/storefront-schema/src/delivery-rates.ts` for the settings preview, bag and checkout. The backend in `backend/src/commerce/service.ts` validates prices and destination and calculates the final amount. Use integer currency units at the smallest supported denomination. Test the following example with a £4 fee, £50 threshold and £12 international fee.

| Cart | Destination | Delivery |
| --- | --- | --- |
| Digital items only | No delivery address needed | £0 |
| £49.99 | Home | £4 |
| £50 or £60 | Home | £0 |
| £52 less a £5 discount code | Home | £0 |
| £40 physical plus £10 digital | Home | £0 |
| £60 | Selected foreign country | £12 |
| Physical items | Unsupported country | Block checkout and offer a change of destination |

Use the whole merchandise subtotal at current selling prices before discount codes, excluding the delivery fee. Charge once per order. Keep any applicable free-shipping promotion in the existing discount flow. The threshold never prevents smaller purchases. A minimum order value would be a separate rule.

Let the merchant try a sample order amount and country without saving. In the bag, label the domestic estimate until the destination is known. Show “Add £8 more for free UK delivery” at £42. Recalculate on quantity, address and discount changes. Remove domestic messaging abroad. Show the confirmed fee before payment and on the order. Keep historical charges fixed when settings change.

## 3. Customer accounts

Use one question, **Who can check out?** Show three radio options and the consequence of each.

| Choice | Storefront and checkout |
| --- | --- |
| Guests and signed-in customers (default) | Show Sign in and Continue as guest. Offer account creation after purchase. |
| Guests only | Hide account links and disable sign-in, registration and account-only features. Preserve records and private order links. Warn about existing customers losing access before saving. |
| Signed-in customers only | Allow browsing and adding to the bag. At checkout offer sign-in or registration, then return to the same bag. |

Reuse current registration, password recovery, order history, addresses and wishlist. Keep customer management in Customers. Show Guest, Registered or Suspended, order history and contact details. Offer a reset email and reversible suspension for registered customers. Explain that suspension blocks account access and does not prevent purchases where guest checkout is available. Keep store staff permissions separate.

Add a per-store account mode to both backend migration trees, settings validation, the public store response and checkout policy. Default missing values to optional. Apply it to all themes and direct account routes. Enforce required sign-in before creating an order or payment session, including Buy now. Derive identity from a valid session for this shop. Reject suspended sessions. In guest-only mode invalidate customer sessions and keep guest order status available. Preserve in-flight payment reconciliation. Never grant order history based solely on a typed email.

## 4. Release sequence and checks

1. **Delivery first.** Check that delivery columns are deployed and the existing API reports rates available. Keep the existing flat-fee fallback until then. Ship the simplified form and preview. Test the table above against the shared functions, storefront and final checkout, including invalid inputs and reload after save.
2. **Accounts.** Deploy the backward-compatible policy and server checks before enabling the merchant selector. Test each mode with guest, signed-in, suspended and other-shop sessions, direct links, password recovery and cart restoration. Confirm old shops still accept guests. Add customer status and management actions after verifying customer record and login identity mapping.
3. **Setup and launch.** Connect checklist summaries to saved settings. Test a new physical shop, a digital-only shop and an existing shop on phone and desktop. Confirm preview access stays independent of customer mode. Run a test order and compare the bag, payment amount, confirmation and merchant order detail.

Defer postcode zones, courier quotes, weight tiers, pickup, product-specific rates, private member-only browsing and minimum purchase restrictions until a shop needs them.

## Competitor references

- Shopify offers [multiple shipping rate types](https://help.shopify.com/en/manual/fulfillment/setup/shipping-rates), [account sign-in links](https://help.shopify.com/en/manual/customers/customer-accounts/manage) and [checkout sign-in requirements](https://help.shopify.com/en/manual/checkout-settings/checkout-form-options). Keep one account decision in Jelly Shops.
- Wix puts a [free shipping threshold inside the flat rate](https://support.wix.com/en/article/wix-stores-setting-up-a-flat-rate-shipping-rule-1300930) and allows [members-only cart access](https://support.wix.com/en/article/requiring-customers-to-sign-up-before-making-purchases). Adopt the inline threshold and let everyone build a bag before asking them to sign in.
