import { describe, expect, it } from "vitest";
import { deliveryChargeFor, deliveryCountries, freeDeliveryShortfall, normaliseDeliveryCountries, type DeliveryRates } from "./delivery-rates";

const uk: DeliveryRates = { country: "GB", domesticMinor: 395, freeOverMinor: 5000, internationalMinor: 1200, countries: ["IE", "FR"] };

describe("delivery rates", () => {
  it("charges the home rate, free from the threshold, and one charge abroad", () => {
    expect(deliveryChargeFor(uk, "GB", 4999)).toBe(395);
    expect(deliveryChargeFor(uk, "gb", 5000)).toBe(0);
    expect(deliveryChargeFor(uk, "IE", 9000)).toBe(1200);
  });

  it("does not deliver to unlisted countries, or abroad at all without an international charge", () => {
    expect(deliveryChargeFor(uk, "US", 100)).toBeNull();
    expect(deliveryChargeFor({ ...uk, internationalMinor: null }, "IE", 100)).toBeNull();
    expect(deliveryCountries({ ...uk, internationalMinor: null })).toEqual(["GB"]);
  });

  it("lists home first and cleans saved countries", () => {
    expect(deliveryCountries(uk)).toEqual(["GB", "IE", "FR"]);
    expect(normaliseDeliveryCountries([" ie", "GB", "IE", "xx1", 4, "fr"], "GB")).toEqual(["IE", "FR"]);
  });

  it("says how much more to spend for free delivery", () => {
    expect(freeDeliveryShortfall(uk, 3500)).toBe(1500);
    expect(freeDeliveryShortfall(uk, 6000)).toBeNull();
    expect(freeDeliveryShortfall({ ...uk, freeOverMinor: null }, 100)).toBeNull();
    expect(freeDeliveryShortfall({ ...uk, domesticMinor: 0 }, 100)).toBeNull();
  });
});
