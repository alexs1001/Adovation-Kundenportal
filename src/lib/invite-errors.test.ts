import { describe, expect, it } from "vitest";
import { inviteErrorResult } from "./invite-errors";

describe("inviteErrorResult", () => {
  it("reports an existing account on the e-mail field", () => {
    expect(inviteErrorResult({ code: "email_exists", status: 422 })).toEqual({
      field: "email",
      message: "Für diese Adresse gibt es schon einen Zugang.",
    });
  });

  it("explains the mail limit instead of a generic failure", () => {
    // Seen on the test deployment when Supabase's built-in mail limit was hit.
    const result = inviteErrorResult({ code: "over_email_send_rate_limit", status: 429 });
    expect(result).not.toHaveProperty("field");
    expect(result.message).toContain("E-Mail-Limit");
  });

  it("does not claim an existing account for other 422 errors", () => {
    expect(inviteErrorResult({ code: "validation_failed", status: 422 })).toEqual({
      message: "Einladung konnte nicht gesendet werden.",
    });
  });
});
