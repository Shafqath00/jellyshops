import { describe, expect, it } from "vitest";
import { plainEmailError } from "./email-error";

describe("plainEmailError", () => {
  it("never shows the provider's raw words", () => {
    expect(plainEmailError("550 5.1.1 <sam@exmaple.com>: Recipient address rejected: User unknown")).toBe("The customer's email address doesn't accept messages. Check it for typos");
    expect(plainEmailError("SMTP 535 authentication failed")).toBe("Jellyshop's email service couldn't sign in. This is on our side, not yours");
    expect(plainEmailError("connect ECONNREFUSED 127.0.0.1:587")).toBe("Jellyshop couldn't reach the email service. This is on our side, not yours");
    expect(plainEmailError("452 4.2.2 Recipient mailbox full")).toBe("The email service was busy or the customer's inbox was full");
    expect(plainEmailError("554 5.7.1 Message rejected as spam")).toBe("The customer's email provider turned the message away");
    expect(plainEmailError("Worker lease expired; delivery outcome unknown")).toBe("We couldn't confirm whether the email went out");
    expect(plainEmailError("Something odd happened")).toBe("The email service didn't accept the message");
    expect(plainEmailError("  ")).toBeNull();
    expect(plainEmailError(undefined)).toBeNull();
  });
});
