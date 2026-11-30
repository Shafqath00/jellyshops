import { describe, expect, it } from "vitest";
import { includedVat, normaliseVatNumber, readVatSnapshot, vatNumberProblem, vatRateLabel } from "./vat";

describe("VAT basics", () => {
  it("works out the VAT inside a VAT-inclusive total", () => {
    expect(includedVat(12000, 20)).toBe(2000);
    expect(includedVat(2895, 20)).toBe(483);
    expect(includedVat(1055, 5.5)).toBe(55);
    expect(includedVat(0, 20)).toBe(0);
    expect(includedVat(1000, 0)).toBe(0);
  });

  it("checks the shape of VAT numbers in plain words", () => {
    expect(normaliseVatNumber("gb 123 4567 89")).toBe("GB123456789");
    expect(vatNumberProblem("GB 123 4567 89")).toBeNull();
    expect(vatNumberProblem("GB123456789012")).toBeNull();
    expect(vatNumberProblem("GBGD123")).toBeNull();
    expect(vatNumberProblem("IE1234567T")).toBeNull();
    expect(vatNumberProblem("")).toBeNull();
    expect(vatNumberProblem("GB12345")).toMatch(/9 digits/);
    expect(vatNumberProblem("123456789")).toMatch(/country code/);
  });

  it("reads a VAT copy from an order and labels the rate", () => {
    expect(readVatSnapshot({ rate: 20, number: "GB123456789" })).toEqual({ rate: 20, number: "GB123456789" });
    expect(readVatSnapshot({ rate: "20" })).toEqual({ rate: 20, number: "" });
    expect(readVatSnapshot(null)).toBeNull();
    expect(readVatSnapshot({ rate: 0 })).toBeNull();
    expect(vatRateLabel(20)).toBe("20%");
    expect(vatRateLabel(5.5)).toBe("5.5%");
  });
});
