import type { EmailOtpType, User } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { NEXT_COOKIE, safeNextPath } from "@/lib/next-path";
import { shouldAskForPassword } from "@/lib/password";
import { createClient } from "@/lib/supabase/server";

const OTP_TYPES: EmailOtpType[] = ["email", "magiclink", "invite", "signup", "recovery", "email_change"];

/** Target of the magic-link and invite e-mails (see supabase/templates). */
export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;
  const code = searchParams.get("code");

  const supabase = await createClient();
  let user: User | null = null;

  if (tokenHash && type && OTP_TYPES.includes(type)) {
    const { data, error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type });
    if (!error) user = data.user;
  } else if (code) {
    // PKCE fallback (link opened in the same browser that requested it).
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) user = data.user;
  }

  let target = new URL("/", request.nextUrl);
  if (!user) {
    target.pathname = "/login";
    target.searchParams.set("error", "link_invalid");
  } else if (shouldAskForPassword(user.user_metadata)) {
    // First login by link (invite or magic link): offer to set a password for other devices.
    target.pathname = "/konto";
    target.searchParams.set("willkommen", "1");
  } else {
    target = new URL(safeNextPath(request.cookies.get(NEXT_COOKIE)?.value), request.nextUrl);
  }
  const response = NextResponse.redirect(target);
  response.cookies.delete({ name: NEXT_COOKIE, path: "/auth" });
  return response;
}
