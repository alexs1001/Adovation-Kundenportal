import { isPushServiceUrl } from "./subscription";

export interface PushTarget {
  id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  /** Admins get the leads of all clients, so their message names the client. */
  admin: boolean;
}

export interface PushLead {
  id: string;
  name: string | null;
  postal_code: string | null;
  fields: Record<string, string | number>;
}

export interface PushMessage {
  title: string;
  body: string;
  /** Absolute URL that opens on tap. */
  url: string;
  tag: string;
}

/** "gone": the device no longer exists at the push service. */
export type PushResult = "sent" | "gone";

export interface PushDeps {
  /** Devices of the client's users and of all admins. */
  loadTargets(clientId: string): Promise<PushTarget[]>;
  /** Throws on temporary failures. */
  send(target: PushTarget, payload: string): Promise<PushResult>;
  removeTargets(ids: string[]): Promise<void>;
  log(event: string, data: Record<string, unknown>): void;
}

const clip = (text: string, max: number) =>
  text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;
const oneLine = (text: string) => text.replace(/\s+/g, " ").trim();

/**
 * Text on the lock screen: who and what, enough to decide on calling back.
 * Phone number and e-mail address stay in the portal.
 */
export function newLeadMessage(lead: PushLead, appUrl: string, clientName: string | null): PushMessage {
  const name = oneLine(lead.name ?? "");
  const problem = lead.fields.problem;
  const details = [
    clientName,
    lead.postal_code ? `PLZ ${lead.postal_code}` : null,
    problem === undefined ? null : String(problem),
  ]
    .map((part) => oneLine(part ?? ""))
    .filter(Boolean)
    .join(" · ");
  return {
    title: name ? `Neuer Lead: ${clip(name, 60)}` : "Neuer Lead",
    body: clip(details, 160) || "Jetzt ansehen und zurückrufen.",
    url: `${appUrl.replace(/\/$/, "")}/leads/${encodeURIComponent(lead.id)}`,
    tag: `lead-${lead.id}`,
  };
}

/**
 * Declarative Web Push format: iPhones from iOS 18.4 show it and open the URL
 * on their own; every other browser gets it through public/sw.js.
 */
export function pushPayload(message: PushMessage): string {
  return JSON.stringify({
    web_push: 8030,
    notification: {
      title: message.title,
      body: message.body,
      navigate: message.url,
      tag: message.tag,
      lang: "de",
      dir: "ltr",
    },
  });
}

/** Sends to all given devices at once and forgets the ones that no longer exist. */
export async function sendToTargets(
  targets: PushTarget[],
  payloadFor: (target: PushTarget) => string,
  deps: Pick<PushDeps, "send" | "removeTargets" | "log">,
): Promise<{ sent: number; gone: number; failed: number }> {
  const gone: string[] = [];
  let sent = 0;
  let failed = 0;
  await Promise.all(
    targets.map(async (target) => {
      if (!isPushServiceUrl(target.endpoint)) {
        gone.push(target.id);
        return;
      }
      try {
        if ((await deps.send(target, payloadFor(target))) === "gone") gone.push(target.id);
        else sent++;
      } catch (error) {
        failed++;
        deps.log("push_failed", {
          device: target.id,
          error: error instanceof Error ? error.message : String(error),
        });
      }
    }),
  );
  if (gone.length > 0) {
    await deps
      .removeTargets(gone)
      .catch((error: unknown) =>
        deps.log("push_cleanup_failed", { error: error instanceof Error ? error.message : String(error) }),
      );
  }
  return { sent, gone: gone.length, failed };
}

/** Push for a new lead to everyone who may see it and switched push on. */
export async function pushNewLead(
  lead: PushLead,
  client: { id: string; name: string },
  appUrl: string,
  deps: PushDeps,
): Promise<void> {
  const targets = await deps.loadTargets(client.id);
  if (targets.length === 0) return;
  const result = await sendToTargets(
    targets,
    (target) => pushPayload(newLeadMessage(lead, appUrl, target.admin ? client.name : null)),
    deps,
  );
  deps.log("push_sent", { lead: lead.id, ...result });
}
