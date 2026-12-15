import { describe, expect, it } from "vitest";
import { parsePublicEnv, parseServerEnv } from "./env";

describe("parsePublicEnv", () => {
  const valid = {
    NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321",
    NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon",
    NEXT_PUBLIC_APP_URL: "http://localhost:3000",
  };

  it("accepts a complete configuration", () => {
    expect(parsePublicEnv(valid)).toEqual(valid);
  });

  it("names missing variables without echoing values", () => {
    expect(() => parsePublicEnv({ ...valid, NEXT_PUBLIC_SUPABASE_URL: undefined })).toThrow(
      /NEXT_PUBLIC_SUPABASE_URL/,
    );
  });
});

describe("parseServerEnv", () => {
  it("validates only the requested keys", () => {
    expect(parseServerEnv({ SUPABASE_SERVICE_ROLE_KEY: "secret" }, ["SUPABASE_SERVICE_ROLE_KEY"])).toEqual({
      SUPABASE_SERVICE_ROLE_KEY: "secret",
    });
  });

  it("rejects an invalid BCC address and never includes the value in the error", () => {
    let message = "";
    try {
      parseServerEnv({ ADMIN_BCC_EMAIL: "not-an-email" }, ["ADMIN_BCC_EMAIL"]);
    } catch (e) {
      message = (e as Error).message;
    }
    expect(message).toMatch(/ADMIN_BCC_EMAIL/);
    expect(message).not.toContain("not-an-email");
  });
});
