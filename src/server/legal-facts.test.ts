import { describe, expect, it } from "vitest";
import { getContactEmail, isValidContactEmail, readLegalFacts } from "./legal-facts";

describe("legal facts", () => {
  it("validates a contact address", () => {
    expect(isValidContactEmail("a@b.fr")).toBe(true);
    expect(isValidContactEmail("nope")).toBe(false);
    expect(isValidContactEmail("a b@c.fr")).toBe(false);
  });

  it("trims the contact address and drops an empty or invalid one", () => {
    expect(getContactEmail({ CONTACT_EMAIL: " a@b.fr " })).toBe("a@b.fr");
    expect(getContactEmail({ CONTACT_EMAIL: "nope" })).toBeNull();
    expect(getContactEmail({ CONTACT_EMAIL: "" })).toBeNull();
    expect(getContactEmail({})).toBeNull();
  });

  it("reads the publisher, address and host, blank values becoming null", () => {
    expect(readLegalFacts({ LEGAL_PUBLISHER: "  " }).publisher).toBeNull();
    expect(
      readLegalFacts({ LEGAL_PUBLISHER: " Camille ", LEGAL_ADDRESS: " 1 rue X ", LEGAL_HOST: " Host ", CONTACT_EMAIL: "a@b.fr" }),
    ).toEqual({ publisher: "Camille", address: "1 rue X", host: "Host", contactEmail: "a@b.fr" });
    expect(readLegalFacts({})).toEqual({ publisher: null, address: null, host: null, contactEmail: null });
  });
});
