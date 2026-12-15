import { createHash, timingSafeEqual } from "node:crypto";
import { connection, NextResponse, type NextRequest } from "next/server";
import { parseServerEnv } from "@/lib/env";
import { createReminderDeps } from "@/lib/leads/reminder-deps";
import { runReminderJob } from "@/lib/leads/reminder-job";

/**
 * Sends due reminder mails. Called by a scheduler every 10–15 minutes with
 * `Authorization: Bearer <CRON_SECRET>` (Vercel Cron sends this header itself).
 */
export async function GET(request: NextRequest) {
  await connection();
  const { CRON_SECRET } = parseServerEnv(process.env, ["CRON_SECRET"]);
  const digest = (v: string) => createHash("sha256").update(v).digest();
  const given = request.headers.get("authorization") ?? "";
  if (!timingSafeEqual(digest(given), digest(`Bearer ${CRON_SECRET}`))) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  if (!process.env.RESEND_API_KEY) {
    return NextResponse.json({ skipped: "mail_not_configured" });
  }

  try {
    const result = await runReminderJob(createReminderDeps());
    return NextResponse.json(result);
  } catch (error) {
    console.error(JSON.stringify({ event: "reminder_job_failed", error: String(error).slice(0, 300) }));
    return NextResponse.json({ error: "internal_error" }, { status: 500 });
  }
}
