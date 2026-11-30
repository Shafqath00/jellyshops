import { describe, expect, it } from "vitest";
import { defaultStorePreferences, type StorePreferences } from "@jelly/storefront-schema";
import { businessDetails } from "./policy-links";

const prefs = (patch: (p: StorePreferences) => void = () => undefined) => { const p = defaultStorePreferences(); patch(p); return p; };

describe("businessDetails", () => {
  it("shows the legal name, full address with the country spelled out, email and phone", () => {
    const details = businessDetails(prefs((p) => {
      p.business.legalName = "Harbour Goods Ltd";
      p.business.phone = "+44 20 7946 0000";
      p.business.address = { line1: "1 Quay Street", line2: "", city: "Bristol", region: "", postalCode: "BS1 4XX", country: "GB" };
    }), { name: "Harbour", contactEmail: "hello@harbour.example" });
    expect(details).toEqual({ name: "Harbour Goods Ltd", address: "1 Quay Street, Bristol, BS1 4XX, United Kingdom", email: "hello@harbour.example", phone: "+44 20 7946 0000", vatNumber: "" });
  });

  it("adds the VAT number only for a VAT-registered store", () => {
    const prefs1 = prefs((p) => { p.business.address.line1 = "1 Quay Street"; });
    expect(businessDetails(prefs1, { name: "Harbour", vatRegistered: true, vatNumber: "GB123456789" })?.vatNumber).toBe("GB123456789");
    expect(businessDetails(prefs1, { name: "Harbour", vatRegistered: false, vatNumber: "GB123456789" })?.vatNumber).toBe("");
  });

  it("falls back to the store name when there is no legal name", () => {
    expect(businessDetails(prefs(), { name: "Harbour", contactEmail: "hello@harbour.example" })?.name).toBe("Harbour");
  });

  it("shows nothing when the store has given neither an address nor an email", () => {
    expect(businessDetails(prefs((p) => { p.business.legalName = "Harbour Goods Ltd"; }), { name: "Harbour" })).toBeNull();
  });
});
