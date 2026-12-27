"use server";

import { refresh } from "next/cache";
import { cookies, headers } from "next/headers";
import { z } from "zod";
import { requireSession } from "@/lib/auth";
import { DEMO_NOTICE } from "@/lib/demo/mode";
import { publicEnv } from "@/lib/env";
import { pushKeysOrNull } from "@/lib/push/config";
import { DEVICE_COOKIE } from "@/lib/push/devices";
import { pushPayload, sendToTargets } from "@/lib/push/notify";
import { createPushDeps } from "@/lib/push/push-deps";
import { deviceName, subscriptionSchema } from "@/lib/push/subscription";
import { allowRequest } from "@/lib/rate-limit";
import { createClient } from "@/lib/supabase/server";

export interface PushActionResult {
  ok: boolean;
  message?: string;
}

const COOKIE_MAX_AGE = 400 * 24 * 60 * 60;

/** Registers this browser for push about new leads. */
export async function registerDevice(subscription: unknown): Promise<PushActionResult> {
  const session = await requireSession();
  if (session.demo) return { ok: false, message: DEMO_NOTICE };
  const parsed = subscriptionSchema.safeParse(subscription);
  if (!parsed.success) {
    return {
      ok: false,
      message: "Dieser Browser unterstützt Push leider nicht. Bitte einen anderen probieren.",
    };
  }
  const { endpoint, keys } = parsed.data;
  const supabase = await createClient();
  const { data: id, error } = await supabase.rpc("save_push_subscription", {
    p_endpoint: endpoint,
    p_p256dh: keys.p256dh,
    p_auth: keys.auth,
    p_device: deviceName((await headers()).get("user-agent") ?? ""),
  });
  if (error) {
    console.error(JSON.stringify({ event: "push_register_failed", code: error.code }));
    return { ok: false, message: "Push konnte nicht eingeschaltet werden. Bitte später erneut versuchen." };
  }
  (await cookies()).set(DEVICE_COOKIE, id, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: COOKIE_MAX_AGE,
  });
  refresh();
  return { ok: true };
}

/** Switches push off for one of the user's own devices (RLS checks the owner). */
export async function removeDevice(deviceId: string): Promise<PushActionResult> {
  const session = await requireSession();
  if (session.demo) return { ok: false, message: DEMO_NOTICE };
  const parsed = z.uuid().safeParse(deviceId);
  if (!parsed.success) return { ok: false };
  const supabase = await createClient();
  const { error } = await supabase.from("push_subscriptions").delete().eq("id", parsed.data);
  if (error) {
    console.error(JSON.stringify({ event: "push_remove_failed", code: error.code }));
    return { ok: false, message: "Push konnte nicht ausgeschaltet werden. Bitte später erneut versuchen." };
  }
  const jar = await cookies();
  if (jar.get(DEVICE_COOKIE)?.value === parsed.data) jar.delete(DEVICE_COOKIE);
  refresh();
  return { ok: true };
}

/** Sends a sample message to this device. */
export async function sendTestPush(): Promise<PushActionResult> {
  const session = await requireSession();
  if (session.demo) return { ok: false, message: DEMO_NOTICE };
  const id = (await cookies()).get(DEVICE_COOKIE)?.value;
  const keys = pushKeysOrNull();
  if (!id || !keys) return { ok: false, message: "Push ist auf diesem Gerät nicht eingeschaltet." };
  if (!(await allowRequest("push-test", session.userId, 10, 60 * 60))) {
    return { ok: false, message: "Zu viele Testnachrichten. Bitte versuchen Sie es in einer Stunde erneut." };
  }

  const supabase = await createClient();
  const { data: device } = await supabase
    .from("push_subscriptions")
    .select("id, endpoint, p256dh, auth")
    .eq("id", id)
    .maybeSingle();
  if (!device) return { ok: false, message: "Push ist auf diesem Gerät nicht eingeschaltet." };

  const payload = pushPayload({
    title: "Neuer Lead: Max Muster (Test)",
    body: "PLZ 63128 · Feuchter Keller",
    url: `${publicEnv().NEXT_PUBLIC_APP_URL.replace(/\/$/, "")}/leads`,
    tag: "test",
  });
  const result = await sendToTargets([{ ...device, admin: false }], () => payload, createPushDeps(keys));
  if (result.sent === 1) return { ok: true };
  if (result.gone === 1) {
    refresh();
    return { ok: false, message: "Dieses Gerät ist nicht mehr angemeldet. Bitte Push neu einschalten." };
  }
  return {
    ok: false,
    message: "Die Testnachricht konnte nicht gesendet werden. Bitte später erneut versuchen.",
  };
}
