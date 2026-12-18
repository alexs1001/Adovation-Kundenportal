import { describe, expect, it } from "vitest";
import { passwordProblem, shouldAskForPassword } from "./password";

describe("passwordProblem", () => {
  it("accepts a reasonable password", () => {
    expect(passwordProblem("Keller-Abdichtung-24")).toBeNull();
    expect(passwordProblem("blau tisch sonne", "max@example.de")).toBeNull();
  });

  it("rejects short passwords", () => {
    expect(passwordProblem("kurz123")).toMatch(/mindestens 10 Zeichen/);
  });

  it("rejects passwords longer than 72 bytes", () => {
    expect(passwordProblem("ä".repeat(40))).toMatch(/zu lang/);
    expect(passwordProblem("a1b2c3d4".repeat(9))).toBeNull();
  });

  it("rejects trivial and common passwords", () => {
    expect(passwordProblem("aaaaaaaaaaaa")).toMatch(/leicht zu erraten/);
    expect(passwordProblem("1212121212")).toMatch(/leicht zu erraten/);
    expect(passwordProblem("Passwort123")).toMatch(/leicht zu erraten/);
  });

  it("rejects passwords built from the e-mail name", () => {
    expect(passwordProblem("mueller2024!", "mueller@firma.de")).toMatch(/E-Mail-Adresse/);
    // Very short address names are too common to block.
    expect(passwordProblem("abdichtung24", "ab@firma.de")).toBeNull();
  });
});

describe("shouldAskForPassword", () => {
  it("asks users without a password who have not skipped", () => {
    expect(shouldAskForPassword(undefined)).toBe(true);
    expect(shouldAskForPassword({})).toBe(true);
    expect(shouldAskForPassword({ password_set: "yes" })).toBe(true);
  });

  it("does not ask once a password is set or the prompt was skipped", () => {
    expect(shouldAskForPassword({ password_set: true })).toBe(false);
    expect(shouldAskForPassword({ password_prompt_skipped: true })).toBe(false);
  });
});
