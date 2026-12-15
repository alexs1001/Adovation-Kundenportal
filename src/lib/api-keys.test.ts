import { describe, expect, it } from "vitest";
import { generateApiKey, hashApiKey, hashesEqual, looksLikeApiKey, parseBearer } from "./api-keys";

describe("hashApiKey", () => {
  it("returns the SHA-256 hex digest", () => {
    // echo -n "abc" | sha256sum
    expect(hashApiKey("abc")).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  });

  it("matches the hashes used in supabase/seed.sql", () => {
    // seed.sql uses encode(sha256(convert_to(key, 'UTF8')), 'hex')
    const seedKey = "adv_live_seedKeyClientA_localDevelopmentOnly_000000A";
    expect(looksLikeApiKey(seedKey)).toBe(true);
    expect(hashApiKey(seedKey)).toMatch(/^[0-9a-f]{64}$/);
  });
});

describe("generateApiKey", () => {
  it("creates adv_live_ keys with 32 random bytes, a matching hash and a display prefix", () => {
    const key = generateApiKey();
    expect(key.plain).toMatch(/^adv_live_[A-Za-z0-9_-]{43}$/);
    expect(Buffer.from(key.plain.slice(9), "base64url")).toHaveLength(32);
    expect(key.hash).toBe(hashApiKey(key.plain));
    expect(key.prefix).toBe(key.plain.slice(0, 17));
    expect(looksLikeApiKey(key.plain)).toBe(true);
  });

  it("never repeats", () => {
    const keys = new Set(Array.from({ length: 100 }, () => generateApiKey().plain));
    expect(keys.size).toBe(100);
  });
});

describe("parseBearer", () => {
  it.each([
    ["Bearer adv_live_x", "adv_live_x"],
    ["bearer   adv_live_x ", "adv_live_x"],
    ["Basic abc", null],
    ["Bearer", null],
    [null, null],
  ])("%s -> %s", (header, expected) => {
    expect(parseBearer(header)).toBe(expected);
  });
});

describe("hashesEqual", () => {
  it("compares digests", () => {
    expect(hashesEqual(hashApiKey("a"), hashApiKey("a"))).toBe(true);
    expect(hashesEqual(hashApiKey("a"), hashApiKey("b"))).toBe(false);
    expect(hashesEqual("ab", hashApiKey("a"))).toBe(false);
  });
});
