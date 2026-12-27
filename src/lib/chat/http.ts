import "server-only";
import { NextResponse, type NextRequest } from "next/server";
import { getSession, type Session } from "@/lib/auth";

export const NO_STORE = { headers: { "cache-control": "private, no-store" } };

/** Session for the chat's own endpoints, or the answer that ends the request. */
export async function chatSession(request: NextRequest): Promise<Session | NextResponse> {
  // Route handlers have no built-in check like Server Actions: writing only from our own pages.
  if (request.method !== "GET") {
    const origin = request.headers.get("origin");
    const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
    if (!origin || !URL.canParse(origin) || new URL(origin).host !== host) {
      return NextResponse.json({ error: "forbidden" }, { status: 403, ...NO_STORE });
    }
  }
  const session = await getSession();
  return session ?? NextResponse.json({ error: "Bitte neu anmelden." }, { status: 401, ...NO_STORE });
}
