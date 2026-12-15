import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));

const rpc = vi.fn();
const createAdminClient = vi.fn(() => ({ rpc }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => createAdminClient() }));

const { allowRequest } = await import("./rate-limit");

describe("allowRequest", () => {
  beforeEach(() => {
    rpc.mockReset();
    createAdminClient.mockReset().mockImplementation(() => ({ rpc }));
    vi.spyOn(console, "error").mockImplementation(() => undefined);
  });

  it("returns the limiter's answer and hashes the identifier", async () => {
    rpc.mockResolvedValue({ data: false, error: null });
    expect(await allowRequest("login-email", "max@example.de", 5, 900)).toBe(false);
    const args = rpc.mock.calls[0]![1] as { p_key: string };
    expect(args.p_key).toMatch(/^login-email:[0-9a-f]{32}$/);
    expect(args.p_key).not.toContain("max@example.de");
  });

  it("allows the request when the database reports an error", async () => {
    rpc.mockResolvedValue({ data: null, error: new Error("connection refused") });
    expect(await allowRequest("login-ip", "1.2.3.4", 10, 900)).toBe(true);
  });

  it("allows the request when the service-role key is missing", async () => {
    // Seen on the test deployment: the login page crashed with a server error.
    createAdminClient.mockImplementation(() => {
      throw new Error("Invalid server environment variables (SUPABASE_SERVICE_ROLE_KEY)");
    });
    expect(await allowRequest("login-ip", "1.2.3.4", 10, 900)).toBe(true);
  });
});
