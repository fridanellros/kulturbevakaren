import { isAllowedEmail } from "./allow-list";

describe("isAllowedEmail", () => {
  const allowed = ["anna@example.com", "bo@example.com"];

  it("allows an address on the list, whatever its case and spacing", () => {
    expect(isAllowedEmail(" Anna@Example.COM ", allowed)).toBe(true);
  });

  it("refuses an address that is not on the list", () => {
    expect(isAllowedEmail("eve@example.com", allowed)).toBe(false);
  });

  it("refuses a missing or empty address, and everything when the list is empty", () => {
    expect(isAllowedEmail(null, allowed)).toBe(false);
    expect(isAllowedEmail("", allowed)).toBe(false);
    expect(isAllowedEmail("anna@example.com", [])).toBe(false);
  });
});
