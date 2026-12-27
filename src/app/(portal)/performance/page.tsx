import { redirect } from "next/navigation";
import { requireSession } from "@/lib/auth";

/** Old address, now split into campaigns and website. */
export default async function OldPerformancePage() {
  const { features } = await requireSession();
  redirect(!features.campaigns && features.website ? "/website" : "/campaigns");
}
