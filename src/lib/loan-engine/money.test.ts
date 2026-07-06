import { describe, it, expect } from "vitest";
import { toDec, fromDec, add, div, roundCurrency, clampZero, formatCurrency, sanitizeMoneyInput } from "./money";

describe("money helpers", () => {
  it("parses invalid/empty input to zero (never NaN)", () => {
    expect(fromDec(toDec(""))).toBe("0");
    expect(fromDec(toDec(null))).toBe("0");
    expect(fromDec(toDec("abc"))).toBe("0");
  });

  it("avoids float drift on classic 0.1 + 0.2", () => {
    expect(fromDec(add("0.1", "0.2"))).toBe("0.3");
  });

  it("div by zero returns zero, not Infinity", () => {
    expect(fromDec(div("100", "0"))).toBe("0");
  });

  it("rounds currency half-up to 2dp", () => {
    expect(fromDec(roundCurrency(toDec("1.005")))).toBe("1.01");
  });

  it("clampZero floors negatives at 0", () => {
    expect(fromDec(clampZero(toDec("-5")))).toBe("0");
    expect(fromDec(clampZero(toDec("5")))).toBe("5");
  });

  it("formats VND with no decimals", () => {
    const out = formatCurrency("1000000", "VND");
    expect(out).toContain("1,000,000");
  });

  it("sanitizeMoneyInput strips separators, preserves decimals, no float drift", () => {
    expect(sanitizeMoneyInput("1,000,000")).toBe("1000000");
    expect(sanitizeMoneyInput("100.000.000")).toBe("100000000"); // vi thousands dots
    expect(sanitizeMoneyInput("123.456789")).toBe("123.456789"); // genuine decimal kept
    expect(sanitizeMoneyInput("6.8")).toBe("6.8"); // single decimal kept
    expect(sanitizeMoneyInput(" 50 000 ")).toBe("50000");
    expect(sanitizeMoneyInput("")).toBeNull();
    expect(sanitizeMoneyInput("abc")).toBeNull();
    expect(sanitizeMoneyInput("-5")).toBeNull();
  });
});
