import "server-only";
import { parseServerEnv } from "@/lib/env";
import { derivePushKeys, type PushKeys } from "./keys";

/** Null while MAIL_LINK_SECRET is missing; the portal then does not offer push. */
export function pushKeysOrNull(): PushKeys | null {
  try {
    const { MAIL_LINK_SECRET } = parseServerEnv(process.env, ["MAIL_LINK_SECRET"]);
    return MAIL_LINK_SECRET ? derivePushKeys(MAIL_LINK_SECRET) : null;
  } catch {
    return null;
  }
}
