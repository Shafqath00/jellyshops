import { jellyshopEmail, parts, SUPABASE_LINK } from "./layout.js";

/**
 * The account emails Supabase sends for us. Supabase keeps its own copy, so these are written to
 * `backend/supabase/email-templates` (scripts/build-auth-emails.ts) and pasted into Authentication > Emails.
 * Shop owners and shoppers with an account share these templates, so the words suit both.
 */
const footer = ["You get this email because someone used this address to sign up or sign in on Jellyshop, or on a shop made with Jellyshop."];

export const AUTH_EMAILS = {
  "confirm-signup": {
    where: "Confirm signup", subject: "Confirm your email address",
    html: () => jellyshopEmail({
      subject: "Confirm your email address", preheader: "One click and your account is ready.", poster: "lime", picture: "key",
      headline: "One click and you're in.", sentence: "Confirm your email address to finish setting up your account.",
      action: { label: "Confirm email address", href: SUPABASE_LINK }, footer,
      body: parts.address(SUPABASE_LINK) + parts.gap(18) + parts.text("Didn't sign up? Ignore this email and nothing happens."),
    }),
  },
  "reset-password": {
    where: "Reset password", subject: "Choose a new password",
    html: () => jellyshopEmail({
      subject: "Choose a new password", preheader: "If this wasn't you, you can ignore it.", poster: "lilac", picture: "key",
      headline: "Let's get you back in.", sentence: "Someone asked to reset the password for your account. If that was you, choose a new one.",
      action: { label: "Choose a new password", href: SUPABASE_LINK }, footer,
      body: parts.note("Didn't ask for this? Ignore this email. Your password stays the same.") + parts.gap(22) + parts.address(SUPABASE_LINK),
    }),
  },
};

export const authEmailFile = (email: { where: string; subject: string; html: () => string }) =>
  `<!-- Paste into Supabase: Authentication > Emails > Templates > ${email.where}.\n     Subject: ${email.subject}\n     Made by backend/scripts/build-auth-emails.ts; don't edit by hand. -->\n${email.html()}`;
