/**
 * Turns the email provider's raw error (SMTP codes, Node network errors) into one plain sentence for the shop owner.
 * The raw text stays on the server for support; owners never need to read "550 5.1.1" or "ECONNREFUSED".
 */
const RULES: Array<[RegExp, string]> = [
  [/lease expired|outcome unknown/i, "We couldn't confirm whether the email went out"],
  [/\b535\b|auth|invalid login|credentials|username and password/i, "Jellyshop's email service couldn't sign in. This is on our side, not yours"],
  [/ECONNREFUSED|ECONNRESET|ETIMEDOUT|ENOTFOUND|EAI_AGAIN|timeout|timed out|socket|network|connection/i, "Jellyshop couldn't reach the email service. This is on our side, not yours"],
  [/\b(?:421|450|451|452|429)\b|rate limit|too many|try again later|throttl|quota|mailbox full|over quota/i, "The email service was busy or the customer's inbox was full"],
  [/\b55[0-3]\b|5\.1\.[0-9]|no such user|user unknown|mailbox (?:unavailable|not found|does not exist)|recipient|invalid (?:email|address)|address rejected|does not exist/i, "The customer's email address doesn't accept messages. Check it for typos"],
  [/\b554\b|5\.7\.[0-9]|spam|blocked|blacklist|blocklist|policy|rejected/i, "The customer's email provider turned the message away"],
];

export function plainEmailError(raw?: string | null): string | null {
  const text = raw?.replace(/\s+/g, " ").trim();
  if (!text) return null;
  for (const [pattern, words] of RULES) if (pattern.test(text)) return words;
  return "The email service didn't accept the message";
}
