import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { DEVICE_COOKIE } from "@/lib/push/devices";
import { createClient } from "@/lib/supabase/server";

export async function POST(request: NextRequest) {
  const supabase = await createClient();
  // This device must not show leads any more once nobody is signed in on it.
  const jar = await cookies();
  const device = jar.get(DEVICE_COOKIE)?.value;
  if (device) {
    await supabase.from("push_subscriptions").delete().eq("id", device);
    jar.delete(DEVICE_COOKIE);
  }
  // Only this device: signing out on the computer must not end the session in the app on the phone.
  await supabase.auth.signOut({ scope: "local" });
  const url = request.nextUrl.clone();
  url.pathname = "/login";
  url.search = "";
  return NextResponse.redirect(url, { status: 303 });
}
