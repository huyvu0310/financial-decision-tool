import { describe, it, expect } from "vitest";
import { parseDate, formatDate, formatMonthYear, toISODate } from "./date";

/**
 * Date-safety bundle tests (F4 Critical). `parseDate` must throw on invalid
 * ISO input — see json-state.ts / use-loan-store.ts for the validation +
 * coerce-or-drop layers that make this safe in practice.
 */
describe("date — parseDate throws on invalid ISO (F4)", () => {
  it("throws on a non-date string", () => {
    expect(() => parseDate("not-a-date")).toThrow(/Invalid ISO date/);
  });

  it("throws on an empty string", () => {
    expect(() => parseDate("")).toThrow(/Invalid ISO date/);
  });

  it("parses a valid ISO date correctly", () => {
    const d = parseDate("2026-06-29");
    expect(toISODate(d)).toBe("2026-06-29");
  });
});

describe("date — lenient display formatters degrade to '—' on invalid input", () => {
  it("formatDate returns '—' for invalid input instead of throwing", () => {
    expect(formatDate("not-a-date")).toBe("—");
  });

  it("formatMonthYear returns '—' for invalid input instead of throwing", () => {
    expect(formatMonthYear("")).toBe("—");
  });

  it("formatDate/formatMonthYear format valid dates normally", () => {
    expect(formatDate("2026-06-29")).toBe("29/06/2026");
    expect(formatMonthYear("2026-06-29")).toBe("06/2026");
  });
});
