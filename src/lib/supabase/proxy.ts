import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import type { Database } from "@/lib/database.types";
import { DEMO_COOKIE, demoRoute, parseDemoState } from "@/lib/demo/mode";

// "/l/" are the status links from lead e-mails; they carry their own signature.
const PUBLIC_PATHS = ["/login", "/auth/", "/l/", "/demo"];

/**
 * Refreshes the Supabase session cookie on every request and sends
 * logged-out visitors to /login. This is only an optimistic check; pages and
 * actions verify the user again and RLS enforces access in the database.
 */
export async function updateSession(request: NextRequest) {
  // Phones like to capitalise a typed address.
  if (/^\/demo$/i.test(request.nextUrl.pathname) && request.nextUrl.pathname !== "/demo") {
    return NextResponse.redirect(new URL("/demo", request.url));
  }
  if (parseDemoState(request.cookies.get(DEMO_COOKIE)?.value)) {
    const route = demoRoute(request.nextUrl.pathname);
    // The demo has no session and needs none: its pages only get made-up data.
    if (route === "demo") return NextResponse.next({ request });
    if (route === "end") {
      // Not the real sign-out: whoever is logged in besides the demo stays so.
      const end = NextResponse.redirect(new URL("/login", request.url), 303);
      end.cookies.delete(DEMO_COOKIE);
      return end;
    }
    request.cookies.delete(DEMO_COOKIE);
    const response = await updateRealSession(request);
    response.cookies.delete(DEMO_COOKIE);
    return response;
  }
  return updateRealSession(request);
}

async function updateRealSession(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          for (const { name, value } of cookiesToSet) request.cookies.set(name, value);
          response = NextResponse.next({ request });
          for (const { name, value, options } of cookiesToSet) response.cookies.set(name, value, options);
        },
      },
    },
  );

  // Do not run code between createServerClient and getClaims(): it refreshes the session.
  const { data } = await supabase.auth.getClaims();
  const loggedIn = Boolean(data?.claims?.sub);

  const path = request.nextUrl.pathname;
  const isPublic = PUBLIC_PATHS.some((p) => path === p || path.startsWith(p));

  if (!loggedIn && !isPublic) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = path === "/" ? "" : `?next=${encodeURIComponent(path + request.nextUrl.search)}`;
    const redirect = NextResponse.redirect(url);
    for (const cookie of response.cookies.getAll()) redirect.cookies.set(cookie);
    return redirect;
  }

  return response;
}
