import { createHmac } from "node:crypto";
import type { AppConfig } from "../../config.js";

/** Owner previews of shops not yet live are signed with a key derived from the scheduler secret (no extra setting). */
export function previewSecret(context: { config: AppConfig }): string | undefined {
  const base = context.config.stripe?.schedulerSecret ?? process.env.SCHEDULER_SECRET;
  return base ? createHmac("sha256", base).update("jelly-storefront-preview").digest("base64url") : undefined;
}
