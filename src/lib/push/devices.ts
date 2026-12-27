import "server-only";
import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";

/** Remembers which row belongs to this browser, so signing out can switch push off here. */
export const DEVICE_COOKIE = "push_device";

export interface PushDevice {
  id: string;
  device: string;
  createdAt: string;
  current: boolean;
}

/** The logged-in user's devices, newest first (RLS limits the rows). */
export async function listPushDevices(): Promise<PushDevice[]> {
  const supabase = await createClient();
  const [{ data, error }, jar] = await Promise.all([
    supabase
      .from("push_subscriptions")
      .select("id, device, created_at")
      .order("created_at", { ascending: false }),
    cookies(),
  ]);
  if (error) {
    console.error(JSON.stringify({ event: "push_devices_failed", code: error.code }));
    return [];
  }
  const current = jar.get(DEVICE_COOKIE)?.value;
  return data.map((d) => ({
    id: d.id,
    device: d.device,
    createdAt: d.created_at,
    current: d.id === current,
  }));
}
