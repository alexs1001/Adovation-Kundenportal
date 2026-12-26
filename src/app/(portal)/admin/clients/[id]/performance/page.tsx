import { redirect } from "next/navigation";

/** Old address of the performance tab, now split into campaigns and website. */
export default async function OldPerformancePage({ params }: PageProps<"/admin/clients/[id]/performance">) {
  const { id } = await params;
  redirect(`/admin/clients/${encodeURIComponent(id)}/campaigns`);
}
