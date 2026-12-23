import { describe, expect, it } from "vitest";
import { isPhone, normalizePhone } from "../../src/domain/phone";

describe("phone numbers", () => {
  it.each([
    ["", null],
    ["0", null],
    ["03001234567", "0300-1234567"],
    ["0300-1234567", "0300-1234567"],
    ["0300 1234567", "0300-1234567"],
    ["+92 300 1234567", "+92 300 1234567"],
    ["051-5551234", "051-5551234"],
    ["0300-1234567 / 0311-7654321", "0300-1234567 / 0311-7654321"],
  ])("keeps %j as %j", (value, stored) => {
    expect(isPhone(value)).toBe(true);
    expect(normalizePhone(value)).toBe(stored);
  });

  it.each(["call me", "0300x", "-", "1".repeat(41)])("rejects %j", (value) => {
    expect(isPhone(value)).toBe(false);
  });
});
