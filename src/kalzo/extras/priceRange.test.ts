import { describe, expect, it } from "vitest";
import { cleanPrice, inPriceRange, isRangeReversed } from "./priceRange";

describe("price range filter", () => {
  it("keeps only the digits a visitor types", () => {
    expect(cleanPrice("₹5,000")).toBe("5000");
    expect(cleanPrice("-20.5a")).toBe("205");
    expect(cleanPrice("007")).toBe("7");
    expect(cleanPrice("abc")).toBe("");
  });

  it("includes both ends of the range", () => {
    expect(inPriceRange(5000, "5000", "10000")).toBe(true);
    expect(inPriceRange(10000, "5000", "10000")).toBe(true);
    expect(inPriceRange(4999, "5000", "10000")).toBe(false);
    expect(inPriceRange(10001, "5000", "10000")).toBe(false);
  });

  it("treats an empty box as no limit", () => {
    expect(inPriceRange(28000, "", "")).toBe(true);
    expect(inPriceRange(28000, "5000", "")).toBe(true);
    expect(inPriceRange(28000, "", "20000")).toBe(false);
  });

  it("does not hide everyone while max is below min", () => {
    expect(isRangeReversed("5000", "1000")).toBe(true);
    expect(isRangeReversed("5000", "")).toBe(false);
    expect(inPriceRange(8000, "5000", "1000")).toBe(true);
  });
});
