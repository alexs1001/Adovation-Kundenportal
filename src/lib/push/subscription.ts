import { z } from "zod";

/**
 * Push services of the browsers. The server only ever sends to these hosts, so
 * a made-up subscription cannot make it call other addresses.
 */
const PUSH_HOSTS = [
  "push.apple.com",
  "fcm.googleapis.com",
  "push.services.mozilla.com",
  "notify.windows.com",
] as const;

export function isPushServiceUrl(value: string): boolean {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  return (
    url.protocol === "https:" &&
    url.port === "" &&
    url.username === "" &&
    url.password === "" &&
    PUSH_HOSTS.some((host) => url.hostname === host || url.hostname.endsWith(`.${host}`))
  );
}

const base64url = (min: number, max: number) =>
  z
    .string()
    .min(min)
    .max(max)
    .regex(/^[A-Za-z0-9_-]+=*$/);

/** PushSubscription.toJSON() as sent by the browser. */
export const subscriptionSchema = z.object({
  endpoint: z.string().max(1000).refine(isPushServiceUrl),
  keys: z.object({ p256dh: base64url(80, 100), auth: base64url(16, 40) }),
});

export type BrowserSubscription = z.infer<typeof subscriptionSchema>;

/** Readable device name from the user agent, for the list of devices. */
export function deviceName(userAgent: string): string {
  if (/iPhone/.test(userAgent)) return "iPhone";
  if (/iPad/.test(userAgent)) return "iPad";
  if (/Android/.test(userAgent)) return /Mobile/.test(userAgent) ? "Android-Handy" : "Android-Tablet";
  if (/Windows/.test(userAgent)) return "Windows-Computer";
  if (/Macintosh/.test(userAgent)) return "Mac";
  return "Anderes Gerät";
}
