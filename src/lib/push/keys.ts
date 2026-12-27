import { createECDH, hkdfSync } from "node:crypto";

export interface PushKeys {
  /** Base64url, handed to the browser when it subscribes. */
  publicKey: string;
  /** Base64url, stays on the server. */
  privateKey: string;
}

/** Order of the P-256 group. */
const P256_ORDER = BigInt("0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551");

/**
 * Key pair that identifies the portal towards Apple, Google and Mozilla (VAPID),
 * derived from an existing server secret so no further variable has to be kept.
 * A new secret means a new key pair: devices then have to switch push on again.
 */
export function derivePushKeys(secret: string): PushKeys {
  // 48 bytes reduced to the group order, so the bias is negligible.
  const seed = Buffer.from(hkdfSync("sha256", secret, "", "leadwon-web-push-vapid-v1", 48));
  const scalar = (BigInt(`0x${seed.toString("hex")}`) % (P256_ORDER - BigInt(1))) + BigInt(1);
  const privateKey = Buffer.from(scalar.toString(16).padStart(64, "0"), "hex");
  const ecdh = createECDH("prime256v1");
  ecdh.setPrivateKey(privateKey);
  return {
    publicKey: ecdh.getPublicKey().toString("base64url"),
    privateKey: privateKey.toString("base64url"),
  };
}
