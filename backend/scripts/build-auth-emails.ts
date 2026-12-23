/** Writes the sign-up and password emails to paste into Supabase: npx tsx scripts/build-auth-emails.ts (from backend/). */
import { writeFileSync } from "node:fs";
import { AUTH_EMAILS, authEmailFile } from "../src/emails/auth-emails.js";

delete process.env.EMAIL_PICTURES_BASE; // Supabase always needs the public pictures.
for (const [name, email] of Object.entries(AUTH_EMAILS)) writeFileSync(new URL(`../supabase/email-templates/${name}.html`, import.meta.url), authEmailFile(email));
console.log(`${Object.keys(AUTH_EMAILS).length} email templates written`);
