/**
 * Demo mode ("/demo"): the client view of the portal with made-up data, without a login.
 * The cookie only chooses which data source a request gets. In demo mode that is always
 * the generated data in this folder, never the database, so the cookie grants nothing.
 */
export const DEMO_COOKIE = "leadwon_demo";
/** Long enough to look around, short enough not to linger on the device of a later client. */
export const DEMO_MAX_AGE_SECONDS = 4 * 60 * 60;
export const demoCookieOptions = {
  httpOnly: true,
  sameSite: "lax",
  secure: process.env.NODE_ENV === "production",
  path: "/",
  maxAge: DEMO_MAX_AGE_SECONDS,
} as const;

export const DEMO_NOTICE = "Das ist die Demo, hier wird nichts gespeichert.";

/** What a visitor has already seen. Lives in their own cookie, there is no demo account. */
export interface DemoState {
  tourSeen: boolean;
  readMessages: string[];
  readChannels: string[];
}
export const NEW_DEMO: DemoState = { tourSeen: false, readMessages: [], readChannels: [] };

/** All ids of the demo start like this, so real ones can be told apart. */
const ID_PREFIX = "de300000-0000-4000-8000-";
const DEMO_ID = new RegExp(`^${ID_PREFIX}[0-9a-f]{12}$`);
const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;
export const demoId = (group: number, n: number) =>
  `${ID_PREFIX}${group.toString(16).padStart(4, "0")}${n.toString(16).padStart(8, "0")}`;

/** Channels of the chat have their own group of ids, see data.ts. */
export const CHANNEL_GROUP = 8;
const CHANNEL_PREFIX = demoId(CHANNEL_GROUP, 0).slice(0, -8);

export function serializeDemoState(state: DemoState): string {
  return ["on", ...(state.tourSeen ? ["tour"] : []), ...state.readMessages, ...state.readChannels].join(".");
}

/** Null if the visitor is not in the demo. */
export function parseDemoState(cookie: string | undefined): DemoState | null {
  const [on, ...seen] = cookie?.split(".") ?? [];
  if (on !== "on") return null;
  const ids = seen.filter((s) => DEMO_ID.test(s)).slice(0, 20);
  const isChannel = (id: string) => id.startsWith(CHANNEL_PREFIX);
  return {
    tourSeen: seen.includes("tour"),
    readMessages: ids.filter((id) => !isChannel(id)),
    readChannels: ids.filter(isChannel),
  };
}

/**
 * What a request with the demo cookie gets: the demo, the end of the demo ("Demo beenden"),
 * or the real portal. The latter for logins and for links to real leads, e.g. from an
 * e-mail, so the demo never stands in the way of an actual client.
 */
export function demoRoute(pathname: string): "demo" | "end" | "leave" {
  if (pathname === "/auth/signout") return "end";
  if (pathname === "/login" || pathname.startsWith("/auth/") || pathname.startsWith("/l/")) return "leave";
  const ids = pathname.match(UUID) ?? [];
  return ids.every((id) => DEMO_ID.test(id)) ? "demo" : "leave";
}
