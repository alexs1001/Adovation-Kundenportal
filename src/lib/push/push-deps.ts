import "server-only";
import { sendNotification } from "web-push";
import { publicEnv } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";
import type { PushKeys } from "./keys";
import type { PushDeps } from "./notify";

/** A lead is worth a call for a day; phones that were off longer do not get old pushes. */
const TTL_SECONDS = 24 * 60 * 60;
/** Upper bound per device, because the landing page waits for the answer of POST /api/leads. */
const TIMEOUT_MS = 5000;

/** Production wiring: Supabase (service role) + the push services of the browsers. */
export function createPushDeps(keys: PushKeys): PushDeps {
  const db = createAdminClient();
  const appUrl = publicEnv().NEXT_PUBLIC_APP_URL;
  // Contact for the push services. Plain http (local development) is not allowed here.
  const vapidDetails = {
    subject: appUrl.startsWith("https://") ? appUrl : "mailto:push@localhost",
    ...keys,
  };

  return {
    async loadTargets(clientId) {
      const { data, error } = await db
        .from("push_subscriptions")
        .select("id, endpoint, p256dh, auth, profiles!inner(role, client_id)")
        .or(`role.eq.admin,client_id.eq.${clientId}`, { referencedTable: "profiles" });
      if (error) throw new Error(error.message);
      return data.map(({ profiles, ...row }) => ({ ...row, admin: profiles.role === "admin" }));
    },

    async send(target, payload) {
      try {
        await sendNotification(
          { endpoint: target.endpoint, keys: { p256dh: target.p256dh, auth: target.auth } },
          payload,
          { vapidDetails, TTL: TTL_SECONDS, urgency: "high", timeout: TIMEOUT_MS },
        );
        return "sent";
      } catch (error) {
        const status = (error as { statusCode?: number }).statusCode;
        if (status === 404 || status === 410) return "gone";
        // The library's error holds the endpoint and headers; keep only the status.
        throw new Error(status ? `Push service responded ${status}` : "Push service not reachable");
      }
    },

    async removeTargets(ids) {
      const { error } = await db.from("push_subscriptions").delete().in("id", ids);
      if (error) throw new Error(error.message);
    },

    log(event, data) {
      console.info(JSON.stringify({ event, ...data }));
    },
  };
}
